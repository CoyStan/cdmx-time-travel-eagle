// Check the real, packed transform indices and activation of all four
// objects per piece. Use the ordinary Flower dive controls for the pass.
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
import {field} from './flight-lines.mjs'
import {launches} from '../src/native/courses.js'
import {hemAngle} from '../src/native/washline.js'
const world=field({cast:true})
const {stage,scene,ground}=world
const {values,bounds}=stage
const pieces=new Map(),lines=new Set()
const checked=ground.cover.query([],0,20,0,1600,25,200)
let beams=0
for(const o of checked){
  if(o.kind==='beam')beams++
  if(!o.rack||o.rack.style)continue
  const {key,id,kind,height}=o.rack
  assert(!pieces.has(id))
  pieces.set(id,o)
  lines.add(key)
  for(let layer=0;layer<4;layer++){
    const index=id+layer,k=index*20
    const name=scene.models[bounds[index*8+6]].name
    assert.equal(name,'dwelling_drop'+kind+(layer%2?'L':''))
    const sign=layer<2?1:-1
    const x=values[k+3],z=values[k+11],h=values[k+5]
    assert.ok(Math.abs(values[k+7]-o.hi)<.001)
    assert.ok(Math.abs((x-o.x)*o.c-(z-o.z)*o.s)<.001)
    assert.ok(Math.abs((x-o.x)*o.s+(z-o.z)*o.c-(sign===1?.041:-.124))<.001)
    assert.ok(Math.abs(h-height*(sign===1?1/1.94:.237))<.001)
    assert.equal(values[k+15],16)
    assert.ok(values.subarray(k+16,k+20).every(n=>n===0))
  }
}
assert.ok(lines.size>0&&pieces.size>=lines.size*2)
assert.equal(beams,lines.size)
const report={pieces:pieces.size,lines:lines.size,beams,meshes:pieces.size*4,passes:[]}
checked.length=0
for(const fps of [24,30,48,60,90,120]){
  const frames=[],seen=new Set()
  const result=world.run({start:launches.flowers,at:3,duration:6.1,plunge:true,fps,
    input:t=>({stoop:true,vertical:t<1.4?-1:0,plunge:t>=2&&t<3.2}),
    after(s,{camera}){
      if(s.elapsed<5.17)return
      scene.damage(s,camera.position,1/fps)
      const event=s.moments.find(e=>e.drapes)
      if(!event)return
      const parts=[]
      for(const hit of event.drapes){
        if(hit.at>s.elapsed)continue
        const id=hit.id
        seen.add(id)
        assert.ok(pieces.has(id))
        const a=hemAngle(hit,s.elapsed,-1),b=hemAngle(hit,s.elapsed,1)
        for(let i=0;i<4;i++){
          const k=(id+i)*20
          assert.ok(Math.abs(values[k+16]-16-(i<2?a:-.89*b))<.00001)
          assert.ok(Math.abs(values[k+17]-(i<2?b:-.89*a))<.00001)
        }
        parts.push({id,left:a,right:b})
      }
      frames.push({at:s.elapsed,parts,speed:s.speed,eye:camera.position.array(),bird:s.p.array()})
    }})
  const contacts=result.events.filter(e=>e.drapes)
  const row={fps,hits:result.hits,wing:result.wing,contacts,panels:seen.size,frames}
  report.passes.push(row)
  console.log(fps,'Hz,',seen.size,'pieces,',contacts.length,'rack events,',row.hits,'hard,',row.wing,'wing')
  scene.damage({elapsed:0,moments:[]},world.camera.position,0)
  for(const id of seen)for(let k=id*20+16;k<(id+4)*20;k+=20)assert.ok(values.subarray(k,k+4).every(n=>n===0))
}
console.log(report.lines,'racks,',report.pieces,'panels,',report.meshes,'meshes')
const json=JSON.stringify(report,(k,v)=>typeof v==='number'?+v.toFixed(5):v,2)
if(process.argv[2])writeFileSync(process.argv[2],json+'\n',{flag:'wx'})
for(const q of report.passes){
  assert.equal(q.hits,0)
  assert.equal(q.wing,0)
  assert.equal(q.contacts.length,1)
  assert.ok(q.panels>=2)
}
