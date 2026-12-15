// Take openings from the collision authoring source. Every decorative lip
// stays within its bearing or below the stone sill. The same shapes dress
// the inside return and the outward face without adding an invisible wall.
import assert from 'node:assert/strict'
import {lakeHomes} from '../../src/native/lake-homes.js'
import {marketRooms} from '../../src/native/market-rooms.js'
import {districtPack} from './district-pack.mjs'
import {openingKits} from './mortise.mjs'
const {sin,cos,min,abs,PI}=Math
const pack=districtPack()
openingKits(pack)
const decisions=[]
for(const room of [...marketRooms,...lakeHomes]){
 const {x,z,y,depth:D,width:W,height:H,wall:T,face,seed}=room,c=cos(face),s=sin(face)
 for(const end of [-1,1]){
  const q=end>0?room.front:room.back
  const cane=room.id==='reed-house'
  const profile=((seed>>>2)+(end>0?2:0))%5
  const above=H-q.head
  const rise=q.head-q.sill
  const safe=2*min((W*.5-abs(q.u))*.957,q.width*.695)
  const k=min(q.width/2.106,safe/2.803)
  assert(q.width<2.49*k&&rise>1.46)
  for(const outward of [1,-1]){
   const t=outward*end
   const yaw=face+(t<0?PI:0)
   const at=(name,dx,level,sx,sy,sz,dz=0)=>{
    const u=q.u+t*dx,v=end*(D*.5+(outward<0?-T:0))+t*dz
    pack.place(name,x+c*u+s*v,y+level,z-s*u+c*v,yaw,sx,sy,sz)
   }
   at('bearing'+profile,0,q.head,k,min(1.,above/.221),outward>0?1:.784,cane?.044:0)
   at('stool'+((profile+1)%5),0,q.sill,k,.827,outward>0?1:.978,cane?.047:0)
   for(const side of [-1,1]){
    at('upright'+profile,side*(q.width*.5+.112)-.111,q.sill,1,rise/1.864,1)
   }
   decisions.push({room:room.id,end,outward,width:q.width,profile,above,rise})
  }
 }
}
const result=pack.save(process.env.OUTPUT||'public/art/mortise.bin.gz')
for(const [name,mesh] of Object.entries(result.report)){
 const top=name.startsWith('bearing'),base=name.startsWith('stool')
 if(top)assert(mesh.a[1]>=.010,name)
 if(base)assert(mesh.b[1]<-.004,name)
 if(!base&&!top)assert(mesh.a[0]>.02&&mesh.b[0]<.206,name)
}
console.log(JSON.stringify({...result,decisions}))
