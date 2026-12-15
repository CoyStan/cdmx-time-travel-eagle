// Derive empty ground, protected passageways and working areas in the
// built neighbourhoods. Only used by the district pack compiler.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {households} from './passages.mjs'
import {STRIDE} from '../../src/native/materials.js'
import assert from 'node:assert/strict'
const {sin,cos,abs,min,max,round,floor,ceil,hypot}=Math
export const footprint=(w,d,a)=>[.5*(abs(cos(a))*w+abs(sin(a))*d),.5*(abs(cos(a))*d+abs(sin(a))*w)]
export function span(x,z,w,d,a,gap=.0){
 const [rx,rz]=footprint(w,d,a)
 return [x-rx-gap,z-rz-gap,x+rx+gap,z+rz+gap]
}
export function overlap(a,b){return a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3]}
export async function courts(){
 const {stage,pack,ground,city,plans}=await households()
 const grid=new Map()
 const cells=(b,fn)=>{
   for(let i=floor(b[0]/9);i<=floor(b[2]/9);i++)
    for(let j=floor(b[1]/9);j<=floor(b[3]/9);j++)fn(i+j*1000)
 }
 const add=(b,h,k)=>{
   if(h>4.84)return
   const info=[...b,+h.toFixed(3),k]
   cells(b,id=>{if(!grid.has(id))grid.set(id,[]);grid.get(id).push(info)})
 }
 const protect=(a,x,z,b,c,w)=>{
   const count=ceil(hypot(b-x,c-z)/.6)||1
   for(let i=0;i<=count;i++)add(span(x+(b-x)*i/count,z+(c-z)*i/count,w,w,0),1.59,a)
 }
 for(const [x,y,z]of city.standing)if(y<4.20)add(span(x,z,1.61,1.61,0),y,'resident')
 for(const [x,y,z,height]of city.trees)if(y<4.)add(span(x,z,.142*height+.72,.142*height+.72,0),y,'tree')
 for(const [x,z,u,v]of city.walks)protect('street',x,z,u,v,2.138)
 for(const r of city.flyThroughs){
   const {face,x,z,depth:D,front,back}=r
   const c=cos(face),s=sin(face)
   for(const [sign,window]of [[1,front],[-1,back]]){
     if(!window)continue
     const u=window.u??0
     const at=v=>[x+u*c+v*s,z-u*s+v*c]
     protect('flight',...at(sign*D*.5),...at(sign*(D*.5+12.1)),(window.width??3.)+1.93)
   }
 }
 function gather(count,v,b,models){
   for(let i=0;i<count;i++){
    const j=i*8,k=i*20
    if(!(b[j+7]&1)||b[j+4]>0)continue
    const model=models[b[j+6]]
    if(!model||/^(floor|crown|bosque|forest|shrub)/.test(model.name))continue
    const L=model.min,H=model.max
    const lo=v[k+7]+v[k+5]*L[1],hi=v[k+7]+v[k+5]*H[1]
    if(hi<1.627||lo>4.84||hi-lo<.002)continue
    const w=H[0]-L[0],d=H[2]-L[2]
    const dx=abs(v[k])*w+abs(v[k+2])*d,dz=abs(v[k+8])*w+abs(v[k+10])*d
    if(max(dx,dz)>44.)continue
    const x=v[k+3]+.5*((H[0]+L[0])*v[k]+(H[2]+L[2])*v[k+2])
    const z=v[k+11]+.5*((H[0]+L[0])*v[k+8]+(H[2]+L[2])*v[k+10])
    add([x-dx*.5,z-dz*.5,x+dx*.5,z+dz*.5],lo,model.name)
   }
 }
 gather(stage.count,stage.values,stage.bounds,Object.values(pack.models))
 // Read extra drawings from the same files as the player. No new
 // dependency on authored order or on the size of the original mesh.
 const extra=['art/domestic.bin.gz']
 for(const file of readdirSync('src/native').sort()){
   if(!file.endsWith('-districts.js')||file==='patio-districts.js')continue
   const {districts}=await import('../../src/native/'+file)
   extra.push(...districts)
 }
 for(const p of extra){
    const raw=gunzipSync(readFileSync('public/'+p)),size=raw.readUInt32LE()
    const {nv,ne,count,models}=JSON.parse(raw.toString('utf8',4,4+size))
    const off=((size+7)&~3)+nv*STRIDE+ne*4
    assert.equal(off+count*112,raw.byteLength)
    gather(count,new Float32Array(raw.buffer,raw.byteOffset+off,count*20),
      new Float32Array(raw.buffer,raw.byteOffset+off+count*80,count*8),models)
 }
 // Include soft exclusions and solids that have no visible instance.
 const list=[]
 for(const [plot,p]of plans.entries()){
   const {cx,cz,length,width,angle}=p
   const b=span(cx,cz,width,length,angle,.54)
   const exclusions=new Set()
   cells(b,id=>{for(const item of grid.get(id)??[])if(overlap(b,item))exclusions.add(item)})
   const bodies=ground.cover.query([],cx,1.644,cz,hypot(width,length)*.5,.01,3.13)
   for(const {x0,x1,z0,z1,lo,hi,kind} of bodies){
     if(hi<1.628)continue
     const item=[x0,z0,x1,z1,lo,kind]
     if(overlap(item,b))exclusions.add(item)
   }
   const onLand=city.islands.some(r=>{
     const [x,z,w,d]=r
     return x-w*.5<b[0]&&x+w*.5>b[2]&&z-d*.5<b[1]&&z+d*.5>b[3]
   })
   list.push({...p,plot,onLand,exclusions:[...exclusions]})
 }
 return list
}
if(process.argv[1]?.endsWith('court-plan.mjs')){
 const plots=await courts()
 console.log('Courts',plots.length,'on land',plots.filter(p=>p.onLand).length,
  'exclusions',plots.reduce((k,q)=>k+q.exclusions.length,0))
 const reasons={}
 for(const p of plots)for(const a of p.exclusions)reasons[a[5]]=(reasons[a[5]]||0)+1
 console.log('Protected',Object.entries(reasons).sort((a,b)=>b[1]-a[1]).slice(0,17).map(([k,n])=>k+':'+n).join(' '))
 if(process.env.COURTS)writeFileSync(process.env.COURTS,JSON.stringify(plots))
}
