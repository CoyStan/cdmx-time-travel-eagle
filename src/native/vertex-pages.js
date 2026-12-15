import {STRIDE} from './materials.js'

// Indices are local to each model. Preserve the logical address used for
// cutting, rigging and exporting. Rebase only the indirect draw arguments.
// Stock seams and pottery handles are addressed past their source model's
// end, so keep all of the shared sculpt data in one indivisible range.
export function vertexPages(models,core,districts,maxBytes){
  const size=a=>a.reduce((n,s)=>n+s.byteLength,0)/STRIDE
  const shared=size(core),total=shared+size(districts)
  const capacity=Math.floor(maxBytes/STRIDE)
  if(!(capacity>0)||shared>capacity)throw Error('Shared sculpture exceeds the device vertex limit')
  const items=Object.values(models).sort((a,b)=>a.v-b.v)
  // Protect overlapping levels of detail as one span. Adjacent models
  // are independent, even inside a district larger than one GPU buffer.
  const spans=[{start:0,end:shared}]
  for(const m of items){
    const end=m.v+m.nv
    if(!Number.isInteger(m.v)||!Number.isInteger(end)||m.v<0||end<m.v||end>total)
      throw Error('Invalid vertex range for '+m.name)
    const tail=spans.at(-1)
    if(m.v<tail.end)tail.end=Math.max(tail.end,end)
    else spans.push({start:m.v,end})
  }
  const pages=[]
  let first=0,i=0
  while(first<total){
    let end=Math.min(first+capacity,total)
    while(i<spans.length&&spans[i].end<=end)i++
    if(i<spans.length)end=Math.min(end,spans[i].start)
    if(end<=first)throw Error('Model exceeds the device vertex limit at '+first)
    pages.push({start:first,end,bytes:(end-first)*STRIDE,streams:[]})
    first=end
  }
  i=0
  for(const m of items){
    while(m.v>=pages[i].end&&i+1<pages.length)i++
    m.vertexPage=i
    m.vertexOffset=m.v-pages[i].start
  }
  // Slice the upload views in place, never allocate a second world.
  let pos=0
  i=0
  for(const stream of [...core,...districts]){
    let at=0
    while(at<stream.byteLength){
      const p=pages[i]
      const n=Math.min(stream.byteLength-at,p.end*STRIDE-pos)
      p.streams.push(new Uint8Array(stream.buffer,stream.byteOffset+at,n))
      pos+=n
      at+=n
      if(pos===p.end*STRIDE)i++
    }
  }
  return pages
}
