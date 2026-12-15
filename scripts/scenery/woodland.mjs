// Reduce a distant tree to a small volume of real foliage. No view-aligned
// billboards. The orthogonal slices retain parallax and the full crown
// over a bank or climb. The near meshes still own contact and wind.
import {createCanvas,loadImage,ImageData} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {STRIDE} from '../../src/native/materials.js'

const {min,max,round,floor,ceil,abs}=Math
const hash=b=>createHash('sha256').update(b).digest('hex')
const art='public/art/',input=readFileSync(art+'sculpt.bin.gz')
const file=gunzipSync(input)
const size=file.readUInt32LE(0)
const pack=JSON.parse(file.subarray(4,4+size))
const start=(size+7)&~3
const faces=new Uint32Array(file.buffer,file.byteOffset+start+pack.nv*STRIDE,pack.ne)
const texture=await loadImage(readFileSync(art+'canopy.webp'))
const wd=texture.width,ht=texture.height
const ctx=createCanvas(wd,ht).getContext('2d')
ctx.drawImage(texture,0,0)
const pixels=ctx.getImageData(0,0,wd,ht).data
const srgb=Array.from({length:256},(_,j)=>j/255<=.04045?j/(12.92*255):Math.pow((j/255+.055)/1.055,2.4))
const compress=c=>round(255*min(1,c<=.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055))
const step=192,ss=3,res=step*ss,side=step*8
const paint=new Uint8ClampedArray(side*side*4)
function read(model){
 const {v,nv,e,ne}=model
 const p=[]
 for(let i=0;i<nv;i++){
   const j=start+(v+i)*STRIDE
   const val=k=>file.readFloatLE(j+k)
   const col=k=>Math.pow(file[j+24+k]/127.5,2)
   p.push([val(0),val(4),val(8),val(16),val(20),col(0),col(1),col(2)])
 }
 return {p,f:faces.subarray(e,e+ne)}
}
function makeTree(t){
 const branch=read(pack.models['crown'+t+5])
 const leaf=read(pack.models['crown'+t+6])
 const low=[],high=[],centroid=[]
 for(let i=0;i<3;i++){
   const values=leaf.p.concat(branch.p).map(p=>p[i])
   low.push(min(...values)-.0024)
   high.push(max(...values)+.0024)
   centroid.push((high[i]+low[i])*.5)
 }
 const top=[]
 for(const [u,v,w,count] of [[0,1,2,3],[2,1,0,3],[0,2,1,2]]){
   const render=Array.from({length:count},()=>new Float32Array(res*res*4))
   const origin=w===1?min(...leaf.p.map(p=>p[w])):low[w]
   const spacing=(high[w]-origin)/count
   // Separate each broad coordinate plane in depth. Project leaflets
   // as cutouts in their actual UV frames, with a conservative filter
   // at this scale. Keep the trunk intact in both upright projections.
   function rasterize({p,f},lignin){
     const mesh=p.map(x=>[(x[u]-low[u])/(high[u]-low[u])*res,(high[v]-x[v])/(high[v]-low[v])*res,...x])
     for(let k=0;k<f.length;k+=3){
       const a=mesh[f[k]],b=mesh[f[k+1]],c=mesh[f[k+2]]
       const x0=max(0,floor(min(a[0],b[0],c[0]))),x1=min(res,ceil(max(a[0],b[0],c[0])))
       const y0=max(0,floor(min(a[1],b[1],c[1]))),y1=min(res,ceil(max(a[1],b[1],c[1])))
       const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1]
       const det=dx*ey-dy*ex
       if(abs(det)<.0001)continue
       for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
         const x=i+.5-a[0],y=j+.5-a[1],s=(x*ey-y*ex)/det,r=(y*dx-x*dy)/det
         if(min(r,s)<0||r+s>1)continue
         const interpolate=h=>(1-r-s)*a[h]+s*b[h]+r*c[h]
         const depth=interpolate(w+2)
         const channel=render[min(count-1,max(0,floor((depth-origin)/spacing)))]
         const at=4*(res*j+i)
         if(lignin){
           channel[at]=.073;channel[at+1]=.048;channel[at+2]=.036
           channel[at+3]=1
           continue
         }
         const uv=4*(floor(interpolate(5)*wd)+wd*floor(interpolate(6)*ht))
         if(pixels[uv+3]<81)continue
         const weight=channel[at+3]++
         for(let rgb=0;rgb<3;rgb++){
           const tone=srgb[pixels[uv+rgb]]*interpolate(7+rgb)
           channel[at+rgb]+=(tone-channel[at+rgb])/(weight+1)
         }
       }
     }
   }
   if(w!==1)rasterize(branch,true)
   rasterize(leaf,false)
   for(const [l,plane] of render.entries()){
     const tile_x=top.length*step,tile_y=t*step
     let area=0
     for(let y=0;y<step;y++)for(let x=0;x<step;x++){
       let count=0,red=0,green=0,blue=0
       for(let a=0;a<ss;a++)for(let b=0;b<ss;b++){
         const k=((y*ss+a)*res+x*ss+b)*4
         if(!plane[k+3])continue
         count++;red+=plane[k];green+=plane[k+1];blue+=plane[k+2]
       }
       if(!count)continue
       const index=(tile_x+x+(tile_y+y)*side)*4
       paint[index]=compress(red/count)
       paint[index+1]=compress(green/count)
       paint[index+2]=compress(blue/count)
       paint[index+3]=round(count*255/(ss*ss))
       area+=count
     }
     assert(area>150)
     const z=origin+(l+.5)*spacing
     top.push([u,v,w,z])
   }
 }
 assert.equal(top.length,8)
 return {low,high,planes:top}
}
const trees=Array.from({length:6},(_,t)=>makeTree(t))
const canvas=createCanvas(side,side)
canvas.getContext('2d').putImageData(new ImageData(paint,side,side),0,0)
const surface=canvas.toBuffer('image/webp',97)
const meta={hash:hash(surface),source:hash(input),trees}
writeFileSync(art+'woodland.webp',surface)
writeFileSync('src/native/woodland.json',JSON.stringify(meta,(k,x)=>Number.isFinite(x)?+x.toFixed(7):x,1)+'\n')
console.log('Six oriented tree volumes, eight planes each',surface.length,meta.hash)
