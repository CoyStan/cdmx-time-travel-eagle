// Check the actual island, including the near/far transforms and the main
// and return folds. Then fly into a sample of the real work bays.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {field} from './flight-lines.mjs'
import {catchCloth,hemAngle} from '../src/native/washline.js'

const world=field({cast:true})
const {stage:{bounds,values},ground,scene,camera}=world
const hash=v=>createHash('sha256').update(v).digest('hex')
const before=hash(values)
const report={permanent:scene.permanent,before,bounds:hash(bounds),models:0,styles:{},passes:[]}
const panels=ground.cover.query([],0,20,0,1600,25,200).filter(o=>o.rack)
const owners=new Map(),impulses=[]
const name=i=>scene.models[bounds[i*8+6]].name
const fabric=/^(dwelling_drop[0-3]|arcade_blind[012][01]|terrace_air[0-3])L?$/
const near=(a,b,tolerance=.0001)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b)
for(const o of panels){
  const {id,height,kind,style='line',layers=4}=o.rack
  report.styles[style]=(report.styles[style]||0)+1
  assert.ok(o.w>.01&&o.d>.01&&height>.05)
  const k=id*20,x=values[k+3]-o.x,z=values[k+11]-o.z
  near(x*o.c-z*o.s,0)
  near(x*o.s+z*o.c,0,.14)
  near(values[k+7],o.hi,.087)
  near(values[k]*o.s+values[k+8]*o.c,0)
  near(values[k+2]*o.c-values[k+10]*o.s,0)
  const u=kind===3?.45*o.w:.33*o.w
  const hit=catchCloth({vx:20*o.s,vy:0,vz:20*o.c,elapsed:1},o,1,o.x+o.c*u,o.hi-.5*height,o.z-o.s*u)
  assert.ok(hit)
  impulses.push(hit)
  for(let i=0;i<layers;i++){
    const a=id+i,n=name(a)
    assert.ok(!owners.has(a))
    owners.set(a,{hit,back:i>1})
    assert.ok(fabric.test(n))
    if(i%2)assert.equal(n,n.includes('blind')?name(a-1).slice(0,-1)+'1':name(a-1)+'L')
    else if(n.includes('drop'))assert.equal(n,'dwelling_drop'+kind)
    assert.equal(values[a*20+15],16)
    assert.ok(values.subarray(a*20+16,a*20+20).every(v=>v===0))
  }
}
report.models=owners.size
const moments=[{kind:'cloth',at:1,drapes:impulses}]
const dt=1/30,now=1.119
const damage=elapsed=>scene.damage({elapsed,moments},camera.position,dt)
damage(now)
for(let i=0;i<scene.permanent;i++){
  assert.equal(fabric.test(name(i)),owners.has(i))
  if(!owners.has(i))continue
  const {hit,back}=owners.get(i)
  const tail=back?-.89:1
  const dir=back?-1:1
  for(let j=0;j<4;j++){
    const t=now-(j>1?dt:0),side=j%2?dir:-dir
    near(values[i*20+16+j],(j?0:16)+tail*hemAngle(hit,t,side),.000003)
  }
}
const active=hash(values)
assert.notEqual(active,before)
damage(.9)
assert.equal(hash(values),before)
damage(now)
assert.equal(hash(values),active)
damage(4)
assert.equal(hash(values),before)
assert.equal(hash(bounds),report.bounds)
console.log(report.permanent,'objects,',report.models,'moving meshes',report.styles)
console.log('Original positions and bounds',before,report.bounds)

const distance=o=>Math.hypot(o.x,o.z-250)
const approaches=new Map()
for(const o of panels.sort((a,b)=>distance(a)-distance(b))){
  const {x,z,hi,c,s,rack:{id,style,height}}=o
  if(!style||approaches.has(style))continue
  for(const [across,run] of [[.72,3.4],[-.846,3.4],[0,2.7]]){
    const start=[x+run*s+across*c,hi-height*.553+.01,z+run*c-across*s,Math.atan2(s,c),21]
    const result=world.run({start,fps:30,duration:.34,input:{}})
    if(!result.events.some(e=>e.drapes?.some(p=>p.id===id)))continue
    approaches.set(style,{start,id})
    break
  }
  if(approaches.size===Object.keys(report.styles).length-1)break
}
for(const [style,{start,id}] of approaches){
  for(const fps of [24,30,60,120]){
    let peak=0
    // Stay to see the returning wing clear the shop after the rebound.
    // At .43 s the take used to stop before this touch at 24 Hz only.
    const f=world.run({start,fps,duration:style==='blind'?.55:.43,input:{},after(s){
      scene.damage(s,camera.position,1/fps)
      const k=id*20+16
      if(values[k]>14){
        near(values[k],values[k+20])
        peak=Math.max(peak,Math.abs(values[k]-16),Math.abs(values[k+1]))
      }
    }})
    const contacts=f.events.filter(e=>e.drapes?.some(p=>p.id===id))
    console.log(style,id,fps+' Hz',contacts.length,'contacts, peak',peak.toFixed(3),'rad')
    report.passes.push({style,start,id,fps,hard:f.hits,wing:f.wing,peak,contacts})
    scene.damage({elapsed:0,moments:[]},camera.position,0)
    assert.ok(values.subarray(id*20+16,id*20+20).every(n=>n===0))
    assert.ok(peak>.05)
    if(style==='blind'){
      // The return wing misses the idle slab. It has to catch the
      // still-moving shade, on the opposite side from the first touch.
      const o=panels.find(p=>p.rack.id===id)
      const [first,again]=contacts
      assert.equal(contacts.length,2)
      assert.ok(f.events.some(e=>e.kind==='strike'&&e.grade==='hard'&&e.at>first.at&&e.at<again.at))
      assert.equal(first.side,-again.side)
      const hit=first.drapes.find(h=>h.id===id)
      const next=again.drapes.find(h=>h.id===id)
      assert.ok(next.pitch*hit.pitch<0)
      const normal=(again.x-o.x)*o.s+(again.z-o.z)*o.c
      assert.ok(Math.abs(normal)>o.d+.091)
      const fraction=.5+.5*next.edge
      const a=(1-fraction)*hemAngle(hit,again.at,-1)+fraction*hemAngle(hit,again.at,1)
      const gap=normal*Math.cos(a)+(again.y-o.hi)*Math.sin(a)
      near(Math.abs(gap),o.d+.091,.012)
    }else assert.equal(contacts.length,1)
  }
}
assert.equal(approaches.size,Object.keys(report.styles).length-1)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n',{flag:'wx'})
