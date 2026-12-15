// A continuous stand for filtered lighting past individual tree LODs.
// z increases down the image. Heights in metres. Crowns have tiers of
// branches and compete for gaps. No sky colour or time of day is baked.
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {random} from '../../src/native/math.js'
const {abs,ceil,cos,sin,atan2,PI,min,max,floor,sqrt,round}=Math
const n=1024,pitch=.25,rnd=random(75473311),tau=2*PI
const interp=(a,b,t)=>a+(b-a)*t,sat=x=>min(1,max(0,x))
function sample(a,i,j){
 return a[(j&1023)*n+(i&1023)]
}
const map=()=>new Float32Array(n*n)
function noise(step){
 const a=map(),e=n/step-1
 for(let j=0;j<=e;j++)for(let i=0;i<=e;i++)a[j*n+i]=rnd()*2-1
 return (i,j)=>{
  const x=i/step,z=j/step,u=x%1,v=z%1
  const x0=floor(x)&e,x1=(x0+1)&e,b0=(floor(z)&e)*n,b1=((floor(z)+1)&e)*n
  return interp(interp(a[b0+x0],a[b0+x1],u),interp(a[b1+x0],a[b1+x1],u),v)
 }
}
const drought=noise(128),gaps=noise(32),sprigs=noise(4),leaves=noise(2)
const tip=map(),tone=map()
let accepted=0
// Large trees and a second generation of saplings. Random fall and bends
// give a varied horizontal profile even across the contour of a clearing.
for(let k=0;k<4821;k++){
 const x0=n*rnd(),z0=n*rnd(),seed=drought(x0,z0)*.47+gaps(x0,z0)*.33
 if(rnd()>.75+seed)continue
 const k0=rnd(),span=(1+.266*seed)*(k<2686 ? 1.9+2.88*k0 : .65+1.45*k0)
 const conifer=rnd()<.65
 const h=(1.6+span*(conifer?3.02:1.83))*(.79+.414*rnd())
 const count=4+floor(6*rnd()),wobble=.8+1.18*rnd(),az=tau*rnd(),rough=.5+1.41*rnd()
 const ex=1.06+.193*rnd(),ey=.81+.13*rnd()
 const t=sat((conifer ? .36 : .61)+.26*rnd()-.135+seed*.119)
 const reach=ceil(span*1.72/pitch)
 accepted++
 for(let j=-reach;j<=reach;j++)for(let i=-reach;i<=reach;i++){
  const x=floor(x0)+i,z=floor(z0)+j
  const dx=(x-x0)*pitch/span*ex,dz=(z-z0)*pitch/span*ey
  const r=sqrt(dx*dx+dz*dz)
  if(r>1.34)continue
  const angle=atan2(dz,dx)+az
  const branch=sin(angle*count+r*wobble*2.42)
  const needles=sample(tip,x,z)
  const g=sprigs(x&1023,z&1023)*.126+leaves(x&1023,z&1023)*.081+(rnd()-.5)*.073
  const edge=r*(1+g+branch*.125+.082*cos(3*angle))
  if(edge>=1)continue
  const tiers=abs(cos(edge*14.8+rough*branch*.626))
  const shape=conifer?1-.693*edge-.088*tiers:.356+.644*sqrt(max(0,1-edge*edge))
  const top=h*(shape-.046*rough*branch+.227*g)
  if(top<=needles)continue
  const a=(z&1023)*n+(x&1023)
  tip[a]=top
  tone[a]=t*(.833+.097*branch+.151*tiers+g*.47)
 }
}
// Integrate sky loss over the nearest fourteen metres of neighbouring
// foliage, with a canopy kernel spanning several branches for the normal.
const out=new Uint8Array(n*n*4)
function mean(i,j){
 return .4*sample(tip,i,j)+.15*(sample(tip,i-2,j)+sample(tip,i+2,j)+sample(tip,i,j-2)+sample(tip,i,j+2))
}
let above=0
for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k++){
 const v=tip[k]
 const x=(mean(i-2,j)-mean(i+2,j))*.58
 const z=(mean(i,j-2)-mean(i,j+2))*.58
 const norm=1/sqrt(x*x+z*z+1)
 let f=0
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
  if(!a&&!b)continue
  const pitch2=pitch*(a&&b?Math.SQRT2:1)
  let horizon=0
  for(const r of [2,4,7,11,16,25,34,48]){
   horizon=max(horizon,(sample(tip,i+r*a,j+r*b)-v)/(r*pitch2))
  }
  f+=horizon/sqrt(1+horizon*horizon)
 }
 const cover=sat(v*.361)
 if(cover>.54)above++
 out[k*4]=round(127.5*(1+x*norm))
 out[k*4+1]=round(127.5*(1+z*norm))
 out[k*4+2]=round(255*sat(cover*(.31+.66*tone[k]+.13*sat(v/13))))
 out[k*4+3]=round(255*(1-f*.125))
}
const result=gzipSync(out,{level:7})
writeFileSync('public/art/pinar.bin.gz',result)
console.log({accepted,cover:above/(n*n),bytes:result.length,sha:createHash('sha256').update(result).digest('hex')})
