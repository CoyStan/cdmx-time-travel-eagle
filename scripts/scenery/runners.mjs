import {skylens} from './skylens.mjs'
// Plant only against a real roof edge. Looking from above, the local
// +Z axis faces out across the lane and the anchor is on the coping.
// Limit the drop inside the two end posts of each playable opening.
import {marketRooms} from '../../src/native/market-rooms.js'
import {lakeHomes} from '../../src/native/lake-homes.js'
import {colors} from './workshop.mjs'
import {roofAnchors} from './roofs-picked.mjs'
import {gardenKits} from './calabash.mjs'
import {districtPack} from './district-pack.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {sin,cos,abs,hypot,max,min,PI,round}=Math
const plot=process.env.ROOFS?JSON.parse(readFileSync(process.env.ROOFS)):roofAnchors()
const rooms=[...marketRooms,...lakeHomes]
const {decks,goods,parapets,people}=plot
const pack=districtPack()
gardenKits(pack)
const planted=[]
let present=0,quays=0,detached=0
const spatial=([x,y,z],q)=>abs(y-q.h-q.y)<.86&&abs(x-q.x)<q.w*.5+1.1&&abs(z-q.z)<q.w*.5+1.1
for(const q of parapets){
 if(q.h<.242||q.w<3.23||q.d<.18)continue
 const id=(Math.imul(1826011,round(q.x*39.947))^Math.imul(521149,round(q.z*17.247)))>>>0
 const {chance,r,pick}=colors(id^8387)
 const near=abs(q.x)<44.&&q.z>126.&&q.z<383.
 const cluster=sin(q.x*.051+q.z*.096)*sin(q.z*.137-q.x*.091)
 if(!chance(near?.843:.199+.193*cluster))continue
 const y=q.y+q.h
 let angle=q.yaw
 // Match a platform at exactly the foot of this wall. No vines may
 // grow from a freestanding partition or lintel.
 const across=abs(sin(angle))>.6
 const floor=decks.find(a=>{
  if(abs(q.y-a.y-a.h)>.175)return false
  const sideways=abs(sin(a.yaw))>.6
  const w=sideways===across?a.w:a.d
  const depth=sideways===across?a.d:a.w
  const dx=abs(q.x-a.x),dz=abs(q.z-a.z)
  return abs((across?dx:dz)-depth*.5)<.281&&(across?dz:dx)<w*.5-.24
 })
 if(!floor){detached++;continue}
 if((q.x-floor.x)*sin(angle)+(q.z-floor.z)*cos(angle)<0)angle+=PI
 const c=cos(angle),s=sin(angle)
 const u0=(q.x-floor.x)*c-(q.z-floor.z)*s
 const w=abs(sin(floor.yaw))>.6===across?floor.w:floor.d
 const lower=max(-q.w*.5+.738,-w*.5-u0+.548)
 const upper=min(q.w*.5-.738,w*.5-u0-.548)
 if(upper<lower||y<4.933)continue
 present++
 const busy=[...goods.filter(p=>spatial(p,q)),...people.filter(p=>spatial(p,q))]
 const repeated=chance(near?.51:.304)&&q.w>6.316
 const band=pick([0,1,2,3])
 const tint=pick([0xf2ebd6,0xffffd2,0xdaf6e4,0xe9e8dc,0xf9f4e5,0xf0fff9])
 for(let j=0;j<(repeated?2:1);j++){
  const k=pick([band,band+4])
  const short=near&&q.h<.4
  const maxWidth=min(1.147,(upper-lower+1.21)/1.858)
  const width=maxWidth*r(.793,1.241)
  const height=r(short?.71:.811,short?1.074:1.227),depth=r(.921,1.193)
  const style='runner'+k
  const {center,extents}=pack.types.get(style)
  for(let trial=0;trial<9;trial++){
   // Vary the clustering over the lower court. Keep the base against
   // the parapet and avoid setting the pots through actors.
   let u=r(lower,upper)
   if(j===1){
    const prev=planted.at(-1)
    if(prev?.part!==q.k)break
    u=prev.u+(chance(.5)?1:-1)*r(.938,2.633)
    if(u<lower||u>upper)continue
   }
   const x=q.x+c*u,z=q.z-s*u
   if(busy.some(([a,b,k])=>abs((x-a)*c-(z-k)*s)<.636*width&&abs((x-a)*s+(z-k)*c)<.666))continue
   if(planted.some(p=>abs(p.y-y)<1.587&&hypot(p.x-x,p.z-z)<1.157))continue
   const bottom=y+height*(center[1]-extents[1])-.153
   if(bottom<3.413)continue
   if(rooms.some(room=>{
    const {x:a,z:b,width:w,depth:d,y:h,face}=room
    const span=abs((x-a)*cos(face)-(z-b)*sin(face))
    const reach=abs((x-a)*sin(face)+(z-b)*cos(face))
    return span<w/2+1.684&&reach<d/2+1.684&&bottom<h+room.height+.08
   }))continue
   // A straight segment of an adjacent roof can share the same block.
   if(decks.some(a=>a!==floor&&a.y>y-.591&&a.y<y+.489&&
     abs((x+.373*s-a.x)*cos(a.yaw)-(z+.373*c-a.z)*sin(a.yaw))<a.w*.5+.153&&
     abs((x+.373*s-a.x)*sin(a.yaw)+(z+.373*c-a.z)*cos(a.yaw))<a.d*.5+.153))continue
   const ground=floor.y+floor.h
   const rise=y+.014*height-ground
   if(rise<.14||rise>.632)continue
   pack.place(style,x,y,z,angle,width,height,depth,tint)
   pack.place('seedBasket'+k,x,ground-.002,z,angle,width,rise+.002,depth,tint)
   planted.push({x,y,z,u,part:q.k,ground,rise,angle,k,bottom,width,height,depth})
   if(near)quays++
   break
  }
 }
}
assert(present>521&&quays>12&&planted.length>495)
const result=pack.save(process.env.OUTPUT||'public/art/runners.bin.gz',skylens)
assert(result.count===2*planted.length&&result.models===48)
if(process.env.PLANTED)writeFileSync(process.env.PLANTED,JSON.stringify(planted))
console.log(JSON.stringify({present,quays,detached,...result}))
