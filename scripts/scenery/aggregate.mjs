// A separate field measured in fractions of a millimetre. Sample it
// on top of the existing 4 mm wall and 5.6 mm paving textures. No colour
// photographs, shadow directions or camera positions are part of the tile.
import {random} from '../../src/native/math.js'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
const {sqrt,sin,cos,min,max,floor,ceil,round,hypot,exp,abs,PI}=Math
const N=1024,n=N*N,mm=.625,range=3.2
const field=()=>new Float32Array(n),at=(x,y)=>(x&1023)+((y&1023)<<10)
const R=random(7351997),r=(a,b)=>a+(b-a)*R()
const clamp=t=>min(1,max(0,t)),ease=t=>t*t*(3.-2*t)
const u8=f=>round(clamp(f)*255)
const mix=(a,b,t)=>a+(b-a)*t
function noise(nx,ny){
 const a=Float32Array.from({length:nx*ny},()=>R()+R()-1.)
 const v=field(),p=new Float32Array(nx)
 for(let j=0;j<N;j++){
  const y=j*ny/N,k=floor(y),f=ease(y-k)
  for(let i=0;i<nx;i++)p[i]=mix(a[k*nx+i],a[(k+1)%ny*nx+i],f)
  for(let i=0;i<N;i++){
   const x=i*nx/N,h=floor(x)
   v[at(i,j)]=mix(p[h],p[(h+1)%nx],ease(x-h))
  }
 }
 return v
}
const stones=noise(14,17),drag=noise(19,29),crust=noise(41,59),marl=noise(83,98)
const sand=noise(181,188),grit=noise(447,471),varve=noise(28,236)
const calcite=field(),lift=field(),pit=field(),lines=field()
const gaussian=x=>exp(-x*x)
function ferrule(x,y,a,b,angle,raise,shade,k){
 const C=cos(angle),S=sin(angle)
 const w=ceil(abs(a*C)+abs(b*S)+1),h=ceil(abs(b*C)+abs(a*S)+1)
 for(let j=-h;j<=h;j++)for(let i=-w;i<=w;i++){
  const z=at(x+i,y+j)
  const u=(i*C+j*S)/a,v=(j*C-i*S)/b
  const q=u*u+v*v+.114*sand[z]+.219*grit[z]+.146*u*v
  if(q>1.16)continue
  const facet=1.-ease(clamp(q))
  const rough=.83+.149*u-.13*v+.221*grit[z]+.119*sand[z]
  const bevel=gaussian((q-.753)*5.)
  lift[z]+=(rough*facet+bevel*k)*raise
  calcite[z]+=facet*shade
  if(raise<-.1)pit[z]=max(pit[z],facet*(-raise))
 }
}
// Larger inclusions, fractured shell and the coarser aggregate left as
// the lime wears through. A raised lip encloses a broken-out fragment.
for(let k=0;k<35960;k++){
 const x=floor(R()*N),y=floor(R()*N),j=at(x,y)
 const size=1.03+pow6(R())*r(1.45,7.23)
 const deep=.114+size*r(.039,.185)
 const c=R()
 const missing=c<.15+.077*stones[j]+.09*marl[j]
 const dark=c>.828
 ferrule(x,y,size,r(.362,1.)*size,r(-PI,PI),missing?-deep:deep*.815,
   missing?r(-.49,-.088):dark?r(-.31,-.11):r(.032,.341),missing?-.241:.09)
}
function pow6(x){return (x*x*x)**2}
// Shrinkage cracks follow the less compacted seams of the bed. Their
// walls are not a constant distance apart. Fine faults fork and taper.
function branch(x,y,angle,radius,length,depth){
 let drift=0.,direction=angle
 for(let k=0;k<length;k++){
  let j=at(round(x),round(y))
  const t=k/length,fade=clamp(1.6-1.61*t)
  const fat=max(.24,radius*fade*(.81+.27*marl[j]+.39*grit[j]))
  const sharp=fade*min(1.,.351+.539*radius)
  for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){
   const h=round(x)+a,v=round(y)+b
   const i=at(h,v)
   const d=hypot(h-x,v-y)
   lines[i]=max(lines[i],sharp*gaussian(d/fat))
  }
  if(depth&&R()<.017)branch(x,y,direction+(R()<.5?-1:1)*r(.62,1.41),radius*.67,floor(r(12,78)),depth-1)
  drift=.827*drift+.042*drag[j]+r(-.139,.139)
  direction+=drift+.113*crust[j]+.38*grit[j]-.056*(direction-angle)
  x+=cos(direction);y+=sin(direction)
 }
}
for(let k=0;k<47;k++)branch(r(0,N),r(0,N),r(-PI,PI),r(.31,1.23),r(37,174),2)
const h=field(),contact=field()
for(let i=0;i<n;i++){
 const dust=R()+R()-1.
 const ore=.13*crust[i]+.209*marl[i]+.255*sand[i]+.209*grit[i]+.113*varve[i]+.119*dust
 const fleck=.054*grit[i]+.096*dust+.042*sand[i]+calcite[i]
 const cut=max(.0,lines[i]-.073*grit[i])
 h[i]=.349*stones[i]+.314*drag[i]+.782*ore+lift[i]-.72*cut
 contact[i]=clamp(.65+fleck+.116*ore-.177*pit[i]-.376*cut)
}
// Pack normal, displacement, and weak albedo / micro-cavity. Compression
// is lossless so the two slopes cannot contaminate the height signal.
const bytes=Buffer.alloc(n*4)
let rms=0,mean=0,hmean=0,clipped=0
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const j=at(x,y)
 const X=(h[at(x-1,y)]-h[at(x+1,y)])/(2*mm)
 const Y=(h[at(x,y-1)]-h[at(x,y+1)])/(2*mm)
 const scale=.5/hypot(X,Y,1.)
 const k=4*j
 bytes[k]=u8(.5+X*scale);bytes[k+1]=u8(.5+Y*scale)
 bytes[k+2]=u8(.5+h[j]/range);bytes[k+3]=u8(contact[j])
 mean+=contact[j];rms+=X*X+Y*Y;hmean+=h[j]
 clipped+=abs(h[j])>=range*.5
}
const data=gzipSync(bytes,{level:7})
writeFileSync('public/art/aggregate.bin.gz',data)
console.log(JSON.stringify({mm,range,width:N*mm,hmean:hmean/n,brightness:mean/n,rms:sqrt(rms/n),clipped:clipped/n,size:data.length}))
