import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {districtArt,combineDistrict} from '../src/native/district-art.js'
import {STRIDE,role} from '../src/native/materials.js'
import {DETAIL} from '../src/native/scene.js'
import {districts} from '../src/native/patio-districts.js'

function patio(){
 const pack={models:{}},use=new URL('../public/'+districts[0],import.meta.url)
 const raw=gunzipSync(readFileSync(use))
 const {vertices,indices}=districtArt(pack,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),0,0)
 const models=Object.values(pack.models)
 models.forEach((m,i)=>Object.assign(m,{id:i,capacity:0,passMask:0}))
 return {pack,models,vertices,indices}
}
test('All three distances of the garden have local indices, unit normals and two sided daylight',()=>{
 const {models,indices,vertices}=patio()
 assert.equal(models.length,36)
 const normals=new Int8Array(vertices.buffer,vertices.byteOffset,vertices.byteLength)
 for(const m of models){
   assert(m.ne>0&&m.ne%3===0&&m.e+m.ne<=indices.length)
   assert((m.nv+m.v)*STRIDE<=vertices.length)
   for(let i=m.e;i<m.e+m.ne;i++)assert(indices[i]<m.nv)
   for(let v=m.v;v<m.v+m.nv;v++){
     const o=v*STRIDE
     const n=Math.hypot(...normals.subarray(o+12,o+15))
     assert(n>126&&n<128)
     assert(vertices[o+36]<=vertices[o+38]&&vertices[o+37]<=vertices[o+39])
   }
   if(!m.from){
    const a=models.find(q=>q.name===m.street.middle),b=models.find(q=>q.name===m.street.remote)
    assert(m.street.projected&&m.street.first>5&&m.street.second>m.street.first)
    assert.equal(a.from,m.name);assert.equal(b.from,m.name)
    assert(b.ne<a.ne&&a.ne<m.ne&&b.ne<=960)
   }
 }
})
test('Only appended draw records are added at ground level and the culler surrounds each plant or station',()=>{
 const {pack,models}=patio()
 const sentinel=Float32Array.from({length:80},(_,i)=>i-1.4)
 const {added,values,bounds}=combineDistrict(pack,sentinel,sentinel.subarray(0,32))
 assert(added>1980&&added<6500)
 assert.deepEqual(values.slice(0,80),sentinel)
 assert.deepEqual(bounds.slice(0,32),sentinel.slice(0,32))
 assert(values.every(Number.isFinite)&&bounds.every(Number.isFinite))
 const n=[0,0]
 for(let i=4;i<4+added;i++){
   const o=i*20,j=i*8
   const m=models[bounds[j+6]]
   assert.equal(bounds[j+7],DETAIL)
   assert.equal(values[o+15],m.behavior)
   assert(Math.abs(values[o+7]-1.602)<1e-6)
   const plant=m.name.includes('Beds')
   n[Number(plant)]++
   assert.equal(m.behavior,plant?role.plant:role.trade)
   const siblings=models.filter(q=>q===m||q.from===m.name)
   for(const mesh of siblings)for(let k=0;k<8;k++){
     const [x,y,z]=[0,1,2].map(j=>(k>>j&1?mesh.max:mesh.min)[j])
     const corner=[0,4,8].map(u=>x*values[o+u]+y*values[o+u+1]+z*values[o+u+2]+values[o+u+3])
     assert(corner[1]<1.602+(plant?3.21:.86))
     const dist=Math.hypot(...corner.map((s,r)=>s-bounds[j+r]))
     assert(dist<bounds[j+3])
   }
 }
 assert(n.every(c=>c>700))
})
