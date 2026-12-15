// Run at the game root. Reconstruct a continuous drainage field from the
// actual height mesh, preserving island alignments and water levels. These
// layers only perturb lighting. No simulated stream changes a physical hit.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {relief} from '../../src/native/landscape.js'
const {cols,rows,y,radius}=relief(gunzipSync(readFileSync('public/art/valley.bin.gz')))
const {sin,cos,PI,max,min,floor,sqrt,round,imul}=Math
const tau=2*PI,cells=960,W=cells*4,H=cells+1,count=W*H
const n=1024,edge=(n-cells)/2
const arr=()=>new Float32Array(count)
const r=Float64Array.from({length:H},(_,j)=>radius(j*(rows-1)/cells))
const dx=j=>r[j]*tau/W, dz=j=>(r[min(j+1,cells)]-r[max(j-1,0)])*(j>0&&j<cells ? .5 : 1.)
const sat=x=>max(0,min(1,x))
function spline(a,b,c,d,t){
  return b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a)))
}
function hash(x,z){
  let h=imul(x,680333159)^imul(z,157531429)
  h=imul(h^(h>>>16),0x7feb352d)
  h=imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/2147483648-1
}
const mix=(a,b,t)=>a+(b-a)*t
function patch(x,z){
  const a=floor(x),b=floor(z),q=x-a,s=z-b
  const u=q*q*(3-2*q),v=s*s*(3-2*s)
  return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v)
}
const base=arr(),h=arr(),slope=arr(),weather=arr(),grain=arr(),capacity=arr()
const column=Float32Array.from({length:cols})
let highest=0
for(let j=0;j<H;j++){
 const t=j*(rows-1)/cells,z=floor(t),f=t-z
 for(let a=0;a<cols;a++){
  const k=a*rows
  column[a]=spline(y[k+max(z-1,0)],y[k+z],y[k+min(z+1,rows-1)],y[k+min(z+2,rows-1)],f)
 }
 for(let i=0;i<W;i++){
  const k=j*W+i,s=i*cols/W,b=floor(s)
  const a=spline(column[(b+cols-1)%cols],column[b],column[(b+1)%cols],column[(b+2)%cols],s-b)
  base[k]=a
  const az=tau*i/W,x=sin(az)*r[j],v=-cos(az)*r[j]
  const field=patch(x*.0076,v*.0076)
  weather[k]=sat(.51+.465*field+.157*patch(x*.031,v*.031))
  grain[k]=patch((x+field*31)*.037,(v-field*21)*.037)*.77+
           patch(x*.074-.33*field,v*.074+.21*field)*.461+hash(i,j)*.283
 }
}
// Move precipitation over an eight-neighbour stencil. The grid is periodic
// around the lake. Its unequal pitches change with radius. Quantised height
// bins allow a stable, linear-time march in strict descending order.
const bins=new Uint32Array(65537),order=new Uint32Array(count),code=new Uint16Array(count)
for(let j=0,k=0;j<H;j++){
 const u=dx(j),v=dz(j)
 for(let i=0;i<W;i++,k++){
  const fu=(base[i===W-1?k+1-W:k+1]-base[i===0?k-1+W:k-1])/(2*u)
  const fv=(base[j<cells?k+W:k]-base[j>0?k-W:k])/(2*v)
  const s=min(1.65,sqrt(fu*fu+fv*fv))
  slope[k]=s
  h[k]=base[k]+(.087+min(s,.84)*.613)*min(u,v)*grain[k]
  capacity[k]=.59+.821*weather[k]
  code[k]=max(0,min(65535,round((h[k]+11)*64)))
  bins[code[k]+1]++
  highest=max(highest,h[k])
 }
}
for(let i=1;i<bins.length;i++)bins[i]+=bins[i-1]
for(let k=0;k<count;k++)order[bins[code[k]]++]=k
const run=arr(),cuts=arr(),pitches=new Float32Array(H*3)
for(let j=0;j<H;j++){
 pitches[j*3]=1/dx(j);pitches[j*3+1]=1/dz(j)
 pitches[j*3+2]=1/sqrt(dx(j)**2+dz(j)**2)
}
const offsets=new Int32Array(8),w=new Float32Array(8)
let wet=0,area=0,maxCatchment=0
for(let idx=count-1;idx>=0;idx--){
 const k=order[idx],j=floor(k/W),i=k-j*W
 if(base[k]<0||j===0||j===cells)continue
 area++
 const a=code[k],l=i===0?W-1:-1,b=i===W-1?1-W:1
 offsets[0]=l;offsets[1]=b;offsets[2]=-W;offsets[3]=W
 offsets[4]=l-W;offsets[5]=b-W;offsets[6]=l+W;offsets[7]=b+W
 let weight=0
 for(let o=0;o<8;o++){
  const v=max(0,a-code[k+offsets[o]])*pitches[j*3+(o<2?0:o<4?1:2)]
  weight+=w[o]=v*v
 }
 const q=capacity[k]
 if(weight>0){
  const rate=q*.978/weight
  for(let o=0;o<8;o++)if(w[o])capacity[k+offsets[o]]+=rate*w[o]
 }
 const cut=sat((Math.log2(q+.5)-.349)*.142)
 run[k]=cut
 wet+=cut>.5?1:0
 maxCatchment=max(q,maxCatchment)
 const s=sat(.193+1.3*slope[k])
 cuts[k]=h[k]-min(dx(j),dz(j))*(cut*cut*1.095+.264*cut)*s
}
console.log({area,wet,highest,maxCatchment})
// Integrate diffuse sky visibility in eight azimuths, from one cell to
// the far ridge. Fine normal is a residual above the smooth mesh. Store
// slopes in the angular and radial directions, plus channel and sky.
const out=new Uint8Array(count*4)
const marches=[1,2,4,7,12,19,32,53,89]
const normal=x=>round(127.5+127.5*x/sqrt(.49+x*x))
let dark=0
for(let j=0,k=0;j<H;j++){
 const du=dx(j),dv=dz(j),di=sqrt(du*du+dv*dv)
 for(let i=0;i<W;i++,k++){
  const mix0=k*4
  if(base[k]<.01||j<2||j>cells-2){
   out[mix0]=out[mix0+1]=128;out[mix0+3]=255
   continue
  }
  const elevation=cuts[k]
  const L=i===0?k+W-1:k-1,R=i===W-1?k-W+1:k+1
  const mu=(base[R]-base[L])/(du*2),mv=(base[k+W]-base[k-W])/(dv*2)
  const ru=(cuts[R]-cuts[L])/(du*2),rv=(cuts[k+W]-cuts[k-W])/(dv*2)
  const continuous=sat((base[k]-.052)*.181)
  const gu=ru-mu*.965,gv=rv-mv*.965
  let loss=0
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   if(a===0&&b===0)continue
   const width=a===0?dv:b===0?du:di
   let horizon=0
   for(let step=0;step<marches.length;step++){
    const l=marches[step],jj=j+l*b
    if(jj<1||jj>=cells)break
    const px=(i+l*a+W)%W
    const h=cuts[jj*W+px]
    horizon=max(horizon,(h-elevation)/(l*width))
   }
   loss+=horizon/sqrt(1+horizon*horizon)
  }
  const occlusion=sat(loss*.125)
  dark+=occlusion
  out[mix0]=normal(gu*continuous)
  out[mix0+1]=normal(gv*continuous)
  out[mix0+2]=round(255*run[k]*continuous)
  out[mix0+3]=round(255*(1.-occlusion*continuous))
 }
}
console.log('Mean horizon loss',dark/area)
// Duplicate halo in each quadrant so mip levels and taps straddling the
// vertical seam remain continuous. Texel centres are 32.5 and 992.5.
let total=0
function page(a){
 const p=new Uint8Array(n*n*4)
 for(let j=0,k=0;j<n;j++){
  const b=max(0,min(cells,j-edge))*W
  for(let i=0;i<n;i++){
   const t=4*(b+(i-edge+a*cells+W)%W)
   p[k++]=out[t];p[k++]=out[t+1];p[k++]=out[t+2];p[k++]=out[t+3]
  }
 }
 return p
}
const pages=Array.from({length:4},(_,i)=>page(i))
for(let a=0;a<4;a++){
 const p=pages[a],q=pages[(a+1)%4]
 for(let j=0;j<n;j++){
  const k=j*n*4
  for(let i=0;i<8;i++){
   const w=4<<i
   if(w>edge*8)break
   assert.deepEqual(p.subarray(k+cells*4,k+cells*4+w),q.subarray(k,k+w))
  }
 }
 const data=gzipSync(p,{level:7})
 const dest='public/art/watershed'+a+'.bin.gz'
 writeFileSync(dest,data)
 total+=data.length
 console.log(dest,data.length,createHash('sha256').update(data).digest('hex').slice(0,16))
}
console.log('Packed drainage bytes',total)
