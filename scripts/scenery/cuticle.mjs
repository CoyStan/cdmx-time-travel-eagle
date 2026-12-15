// A leaf surface in the unrolled chart. The centre vein and paired
// lateral ribs displace the same field that dilutes the green pigment.
// Relief in mm for a representative 120 x 162 mm blade.
import {random} from '../../src/native/math.js'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
const N=1024,count=N*N,dx=120/N,dy=162/N
const {abs,min,max,round,floor,ceil,sin,cos,sqrt,pow,hypot,PI,exp}=Math
const rng=random(7235791)
const r=(a,b)=>a+(b-a)*rng()
const clamp=(t,lo=0,hi=1)=>min(hi,max(lo,t))
const byte=t=>round(255*clamp(t))
const image=()=>new Float32Array(count)
const base=image(),spots=image(),dry=image(),channels=image(),bed=image(),sugar=image(),grain=image()
const index=(x,y)=>clamp(x,0,N-1)+N*clamp(y,0,N-1)
const line=(a,b,t)=>a+(b-a)*t
function cloud(target,width,height,weight){
 const src=Float32Array.from({length:(width+1)*(height+1)},()=>r(-1.,1.))
 const smooth=x=>x*x*(3-2*x)
 for(let y=0;y<N;y++){
  const v=y*height/N,iy=floor(v),ty=smooth(v-iy)
  for(let x=0;x<N;x++){
   const u=x*width/N,ix=floor(u),tx=smooth(u-ix),j=ix+(width+1)*iy
   target[y*N+x]+=weight*line(line(src[j],src[j+1],tx),line(src[j+width+1],src[j+width+2],tx),ty)
  }
 }
}
for(const [w,h,k] of [[9,6,.24],[18,13,.22],[20,23,.216],[44,46,.16],[116,119,.097],[302,287,.043],[512,576,.064]])cloud(base,w,h,k)
for(const [w,h,k] of [[5,4,.34],[13,18,.39],[197,190,.08],[632,437,.071]])cloud(grain,w,h,k)
const petiole=v=>60.+.89*sin(v*12.79+.4)*v+.417*sin(v*7.11)-.196*cos(v*19.1)
// Lay curved transport paths from the stem towards the margin.
// Combine adjacent paths as relief envelopes to avoid doubled height.
function curve(at,thickness,depth,green,n){
 let prev=at(0)
 for(let i=1;i<=n;i++){
  const t=i/n,b=at(t)
  const x0=prev[0],y0=prev[1],sx=b[0]-x0,sy=b[1]-y0
  const inv=1./max(.00001,sx*sx+sy*sy)
  const width=max(.073,thickness(t))
  const q=1./width,f=width*2.
  const a=max(0,floor((min(x0,b[0])-f)/dx)),z=min(N-1,ceil((max(x0,b[0])+f)/dx))
  const lo=max(0,floor((min(y0,b[1])-f)/dy)),hi=min(N-1,ceil((max(y0,b[1])+f)/dy))
  for(let y=lo;y<=hi;y++)for(let x=a;x<=z;x++){
   const u=(x+.5)*dx-x0,v=(y+.5)*dy-y0
   const k=clamp((u*sx+v*sy)*inv)
   const off=(u-k*sx)**2+(v-k*sy)**2
   const p=y*N+x,tone=exp(-1.917*off*q*q)
   const age=1.-.764*t*t
   channels[p]=max(channels[p],tone*depth*age)
   sugar[p]=max(sugar[p],green*age*sqrt(tone))
  }
  prev=b
 }
}
curve(t=>[petiole(t),162*t],t=>.169+1.077*(1.-t),.526,1.,131)
let veins=1
for(const sign of [-1,1]){
 const phase=r(-PI,PI)
 for(let j=0;j<12;j++){
  const t0=(j+(sign>0?.177:.468)+r(-.151,.146))/12.
  const len=min(1.,(1.-t0)**.29*1.317)
  const start=petiole(t0),rise=min((1.-t0)*155.,r(21.2,39.9))
  const xMax=r(51.,64.)*len
  const tilt=r(-5.4,4.31)
  const w=r(.28,.49)*(1.-.481*t0)
  function spiral(t){
   const direction=.947*t+.053*t*t
   const sweep=rise*(.648*t+.352*t*t)+tilt*sin(t*PI)
   return [start+sign*xMax*direction,sweep+162*t0+.345*sin(16.31*t+3.81*j)*sin(t*PI)]
  }
  curve(spiral,t=>w*(1.-.798*t),.118,.681,91)
  veins++
  const branches=round(r(17,33))
  for(let k=1;k<branches;k++){
    const at=(k+r(-.314,.314))/branches
    const offset=spiral(at)
    const travel=min(1.-at,r(.046,.167))
    const side=k%2===0?-1:1,h=r(2.43,8.54)
    const width=r(.077,.198)
    const curve2=t=>{
      const q=spiral(at+travel*t)
      return [line(offset[0],q[0],.722)+sign*t*1.42,q[1]+side*h*t+.31*sin(t*5.18+phase)*t]
    }
    curve(curve2,t=>width*(1.-.43*t),.067,.323,24)
    veins++
    if(rng()>.289){
     const origin=curve2(r(.253,.717))
     curve(t=>[origin[0]+sign*t*4.13,origin[1]+sin(t*2.)*side*1.557],()=>.115,.033,.173,14)
     veins++
    }
  }
 }
}
// A few old lesions with irregular papery margins, and capillary beads
// lodged near a small rib. Radius is in millimetres.
for(let j=0;j<217;j++){
 const x0=r(.5,119.5),y0=r(1.,160.)
 const water=rng()>.69
 const size=water?r(.24,1.08):r(.108,.66)*(rng()>.941?3.31:1.)
 const aspect=r(.677,1.59)
 for(let y=max(0,floor((y0-size*3.)/dy));y<=min(N-1,ceil((y0+size*3.)/dy));y++){
  for(let x=max(0,floor((x0-size*2.)/dx));x<=min(N-1,ceil((x0+size*2.)/dx));x++){
   const p=y*N+x
   const a=((x+.5)*dx-x0)/size,b=((y+.5)*dy-y0)/(size*aspect)
   const d=a*a+b*b
   if(water){
    if(d<1.)spots[p]=size*.326*sqrt(1.-d)
   }else dry[p]=max(dry[p],clamp((1.18-d+base[p]*1.241+grain[p]*.29)*1.69))
  }
 }
}
for(let i=0;i<count;i++){
 const x=i%N,y=(i-x)/N,f=x/N,t=y/N
 const edge=abs(f-.5)*2
 const ripple=sin(72.*t-24.*edge-5.37*edge*edge+base[i]*.883+2.91*sin(13.*t+4.1*edge))
 const rolls=.063*ripple*(.246+.616*edge+.251*sin(33.*t-18.*edge))
 bed[i]=rolls+.104*grain[i]+.167*base[i]+channels[i]+spots[i]-.136*dry[i]
}
const out=Buffer.alloc(count*4)
let slope=0,avg=0,veined=0
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const p=x+N*y,at=4*p
 const u=(bed[index(x-1,y)]-bed[index(x+1,y)])/(2*dx)
 const v=(bed[index(x,y-1)]-bed[index(x,y+1)])/(2*dy)
 const k=.5/hypot(1.,u,v),lip=abs(2.*x/N-1.)**15
 const drops=clamp(spots[p]*12.)
 const chlorophyll=.462+.335*base[p]+.157*grain[p]+.328*sugar[p]+.087*lip-.349*dry[p]+.067*drops
 const relief=.302+.427*sugar[p]+.063*grain[p]+.056*base[p]+.271*dry[p]+.154*lip+.65*drops
 out[at]=byte(.5+k*u);out[at+1]=byte(.5+k*v);out[at+2]=byte(chlorophyll);out[at+3]=byte(relief)
 slope+=u*u+v*v;avg+=chlorophyll;veined+=sugar[p]
}
const data=gzipSync(out,{level:8})
writeFileSync('public/art/cuticle.bin.gz',data)
console.log(JSON.stringify({veins,slope:sqrt(slope/count),avg:avg/count,vein:veined/count,bytes:data.length}))
