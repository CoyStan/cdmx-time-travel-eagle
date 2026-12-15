// Resample a pedestrian's sidestep at fixed times around a pass.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
const {field,flights}=await import(pathToFileURL(resolve(process.env.BASE||'.','scripts/flight-lines.mjs')))
const {run,life}=field()
const id=+(process.env.ACTOR||460),f=flights[process.env.FLIGHT||'market']
const actor=life.people.find(q=>q.id===id)
const rates=(process.env.RATES||'24,30,45,50,60,75,90,120,144,165,240').split(',').map(Number)
const at=+(process.env.PASS||2.4),clock=+(process.env.CLOCK||3)
const r=x=>+x.toFixed(5)
const rows=[]
for(const fps of rates){
  let last
  const log=[]
  let start=0,t=at-1
  const tr=run({...f,fps,plunge:true,duration:at+.43,at:clock,after(s){
    const a=actor,p={t:s.elapsed,x:a.drawX,z:a.drawZ,yaw:a.drawA,dx:a.svx,dz:a.svz,
      avoid:a.avoidX,correction:a.sx,approach:a.approach,reserve:a.reserve,alarm:a.disturbance,
      gap:a.drawX-s.p.x,contact:a.response?.type||0}
    if(!start&&p.approach>.01)start=p.t
    if(last)while(t<p.t+1e-9){
      const q={fps},w=(t-last.t)/(p.t-last.t)
      for(const k in p)q[k]=r(last[k]+w*(p[k]-last[k]))
      log.push(q)
      t+=1/120
    }
    last=p
  }})
  const p=log[120]
  const events=tr.events.filter(e=>e.actor===id).map(e=>[e.kind,r(e.at)])
  console.log(fps,r(start),p.x,p.z,p.dx,p.avoid,p.correction,p.approach,p.gap,JSON.stringify(events))
  rows.push({fps,start,events,log})
}
writeFileSync(process.argv[2],JSON.stringify({id,at,clock,rows}))
for(const k of ['x','z','gap','yaw','approach']){
  const spread=i=>Math.max(...rows.map(q=>q.log[i][k]))-Math.min(...rows.map(q=>q.log[i][k]))
  console.log(k,r(spread(120)),r(Math.max(...Array.from({length:49},(_,i)=>spread(96+i)))))
}
