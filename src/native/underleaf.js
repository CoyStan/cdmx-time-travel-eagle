// Wind stations have already been read into the contact profiles. The
// smallest shoots use their real pivot in rim and a constant station in
// treeBend. Their spare fourth joint holds two 7-bit light fractions.
import {STRIDE,surf} from './materials.js'
const seven=x=>Math.round(x*(127/255))
export function underleaf(pack,v,input){
  const raw=new DataView(input)
  const words=new DataView(v.buffer,v.byteOffset,v.byteLength)
  if(raw.getUint32(0,true)!==144)throw Error('Tree integration samples')
  let offset=8,meshes=0,points=0
  for(let tree=0;tree<6;tree++)for(let layer=0;layer<5;layer++){
    const name='crown'+tree+layer
    const model=pack.models[name]
    if(!model&&layer===4&&tree===4)continue
    if(!model||model.nv!==raw.getUint32(offset,true))throw Error('Tree integration layout '+name)
    offset+=4
    for(let j=0;j<model.nv;j++){
      const k=STRIDE*(model.v+j)
      const u=raw.getUint8(offset++),w=raw.getUint8(offset++)
      if(layer===4){
        if(!v[k+39]||words.getInt16(k+34,true)<1||(v[k+27]!==surf.blade&&v[k+27]!==surf.bark))throw Error('No growing tip on '+name)
        words.setInt16(k+34,1+seven(u)+(seven(w)<<7),true)
      }else{
        v[k+36]=v[k+38]=u
        v[k+37]=v[k+39]=w
      }
    }
    points+=model.nv;meshes++
  }
  if(offset!==raw.byteLength||meshes!==raw.getUint32(4,true))throw Error('Tree integration length')
  return points
}
