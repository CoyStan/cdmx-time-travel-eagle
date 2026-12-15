// Distances come from orthographic intersections with the neutral head.
// Apply before animation, preserving each point's lid and expression keys.
import arches from './arches.json' with {type:'json'}
import {STRIDE,surf} from './materials.js'
export function cutSurfaces(pack,v){
  const f=new Float32Array(v.buffer,v.byteOffset,v.byteLength/4)
  let hairs=0
  for(let i=0;i<arches.length;i++){
    const [count,bed,threads,encoded]=arches[i]
    const m=pack.models['actor'+i+'0']
    if(!m||m.nv!==count)continue
    const first=m.v+bed,root=m.v+threads
    if(v[first*STRIDE+27]!==surf.eyes||v[root*STRIDE+27]!==surf.tress)continue
    const data=atob(encoded)
    const shift=k=>(data.charCodeAt(k)-160)*.000025
    const stride=STRIDE/4
    for(let j=0;j<126;j++)f[(first+j)*stride+2]+=shift(j)
    for(let j=126,p=root*stride+2;j<data.length;j+=3,p+=5*stride){
      // Each pair of points has one depth, keeping the projected taper.
      f[p]+=shift(j)
      f[p+stride]+=shift(j)
      f[p+2*stride]+=shift(j+1)
      f[p+3*stride]+=shift(j+1)
      f[p+4*stride]+=shift(j+2)
      hairs++
    }
  }
  pack.fittedBrows=hairs
}
