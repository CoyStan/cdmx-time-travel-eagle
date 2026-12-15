// An occupied patio has a garden in bright light, food drying on a mat
// and a pottery station against an inner wall. Keep the open axis of
// each court legible. All coordinates on the plan are metres.
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import {courts,span,footprint,overlap} from './court-plan.mjs'
import {colors} from './workshop.mjs'
import {districtPack} from './district-pack.mjs'
import {floorKits} from './patio-work.mjs'
import {plantBeds} from './patio-planting.mjs'
import {skylens} from './skylens.mjs'
import {trails} from './patio-paths.mjs'

const {min,max,floor,cos,sin,abs,sqrt,PI}=Math
const pack=districtPack()
const plans=process.env.COURTS?JSON.parse(readFileSync(process.env.COURTS)):await courts()
plantBeds(pack)
floorKits(pack)
const placed=[]
const base=1.602
const crops=[0xffedc9,0xfaedd3,0xf6fee6,0xeaf1e1,0xfff7d8,0xd6efd8,0xf5f8b0,0xfff2de,0xffe3b4]
const colorsClay=[0xebdfd5,0xfffdfa,0xc8b9ab,0xf8dfb4,0xf5ddc9,0xe0dee3,0xbbad94,0xe3dcdb]
function yard(p){
 assert(p.onLand)
 const {width,length,cx,cz,angle,plot,gate,left,rightWidth}=p
 const {r,pick,chance}=colors(177731+212831*plot)
 const u=width/2,v=length/2,a=cos(angle),b=sin(angle)
 const loc=(x,z)=>[cx+x*a+z*b,cz-x*b+z*a]
 const keep=[...p.exclusions]
 const block=(x,z,w,d)=>keep.push([...span(...loc(x,z),w,d,angle,.143),base,'passage'])
 // Include the heads of open gates as well as the mismatched open
 // ends of front rooms. Reserve the open space before a room door.
 if(gate){
   const dx=gate[0]-(left-rightWidth)*.5
   block(dx,v*.75,gate[1]+.14,v*.5+.8)
 }else{
   const front=p.rooms.at(-1)
   assert(front.v>v+.5*(p.rear-p.frontDepth))
   const side=-Math.sign(front.u)
   const x=front.u+side*front.b*.5-(left-rightWidth)*.5
   block(x+side*1.33,v-.94,2.93,3.)
 }
 block(0,0,min(3.6,.34*width),min(3.6,.36*length))
 for(const wing of p.rooms){
   const dx=wing.u-(left-rightWidth)*.5,dz=wing.v-p.center
   // Pocket around the central threshold of the room.
   const x=min(u,max(-u,dx)),z=min(v,max(-v,dz))
   block(x,z,2.25,2.25)
 }
 const busy=chance(.52)
 const wet=chance(.43+.13*p.straw)
 const kinds=new Set()
 const gardener=pick([0,1,2,3])
 const atelier=pick(p.elite?[1,3,2,3,4,4]:[0,0,1,4,4,5,5,2])
 const sun=pick([0,1,2,3])
 const work=pick([sun^1,sun^2,sun^3])
 function add(leaf,variant,prefer){
   const spanTypes=leaf?[0,1,2,3]:variant>=4?[4,5,6,7]:[0,1,2,3]
   if(kinds.has(variant+(leaf?17:0))){
     const options=spanTypes.filter(v=>!kinds.has(v+(leaf?17:0)))
     if(options.length)variant=options[(plot+variant)%options.length]
   }
   const key=(leaf?'patioBeds':'patioWork')+variant
   const {center,extents}=pack.types.get(key)
   const tint=pick(leaf?crops:colorsClay)
   const grow=leaf?r(.747,1.164):r(.881,1.102)
   const shape=leaf?r(.795,1.15):r(.934,1.091)
   const scale=leaf?r(.84,1.15):r(.811,1.06)
   for(let i=0;i<52;i++){
    const side=i<6?prefer:pick([0,1,2,3])
    // Use smaller patches in the narrower courts.
    const w=scale*(i<29?1:i<42?.861:.706)
    const d=w*shape,h=grow*(leaf?.24+.76*w:w)
    const yaw=[0,PI/2,PI,-PI/2][side]+r(-1,1)*(leaf?.129:busy?.106:.292)
    const mw=2*extents[0]*w,md=2*extents[2]*d
    const [rx,rz]=footprint(mw,md,yaw)
    const U=u-rx-.283,V=v-rz-.282
    if(U<0||V<0)continue
    const sx=side===1?-1:side===3?1:0,sz=side===0?-1:side===2?1:0
    const t=r(0,i<18?.703:.917)
    const lean=leaf?1.6:3.1
    const X=sx?sx*(U-min(U,1.861)*t**lean):r(-U,U)
    const Z=sz?sz*(V-min(V,1.861)*t**lean):r(-V,V)
    const [mx,mz]=loc(X,Z)
    const q=angle+yaw
    const box=span(mx,mz,mw,md,q,leaf?.162:.092)
    const top=base+(center[1]+extents[1])*h
    if(keep.some(body=>body[4]<top+.09&&overlap(body,box)))continue
    const x=mx-cos(q)*w*center[0]-sin(q)*d*center[2]
    const z=mz+sin(q)*w*center[0]-cos(q)*d*center[2]
    pack.place(key,x,base,z,q,w,h,d,tint)
    keep.push([...box,base,key])
    kinds.add(variant+(leaf?17:0))
    placed.push({key,plot,x,z,X,Z,base,top,box,yaw:q,w,h,d,mw,md})
    return true
   }
   return false
 }
 const n=width*length
 const beds=wet?1+floor((n/104)*r(.44,1.3)):+chance(.64)
 const stations=busy?1+floor((n/89)*r(.65,1.4)):+chance(.88)
 for(let i=0;i<min(beds,4);i++){
   if(!add(true,i===0||chance(.38)?gardener:pick([0,1,2,3]),sun))break
 }
 for(let i=0;i<min(stations,6);i++){
   if(!add(false,i===0||chance(.31)?atelier:pick([0,1,2,3,4,5]),work))break
 }
}
for(const p of plans)yard(p)
if(!process.env.OUTPUT||process.env.TRAILS)trails(plans,placed,process.env.TRAILS)
const occupied=new Set(placed.map(s=>s.plot))
console.log('Courts',plans.length,'occupied',occupied.size,'patches',placed.length)
for(const kind of ['patioBeds','patioWork']){
 const sites=placed.filter(v=>v.key.startsWith(kind))
 console.log(kind,sites.length,'area',sites.reduce((sum,s)=>sum+s.mw*s.md,0).toFixed(1),'sq m',
             'tallest',(max(...sites.map(s=>s.top))-base).toFixed(2))
}
if(process.env.PLACED)writeFileSync(process.env.PLACED,JSON.stringify(placed))
const {report,...size}=pack.save(process.env.OUTPUT||'public/art/patio.bin.gz',ctx=>skylens(ctx,()=>true,80))
console.log(size)
for(const [key,row]of Object.entries(report))console.log(key,row.count,'tris',...row.tris)
