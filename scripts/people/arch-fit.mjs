// Fit the mesh under each eyebrow to its own sculpt. Measurements in mm.
// Compute this once offline on both editions. Hair roots follow the arch.
import {readFileSync, writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {STRIDE} from '../../src/native/materials.js'
const raw=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const size=raw.readUInt32LE(0),start=(size+7)&~3
const pack=JSON.parse(raw.subarray(4,4+size))
assert.equal(STRIDE,40)
assert.equal(pack.performers.length,13)
const v=new Uint8Array(raw.buffer,raw.byteOffset+start,pack.nv*STRIDE)
const f=new Float32Array(v.buffer,v.byteOffset,v.length/4)
const e=new Uint32Array(v.buffer,v.byteOffset+v.length,pack.ne)
const result=[]
const {min,max,abs,floor}=Math
const stats=a=>{
  a.sort((a,b)=>a-b)
  return [0,.1,.5,.9,1].map(q=>a[floor(q*(a.length-1))]?.toFixed(2)).join('/')
}
for(let a=0;a<13;a++){
 const group=pack.models['actor'+a+'0'],offset=group.v
 const [ox,oy,oz]=pack.performers[a][4]
 const id=j=>v[40*(j+offset)+27]
 const pos=j=>[1000*(f[(j+offset)*10]-ox),1000*(f[(j+offset)*10+1]-oy),1000*(f[(j+offset)*10+2]-oz)]
 const uv=j=>[f[10*(j+offset)+4],f[10*(j+offset)+5]]
 const cells=new Map()
 for(let k=group.e;k<group.e+group.ne;k+=3){
  if(id(e[k])<17||id(e[k])>20)continue
  const A=pos(e[k])
  if(A[2]<5||A[1]<-15||A[1]>110)continue
  const B=pos(e[k+1]),C=pos(e[k+2])
  const range=(i,fn)=>floor(fn(A[i],B[i],C[i])*.25)
  for(let x=range(0,min);x<=range(0,max);x++)for(let y=range(1,min);y<=range(1,max);y++){
   const key=x+y*128
   if(!cells.has(key))cells.set(key,[])
   cells.get(key).push([A,B,C])
  }
 }
 const gap=([x,y,z])=>{
  let high=-1e10
  for(const [A,B,C] of cells.get(floor(x*.25)+128*floor(y*.25))??[]){
   const s=B[0]-A[0],t=C[0]-A[0],u=B[1]-A[1],w=C[1]-A[1]
   const d=s*w-t*u
   if(abs(d)<.00001)continue
   const r=x-A[0],q=y-A[1]
   const b=(r*w-t*q)/d,c=(s*q-r*u)/d
   if(b>=-1e-6&&c>=-1e-6&&b+c<=1.000001)high=max(high,A[2]*(1-b-c)+B[2]*b+C[2]*c)
  }
  return z-high
 }
 const arch=[],strand=[]
 for(let j=0;j<group.nv;j++){
   if(id(j)===22){
    const [u,w]=uv(j)
    if(u>.5&&w<.5)arch.push(j)
   }else if(id(j)===52&&abs(uv(j)[0]+1.1)<1e-5&&uv(j)[1]===1){
    strand.push(j)
   }
 }
 assert.equal(arch.length,126)
 const check=(arr,stride)=>assert.ok(arr.every((j,i)=>j===arr[0]+i*stride))
 check(arch,1)
 check(strand,5)
 // Both lids per eye. The 174 eyelashes stay where they are.
 const brows=strand.slice(2*(61+26))
 assert.ok(brows.length>=190&&brows.length<=380)
 const data=[]
 const sample=(j,level,adjust)=>{
   const d=gap(pos(j))
   assert.ok(d>-6&&d<8,[a,j,d].join(' '))
   const dz=max(-3.59,min(.48,(level-d)*adjust))
   const r=Math.round(dz*40)+160
   data.push(r)
   return d+(r-160)/40
 }
 const before=arch.map(j=>gap(pos(j)))
 const bed=arch.map(j=>sample(j,.335,.89))
 const hairs=brows.map(j=>{
   // Root at skin, a slight arch over its course and the tip higher.
   // Use a common adjustment across each ribbon's width.
   const root=sample(j,.159,.94)
   sample(j+2,.706,.73)
   sample(j+4,1.065,.61)
   return root
 })
 result.push([group.nv,arch[0],brows[0],Buffer.from(data).toString('base64')])
 console.log(a,brows.length,stats(before),'to',stats(bed),'hairs',stats(hairs))
}
const text=JSON.stringify(result,null,1)+'\n'
const filename='src/native/arches.json'
if(process.argv.includes('--check'))assert.equal(text,readFileSync(filename,'utf8'))
else writeFileSync(filename,text)
