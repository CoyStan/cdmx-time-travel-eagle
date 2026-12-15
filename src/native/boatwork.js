// Keep geometry in the production boat draw. Each extra stem is in the
// real hull frame and on the same freight slot as its heavy tied bundle.
// Run after fragmentation so only the original shell generates planks.
import {STRIDE,role} from './materials.js'
import {cargoParts} from './cargo-parts.js'

export function boatwork(pack,bytes,v,e,v0,e0){
  const size=new DataView(bytes).getUint32(0,true)
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size)))
  if(head.version!==1||head.draws.length!==3||cargoParts[2].parts[0][0]!=='bundle'||!(head.fitM<.00015))
    throw Error('Boatman and reed load out of register')
  let nv=0,ne=0,offset=(size+7)&~3
  for(const [i,draw] of head.draws.entries()){
    const m=pack.models[draw.name]
    if(draw.name!=='dugout2'+i||m.behavior!==role.boat||draw.old!==m.nv||
      draw.ne%3||draw.nv<1||m.v+m.nv>v.byteLength/STRIDE||m.e+m.ne>e.length)
      throw Error('Reindex the carrier')
    nv+=m.nv+draw.nv
    ne+=m.ne+draw.ne
  }
  const vertices=new Uint8Array(nv*STRIDE)
  const indices=new Uint32Array(ne)
  let pos=0,first=0
  for(const draw of head.draws){
    const m=pack.models[draw.name]
    const cargo=new Uint8Array(bytes,offset,STRIDE*draw.nv)
    offset+=cargo.byteLength
    const tri=new Uint32Array(bytes,offset,draw.ne)
    offset+=tri.byteLength
    vertices.set(v.subarray(STRIDE*m.v,STRIDE*(m.v+m.nv)),pos*STRIDE)
    vertices.set(cargo,(pos+m.nv)*STRIDE)
    indices.set(e.subarray(m.e,m.e+m.ne),first)
    for(let j=0;j<tri.length;j++){
      if(tri[j]>=draw.nv)throw Error('Invalid cut on the bound reeds')
      indices[first+m.ne+j]=m.nv+tri[j]
    }
    m.v=v0+pos
    m.e=e0+first
    m.nv+=draw.nv
    m.ne+=draw.ne
    m.min=m.min.map((x,j)=>Math.min(x,head.low[j]))
    m.max=m.max.map((x,j)=>Math.max(x,head.high[j]))
    pos+=m.nv
    first+=m.ne
  }
  if(offset!==bytes.byteLength)throw Error('Incomplete boatwork')
  return {vertices,indices,v0,e0}
}
