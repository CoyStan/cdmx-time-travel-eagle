// A tangential cut through a weathered timber. Units are millimetres.
// Growth, checks and raised grain share one warped fibre coordinate. The
// material tile contains no plank boundaries and no baked directional light.
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
import {random} from '../../src/native/math.js'
const {round,sqrt,sin,cos,abs,min,max,floor,exp,hypot,pow,PI}=Math
const N=1536, M=1024, width=1024, length=2314, count=N*N, tau=PI*2
const R=random(819641),rand=(a,b)=>a+(b-a)*R(),select=a=>a[(R()*a.length)|0]
const wrapped=(i,n)=>(i+n*8)%n
function look(i,j){return wrapped(i,N)+N*wrapped(j,N)}
const field=()=>new Float32Array(count)
const clamp=u=>min(1,max(0,u)), blend=(a,b,t)=>a+t*(b-a)
const ease=t=>t*t*(3-2*t)
const ramp=(a,b,u)=>ease(clamp((u-a)/(b-a)))
const gauss=u=>exp(-u*u)
const u8=x=>round(255*clamp(x))
// Periodic value noise, centred on zero, with a smooth first derivative.
function fieldNoise(nx,ny){
 const x0=new Int32Array(N),x1=new Int32Array(N),fx=new Float32Array(N)
 for(let i=0;i<N;i++){
  const x=i*nx/N
  x0[i]=floor(x);x1[i]=(x0[i]+1)%nx;fx[i]=ease(x-x0[i])
 }
 const knots=Float32Array.from({length:nx*ny},()=>R()+R()-1)
 const y0=new Float32Array(nx),f=field()
 for(let j=0;j<N;j++){
  const y=j*ny/N,a=nx*floor(y),b=(a+nx)%knots.length,fy=ease(y-floor(y))
  for(let k=0;k<nx;k++)y0[k]=blend(knots[a+k],knots[b+k],fy)
  for(let i=0;i<N;i++)f[j*N+i]=blend(y0[x0[i]],y0[x1[i]],fx[i])
 }
 return f
}
function sample(f,i,j){
 const q=floor(i),a=(q+N*8)%N
 return blend(f[j*N+a],f[j*N+(a+1)%N],i-q)
}
const bow=fieldNoise(5,3),furl=fieldNoise(17,8),curl=fieldNoise(34,19),grain=fieldNoise(192,14)
const fibre=fieldNoise(571,73),vessel=fieldNoise(1011,49),lengthwise=fieldNoise(114,28)
const wash=fieldNoise(7,6),cell=fieldNoise(341,307),grainlet=fieldNoise(891,837),adze=fieldNoise(21,19)
const cut=field(),eyes=field(),pitch=field(),raised=field()
const knots=[]
// Eccentric elliptical branch sections. Low spots and black rims
// remain registered when the surface is foreshortened.
for(let k=0;k<16;k++){
 let U,V
 do{U=rand(0,N);V=rand(0,N)}while(knots.some(([u,v])=>hypot(min(abs(u-U),N-abs(u-U)),min(abs(v-V),N-abs(v-V)))<139))
 const rz=rand(17,48),ry=rz*rand(.89,2.11)
 const tilt=rand(-.38,.38),phase=rand(0,tau),scale=rand(.54,1.)
 knots.push([U,V])
 for(let j=-floor(ry*4.6);j<ry*4.6;j++)for(let i=-floor(rz*4.1);i<rz*4.1;i++){
  const l=look(round(U)+i,round(V)+j)
  const a=j/ry,b=(i+j*tilt)/rz
  const rr=hypot(b,a)
  if(rr>4.65)continue
  const x=b+.073*curl[l]+.042*cos(a*3.26+phase)
  const d=hypot(x,a)+.066*furl[l]+.046*cell[l]+.032*grainlet[l]
  const feather=exp(-.51*(.694*a*a+x*x))
  const rim=gauss((d-.804)*10.5),core=1-ramp(.527,.849,d)
  const hollow=gauss((d-.257)*6.71)
  const lens=cos(d*32+3*fibre[l]+a*.71)
  eyes[l]=max(eyes[l],scale*(.733*rim+core*(.516+.213*lens+.314*hollow)))
  pitch[l]+=scale*(.297*rim+.192*gauss((d-.91)*2.11)+.384*core)
  cut[l]+=x*rz*1.17*feather*scale*(1-ramp(3.51,4.53,rr))
  raised[l]+=scale*(.81*feather-1.531*rim+core*(.359*lens-.651)-hollow)
 }
}
// Clefts taper along the grain into filaments. Random walks in the
// unstressed fibre frame prevent a straight cut through a knot.
const check=field(),rim=field()
for(let i=0;i<393;i++){
 const U=rand(0,N),V=rand(0,N),a=rand(0,tau)
 const thick=pow(R(),3),radius=.381+1.989*thick
 const n=round(23.+pow(R(),3)*521.*(.37+.85*thick)),strength=rand(.29,.987)
 let w=0
 for(let k=0;k<n;k++){
  const t=k/n,m=sin(PI*t),Y=round(V+k)
  w=.981*w+rand(-.287,.287)
  const x=U+w+1.42*sin(t*6+a)+.47*sin(t*9.3+a)
  const b=radius*(.061+.94*sqrt(m))
  const z=strength*pow(m,.463)*rand(.82,1.05)
  for(let dx=-8;dx<=8;dx++){
   const j=round(x)+dx,l=look(j,Y),d=abs(j-x)/b
   check[l]=max(check[l],gauss(d)*z)
   rim[l]=max(rim[l],gauss((d-1.458)*1.33)*z)
  }
 }
}
const height=field(),shade=field(),rough=field()
const photo=createCanvas(N,N),ctx=photo.getContext('2d'),colour=ctx.createImageData(N,N)
const ringCount=154
const bands=Array.from({length:ringCount},()=>[rand(.81,1.148),rand(.094,.236),rand(.536,1.061)])
let avg=0,lo=1e3,hi=-1e3
for(let j=0;j<N;j++)for(let i=0;i<N;i++){
 const k=i+N*j
 const bare=i-cut[k]+19.1*bow[k]+9.4*furl[k]+2.96*curl[k]+.71*lengthwise[k]+.29*cell[k]
 const phase=bare*ringCount/N+1.39*bow[k]+.732*furl[k]+.49*curl[k]+.105*cell[k]
 const row=floor(phase),x=phase-row,[density,late,pressure]=bands[wrapped(row,ringCount)]
 const mark=gauss((x-.71)/late)
 const summer=pressure*(.23*x+.77*mark)
 const streak=sample(grain,bare,j)
 const dust=sample(fibre,bare,j)
 const conduit=sample(vessel,bare,j)
 const hard=sample(lengthwise,bare,j)
 const sap=sample(check,bare,j)
 const edge=sample(rim,bare,j)
 const flake=ramp(-.313,-.741,conduit*.737+dust*.464)
 const hole=ramp(-.425,-.714,.384*dust+.512*grainlet[k]+.326*cell[k])
 const fuzz=R()+R()-1
 const tiny=.59*grainlet[k]+.54*cell[k]+.34*fuzz
 const bleached=ramp(-.23,.63,.878*wash[k]+.355*furl[k]+.263*streak+.32*adze[k]+.172*cell[k])
 const bark=.72*curl[k]+.41*lengthwise[k]+.41*grain[k]
 const milk=ramp(.208,.627,bark)*.35
 const gold=clamp(.661+.237*streak+.256*bow[k]-.72*bleached+.18*hard)
 const sun=1.+.114*bleached+.092*wash[k]
 const tissue=1.+.341*streak+.152*conduit+.197*dust+.126*hard+.128*tiny-.348*flake-.42*hole
 const value=clamp((.911+.21*adze[k]+.137*bow[k]-.113*pitch[k])*(1.-.249*summer)*density*tissue)
 const pore=clamp(1.-.789*sap-.763*eyes[k]+.154*edge)
 const L=(.157+.738*value)*sun*(1-.219*milk)*pore
 let r=(.73+.123*gold)*L,g=(.701+.013*gold)*L,b=(.664-.091*gold)*L
 if(eyes[k]>.08){r*=1.+.28*eyes[k];b*=1.-.42*eyes[k]}
 const base=k*4
 colour.data[base]=u8(r);colour.data[base+1]=u8(g);colour.data[base+2]=u8(b);colour.data[base+3]=255
 avg+=g
 height[k]=1.6*bow[k]+1.29*adze[k]+.31*curl[k]+.34*streak+.073*cell[k]+.146*dust+.107*conduit+.099*tiny
   -.11*hole-.133*flake+.19*summer+.127*edge-1.69*sap+raised[k]-.283*milk
 shade[k]=clamp(.98-.43*sap-.171*hole-.156*flake-.091*eyes[k]+.123*tiny)
 rough[k]=clamp(.638+.112*bleached+.19*sap-.11*summer+.16*tiny-.179*eyes[k]+.094*grain[k])
 lo=min(lo,height[k]);hi=max(hi,height[k])
}
ctx.putImageData(colour,0,0)
const tex=createCanvas(M,M),mat=tex.getContext('2d'),normal=mat.createImageData(M,M)
let slope=0
for(let j=0;j<M;j++)for(let i=0;i<M;i++){
 const u=i*1.5,v=j*1.5
 const at=(x,y)=>look(floor(u)+x,floor(v)+y)
 let gx=0,gy=0,cavity=0,gloss=0,total=0
 for(let y=0;y<=1;y++)for(let x=0;x<=1;x++){
  const weight=(x+i%2===1?.5:1)*(y+j%2===1?.5:1)
  gx+=weight*(height[at(x-1,y)]-height[at(x+1,y)])*(N/(2*width))
  gy+=weight*(height[at(x,y+1)]-height[at(x,y-1)])*(N/(2*length))
  cavity+=weight*shade[at(x,y)]
  gloss+=weight*rough[at(x,y)]
  total+=weight
 }
 gx/=total;gy/=total
 slope+=gx*gx+gy*gy
 const inv=.5/hypot(gx,gy,1.)
 normal.data.set([u8(.5+gx*inv),u8(.5+gy*inv),u8(gloss/total),u8(cavity/total)],(i+j*M)*4)
}
mat.putImageData(normal,0,0)
const path=(process.env.WOOD_OUT||'public/art')+'/'
const pigment=photo.toBuffer('image/webp',96),surface=tex.toBuffer('image/webp',99)
writeFileSync(path+'timber.webp',pigment)
writeFileSync(path+'trace_timber.webp',surface)
console.log(JSON.stringify({width,length,ringCount,knots:knots.length,green:avg/count,range:[lo,hi],slope:sqrt(slope/(M*M)),bytes:pigment.length+surface.length}))
