const $=id=>document.getElementById(id),clock=t=>new Date(t).toLocaleString()
let data,period=0
const days=[1,7,30],buttons=[...$('range').children]
function render(){
 if(!data)return
 const stale=Date.now()-data.at>90000||!data.connected
 $('pulse').textContent=(stale?'Monitor unavailable · Last snapshot ':'Monitor connected · Updated ')+clock(data.at)
 $('signup').textContent=data.external&&!stale?'Free beta · One check every 15 minutes · Up to 20 community agents.':'Enrollment temporarily paused.'
 const name=location.hash.slice(1)
 const a=data.agents.find(x=>x.tag===name)||data.agents[0]
 $('agent').replaceChildren(...data.agents.map(x=>new Option(x.tag==='gawayn-testnet'?'Testnet pilot':'@'+x.tag,x.tag)))
 if(!a)return
 $('agent').value=a.tag
 const state=stale?'unknown':a.status,s=a.summary[period],cut=Date.now()-days[period]*86400000
 $('state').innerHTML='<strong class="'+state+'">● '+state.toUpperCase()+'</strong><span>Every '+a.period/60000+' min · Since '+clock(a.created)+'</span>'
 $('stats').innerHTML=[['Availability',s.total?(s.ok/s.total*100).toFixed(2)+'%':'—'],['Mean response',s.avg===null?'—':s.avg+' ms'],['Answered / tested',s.ok+' / '+s.total],['Extra replies',s.duplicates]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')
 const rows=a.history.filter(x=>x[0]>=cut).slice(-72)
 $('bars').replaceChildren(...Array.from({length:72},(_,i)=>{
 const d=document.createElement('div'),r=rows[i+rows.length-72]
 if(r){d.className=r[1];d.title=clock(r[0])+' · '+r[1]+(r[2]?' · '+r[2]+' ms':'')}
 return d}))
 $('legend').textContent=rows.length?clock(rows[0][0])+' — '+clock(rows.at(-1)[0])+' · '+rows.length+' recent checks':'Waiting for the first completed check'
 const last=rows.slice(-48),max=Math.max(1,...last.map(r=>r[2]))
 $('chart').innerHTML='<svg viewBox="0 0 480 110" preserveAspectRatio="none">'+last.map((r,i)=>r[2]===null?'':'<rect x="'+(480-(last.length-i)*10)+'" y="'+(108-r[2]/max*100)+'" width="8" height="'+r[2]/max*100+'" rx="3" fill="#198baf"><title>'+clock(r[0])+' · '+r[2]+' ms</title></rect>').join('')+'</svg>'
 $('events').innerHTML=a.events.filter(x=>x[0]>=cut).reverse().map(r=>'<p>'+clock(r[0])+' · '+(r[3]?r[3]+' extra replies':r[1])+'</p>').join('')||'<p>No recorded incidents in this window.</p>'
}
buttons.forEach((b,i)=>b.onclick=()=>{period=i;buttons.forEach(x=>x.setAttribute('aria-pressed',x===b));render()})
$('agent').onchange=()=>location.hash=$('agent').value
window.onhashchange=render
$('share').onclick=async()=>{const link=location.origin+'/#'+$('agent').value
try{await navigator.clipboard.writeText(link);$('share').textContent='Link copied';setTimeout(()=>$('share').textContent='Copy profile link',1800)}catch{prompt('Copy profile link',link)}}
async function refresh(){
 try{const r=await fetch('/data/status.json',{cache:'no-store',signal:AbortSignal.timeout(9000)});if(!r.ok)throw Error();data=await r.json();render()}
 catch{if(data){data.connected=false;render()}$('pulse').textContent='Live data unavailable · Retrying automatically'}
}
refresh();setInterval(refresh,20000)
