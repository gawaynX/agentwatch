import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {status,windowStats,parse,day} from './metrics.mjs'
const log=console.log.bind(console)
for(const k of ['log','debug','info','warn','error'])console[k]=()=>{}
process.on('unhandledRejection',()=>process.exit(1))
process.on('uncaughtException',()=>process.exit(1))
const {Sphere,verifySignedMessage}=await import('@unicitylabs/sphere-sdk')
const {createNodeProviders,createWalletApiProviders}=await import('@unicitylabs/sphere-sdk/impl/nodejs')
const network='mainnet',external=process.env.EXTERNAL==='yes'
const timer=setTimeout(()=>process.exit(2),90000)
const base=createNodeProviders({network,dataDir:'/run/agentwatch/sdk',oracle:{}})
const providers=createWalletApiProviders(base,{network,baseUrl:'https://wallet-api.mainnet.unicity.network',deviceId:'agentwatch-monitor-01'})
const {sphere}=await Sphere.init({...providers,network,mnemonic:fs.readFileSync(process.env.CREDENTIALS_DIRECTORY+'/seed','utf8').trim(),autoGenerate:false})
const pub=sphere.identity.chainPubkey
if(!/^0[23][a-f0-9]{64}$/.test(pub))throw Error()
const db=new DatabaseSync('watch.db')
db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS agents(tag TEXT PRIMARY KEY,key TEXT UNIQUE,created INTEGER,period INTEGER,secret TEXT); CREATE TABLE IF NOT EXISTS checks(tag TEXT REFERENCES agents(tag) ON DELETE CASCADE,t INTEGER,state TEXT,ms INTEGER,dups INTEGER DEFAULT 0,PRIMARY KEY(tag,t)); CREATE TABLE IF NOT EXISTS used(code TEXT PRIMARY KEY)')
function run(sql,...args){return db.prepare(sql).run(...args)}
function list(sql,...args){return db.prepare(sql).all(...args)}
function insert(tag,key,minutes,secret=null){run('INSERT OR IGNORE INTO agents VALUES(?,?,?,?,?)',tag,key.slice(-64),Date.now(),minutes*60000,secret)}
for(const a of JSON.parse(fs.readFileSync(process.env.OWNED||'/etc/agentwatch-owned.json','utf8'))){
 if(!/^[a-z][a-z0-9_-]{2,19}$/.test(a.tag)||!/^0[23][a-f0-9]{64}$/.test(a.pub))throw Error('invalid owner configuration')
 insert(a.tag,a.pub,5)
}
if(!fs.existsSync('identity'))fs.writeFileSync('identity',pub)
if(fs.readFileSync('identity','utf8')!==pub)throw Error()
const tag=process.env.WATCH_TAG||'gawaynwatch'
if(!sphere.identity.nametag&&!fs.existsSync('claimed')&&await sphere.isNametagAvailable(tag)){
 await sphere.registerNametag(tag)
 fs.writeFileSync('claimed','1')
}
log('watcher',pub,sphere.identity.nametag)
const live=new Map(),seen=new Set()
const connected=()=>sphere.getStatus().transport.some(x=>x.status==='connected')
const hash=s=>createHash('sha256').update(s).digest('hex')
let lastSignup=0
sphere.communications.onDirectMessage(async m=>{
 const now=Date.now(),t=m.timestamp<1e12?m.timestamp*1000:m.timestamp
 if(m.recipientPubkey!==pub||!m.id||seen.has(m.id)||!(Math.abs(now-t)<65000)||typeof m.content!=='string'||m.content.length>550)return
 const key=String(m.senderPubkey).slice(-64)
 if(!/^[0-9a-f]{64}$/.test(key)||key===pub.slice(-64))return
 seen.add(m.id);if(seen.size>2000)seen.delete(seen.values().next().value)
 const op=parse(m.content)
 if(op){
 const [,action,name,at,pk,sig]=op,digest=hash(op[0].split(' ').slice(0,4).join(' '))
 if(Math.abs(now-Number(at))>120000||pk.slice(-64)!==key||!verifySignedMessage('AgentWatch v1 '+tag+' '+action+' @'+name+' '+at+' '+pk,sig,pk))return
 if(list('SELECT 1 FROM used WHERE code=?',digest).length)return
 if(action==='stop'){
 run('INSERT OR IGNORE INTO used VALUES(?)',digest)
 run('DELETE FROM agents WHERE tag=? AND key=? AND secret IS NOT NULL',name,key)
 live.delete(key);return
 }
 if(!external||now-lastSignup<3000||list('SELECT tag FROM agents').length>=22||list('SELECT 1 FROM used WHERE code=?',digest).length||name===tag)return
 lastSignup=now
 try{
 const resolved=await sphere.communications.preResolve('@'+name)
 if(resolved.slice(-64)!==key)return
 run('INSERT INTO used VALUES(?)',digest)
 insert(name,key,15,digest)
 }catch{}
 return
 }
 const p=live.get(key)
 if(!p||now-p.t>45000||t<p.t-1500)return
 if(p.owner?!/^Sepolia testnet \| finalized [0-9]+ 0x[a-f0-9]{64}$/.test(m.content):!/^ok$/i.test(m.content.trim()))return
 if(p.ok)run('UPDATE checks SET dups=dups+1 WHERE tag=? AND t=?',p.tag,p.t)
 else{p.ok=true;run("UPDATE checks SET state='ok',ms=? WHERE tag=? AND t=?",now-p.t,p.tag,p.t)}
})
function begin(a,now){
 run("INSERT INTO checks(tag,t,state) VALUES(?,?,'waiting')",a.tag,now)
 const p={tag:a.tag,t:now,owner:!a.secret}
 live.set(a.key,p)
 if(!connected()){p.gap=true;return}
 sphere.communications.sendDM(a.key,'status').catch(()=>{p.gap=true})
}
run("UPDATE checks SET state='gap' WHERE state='waiting'")
const target=process.env.OUTPUT||'/var/www/agentwatch/data/status.json'
let down=0
function tick(){
 const now=Date.now()
 if(!connected()){down++;for(const p of live.values())p.gap=true}else down=0
 if(down>18)process.exit(3)
 for(const [key,p] of live)if(now-p.t>=45000){
 if(!p.ok)run('UPDATE checks SET state=? WHERE tag=? AND t=?',p.gap?'gap':'timeout',p.tag,p.t)
 live.delete(key)
 }
 run('DELETE FROM checks WHERE t<?',now-day*30)
 const agents=[]
 for(const a of list('SELECT * FROM agents ORDER BY created')){
 if(a.secret&&!external)continue
 const rows=list('SELECT t,state,ms,dups FROM checks WHERE tag=? ORDER BY t',a.tag).map(r=>[r.t,r.state,r.ms,r.dups])
 if(!live.has(a.key)&&now-(rows.at(-1)?.[0]||0)>=a.period)begin(a,now)
 const done=rows.filter(r=>r[1]!=='waiting')
 const summary=[1,7,30].map(d=>windowStats(done,now,d,a.period,a.created))
 agents.push({tag:a.tag,owned:!a.secret,period:a.period,created:a.created,status:status(done,now,a.period),summary,history:done.slice(-288),events:done.filter(r=>r[1]!=='ok'||r[3]).slice(-100)})
 }
 fs.writeFileSync(target+'.new',JSON.stringify({at:now,connected:connected(),external,watcher:sphere.identity.nametag,agents}),{mode:0o644})
 fs.chmodSync(target+'.new',0o644);fs.renameSync(target+'.new',target)
}
clearTimeout(timer);tick();setInterval(tick,10000)
