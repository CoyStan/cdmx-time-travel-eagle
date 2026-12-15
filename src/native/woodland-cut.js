// Replace the old random clumps at the final range only. The camera can
// circle or look straight down. Every plane stays fixed in object space.
// No new placement or draw and no effect on the physical branches.
import chart from './woodland.json' with {type:'json'}
import {STRIDE,surf,pigmentSlot} from './materials.js'

export function cutSurfaces(pack,v,e){
  const layer=pigmentSlot(surf.woodland)
  if(pack.textures[layer]&&pack.textures[layer]!=='art/woodland.webp')throw Error('Woodland layer in use')
  pack.textures[layer]='art/woodland.webp'
  const f=new Float32Array(v.buffer,v.byteOffset,v.byteLength/4)
  const sn=x=>Math.round(Math.min(1,Math.max(-1,x))*127)
  for(const [species,tree] of chart.trees.entries()){
    const model=pack.models['crown'+species+'7']
    if(!model||model.nv<32||model.ne<48)throw Error('Missing distant crown '+species)
    const {low,high}=tree
    Object.assign(model,{min:low,max:high,nv:32,ne:48,material:surf.woodland})
    const a=model.v*STRIDE
    v.fill(0,a,a+32*STRIDE)
    for(const [plane,[i,j,k,offset]] of tree.planes.entries()){
      const first=4*plane
      for(let l=0;l<4;l++){
        const x=l&1,y=l>>1
        const p=[0,0,0]
        p[i]=x?high[i]:low[i]
        p[j]=y?low[j]:high[j]
        p[k]=offset
        const idx=a+(first+l)*STRIDE
        const normal=p.map((q,axis)=>2*(q-low[axis])/(high[axis]-low[axis])-1)
        normal[1]=(normal[1]-.179)*.802
        normal[k]+=normal[k]<-.12?-.66:.66
        const d=Math.hypot(...normal)
        f.set(p,idx/4)
        for(let m=0;m<3;m++){
          v[idx+12+m]=sn(normal[m]/d)
          v[idx+24+m]=128
        }
        v[idx+15]=sn(Math.max(0,p[1])*.66)
        f[idx/4+4]=(plane+x)*.125
        f[idx/4+5]=(species+y)*.125
        v[idx+27]=surf.woodland
        v.fill(255,idx+36,idx+40)
      }
      e.set([first,first+2,first+1,first+1,first+2,first+3],model.e+plane*6)
    }
  }
}
