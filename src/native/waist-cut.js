// Dress the seated seller in pelvis space. Cross-sections measured
// on the posed body include the shins tucked under the back panel.
// Warp the existing cloth before animation, preserving its cut and UVs.
import {STRIDE,surf} from './materials.js'
const {max,min,hypot,round}=Math
const sat=x=>max(0,min(x,1))
const smooth=t=>t*t*(3-2*t)
const slope=(t,length)=>6*t*(1-t)/length
export function cutSurfaces(pack,bytes){
  const hip=pack.performers?.[11]?.[0]
  if(!hip)return
  const f=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4)
  const joints=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.length/2)
  const n=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length)
  let count=0
  for(let lod=0;lod<=3;lod++){
    const m=pack.models['actor11'+lod]
    if(!m)continue
    for(let i=m.v;i<m.v+m.nv;i++){
      const b=i*STRIDE,p=b/4,w=b/2+14
      if(bytes[b+27]!==surf.brocade||joints[w]!==1023||joints[w+1]||joints[w+2]||joints[w+3])continue
      if(f[p+4]<7.98||f[p+4]>9.02)continue
      const x=f[p]-hip[0],y=f[p+1]-hip[1],z=f[p+2]-hip[2]
      const side=sat((y+.096)/.122),band=sat((y+.026)/.116)
      const rear=sat((.004-y)/.113),fold=sat((-.047-z)/.137)
      const front=sat((z-.006)/.122)
      const dx=1+.121*smooth(side)
      const dz=.017*smooth(band)*smooth(front)-.056*smooth(rear)*smooth(fold)
      const dxdy=.121*x*slope(side,.122)
      const dzdy=.017*slope(band,.116)*smooth(front)+.056*slope(rear,.113)*smooth(fold)
      const dzdz=1+.017*smooth(band)*slope(front,.122)+.056*smooth(rear)*slope(fold,.137)
      f[p]=x*dx+hip[0]
      f[p+2]+=dz
      const nx=n[b+12]/dx,nz=n[b+14]/dzdz,ny=n[b+13]-nx*dxdy-nz*dzdy
      const mag=hypot(nx,ny,nz)
      if(mag>0){
        n[b+12]=round(nx*127/mag)
        n[b+13]=round(ny*127/mag)
        n[b+14]=round(nz*127/mag)
      }
      // Follow the lumbar flex at the upper selvage. Keep the lap
      // and hem seated even while turning away from a close pass.
      const rise=round((583+156*smooth(front))*smooth(sat((y+.053)/.14)))
      if(rise>0){joints[w]=1023-rise;joints[w+1]=1024+rise}
      count++
    }
  }
  pack.seatedFit=count
}
