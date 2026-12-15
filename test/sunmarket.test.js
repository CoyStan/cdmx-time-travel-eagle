import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {sunmarket,coverFlowers} from '../src/native/sunmarket.js'
import {stockField} from '../src/native/stock.js'
import {affectGoods,drawDamage} from '../src/native/breakage.js'
import {source} from '../src/native/scatter.js'
import {V3} from '../src/native/math.js'
import {cover} from '../src/native/clearance.js'
import {resetAirframe} from '../src/native/soaring.js'
import {clearEncounters} from '../src/native/encounters.js'

const art=gunzipSync(readFileSync(new URL('../public/art/sunmarket.bin.gz',import.meta.url)))
const bytes=()=>art.buffer.slice(art.byteOffset,art.byteOffset+art.byteLength)
const sheet=()=>({models:{},stock:{}})
const pack=sheet(),fixture=sunmarket(pack,bytes(),17,19)
const {models}=pack
const form=pack.stock.tianquiztli
test('No shared corner ever follows two rigid frames, including in the mirror and distant tiers',()=>{
  const {vertices:v,indices}=fixture
  const owner=new Int16Array(v.buffer),covered=new Set(),materials=new Set()
  let last=Infinity,at=0
  for(const m of Object.values(models)){
    assert.equal(m.v,17)
    assert.equal(m.e,at+19)
    assert(m.ne<last);last=m.ne
    for(let j=at;j<at+m.ne;j+=3){
      const a=indices[j],b=indices[j+1],c=indices[j+2]
      if(a>=m.nv||b>=m.nv||c>=m.nv)assert.fail('Corner outside packed model')
      const id=owner[20*a+17]
      if(id!==owner[20*b+17]||id!==owner[20*c+17])assert.fail('Mixed fragment')
      if(id){
        const part=form.parts[(id&511)-1]
        if(part?.group!==(id>>9))assert.fail('Wrong rigid unit')
        covered.add(part.id)
      }
      const material=v[a*40+27]
      if(material!==v[b*40+27]||material!==v[c*40+27])assert.fail('Mixed material')
      materials.add(material)
    }
    if(!at)assert.equal(covered.size,form.parts.length)
    at+=m.ne
  }
  assert.equal(at,fixture.indices.length)
  assert.equal(materials.size,17)
  assert.equal(Object.keys(models).length,4)
  assert.equal(form.light.filter(p=>p.bloom).length,49)
})
test('The contact copy uses the quantized GPU positions and the same solids at every scale',()=>{
  const cpu=sheet();sunmarket(cpu,bytes(),0,0,true)
  const hit=cpu.stock.tianquiztli
  assert.deepEqual(hit,form)
  const field=stockField(cpu)
  const angle=-Math.PI/2
  const site=field.add('tianquiztli',43,-202.719,1.618,-306.399,angle,1,1,1,3)
  const coverNear=cover();coverFlowers(coverNear,site.x,site.z,angle,1,1,1)
  const solids=[]
  coverNear.query(solids,site.x,site.y,site.z,6)
  assert.equal(solids.filter(q=>q.kind==='trestle').length,1)
  assert.equal(solids.filter(q=>q.kind==='shade').length,3)
  assert.equal(solids.filter(q=>q.kind==='post').length,4)
  const xyz=new Float32Array(fixture.vertices.buffer)
  const keys=new Set()
  for(let i=0;i<xyz.length;i+=10)keys.add(xyz[i]+','+xyz[i+1]+','+xyz[i+2])
  for(let i=0;i<hit.p.length;i+=3){
    if(!keys.has(hit.p[i]+','+hit.p[i+1]+','+hit.p[i+2]))assert.fail('Sweep diverges from geometry')
  }
  for(const q of hit.parts){
    assert(q.start<q.end&&q.start%3===0&&q.end%3===0)
    for(let i=q.start;i<q.end;i++){
      const k=hit.faces[i]*3
      if(Math.abs(hit.p[k]-q.x)>q.w||Math.abs(hit.p[k+1]-q.y)>q.h||Math.abs(hit.p[k+2]-q.z)>q.d)assert.fail('Invalid loose coordinates')
    }
  }
})
test('The first graze dislodges flowers, then the harder strike shatters only their vessel',()=>{
  const site=stockField(pack).add('tianquiztli',37,-202.719,1.618,-306.399,-Math.PI/2,1,.9,.93,3)
  const s={speed:17,yaw:site.a??-Math.PI/2,glide:0,elapsed:2,p:new V3(),instinct:true}
  resetAirframe(s);clearEncounters(s);s.manual=true
  const group=form.groups.find(g=>g.kind==='clay'&&g.parts.some(p=>p.bloom))
  const hit=(kind,side)=>{
    const part=group.parts.find(p=>p.kind===kind)
    const {px,py,pz}=source(site,part)
    s.vx=15;s.vy=0;s.vz=-8
    affectGoods(s,{site,index:part.group,group,piece:part.id,material:kind,side,
      x:px,y:py,z:pz,nx:-1,ny:0,nz:0,probe:side?7:1,triangle:part.start,
      vx:s.vx,vy:s.vy,vz:s.vz,closing:15},[])
  }
  hit('flower',1)
  assert.equal(s.lastGoods.kind,'pluck');assert.equal(s.shards,0)
  assert(s.scattered>0)
  s.elapsed+=.027
  hit('clay',0)
  assert.equal(s.lastGoods.kind,'shatter');assert.equal(s.shards,group.parts.filter(q=>q.kind==='clay').length)
  assert.equal(s.broken,1)
  const values=new Float32Array((2*form.parts.length+1)*20)
  const output=[]
  for(const time of [2.028,2.057,2.276,2.451,3.54]){
    s.elapsed=time
    drawDamage(s,s.p.set(site.x,site.y+1,site.z)||s.p,1/60,()=>({values,start:1}),(...a)=>output.push(a))
    assert(values.every(Number.isFinite))
  }
  assert.equal(output.length,5)
  assert(output.every(([site,mask,first])=>mask&&first===1))
})
test('Truncation is detected before installing any models',()=>{
  const target=sheet()
  assert.throws(()=>sunmarket(target,bytes().slice(0,-4)),/Invalid transfer/)
  assert.deepEqual(target,sheet())
})
