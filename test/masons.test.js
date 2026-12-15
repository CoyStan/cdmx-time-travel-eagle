import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {districtArt,combineDistrict} from '../src/native/district-art.js'
import {STRIDE,role} from '../src/native/materials.js'
import {SOLID} from '../src/native/scene.js'
import {templeCourses,locateBlocks} from '../src/native/masons.js'
import {cutSurfaces} from '../src/native/masons-cut.js'
import {districts} from '../src/native/masons-districts.js'

const load=name=>gunzipSync(readFileSync(new URL('../public/'+name,import.meta.url)))
const decks=templeCourses()
function masons(){
 const pack={models:{}},raw=load(districts[0])
 const {vertices,indices}=districtArt(pack,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),0,0)
 const models=Object.values(pack.models)
 models.forEach((m,i)=>Object.assign(m,{id:i,capacity:0,passMask:0}))
 return {pack,models,vertices,indices}
}
test('Only complete tenons and two through courses per level leave the original precinct',()=>{
 const raw=load('art/sculpt.bin.gz')
 const n=raw.readUInt32LE(),start=(n+7)&~3
 const pack=JSON.parse(raw.toString('utf8',4,n+4))
 const v=new Uint8Array(raw.buffer,raw.byteOffset+start,pack.nv*STRIDE)
 const e=new Uint32Array(raw.buffer,v.byteOffset+v.byteLength,pack.ne)
 const m=pack.models.Stonework
 const original=e.slice()
 const removed=locateBlocks(m,v,e,decks.flatMap(p=>p.stones.concat(p.shelves)))
 assert.equal(removed.length,(430+8)*12)
 const keep=new Set(removed)
 const expected=original.slice(m.e,m.e+m.ne).filter((_,j)=>!keep.has(m.e+j-j%3))
 const end=m.e+m.ne
 const oldHeader=structuredClone(pack)
 // Incomplete, recompiled sculpt must fail without a partial edit.
 const j=removed[46]
 const save=e[j]
 e[j]=m.nv
 assert.throws(()=>cutSurfaces(pack,v,e),/Incompatible/)
 e[j]=save
 assert.deepEqual(e,original)
 assert.deepEqual(pack,oldHeader)
 assert.equal(cutSurfaces(pack,v,e),removed.length)
 assert.equal(m.ne,expected.length)
 assert.deepEqual(e.subarray(0,m.e),original.subarray(0,m.e))
 assert.deepEqual(e.subarray(m.e,m.e+m.ne),expected)
 assert.deepEqual(e.subarray(end),original.subarray(end))
 oldHeader.models.Stonework.ne=m.ne
 assert.deepEqual(pack,oldHeader)
})
test('Stone fragments use outward normals, finite UVs and smaller silhouettes at a distance',()=>{
 const {models,indices,vertices}=masons()
 const signed=new Int8Array(vertices.buffer,vertices.byteOffset,vertices.byteLength)
 const f=new Float32Array(vertices.buffer,vertices.byteOffset,vertices.byteLength/4)
 const v=i=>f.subarray(i*10,i*10+3)
 const diff=(a,b)=>Array.from(a,(x,i)=>x-b[i])
 for(const m of models){
  assert.equal(m.behavior,role.stone)
  for(let i=m.e;i<m.e+m.ne;i+=3){
   const a=m.v+indices[i],b=m.v+indices[i+1],c=m.v+indices[i+2]
   assert(Math.max(a,b,c)<m.v+m.nv)
   const [u,vv,w]=diff(v(b),v(a)),[x,y,z]=diff(v(c),v(a))
   const face=[vv*z-w*y,w*x-u*z,u*y-vv*x]
   assert(Math.hypot(...face)>1e-9)
   const n=signed.subarray(a*STRIDE+12,a*STRIDE+15)
   assert(Math.abs(Math.hypot(...n)-127)<1)
   assert(face.reduce((val,k,j)=>val+n[j]*k,0)>0,m.name+' normal at '+i)
   for(const q of [a,b,c])assert(Number.isFinite(f[q*10+4]+f[q*10+5]))
  }
  if(!m.from){
    const a=models.find(q=>q.name===m.street.middle),b=models.find(q=>q.name===m.street.remote)
    assert(m.street.projected&&m.street.first>7&&m.street.first<m.street.second)
    assert(m.ne>a.ne&&a.ne>b.ne&&b.ne===36)
    for(const key of ['min','max'])for(let j=0;j<3;j++){
      assert(Math.abs(m[key][j]-a[key][j])<.014)
      assert(Math.abs(m[key][j]-b[key][j])<.014)
    }
  }
 }
})
test('All three LODs track the original anchor planes without moving the previous draws',()=>{
 const {pack,models}=masons()
 const before=Float32Array.from({length:60},(_,i)=>.25*i)
 const {added,values,bounds}=combineDistrict(pack,before,before.slice(0,24))
 assert.deepEqual(values.slice(0,60),before)
 assert.deepEqual(bounds.slice(0,24),before.slice(0,24))
 assert.equal(added,1914)
 const anchors=decks.flatMap(p=>p.stones)
 const where=(x,y,z)=>[x,y,z].map(a=>Math.round(a*1000)).join(',')
 const remaining=new Set(anchors.map(s=>where(s.x,s.y+s.h/2,s.z)))
 const rows=[]
 for(const deck of decks)for(const slab of deck.shelves)for(const side of [-1,1]){
  rows.push({x:side*(slab.w-.39)*.5,y:slab.y+slab.h*.5,s:slab.d-.759,c:slab.z,parts:[]})
  rows.push({z:slab.z+side*(slab.d-.39)*.5,y:slab.y+slab.h*.5,s:slab.w,c:0,parts:[]})
 }
 for(let i=3;i<3+added;i++){
   const o=i*20,j=i*8
   assert.equal(bounds[j+7],SOLID)
   assert.equal(values[o+15],role.stone)
   const m=models[bounds[j+6]]
   const x=values[o+3],y=values[o+7],z=values[o+11]
   if(/talud[0-2]_/.test(m.name))assert(remaining.delete(where(x,y,z)))
   else{
     const line=rows.find(b=>Math.abs(y-b.y)<1e-5&&(b.x==null?Math.abs(z-b.z):Math.abs(x-b.x))<1e-5)
     assert(line)
     const r=(m.max[0]-m.min[0])*.5*Math.hypot(values[o],values[o+8])
     const u=(line.x==null?x:z)-line.c
     line.parts.push([u-r,u+r])
   }
   for(const mesh of models.filter(q=>q===m||q.from===m.name))for(let k=0;k<8;k++){
     const [u,v,w]=[0,1,2].map(h=>(k>>h&1?mesh.max:mesh.min)[h])
     const corner=[0,4,8].map(d=>u*values[o+d]+v*values[o+d+1]+w*values[o+d+2]+values[o+d+3])
     assert(Math.hypot(...corner.map((p,r)=>p-bounds[j+r]))<bounds[j+3])
   }
 }
 assert.equal(remaining.size,0)
 for(const line of rows){
   let previous=-line.s/2
   for(const [start,end] of line.parts.sort((a,b)=>a[0]-b[0])){
     assert(start-previous<.009&&start-previous>=0&&end>start,JSON.stringify({start,previous,end,y:line.y,axis:line.x??line.z}))
     previous=end
   }
   assert(Math.abs(previous-line.s/2)<.004)
 }
})
