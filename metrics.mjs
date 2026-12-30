export const day=86400000
export function status(rows,now,interval){
 const recent=rows.at(-1)
 if(!recent||now-recent[0]>interval*1.5+60000||recent[1]==='gap')return 'unknown'
 if(recent[1]==='ok')return 'online'
 return rows.at(-2)?.[1]==='timeout'&&recent[0]-rows.at(-2)[0]<interval*1.5?'offline':'suspect'
}
export function windowStats(rows,now,days,interval,created){
 const start=now-day*days
 const sample=rows.filter(r=>r[0]>start&&r[0]<=now&&r[1]!=='gap')
 const ok=sample.filter(r=>r[1]==='ok')
 return {total:sample.length,ok:ok.length,avg:ok.length?Math.round(ok.reduce((s,r)=>s+r[2],0)/ok.length):null,duplicates:sample.reduce((s,r)=>s+r[3],0),expected:Math.max(sample.length,Math.ceil(Math.min(day*days,now-created)/interval))}
}
export function parse(command){
 return typeof command==='string'&&command.match(/^(join public|stop) @([a-z][a-z0-9_-]{2,19}) ([0-9]{13}) (0[23][0-9a-f]{64}) ([a-zA-Z0-9+/=_-]{64,220})$/)
}
