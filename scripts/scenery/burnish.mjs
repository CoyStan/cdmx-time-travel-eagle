// A 5.12 metre repeat of floated, burnished lime. Millimetre height
// contributes surface slopes and pigment wear. All fields including the
// dragged strokes, shrinkage cracks and grit join through both boundaries.
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync,mkdirSync} from 'node:fs'
import {random,smooth} from '../../src/native/math.js'
const N=1024,area=N*N,mask=N-1,texel=5
const {abs,min,max,sin,cos,floor,round,exp,hypot,sqrt}=Math
const clamp=x=>min(1,max(0,x)),byte=x=>round(clamp(x)*255)
const mix=(a,b,t)=>a+(b-a)*t
const noise=random(3918761),r=(x,y)=>mix(x,y,noise())
const field=()=>new Float32Array(area)
const index=(x,y)=>(x&mask)+N*(y&mask)
const stains=field(),trowel=field(),cracks=field(),crumb=field()
function octave(w,h=w){
  const grid=Float32Array.from({length:w*h},()=>noise()+noise()-1)
  const at=(x,y)=>grid[(x%w)+w*(y%h)]
  const out=field()
  let i=0
  for(let j=0;j<N;j++){
    const b=j*h/N,y=floor(b),v=smooth(0,1,b-y)
    for(let k=0;k<N;k++){
      const a=k*w/N,x=floor(a),u=smooth(0,1,a-x)
      out[i++]=mix(mix(at(x,y),at(x+1,y),u),mix(at(x,y+1),at(x+1,y+1),u),v)
    }
  }
  return out
}
// Across-stroke striations. Press the middle of the stroke into the
// bed and raise one thin edge, with a curved, feathered exit.
for(let i=0;i<176;i++){
  const x=r(0,N),z=r(0,N),theta=r(-.42,.32)+(i%5===0?.57:.0)
  const c=cos(theta),s=sin(theta)
  const length=r(38,146),width=r(8,31),sag=r(-.36,.41),slope=r(-.86,.87)
  const pressure=r(.33,1.41)
  const R=Math.ceil(length+width)
  for(let y=-R;y<=R;y++)for(let j=-R;j<=R;j++){
    const u=(j*c-y*s)/length
    if(abs(u)>=1)continue
    const b=(j*s+y*c)/width
    const v=b+sag*(u*u-.5)+slope*u
    if(abs(v)>=1.25)continue
    const w=1-u*u*.26
    const border=1-abs(v)/w
    const tip=smooth(0,.62,1-abs(u))
    const stroke=tip*smooth(-.12,.23,border)*pressure
    const rib=.033*cos(v*33.6+u*1.74)+.047*sin(v*12.6+3*u)
    const apron=exp(-94*(border-.059)**2)
    trowel[index(floor(x+j),floor(z+y))]+=stroke*(rib-.199)+apron*.211*tip
  }
}
function ellipse(x,y,w,h,a,theta,target){
  const extent=Math.ceil(max(w,h)+1)
  const c=cos(theta),s=sin(theta)
  for(let j=floor(y)-extent;j<=floor(y)+extent;j++)for(let i=floor(x)-extent;i<=floor(x)+extent;i++){
    const a0=i-x,b=j-y
    const d=((a0*c-b*s)/w)**2+((a0*s+b*c)/h)**2
    if(d>=1)continue
    const k=index(i,j)
    target[k]+=a*(1-smooth(.09,1,d))
  }
}
// Fine branching fissures terminate before the edge of an older one.
function split(x,y,theta,l,w,depth=0){
  let angle=theta,bend=0
  for(let j=0;j<l;j++){
    const t=j/l
    bend=bend*.87+r(-.14,.14)
    if(noise()<.072)angle+=r(-.428,.412)
    const a=angle+bend+r(-.287,.287)
    const radius=w*(1-.61*t)
    ellipse(x,y,1.34+radius,r(.729,1.04)+radius,.331*(1-t*t),-a,cracks)
    if(depth<2&&j>9&&noise()<.025)split(x,y,a+(noise()<.5?-1:1)*r(.67,1.14),l*r(.14,.53),radius*.84,depth+1)
    x+=cos(a)*1.214;y+=sin(a)*1.214
  }
}
for(let j=0;j<27;j++)split(r(0,N),r(0,N),r(0,6.28),r(22,161),r(.381,1.075))
for(let i=0;i<294;i++){
  const x=r(0,N),z=r(0,N),w=r(6,87),theta=r(0,6.28)
  const weight=r(-.241,.441)
  for(let j=0;j<17;j++){
    const along=(noise()+noise()-1)*w,across=r(-.136,.136)*w
    const length=w*r(.062,.291),wide=length*r(.18,.73)
    ellipse(x+cos(theta)*along-sin(theta)*across,z+cos(theta)*across+sin(theta)*along,
      length,wide,weight*r(.17,.811),-theta+r(-.76,.71),stains)
  }
}
for(let i=0;i<15911;i++){
  const w=.619+2.866*noise()**4.26
  ellipse(r(0,N),r(0,N),w,w*r(.42,1.231),noise()<.318?r(.311,1.47):r(-1.7,-.12),r(0,6.28),crumb)
}
const base=octave(4,5),bed=octave(11,9),worn=octave(18,29),sand=octave(102,123)
const stone=octave(307),salt=octave(64),pore=octave(438),faint=octave(14,75)
const relief=field(),loss=field(),diffuse=field()
for(let i=0;i<area;i++){
  const coverage=.48+.273*base[i]+.317*bed[i]+.285*worn[i]+.156*salt[i]
    +.162*sand[i]+.086*stone[i]+.117*noise()+.072*pore[i]+.262*stains[i]
  const eaten=smooth(.679,.943,coverage)
  const joint=clamp(cracks[i]*1.46)
  const chip=crumb[i]*(.538+.812*eaten+.414*salt[i]) +(noise()-.5)*.122
  const grit=.233*stone[i]+.236*pore[i]+.119*sand[i]+.32*chip
  const finish=trowel[i]+.274*faint[i]+.12*stains[i]
  relief[i]=1.53*base[i]+1.63*worn[i]+1.16*bed[i]+.131*salt[i]+finish+grit*(1.+2.1*eaten)-eaten*3.217-joint*1.373+chip*.514
  loss[i]=.076+.529*eaten+.264*coverage+.198*joint-.076*chip
  diffuse[i]=.691+.091*bed[i]+.063*faint[i]+.037*finish-.106*stains[i]-.067*eaten
    -.347*joint-.052*coverage+.106*grit+.12*chip-.063*salt[i]
}
const canvas=createCanvas(N,N),ctx=canvas.getContext('2d'),img=ctx.createImageData(N,N)
let energy=0,weathered=0
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=index(x,y),k=4*i
  const a=(relief[index(x-1,y)]-relief[index(x+1,y)])/(2*texel)
  const b=(relief[index(x,y-1)]-relief[index(x,y+1)])/(2*texel)
  img.data[k]=byte(.5+1.84*a);img.data[k+1]=byte(.5+1.84*b)
  img.data[k+2]=byte(loss[i]);img.data[k+3]=byte(max(.16,diffuse[i]))
  energy+=a*a+b*b
  if(loss[i]>.435)weathered++
}
ctx.putImageData(img,0,0)
writeFileSync('public/art/trace_burnish.webp',canvas.toBuffer('image/webp',98))
console.log('Slope RMS',sqrt(energy/area),'worn fraction',weathered/area)
if(process.argv.includes('--check')){
  // A raking-light material proof, independent of the runtime lighting.
  mkdirSync('output/sculpt',{recursive:true})
  for(let i=0;i<area;i++){
    const u=img.data[i*4]/255-.5,v=img.data[i*4+1]/255-.5
    const sample=diffuse[i]*(1+1.7*(.8*u-.56*v)-.413*loss[i])
    img.data.set([byte(sample*1.141),byte(sample*1.011),byte(sample*.826),255],i*4)
  }
  ctx.putImageData(img,0,0)
  writeFileSync('output/sculpt/burnish.jpg',canvas.toBuffer('image/jpeg',94))
}
