import {STRIDE,surf} from './materials.js'
// The eye, photograph, reflection and four lighting views have different
// pixel footprints. Re-index the SAME vertices on the original surface
// grids. This preserves weights, material boundaries, follicle motion,
// UVs and the exact location of every flight tip without vertex copies.
// Output arrays are appended to the existing GPU index buffer on upload.
const {min,abs,max,ceil,round}=Math
function subdivisions(name,m,n,layer,level,k){
  const coarse=level>1
  if(name==='head'){
    if(m===1)return null // < 200 microns
    if(layer===surf.down){
      if(coarse&&k%3!==1)return null
      return [min(2,m),min(n,coarse?1:2)]
    }
    if(layer===surf.cornea)return coarse?null:[12,5]
    const d=coarse?9:4
    return [max(coarse?5:7,ceil(m/d)),max(3,ceil(n/d))]
  }
  if(name==='feet'){
    if(m===8||m===4&&coarse)return null
    const d=coarse?5:3
    return [max(4,ceil(m/d)),max(4,ceil(n/d))]
  }
  if(name==='tail'){
    if(m===6||m===1)return null
    if(m===16)return coarse?[4,10]:[8,26]
    return coarse?[4,9]:[6,17]
  }
  if(name==='wings'){
    if(m===1)return null
    if(layer===surf.covert)return coarse?[28,6]:[58,14]
    if(layer===surf.down){
      if(coarse||k%2)return null
      return [2,2]
    }
    if(m===7)return null // shaft
    if(m===10||m===16&&(n===46||n===54))return coarse?[4,10]:[8,n===54?27:23]
    if(m===20)return coarse?[8,14]:[12,21]
    if(n>8)return coarse?[2,5]:[4,8]
    return coarse?[2,3]:[2,5]
  }
  if(name==='mantle'){
    if(layer===surf.down&&coarse)return null
    if(m===24)return coarse?[8,13]:[14,21]
    return coarse?[2,3]:[2,5]
  }
  throw Error('Unexpected plumage mesh '+name)
}
export function flightDetail(pack,v){
  const faces=[]
  const extra={}
  for(const [name,model] of Object.entries(pack.models)){
    const {grids}=model
    if(!grids||model.behavior!==1)continue
    for(let level=1;level<=2;level++){
      const start=faces.length
      let at=0
      for(let k=0;k<grids.length;k+=2){
        const invert=grids[k]<0
        const m=abs(grids[k]),n=grids[k+1],stride=m+1
        const mat=v[(model.v+at)*STRIDE+27]
        const dims=subdivisions(name,m,n,mat,level,k/2)
        const root=at
        at+=stride*(n+1)
        if(!dims)continue
        const w=min(m,dims[0]),h=min(n,dims[1])
        // At chase size retain both sides of a parted vane. A regular
        // decimation skips one of the two edges and sews it shut.
        const cut=level===1&&model.clefts?.[k/2]
        let rows
        if(cut){
          const [line]=cut
          const set=new Set([line,line+1])
          for(let j=0;j<=h;j++)set.add(round(j*n/h))
          rows=[...set].sort((a,b)=>a-b)
        }
        const index=(i,j)=>root+(cut?rows[j]:round(j*n/h))*stride+round(i*m/w)
        const height=cut?rows.length-1:h
        for(let j=0;j<height;j++)for(let i=0;i<w;i++){
          if(cut&&rows[j]===cut[0]){
            const fork=m/2+cut[1]
            if(cut[1]>0?round(i*m/w)>=fork:round((i+1)*m/w)<=fork)continue
          }
          const a=index(i,j),b=index(i+1,j),c=index(i+1,j+1),d=index(i,j+1)
          if(invert)faces.push(a,c,b,a,d,c)
          else faces.push(a,b,c,a,c,d)
        }
      }
      if(model.nv!==at)throw Error('Incomplete feather grids for '+name)
      extra[name+'_'+level]={v:model.v,nv:model.nv,e:start,ne:faces.length-start,min:model.min,
        max:model.max,material:model.material,behavior:1,variant:level,master:name}
    }
  }
  return {extra,index:Uint32Array.from(faces)}
}
