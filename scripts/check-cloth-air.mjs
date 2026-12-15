// Fly parallel to existing rails, alternately along and against each
// terrace. Contrast otherwise identical glides and deliberate wingbeats.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {field} from './flight-lines.mjs'
import {intersect} from '../src/native/clearance.js'
import {hemAngle} from '../src/native/washline.js'

const [output,count='60',rate='30',offset='1.58',lead='5.43',lift='-.274']=process.argv.slice(2)
const fps=Number(rate)
const world=field({cast:true}),{ground,scene,stage,camera}=world
const {abs,min,max,hypot,atan2,sin}=Math
const near=[],all=ground.cover.query([],0,20,0,1600,25,200)
const panels=all.filter(o=>o.rack).sort((a,b)=>hypot(a.x,a.z-232)-hypot(b.x,b.z-232))
const folded=new Map(panels.map(o=>[o.rack.id,o]))
function open(o,start,vector){
  const [x,y,z]=start
  ground.cover.query(near,o.x,o.hi,o.z,12)
  for(const b of near){
    if(b.kind==='cloth'||b.kind==='leaves')continue
    if(intersect({at:1},b,x,y,z,vector[0],0,vector[1],.387,.264))return false
  }
  return true
}
const kinds=new Map(),taken=new Set(),lines=[]
for(const o of panels){
  const {id,key,style='line'}=o.rack
  let n=kinds.get(style)||0
  if(n>=Math.ceil(Number(count)/6)||taken.has(key))continue
  const {x,z,c,s,hi}=o
  const side=n%2===0?1:-1
  const u=c*side,v=-s*side
  const start=[x+s*Number(offset)-u*Number(lead),hi+Number(lift),z+c*Number(offset)-v*Number(lead),atan2(-u,-v),21]
  if(!open(o,start,[u*(Number(lead)+3),v*(Number(lead)+3)]))continue
  kinds.set(style,n+1);taken.add(key)
  lines.push({id,style,start})
}
console.log('Candidate lines',Object.fromEntries(kinds))
const runs=[]
for(const entry of lines){
  const row={...entry}
  runs.push(row)
  for(const beat of [false,true]){
    let n=0,arm=1,power=0,fall=0,pressure=0
    const launched=new Map(),changed=new Set()
    const run=world.run({start:entry.start,duration:1.037,fps,plunge:true,
      input:t=>({soar:beat&&t<.091}),
      after(s){
        if(s.elapsed<.64)arm=min(arm,s.arm)
        if(s.elapsed<.5)power=max(power,s.pressure)
        pressure=max(pressure,s.pressure)
        scene.damage(s,camera.position,1/fps)
        for(const hit of s.panels){
          const {id}=hit
          const last=s.panels.findLast(p=>p.id===id&&p.at<=s.elapsed)
          if(!hit.air||last!==hit)continue
          const o=folded.get(id)
          assert.ok(o&&hit.height===o.rack.height)
          const left=hemAngle(hit,s.elapsed,-1),right=hemAngle(hit,s.elapsed,1)
          const d=max(abs(sin(left)),abs(sin(right)))*hit.height
          const key=id+'-'+hit.beat
          const a=launched.get(key)
          if(!a||a.travel<d)launched.set(key,{id,at:hit.at,force:hit.force,
            travel:d,style:o.rack.style||'line',side:Math.sign(hit.pitch)})
          const values=stage.values
          for(let j=0;j<(hit.layers??4);j++){
            const k=(id+j)*20+16
            assert.ok(abs(values[k]-16-(j<2?left:-.89*right))<.00001)
            assert.ok(abs(values[k+1]-(j<2?right:-.89*left))<.00001)
            changed.add(k)
          }
          fall=max(fall,d)
          n++
        }
      }})
    scene.damage({elapsed:0,moments:[]},camera.position,0)
    for(const k of changed)assert.ok(stage.values.subarray(k,k+4).every(n=>n===0))
    const struck=run.events.filter(e=>e.drapes).flatMap(e=>e.drapes.map(p=>p.id))
    const moved=[...launched.values()]
    const movedClear=moved.filter(p=>!struck.includes(p.id))
    row[beat?'flap':'glide']={n,moved,clear:movedClear.length,fall,arm,power,pressure,
      hits:run.hits,wing:run.wing,brush:run.brush,struck,meshes:changed.size}
  }
}
const stats={}
for(const mode of ['glide','flap']){
  const a=runs.map(r=>r[mode]),all=a.flatMap(q=>q.moved)
  const sum=k=>a.reduce((n,r)=>n+r[k],0)
  console.log(mode,stats[mode]={lines:a.length,beating:a.filter(e=>e.pressure>.31).length,linesMoved:a.filter(e=>e.moved.length).length,
    panels:all.length,meshes:sum('meshes'),clean:sum('clear'),contacts:a.reduce((n,q)=>n+q.struck.length,0),
    noContact:a.filter(q=>q.clear&&!q.hits&&!q.wing&&!q.struck.length).length,
    above10cm:all.filter(q=>q.travel>.10).length,furthest:max(0,...all.map(q=>q.travel))})
}
writeFileSync(output,JSON.stringify({fps,offset,lead,lift,stats,runs},(k,v)=>typeof v==='number'?+v.toFixed(6):v,2)+'\n',{flag:'wx'})
assert.ok(runs.length>0)
// Hands off can still include a real recovery flap near a parapet.
for(const q of runs)if(q.glide.pressure<.31)assert.equal(q.glide.moved.length,0)
assert.ok(stats.flap.clean>0)
