// Packed goods are rigid on the chest, with zero weight in the other
// three lanes. Store a one-based item number in an unused bone index.
// Its weight stays zero. Only cuts in the clay need additional corners.
import {packs} from './pack-parts.js'
import {STRIDE} from './materials.js'

export function packGeometry(pack,vertices,faces,first){
  let size=0
  for(const kind in packs)for(const [lod,,,extra] of packs[kind].layers)
    if(pack.models['actor'+kind+lod])size+=extra
  const surplus=new Uint8Array(size*STRIDE)
  const base=new DataView(vertices.buffer,vertices.byteOffset,vertices.byteLength)
  const seam=new DataView(surplus.buffer)
  let used=0
  for(const kind in packs){
    const form=packs[kind]
    for(const [lod,nv,n,extra,data] of form.layers){
      const name='actor'+kind+lod,m=pack.models[name]
      if(!m)continue
      if(nv!==m.nv||m.ne!==n*3)throw Error('Reindex the carried goods on '+name)
      const labels=atob(data),start=used
      const split=new Map()
      let at=0
      for(let i=0;i<labels.length;){
        const id=labels.charCodeAt(i++)
        let count=0,shift=0,v
        do{v=labels.charCodeAt(i++);count|=(v&127)<<shift;shift+=7}while(v>=128)
        const next=at+3*count
        if(!count||next>m.ne||id>form.parts.length||id>31)throw Error('Invalid pack label on '+name)
        if(id)for(let j=at;j<next;j++){
          const k=faces[m.e+j],p=STRIDE*(m.v+k)
          const slot=base.getUint16(p+32,true)
          if(!slot){
            if(base.getUint16(p+28,true)!==3071||base.getUint16(p+30,true)||base.getUint16(p+34,true))
              throw Error('Carried goods changed on '+name)
            base.setUint16(p+32,id<<10,true)
          }else if(slot!==(id<<10)){
            const key=k*32+id
            let index=split.get(key)
            if(index==null){
              const to=used*STRIDE
              surplus.set(vertices.subarray(p,p+STRIDE),to)
              seam.setUint16(to+32,id<<10,true)
              index=first+used++-m.v
              split.set(key,index)
            }
            faces[m.e+j]=index
          }
        }
        at=next
      }
      if(at!==m.ne||used-start!==extra)throw Error('Check pack cuts for '+name)
    }
  }
  return surplus
}
