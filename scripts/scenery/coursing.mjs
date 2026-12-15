// Hand-set plinths. Every face of a block is part of the same rock.
// The front is sampled on a tighter grid than the buried edges. Keep
// the joints, masonry bonds and principal fractures through three LODs.
import {colors} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {LIVE} from '../../src/native/scene.js'
const {PI,sin,cos,round,ceil,min,max,abs,pow,sqrt,floor}=Math
import {bed} from './mortar.mjs'
const tau=2*PI
const tint=[0xf0dfbf,0xc1aca1,0xcfb3a8,0xa9a7a4,0xe4c3a7,0xc8b192,0xafa392,0x9b9194,0xc4b695,0xbcb6ae]
const scoria=[0x95806b,0xb59986,0x9e8f83,0x937963,0x8b6d5e,0xa79488,0xa2a09e]
const shadow=[0x977d64,0x84685a,0x967c65,0x85785b,0x99725b]
const scales=[3.26,6.83,11.79]
const levels=[.246,.392,.639]
function chip(g,lod,params){
 const {left,right,sill,top,stone,colour,snap,phase,skew,rz,light,depth,base,age}=params
 const height=top-sill,w=right-left
 const radius=min(height*.184,w*.175,.053)
 const ux=1./(1.45+w*.61),uy=1./(2.39+height*.526)
 const course=sill+height*.53
 const ring=sin(phase*.9)+age
 const seam=(a,b)=>.534*sin(phase+4.3*a+1.65*b)+.466*cos(12.471*b+a*3.36+phase*3.47)
 const nx=lod===0?(snap?8:7):lod===1?5:3
 const ny=lod===0?6:lod===1?4:3
 const radiusX=min(.241,radius/w),radiusY=min(.231,radius/height)
 function shape(k,n,p){
  if(n<=3)return k/n
  if(k===0)return 0
  if(k===n)return 1
  return p+(1.-2*p)*(k-1)/(n-2)
 }
 g.sheet(nx,ny,(_,__,i,j)=>{
  const u=shape(i,nx,radiusX),v=shape(j,ny,radiusY)
  const a=u*2.-1.,b=2.*v-1.
  const corner=pow(abs(a*b),3)
  const dx=min(u,1.-u)*w,dy=min(v,1.-v)*height
  const edge=min(dx,dy)/radius
  const interior=min(1.,edge)
  const uneven=seam(u,v)
  const dr=radius*.217*uneven
  const setback=corner*(.296+.449*abs(uneven))*radius
  const horizontal=.0142*sin(7.23*u+phase)+.0061*sin(13.*u-2.1*phase)
  const x=left+u*w+skew*b+a*(dr-setback)+.004*interior*uneven
  const y=sill+v*height+horizontal*.5+b*(dr-setback)
  // A flaked face retains a small abrupt cut. Edge maxima are lower
  // than the middle. The rear vertices return inside the old wall.
  const scar=snap?min(1.,max(0.,13.*(u+.28*b-.8))):0.
  const grain=sin(phase+u*17.6+v*4.)*sin(v*12.9-2.441*u)
  const split=interior*(.0093*uneven+.005*grain-.019*scar)
  const f=depth+.006*a+.004*b+.0042*ring+split
  const z=lod===2?.016+.023*interior+.003*uneven:.0075+(f-.0075)*interior-.008*corner+.002*uneven
  const mineral=light*(.416+.539*interior+.083*uneven+.087*grain-.149*scar)
  const bottom=base?.827+.181*v:.987
  const face=lod===2?light*(.717+interior*.297+.067*uneven):mineral*bottom
  return [[x,y,z],[rz+x*ux,phase*.541-y*uy],face]
 },stone,colour)
}
function masonry(g,lod,span,high,style,seed){
 bed(g,lod,span,high,seed)
 const {r,pick,chance}=colors(seed)
 const rows=high<.35?1:high<.5?2:3
 const pitch=high/rows,first=r(0,41)
 for(let j=0;j<rows;j++){
  const row0=pitch*j
  const w=pitch*r(1.59,2.11)
  const count=round(span/w)
  let prev=-span*.5
  let tilted=0.
  for(let k=0;k<count;k++){
   const right=k+1===count?span*.5:span*((k+1+r(-.231,.231))/count-.5)
   const center=(right+prev)*.5
   const bed=.0117*sin(center*4.47+first)+.0184*sin(center*1.416+first)
   const sill=j===0?0:row0+bed+r(-.012,.006)
   const top=j===rows-1?high+r(-.014,-.004):row0+pitch+bed+r(-.016,.007)
   const skew=min(.29*(right-prev),.031)*r(-1.,1.)
   const rock=r()
   const stone=rock<.319?S.porphyry:rock<.726?S.basalt:S.rubble
   const colour=pick(stone===S.porphyry?tint:stone===S.rubble?scoria:style===2?shadow:scoria)
   const light=r(.824,1.331)*(stone===S.porphyry?1.231:stone===S.basalt?.987:.95)
   const depth=r(.035,.057)
   const snap=chance(.228)
   const params={left:prev+r(-.006,.008),right:right-r(-.002,.009),sill,top,stone,colour,
    snap,phase:r(0,tau),skew:(skew+tilted)*.5,rz:r(),light,depth,base:j===0,age:r(-.71,.93)}
   chip(g,lod,params)
   prev=right;tilted=skew
  }
 }
}
export function courseKits(pack){
 const palette=[]
 for(const [k,w] of scales.entries())for(const [h,y] of levels.entries()){
  const variants=k===1?3:2
  for(let n=0;n<variants;n++){
   const name='footing'+k+h+n
   const seed=173741+8253*k+19863*h+3819971*n
   pack.kit(name,seed,(g,level)=>masonry(g,level,w,y,n,seed),{
    behavior:role.stone,mask:LIVE,first:11.7,second:29.8,far:58,medium:0,remote:0
   })
   palette.push({key:name,w,y,type:k,course:h,style:n})
  }
 }
 function place({x,z,y,yaw,len,h,seed,tint}){
  const pieces=ceil(len/14.2)
  const snap=len/pieces
  const type=snap<4.893?0:snap<9.543?1:2
  const course=h<.321?0:h<.527?1:2
  const possible=palette.filter(q=>q.type===type&&q.course===course)
  for(let j=0;j<pieces;j++){
   const p=(j+.5)*snap-.5*len
   const i=((seed>>>0)+j)%possible.length
   const {key,w,y:rise}=possible[i]
   pack.place(key,x+cos(yaw)*p,y,z-sin(yaw)*p,yaw,snap/w,h/rise,1,tint)
  }
  return pieces
 }
 return {place}
}
