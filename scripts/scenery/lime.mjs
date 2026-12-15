// A square of wall in the rain shadow under a roof. The trowelled coat
// bridges over the earthen core. Once a piece lifts, its edges weather
// faster and the old joints, pinholes and aggregate beneath catch light.
// All lengths here are in 4 mm cells unless otherwise indicated.
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync,mkdirSync} from 'node:fs'
import {random,smooth} from '../../src/native/math.js'

const N=1024,period=N-1,n=N*N
const {min,max,abs,floor,round,sin,cos,sqrt,exp}=Math
const at=(x,y)=>(x&period)+N*(y&period)
const field=()=>new Float32Array(n)
const random01=random(283751)
const lerp=(a,b,u)=>a+(b-a)*u
const range=(a,b)=>lerp(a,b,random01())
const clamp=x=>min(1,max(0,x))
const u8=x=>round(255*clamp(x))
function grain(w,h=w){
  const lattice=Float32Array.from({length:w*h},()=>random01()+random01()-1)
  const get=(x,y)=>lattice[x%w+(y%h)*w]
  const plane=field()
  for(let j=0;j<N;j++){
    const v=j*h/N,y=floor(v),b=smooth(0,1,v-y)
    for(let i=0;i<N;i++){
      const u=i*w/N,x=floor(u),a=smooth(0,1,u-x)
      plane[at(i,j)]=lerp(lerp(get(x,y),get(x+1,y),a),lerp(get(x,y+1),get(x+1,y+1),a),b)
    }
  }
  return plane
}
const fissure=field(),runoff=field(),floated=field(),pits=field(),undercut=field()
function dab(v,x,y,radius,magnitude){
  for(let j=floor(y-radius);j<=y+radius;j++)for(let i=floor(x-radius);i<=x+radius;i++){
    const d=((x-i)**2+(y-j)**2)/(radius*radius)
    if(d<1)v[at(i,j)]+=magnitude*(1-smooth(.02,1,d))
  }
}
// Short linked drying splits. A branch changes direction as it
// approaches the line between two earlier batches.
function fault(x,y,angle,len,width,depth=0){
  let a=angle,twist=0
  for(let j=0;j<len;j++){
    const end=1-(j/len)**2
    const lip=.7+width*end
    if(random01()<.045)a+=range(-.64,.79)
    twist=.64*twist+range(-.23,.21)
    const bearing=a+twist+range(-.36,.36)
    dab(fissure,x,y,lip,.358*end)
    if(depth<2&&j>20&&random01()<.019)fault(x,y,a+(random01()<.5?1:-1)*range(.71,1.7),
      len*range(.14,.48),.54*width,depth+1)
    x+=.824*cos(bearing)
    y+=.824*sin(bearing)
  }
}
for(let j=0;j<25;j++)fault(range(0,N),range(0,N),range(.361,2.842),range(59,281),range(.63,1.603))
// Gravity acts on a film fed by a few clustered breaches in the eaves.
// Water moves from top to bottom in the atlas. Mineral deposits mark
// the edge of a run with a lighter and much thinner trail.
for(let j=0;j<58;j++){
  const root=range(0,N),top=range(0,N),length=range(62,698)
  for(let i=0;i<6;i++){
    let x=root+range(-19,19),y=top+range(-9,9),slope=0
    const span=length*range(.36,1.14),radius=range(.87,7.4),strength=range(.076,.31)
    for(let k=0;k<span;k++,y++){
      slope=.83*slope+range(-.061,.061)
      x+=slope
      const t=k/span,r=radius*(1.-.65*t)+.87
      const load=strength*smooth(0,.086,t)*(1.-smooth(.47,1,t))
      for(let u=floor(x-r*1.54);u<x+r*1.54;u++){
        const d=abs(u-x)/r
        runoff[at(u,floor(y))]+=load*((1.-smooth(.09,1,d))-.38*exp(-31*(d-.91)**2))
      }
    }
  }
}
// A thin lime slip goes on in arcs, each with a thicker leading edge.
for(let k=0;k<301;k++){
  const a=range(0,6.28),c=cos(a),s=sin(a),w=range(10,34),l=range(39,139)
  const x=floor(range(0,N)),y=floor(range(0,N)),bend=range(-.82,.52)
  const pressure=range(-.261,.381)
  const rx=Math.ceil(l*abs(c)+1.7*w*abs(s)),ry=Math.ceil(l*abs(s)+1.7*w*abs(c))
  for(let j=-ry;j<=ry;j++)for(let i=-rx;i<=rx;i++){
    const u=(i*c+j*s)/l
    if(abs(u)>1)continue
    const v=(-i*s+j*c)/w+bend*(u*u-.36)
    const edge=1-abs(v)-.37*u*u
    const stroke=smooth(-.081,.26,edge)*(1-smooth(.631,1,abs(u)))
    const scrape=.047*sin(v*21-u*3)+.033*sin(v*42.+4*u)
    floated[at(x+i,y+j)]+=(pressure+scrape)*stroke+exp(-264*edge**2)*.164*(1-u*u)
  }
}
for(let k=0;k<17317;k++)dab(pits,range(0,N),range(0,N),.67+random01()**5*1.91,range(-1.28,.774))
// A residue of rough courses, just beneath the surface. Neither the
// buried bond nor the loss of finish imposes a regular grid on the coat.
const warp=grain(7,8),earth=grain(24,18),tooth=grain(139),mortar=grain(56,103),pores=grain(434)
const chip=grain(77),weather=grain(5,4),bloom=grain(13,15),base=grain(3,2),powder=grain(214)
for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const k=at(i,j)
  const y=j*21/N+.143*warp[k]+.097*earth[k]+.069*mortar[k]+.059*tooth[k]
  const row=(floor(y)+21)%21
  const x=i*(7+row%3)/N+.743*row+.201*Math.sin(row*7.36)+.075*warp[k]+.053*earth[k]+.039*chip[k]
  undercut[k]=max(1-smooth(.022,.144,abs(y-round(y))),1-smooth(.001,.048,abs(x-round(x))))
}
const lift=field(),loss=field(),paint=field()
for(let k=0;k<n;k++){
  const joint=undercut[k],run=clamp(.64*runoff[k]),crack=clamp(fissure[k])
  const grit=.119*chip[k]+.093*tooth[k]+.091*powder[k]+.089*pores[k]+.062*random01()
  const cut=clamp(.239+.367*weather[k]+.252*base[k]+.202*bloom[k]+.184*earth[k]+.072*joint
    +.058*crack+.097*run+.91*grit-.071*pits[k])
  const exposed=smooth(.539,.677,cut)
  const granular=.697*pores[k]+tooth[k]+.674*mortar[k]+.54*pits[k]
  const flake=exp(-192*(cut-.552)**2)
  const hole=exposed*(.743+.257*joint)
  lift[k]=1.451*bloom[k]+1.37*earth[k]+floated[k]+.352*chip[k]+.21*granular+.739*pits[k]-.271*joint
    -1.738*crack-3.331*hole-2.37*hole*joint+.777*flake+1.33*hole*granular
  loss[k]=clamp(.67*cut+.316*hole+.13*crack+.118*joint*hole+.19*run)
  paint[k]=.728+.109*weather[k]+.044*earth[k]-.203*runoff[k]+.12*floated[k]+.047*grit
    -.28*crack+.083*pits[k]-.023*joint-.164*hole-.273*hole*joint+.049*flake+.137*hole*granular
}
const canvas=createCanvas(N,N),ctx=canvas.getContext('2d'),image=ctx.createImageData(N,N)
let slope=0,holes=0,contact=0
for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const x=(lift[at(i-1,j)]-lift[at(i+1,j)])/8,y=(lift[at(i,j-1)]-lift[at(i,j+1)])/8
  const k=at(i,j)
  image.data.set([u8(.5+.983*x),u8(.5+.983*y),u8(loss[k]),u8(max(.133,paint[k]))],4*k)
  slope+=x*x+y*y
  holes+=loss[k]>.46
  contact+=clamp(paint[k])
}
ctx.putImageData(image,0,0)
writeFileSync('public/art/trace_lime.webp',canvas.toBuffer('image/webp',99))
console.log(JSON.stringify({slopeRMS:sqrt(slope/n),weathered:holes/n,contactMean:contact/n}))
if(process.argv.includes('--check')){
  mkdirSync('output/sculpt',{recursive:true})
  for(let k=0;k<n;k++){
    const i=4*k,normalShade=(image.data[i]*.781-image.data[i+1]*.624-20)/255
    const value=paint[k]*(.997+normalShade*1.019)
    const brick=smooth(.36,.724,loss[k])
    image.data.set([u8(value*(1.15-.173*brick)),u8(value*(1.03-.31*brick)),u8(value*(.92-.53*brick)),255],i)
  }
  ctx.putImageData(image,0,0)
  writeFileSync('output/sculpt/lime.jpg',canvas.toBuffer('image/jpeg',97))
}
