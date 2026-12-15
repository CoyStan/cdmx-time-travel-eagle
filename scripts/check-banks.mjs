// Force late underwater turns beside both sides of a real quay, then
// repeat at bridges and canals across the city. No steering feedback.
import {field} from './flight-lines.mjs'
import {measure,starts,stats} from './check-freedom.mjs'
import {appendFileSync,writeFileSync} from 'node:fs'
import {random} from '../src/native/math.js'
import assert from 'node:assert/strict'

const [out,rates='30',test='all',limit='164']=process.argv.slice(2)
const env=field(),{water}=starts(env)
const round=x=>+x.toFixed(4)
const trials=[]
if(test!=='city'){
  for(const turn of [.49,.78,1.05,1.29])for(const brake of [0,.53])
    for(const down of [false,true])for(const side of [-1,1])
      trials.push({start:[-180,1.716,-259,.058,19.27],at:3,turn,brake,down,side,release:1.96})
}
if(test!=='quay')for(const [i,start] of water.slice(0,+limit).entries()){
  const r=random(87152+2931*i)
  trials.push({start,at:r()*217,turn:.38+r()*1.14,brake:r()<.2?.28:0,
    down:r()<.58,side:r()>.5?1:-1,release:1.64+r()*.81})
}
writeFileSync(out,'',{flag:'wx'})
for(const fps of rates.split(',').map(Number)){
  const rows=[]
  for(const [i,plan] of trials.entries()){
    const {turn,brake,down,side,release}=plan
    let id=0,tap=0,depth=0,dip=0,fly=null,kicks=0
    const wet=[]
    const r=measure(env,{...plan,i,duration:4.5,target:'water',plunge:true,input:t=>({
      plunge:t<release-1e-7,vertical:down&&t<release?-1:0,
      steer:t>=turn-1e-7&&t<release-1e-7?side:0,brake:t>=turn&&t<turn+brake,
      soar:tap>0&&t>=tap&&t<tap+.083
    })},fps,({s})=>{
      if(s.depth>.03){depth=Math.max(depth,s.depth);dip++}
      const h=s.lastHit
      if(h&&id!==h.id){
        id=h.id
        if(s.waterRun||s.lastPlunge&&s.lastBreach?.at>=h.at&&h.at>=s.lastPlunge.at){
          wet.push({at:round(h.at),kind:h.kind,grade:h.grade,y:round(h.y),ny:h.normal[1],
            closing:round(h.closing),before:round(h.speed),after:round(h.after)})
          if(!tap&&process.env.TAP)tap=h.at+Number(process.env.TAP)
        }
      }
      if(s.lastBreach&&!fly)fly={at:round(s.lastBreach.at),speed:round(s.lastBreach.speed),clean:s.lastBreach.clean}
      kicks=s.reboundCount
    })
    const row={...r,plan,wet,deep:round(depth),seconds:round(dip/fps),fly,kicks}
    rows.push(row)
    appendFileSync(out,JSON.stringify(row)+'\n')
  }
  const impacts=rows.flatMap(r=>r.wet)
  const count=f=>rows.filter(f).length
  console.log(JSON.stringify({fps,...stats(rows),dives:count(r=>r.deep>.03),struck:count(r=>r.wet.length),
    wet:impacts.length,repeats:count(r=>r.wet.length>1),ceiling:impacts.filter(e=>e.ny<-.98).length,
    exits:count(r=>r.fly),kicks:count(r=>r.kicks),slowExits:count(r=>r.fly&&r.fly.speed<10),
    longest:Math.max(...rows.map(r=>r.seconds))}))
  assert.ok(rows.every(r=>r.deep<=3.271))
}
