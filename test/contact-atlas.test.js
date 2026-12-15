import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {gunzipSync} from 'node:zlib'
import {readFileSync,readdirSync} from 'node:fs'
import {contactAtlas,contactArea,uploadContacts} from '../src/native/contact-atlas.js'
import {combineDistrict,districtArt} from '../src/native/district-art.js'
import {groundTransfer} from '../src/native/patio-districts.js'
import {footprints} from '../src/native/footprints.js'

function get(path){
 const buf=gunzipSync(readFileSync(new URL('../public/'+path,import.meta.url)))
 return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)
}
async function world(){
 const pack={models:{}}
 const files=['art/domestic.bin.gz']
 for(const path of readdirSync(new URL('../src/native/',import.meta.url)).sort()){
  if(path.endsWith('-districts.js')){
   const art=await import('../src/native/'+path)
   files.push(...art.districts)
  }
 }
 for(const file of files)districtArt(pack,get(file),0,0)
 const models=Object.values(pack.models)
 models.forEach((m,id)=>Object.assign(m,{id,capacity:0,passMask:0}))
 contactAtlas(pack,get(groundTransfer))
 return pack
}
test('Each receiver uses the matching rotated mesh without changing the geometry stream',async()=>{
 const pack=await world(),models=Object.values(pack.models)
 const {n,count,pixels}=pack.contacts
 assert.equal(count,models.filter(m=>m.groundPlane).length)
 assert.equal(n,128)
 assert(count>=60&&count<=192)
 for(let i=0;i<pixels.length;i+=4)assert(pixels[i]<=pixels[i+1])
 const prior=new Float32Array([.1,.2,.3,.4,.5,.6,.7,0])
 const table=Array.from(prior)
 const ref=Float32Array.from({length:80},(_,i)=>i*.169)
 const {values,bounds}=combineDistrict(pack,ref,ref.slice(0,32),table)
 assert.deepEqual(values.slice(0,80),ref)
 assert.deepEqual(table.slice(0,8),Array.from(prior))
 let used=8
 const credits=new Set()
 for(let j=32;j<bounds.length;j+=8){
  const m=models[bounds[j+6]]
  if(!m.groundPlane||!(bounds[j+7]&1)||bounds[j+4])continue
  const [x,y,z,rx,rz,k]=m.groundPlane
  credits.add(k)
  const [X,Y,Z,w,d,c,s,id]=table.slice(used,used+8)
  assert.equal(k,id)
  assert(Math.abs(c*c+s*s-1)<1e-6)
  const v=values.subarray(j/8*20,j/8*20+20)
  assert(Math.abs(Y-v[7]-v[5]*y)<1e-4)
  for(const sign of [-1,1]){
   assert(Math.abs(X+sign*(c*w+s*d)-((x+sign*rx)*v[0]+(z+sign*rz)*v[2]+v[3]))<.005,m.name)
   assert(Math.abs(Z+sign*(c*d-s*w)-((x+sign*rx)*v[8]+(z+sign*rz)*v[10]+v[11]))<.005,m.name)
  }
  used+=8
 }
 assert.equal(table.length,used)
 assert.equal(credits.size,count)
 assert(used/8>26000)
 const {packed}=footprints(table)
 assert.equal(packed.length,used)
 assert.throws(()=>contactArea([],models.find(m=>m.groundPlane).groundPlane,new Float32Array(20),0))
 assert.throws(()=>contactAtlas(pack,get(groundTransfer)))
})
test('Mip reduction preserves every layer and keeps pixels inside their own plate',async()=>{
 const pack=await world(),layers=pack.contacts.count
 const old=globalThis.GPUTextureUsage
 globalThis.GPUTextureUsage={TEXTURE_BINDING:4,COPY_DST:2}
 try{
  let current=pack.contacts.pixels,submitted=0
  const device={createTexture(q){
   assert.deepEqual(q.size,[128,128,layers]);assert.equal(q.mipLevelCount,6)
   return {createView:v=>v}
  },queue:{writeTexture({mipLevel},pixels,layout,[w,h,n]){
   assert.equal(mipLevel,submitted++)
   assert.equal(n,layers)
   assert.equal(layout.rowsPerImage,w)
   assert.equal(layout.bytesPerRow,w*4)
   assert.equal(w,128>>mipLevel)
   assert.equal(w,h)
   assert.equal(pixels.length,w*w*n*4)
   if(mipLevel)for(let a=0;a<n;a++)for(let x of [0,w-1])for(let y of [0,w-1]){
    const di=4*((a*w+y)*w+x),si=4*((a*2*w+y*2)*2*w+x*2)
    for(let i=si;i<si+4;i++)assert.equal(pixels[di+i-si],Math.round((current[i]+current[i+4]+current[i+8*w]+current[i+8*w+4])/4))
   }
   current=pixels
  }}}
  assert.deepEqual(uploadContacts(device,pack),{dimension:'2d-array'})
  assert.equal(submitted,6);assert.equal(pack.contacts,undefined)
 }finally{globalThis.GPUTextureUsage=old}
})

test('Field marks preserve the physical radius of tree and vessel bases, without the extra capture halo',async()=>{
 const {groundTracks}=await import('../src/native/patio-districts.js')
 const {marks}=await import('../src/native/traces.js')
 const city={houses:[],elevations:[],trees:[],foundations:[],islands:[],walks:[],markets:[],landings:[]}
 const bases=[15,1.6,18,.15,.17,.91,0,0]
 const plate=[15,1.6,18,2.14,1.526,0,1,4]
 const baseline=marks(city,{grounding:{bases}})
 assert.equal(baseline.length,12)
 const both={bases:[...bases,...plate]}
 assert.deepEqual(marks(city,{grounding:both}),baseline)
 const data=new Float32Array(get(groundTracks))
 assert.equal(data.length%12,0)
 assert(data.length/12>20000)
 for(let i=0;i<data.length;i+=12){
  const [x,z,c,s,w,d,r,skip,...mask]=data.subarray(i,i+12)
  assert(Math.max(Math.abs(x),Math.abs(z))<=710)
  assert(Math.abs(Math.hypot(c,s)-1)<.000001)
  assert.equal(skip,0)
  assert(w>0&&d>0&&r>0&&r<4)
  assert(mask.every(t=>t>=0&&t<=1))
 }
 const ink=marks(city,{grounding:both,pack:{tracks:[data]}})
 assert.deepEqual(ink.slice(0,12),baseline)
 assert.deepEqual(ink.slice(12),data)
})
