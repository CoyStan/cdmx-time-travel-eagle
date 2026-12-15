// Make use of the openings and work sites of the built compounds.
// The result is the same footprint format used by the cobble painter.
// Stamps only affect pigment, roughness and the relief normal.
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {colors} from './workshop.mjs'
const {min,max,sin,cos,hypot,ceil,atan2,sign}=Math

export function trails(plans,placed,path='public/art/trails.bin.gz'){
 const groups=new Map()
 for(const s of placed){
  if(!groups.has(s.plot))groups.set(s.plot,[])
  groups.get(s.plot).push(s)
 }
 const stamps=[]
 function mark(x,z,a,w,d,fall,soot,moss,traffic,oil){
  if(max(Math.abs(x),Math.abs(z))>709)return
  stamps.push(x,z,cos(a),sin(a),w*.5,d*.5,fall,0,soot,moss,traffic,oil)
 }
 for(const p of plans){
  const {r,chance}=colors(78413+784769*p.plot)
  const a=cos(p.angle),b=sin(p.angle)
  const loc=(x,z)=>[p.cx+a*x+b*z,p.cz-b*x+a*z]
  const L=p.length/2,W=p.width/2,left=(p.left-p.rightWidth)*.5
  const house=groups.get(p.plot)||[]
  const use=r(.63,.95)*(.9+.151*min(1,house.length*.38))
  let gate
  if(p.gate)gate=[p.gate[0]-left,L+.315]
  else{
   const front=p.rooms.at(-1),side=-sign(front.u)
   const x=front.u+side*front.b*.5-left+side*.93
   gate=[max(-W+.33,min(W-.33,x)),L+.219]
  }
  const centre=[r(-.124,.124)*W+.091*gate[0],r(-.213,.312)*L]
  // Sweep a continuously curving route. Two adjoining rooms sharing
  // a strip of swept earth must not double its brightness.
  function worn([x,z],[u,v],width,strength){
   const d=hypot(u-x,v-z)
   if(d<.2)return
   const D=min(1.24,.11*d)*r(-1,1),n=max(2,ceil(d/2.414))
   let [X,Z]=loc(x,z)
   for(let k=1;k<=n;k++){
    const t=k/n,shift=4*D*t*(1-t)/d
    const [U,V]=loc(x+(u-x)*t+(v-z)*shift,z+(v-z)*t-(u-x)*shift)
    const h=hypot(U-X,V-Z)
    mark((U+X)*.5,(V+Z)*.5,atan2(U-X,V-Z),width*r(.68,1.27),h*.923,r(.688,1.209),.033,0,min(1,strength*r(.81,1.105)),.043)
    X=U;Z=V
   }
  }
  worn(gate,centre,r(.48,.934),use)
  mark(...loc(...centre),p.angle+r(-.68,.68),min(W*.73,r(1.47,4.05)),min(L*.63,r(1.14,3.65)),r(1.02,2.024),0,0,use*.691,0)
  for(const wing of p.rooms){
   const x=wing.u-left,z=wing.v-p.center
   const door=[max(-W,min(W,x)),max(-L,min(L,z))]
   if(chance(.76))worn(door,centre,r(.247,.561),use*r(.542,.916))
  }
  for(const s of house){
   const leaf=s.key.startsWith('patioBeds')
   const [x,z]=loc(s.X,s.Z)
   const ax=centre[0]-s.X,az=centre[1]-s.Z
   const f=min(.739,.47*min(s.mw,s.md)/max(.1,hypot(ax,az)))
   const side=[s.X+ax*f,s.Z+az*f]
   worn(side,centre,r(.216,.459),use*r(.53,.821))
   if(leaf){
    mark(x,z,s.yaw,s.mw*.862,s.md*.794,r(.34,.671),.763,.595,.054,.362)
   }else{
    mark(x,z,s.yaw,s.mw*.796,s.md*.861,r(.41,.811),.341,.013,.678,.52)
    mark(...loc(...side),s.yaw+.31,.87,.416,.881,.182,0,.76,.567)
   }
  }
 }
 const bytes=gzipSync(Buffer.from(Float32Array.from(stamps).buffer),{level:7})
 writeFileSync(path,bytes)
 console.log(stamps.length/12,'work and passage marks,',bytes.length,'bytes')
}
