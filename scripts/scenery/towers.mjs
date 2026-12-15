// A repeatable field of cumulus with a common cloud base. Lifting
// parcels entrain air at the shoulder, rise into the inversion and
// spill into the upper wind. The sun is supplied by the live game.
// Node script. All lengths are metres. Z is north, Y is vertical.
import {gzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
const {exp,sin,cos,sqrt,abs,floor,round,max,min,hypot,PI}=Math
const {SEED='99461',MASS='1.08',COUNT='14',SHEAR='1.0',MIX='1.0'}=process.env
let rng=+SEED>>>0
const r=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
const span=(a,b)=>a+(b-a)*r()
const clamp=x=>min(1,max(0,x))
const ramp=x=>clamp(x)*clamp(x)*(3.-2.*clamp(x))
const curve=(a,b,x)=>ramp((x-a)/(b-a))
const N=384,L=1728,scale=4.5,H=48,M=N*N,k=M*H
const bank=new Uint8Array(k)
const lift=new Float32Array(k).fill(-118)
const edge=new Float32Array(k).fill(-95)
// Approximate signed distances to a thermal. The depth field steers
// erosion at the boundary while keeping the core of the cloud dense.
function parcel(data,x,z,y,w,d,h,s=1){
 const m=max(w,d,h)
 const da=s*min(61,(w*d*h)**(1/3))
 const inner=1.8
 const x1=floor((x-inner*w)/scale),x2=floor((x+inner*w)/scale)
 const z1=floor((z-inner*d)/scale),z2=floor((z+inner*d)/scale)
 const y1=max(0,floor((y-inner*h)/scale)),y2=min(H-1,floor((y+inner*h)/scale))
 for(let b=y1;b<=y2;b++){
   const yy=((b+.5)*scale-y)/h
   for(let v=z1;v<=z2;v++){
     const zz=((v+.5)*scale-z)/d
     const a=yy*yy+zz*zz
     if(a>inner*inner)continue
     const offset=b*M+N*((v+N*8)%N)
     for(let u=x1;u<=x2;u++){
       const dx=((u+.5)*scale-x)/w
       const f=da*(1.-sqrt(a+dx*dx))
       const i=offset+(u+N*8)%N
       if(f>data[i])data[i]=f
     }
   }
 }
}
function density(n,thickness=max(7,Math.ceil(n/8))){
 const stride=n*n
 const data=Float32Array.from({length:stride*(thickness+5)},()=>span(-1,1))
 return (x,z,y)=>{
   x=(x/L+3.)*n;z=(z/L+3.)*n;y=(y/216+1/thickness)*thickness
   const a=floor(x),b=floor(z),c=max(0,min(thickness+3,floor(y)))
   const u=ramp(x-a),v=ramp(z-b),t=ramp(y-c)
   const m=a%n,j=(a+1)%n
   const w=(b%n)*n+c*stride,e=((b+1)%n)*n+c*stride
   const A=(1.-u)*(data[w+m]*(1.-v)+data[e+m]*v)+u*(data[w+j]*(1.-v)+data[e+j]*v)
   const B=(1.-u)*(data[w+m+stride]*(1.-v)+data[e+m+stride]*v)+u*(data[w+j+stride]*(1.-v)+data[e+j+stride]*v)
   return A+t*(B-A)
 }
}
function sample(a,x,z,y){
 x=x/scale+2*N-.5;z=z/scale+2*N-.5;y=max(0,min(H-1.001,y/scale-.5))
 const i=floor(x),j=floor(z),k=floor(y)
 const u=x-i,v=z-j,t=y-k,m=i%N,n=(i+1)%N
 const o=k*M+(j%N)*N,p=k*M+((j+1)%N)*N
 const f=(1-u)*(a[o+m]*(1-v)+a[p+m]*v)+u*(a[o+n]*(1-v)+a[p+n]*v)
 const g=(1-u)*(a[o+m+M]*(1-v)+a[p+m+M]*v)+u*(a[o+n+M]*(1-v)+a[p+n+M]*v)
 return f+(g-f)*t
}
// A shallow cold front forces warm air up in a loose line of connected
// towers. Narrow streets of cumulus feed it. Small pieces of scud form
// in a different layer, so the whole sky never has one level of detail.
const veil=new Float32Array(k).fill(-118)
const rain=density(4,2),floorWind=density(7,4),thermal=density(13,3)
const turn=density(18),lee=density(25),roll=density(44),fold=density(72),strand=density(123),grain=density(222)
const TAU=2*PI
function cell(x,z,u,v,p,c){
 const h=16+p*144
 const mid=32+.26*h
 // Updraft, followed by the smaller cells that overtake its shoulders.
 parcel(lift,x,z,mid,u,v,mid*.91,.91)
 for(let i=0;i<c;i++){
  const a=r()*TAU,t=sqrt(r())*1.11
  const px=x+u*cos(a)*t,pz=z+v*sin(a)*t
  const top=min(202,39+h*span(.95,1.43)*(1-.41*t*t))
  const radius=(top-21)*span(.17,.35)+9
  const crown=top-.8*radius
  parcel(lift,px,pz,.5*crown+6,radius*1.11,radius*.93,.57*crown)
  parcel(lift,px,pz,crown,radius,radius*1.11,radius*.96)
  for(let j=0;j<13;j++){
   const angle=r()*TAU,b=span(-.49,1.)
   const w=radius*span(.26,.63),o=radius*sqrt(1.-b*b)
   const tx=px+o*cos(angle),tz=pz+o*sin(angle),ty=min(crown+radius*b,204-.8*w)
   parcel(lift,tx,tz,ty,w,w*span(.74,1.27),w*span(.88,1.14))
   // New bubbles grow from the still rising side. The outer rolls
   // spread horizontally where the column meets the inversion.
   if(j%3===0){
    const n=w*span(.39,.76)
    parcel(lift,tx-.61*w,tz+span(-w,w),min(204-n,ty+.81*w),n,n,n*1.29)
   }
  }
  if(top>147){
    const s=span(.62,1.26)
    parcel(veil,px+span(17,126),pz+span(-21,21),top-20,134*s,57*s,14*s,1.43)
  }
 }
 for(let q=0;q<c+2;q++){
  const w=span(15,49)
  parcel(edge,x+span(-1.1,2.8)*u,z+span(-1.59,1.73)*v,span(21,66),w*1.79,w,w*.49)
 }
}
const center=L*r()
for(let i=0;i<7;i++){
 const z=(i+span(-.18,.22))*L/7
 const x=center+151*sin(z*TAU/L)+span(-58,47)
 const s=span(.7,1.42)
 cell(x,z,107*s,141*s,span(.63,1.17),round(17*s))
 if(i%3===1)cell(x-141,z+58,86,73,span(.46,.72),11)
}
// A narrow band of drier air lies along the lifting edge. Past it the
// base breaks into small ragged groups with low, fibrous shadows.
for(let i=0;i<+COUNT;i++){
 const z=r()*L
 const x=center+151*sin(z*TAU/L)-span(306,1221)
 const scale=span(.4,1.3)
 cell(x,z,span(52,128)*scale,span(29,93)*scale,span(.06,.61)*scale,round(4+5*scale))
 if(i%3===2)cell(x+154,z+27,63,37,.14,5)
 for(let j=0;j<16;j++){
  const y=span(21,91)
  parcel(edge,x+span(-129,219),z+span(-102,67),y,span(13,64),span(6,29),span(6,21),1.31)
 }
}
// Upper cap spools out in horizontal shear. Eddies scale with altitude,
// condensing droplets where the billows roll over. The lower margin
// stays locally flat but changes height in different parts of the bank.
let total=0
const waterPath=new Float32Array(M)
for(let level=0;level<H;level++){
 const h=(level+.5)*scale
 for(let j=0;j<N;j++){
  const z=(j+.5)*scale
  for(let i=0;i<N;i++){
   const x=(i+.5)*scale
   const index=level*M+j*N+i
   const sat=rain(x,z,23),baseWind=floorWind(x,z,11)
   const column=thermal(x,z,h)
   const base=25+11*baseWind-12*sat+5*column
   if(h<base-13||h>211)continue
   const q=clamp((h-base)/172)
   const f=turn(x,z,h),b=lee(x,z,h)
   const u=x-+SHEAR*(34*q+91*q*q)+23*column+27*f+23*sat
   const v=z+24*b-17*baseWind-33*q
   const l=roll(u+16*b,v+18*f,h+7*column)
   const g=fold(u+9*l,v-12*f,h+7*b)
   const a=strand(u+11*g,v+8*l,h+9*l)
   const t=grain(u-3*a,v+5*g,h+6*g)
   const ripple=+MIX*(7.6*g+5.2*a+3.5*t)
   const ax=u+14*l+6*g+.62*ripple,az=v-12*g+12*l+5.3*a
   const ay=h+12*l+4*g+4.1*f+.517*ripple
   const thermalDistance=sample(lift,ax,az,ay)
   const dew=sample(edge,ax,az,h+7.1*l+3.8*g+6.1*b)
   const anvil=h>94?sample(veil,u+31*f+43*b,az,h+7*b+3*g):-95
   if(max(thermalDistance,dew,anvil)<-53)continue
   const erosion=+MIX*(16.8*l+4.7*b+3.9*column+ripple)
   const top=curve(211.,181.,h)
   const foot=curve(base-4.3,base+20,h+4.6*l+2.9*g+2.3*a-6*b)
   const core=curve(-12,27,thermalDistance+erosion+6.3*f-1.811)
   const w=clamp(.586+.246*column+.167*l+.096*g+.084*a+.073*t-.131*q+.057*sat)
   const fibre=curve(-8,18,dew+erosion+3.5*baseWind-12.2)
   const cap=curve(-11,23,anvil+.43*erosion+5.7*sat+6.1*b+.47*ripple-6.12)
   const steam=max(core*w,fibre*(.16+.083*column),cap*(.123+.09*l+.067*g))
   const val=round(255*clamp(+MASS*steam*foot*top))
   bank[index]=val
   total+=val
   waterPath[j*N+i]+=.0768*scale*val/255
  }
 }
}
if(!total)throw Error('Empty storm')
const out=gzipSync(bank,{level:6})
console.log(SEED,'mean',(total/k/255).toFixed(5),'cover',(waterPath.filter(q=>q>.693).length/M).toFixed(4),'bytes',out.length)
writeFileSync(process.argv[2]||'public/art/convection.bin.gz',out)
