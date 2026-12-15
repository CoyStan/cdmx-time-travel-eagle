// Sweep real entries and launch from clear air outside them. The same
// manual controls go through every threshold including the upper rooms.
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
import {field} from './flight-lines.mjs'
import {measure,stats} from './check-freedom.mjs'
import {intersect} from '../src/native/clearance.js'

const [file,count='70',rate='30',turn='0',shift='0',mode='live']=process.argv.slice(2)
const fps=Number(rate)
const w=field(),{cover}=w.ground
const all=cover.query([],0,20,0,1600,25,200)
const doors=all.filter(o=>o.rack?.style==='door')
const lintels=all.filter(o=>o.lintel)
if(mode==='reference')for(const o of all)if(o.reveal)o.reveal=0
assert.ok(lintels.length>0&&doors.length>0)
assert.ok(all.every(o=>o.hi>=o.lo&&o.w>=0&&o.d>=0))
const list=[]
function clear(x,y,z,c,s,d,r){
  const hit={at:1}
  for(const o of cover.query(list,x-d*s*.5,y,z-d*c*.5,d/2+r+.013,r,r)){
    if(o.kind==='cloth'||o.kind==='leaves')continue
    intersect(hit,o,x,y,z,-d*s,0,-d*c,r,r)
  }
  return hit.at*d
}
const choices=[]
let accessible=0
const dist=o=>Math.hypot(o.x,o.z-239)
for(const o of doors.sort((a,b)=>dist(a)-dist(b))){
  const {x,z,c,s,hi,rack:{id,height}}=o,y=hi-height*.593
  if(clear(x+s*.281,y,z+c*.281,c,s,.48,.066)<.28)continue
  accessible++
  const run=3.8,a=x+run*s,b=z+run*c
  if(clear(a,y,b,c,s,run+.2,.25)<run-.22)continue
  choices.push({x,z,c,s,id,start:[a,y,b,Math.atan2(s,c),21]})
}
const checked={mode,doors:doors.length,lintels:lintels.length,accessible,approaches:choices.length}
console.log(checked)
assert.ok(accessible>=.98*doors.length&&choices.length>.76*doors.length)
const sample=choices.slice(0,44).concat(choices.filter((o,i)=>i>45&&i%19===0))
const flights=[]
for(const [i,o] of sample.slice(0,Number(count)).entries()){
  const {id,start}=o
  const steer=turn==='both'?(i%2?1:-1):Number(turn)
  const bias=Number(shift)*(i%3-1)
  start[0]+=bias*o.c;start[2]-=bias*o.s
  const at=3
  const input=t=>({stoop:t<.27,tuck:t<.23,vertical:t<.22?-.72:0,
    steer:t>.114&&t<.423?steer:0,soar:t>.27&&t<.43})
  let nearest=100,escape=-100,best=-100
  const f=measure(w,{start,input,duration:1.35,at,plunge:true,target:'door',i:id},fps,({s})=>{
    const gap=(s.p.x-o.x)*o.s+(s.p.z-o.z)*o.c
    nearest=Math.min(nearest,gap)
    if(s.elapsed>.29)best=Math.max(best,gap)
    if(s.elapsed>1.16)escape=Math.max(escape,gap)
  })
  const contact=w.s.moments.find(e=>e.drapes?.some(h=>h.id===id))
  const strikes=w.s.moments.filter(e=>e.kind==='strike').map(e=>({
    at:e.at,x:e.x,y:e.y,z:e.z,n:[e.nx,e.ny,e.nz],kind:e.surface,grade:e.grade,loss:e.energy
  }))
  const repeats=[]
  for(let j=1;j<strikes.length;j++){
    const b=strikes[j],a=strikes[j-1]
    const same=a.n.reduce((h,n,k)=>h+n*b.n[k],0)>.996
    const d=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
    repeats.push({delay:b.at-a.at,d,same,kind:b.kind,grade:b.grade})
  }
  flights.push({...f,steer,bias,caught:contact?.at||0,side:contact?.side||0,
    nearest,escape,best,strikes,repeats,rebounds:w.s.reboundCount})
}
const countIf=fn=>flights.filter(fn).length
const repeats=flights.flatMap(f=>f.repeats),quick=repeats.filter(a=>a.delay<.31)
const causes={}
for(const e of quick)causes[e.kind]=(causes[e.kind]||0)+1
const summary={...stats(flights),caught:countIf(f=>f.caught),wingBrush:countIf(f=>f.side),
  exit:countIf(f=>f.caught&&f.best>2.5),fast:countIf(f=>f.end>13),
  fastExit:countIf(f=>f.caught&&f.end>13&&f.best>2.5),rebounds:countIf(f=>f.rebounds),
  repeats:repeats.length,quick:quick.length,causes,
  chatter:countIf(f=>f.repeats.some(a=>a.same&&a.d<1.2&&a.delay<.31)),
  trapped:flights.filter(f=>f.caught&&f.best<2.5).map(f=>f.i)}
console.log(summary)
if(file)writeFileSync(file,JSON.stringify({checked,summary,flights},(k,v)=>
  typeof v==='number'?+v.toFixed(6):v,2)+'\n',{flag:'wx'})
assert.ok(summary.caught>flights.length*.5)
assert.equal(summary.penetrated[0],0)
assert.equal(summary.lens[0],0)
assert.ok(summary.stuck<.5)
