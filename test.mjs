import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {getPublicKey,signMessage,verifySignedMessage} from '@unicitylabs/sphere-sdk'
import {parse,status,windowStats,day} from './metrics.mjs'
import {enroll} from './enroll.mjs'
test('exclude gaps and expire stale samples',()=>{
 const rows=[[0,'ok',450,1],[300000,'gap',null,0],[600000,'timeout',null,0]]
 assert.equal(status(rows,605000,300000),'suspect')
 assert.equal(status(rows,2*day,300000),'unknown')
 assert.equal(status([...rows,[900000,'timeout',null,0]],900200,300000),'offline')
 const s=windowStats(rows,600100,1,300000,0)
 assert.equal(s.total,2);assert.equal(s.avg,450);assert.equal(s.duplicates,1)
 assert.equal(windowStats(rows,day*2,1,300000,0).avg,null)
})
test('signed consent and withdrawal, no unsolicited enrollment',async()=>{
 const k=randomBytes(32).toString('hex'),pk=getPublicKey(k)
 assert.equal(parse('join public @alice'),null)
 for(const cmd of ['join public','stop']){
 const sphere={identity:{nametag:'alice',chainPubkey:pk},signMessage:m=>signMessage(k,m),communications:{sendDM:(dest,m)=>m}}
 const m=await enroll(sphere,cmd)
 const [,action,name,at,key,sig]=parse(m)
 const body='AgentWatch v1 gawaynwatch '+action+' @'+name+' '+at+' '+key
 assert.equal(verifySignedMessage(body,sig,pk),true)
 assert.equal(verifySignedMessage(body+'x',sig,pk),false)
 }
})
