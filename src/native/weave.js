// Preserve the original facial keys, hand poses, visibility tests and
// shadow draws. Add the fitted wrap and strands inside the existing
// opaque and cutout ranges, after surface grouping and fit corrections.
import {STRIDE,surf} from './materials.js'

export function weave(pack,bytes,v,e,v0,e0){
  const size=new DataView(bytes).getUint32(0,true)
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size)))
  if(head.version!==1||head.draws.length!==3||!(head.headValidationMM[1]<.63))
    throw Error('Missing boatman fit')
  let nv=0,ne=0,offset=(size+7)&~3
  const names=['actor40','actor44','actor41']
  for(const [i,draw] of head.draws.entries()){
    const m=pack.models[draw.name]
    if(draw.name!==names[i]||m.behavior!==11||m.nv!==draw.base||draw.nv<1||draw.solid<=0||
        draw.solid>draw.ne||draw.ne%3||draw.solid%3||m.v+m.nv>v.byteLength/STRIDE||m.e+m.ne>e.length)
      throw Error('Recalibrate the cotton band')
    nv+=m.nv+draw.nv
    ne+=m.ne+draw.ne
  }
  const vertices=new Uint8Array(nv*STRIDE),indices=new Uint32Array(ne)
  let pos=0,first=0
  for(const draw of head.draws){
    const m=pack.models[draw.name]
    const vertex=new Uint8Array(bytes,offset,STRIDE*draw.nv)
    const tri=new Uint32Array(bytes,offset+vertex.byteLength,draw.ne)
    offset+=vertex.byteLength+tri.byteLength
    vertices.set(v.subarray(STRIDE*m.v,STRIDE*(m.v+m.nv)),pos*STRIDE)
    vertices.set(vertex,(pos+m.nv)*STRIDE)
    const old=m.opaqueLength??(m.cutout?0:m.ne)
    indices.set(e.subarray(m.e,m.e+old),first)
    indices.set(e.subarray(m.e+old,m.e+m.ne),first+old+draw.solid)
    for(let k=0;k<tri.length;k++){
      const idx=tri[k]
      const cotton=k<draw.solid
      if(idx>=draw.nv||vertex[idx*STRIDE+27]!== (cotton?surf.loom:surf.tress))
        throw Error('Mixed cotton and hair')
      indices[first+(cotton?old:m.ne)+k]=m.nv+idx
    }
    m.v=v0+pos
    m.e=e0+first
    m.nv+=draw.nv
    m.ne+=draw.ne
    m.cutout=old+draw.solid<m.ne
    if(m.cutout)m.opaqueLength=old+draw.solid
    m.min=m.min.map((x,j)=>Math.min(x,draw.lo[j]))
    m.max=m.max.map((x,j)=>Math.max(x,draw.hi[j]))
    pos+=m.nv
    first+=m.ne
  }
  if(offset!==bytes.byteLength)throw Error('Incomplete head wrap')
  return {vertices,indices,v0,e0}
}
