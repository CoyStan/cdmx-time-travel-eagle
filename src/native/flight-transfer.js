import {fetchAsset} from './fetch-asset.js'
import {unpackPage} from './unpack-page.js'

// Read network bytes before inflate. A 100 MB city should visibly move the bar
// with the first packet, even when the browser has no Content-Length.
export async function readPart(response,part,advance){
  if(!response.ok)throw Error(part.file+' '+response.status)
  let body=response.body
  const meter=new TransformStream({transform(chunk,controller){
    advance(chunk.byteLength)
    controller.enqueue(chunk)
  }})
  body=body.pipeThrough(meter)
  if(part.raw&&!/gzip/i.test(response.headers.get('content-encoding')||'')){
    body=body.pipeThrough(new DecompressionStream('gzip'))
  }
  const bytes=new Uint8Array(part.raw||part.wire)
  const reader=body.getReader()
  let offset=0
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    if(offset+value.byteLength>bytes.length){
      await reader.cancel()
      throw Error('Unexpected size for '+part.file)
    }
    bytes.set(value,offset)
    offset+=value.length
  }
  if(offset!==bytes.length)throw Error('Incomplete download of '+part.file)
  return bytes
}

// Issue a bounded number of requests across geometry, sky and materials.
// On-demand reads jump ahead of speculative work. No transport is issued
// twice, and each consumed buffer leaves the cache immediately.
export function streamAssets(files,base,progress,decoder,request=fetchAsset,parallel=8){
  const entries=Object.entries(files)
  const total=entries.reduce((n,[,parts])=>n+parts.reduce((s,p)=>s+p.wire,0),0)
  let received=0,running=0
  const queue=[],store=new Map()
  function pump(){
    while(running<parallel&&queue.length){
      const item=queue.shift()
      running++
      load(item).then(item.resolve,item.reject).finally(()=>{running--;pump()})
    }
  }
  async function load({part,group,offset}){
    const res=await request(base+part.file)
    let counted=0
    const advance=n=>{
      const delta=Math.min(n,part.wire-counted)
      counted+=delta;received+=delta
      progress(received,total)
    }
    const bytes=await readPart(res,part,advance)
    advance(part.wire-counted)
    if(!part.segments)return bytes
    const codec=await decoder
    group.output??=new Uint8Array(group.size)
    unpackPage(codec,part,bytes,group.output.subarray(offset,offset+part.decoded))
  }
  for(const [name,parts] of entries){
    const group={name,size:0}
    const tasks=parts.map(part=>{
      const task=new Promise((resolve,reject)=>{
        queue.push({part,group,offset:group.size,resolve,reject})
      })
      group.size+=part.decoded||0
      return task
    })
    const ready=Promise.all(tasks).then(values=>group.output||values[0])
    // Consume a failed speculative read when the scene asks for its file.
    ready.catch(()=>{})
    store.set(name,ready)
  }
  const first=['art/sculpt.bin.gz','art/valley.bin.gz','art/dialogue.bin.gz',
    'art/contour.bin.gz','art/underleaf.bin.gz','env/sky.jpg']
  function priority({group:{name}}){
    const at=first.indexOf(name)
    if(at>=0)return at
    if(name.includes('aperture'))return 6
    if(name.endsWith('.gz'))return 7
    return 8
  }
  queue.sort((a,b)=>priority(a)-priority(b)||b.part.wire-a.part.wire)
  progress(0,total)
  pump()
  return name=>{
    const ready=store.get(name)
    if(!ready)return
    store.delete(name)
    const urgent=queue.filter(item=>item.group.name===name)
    if(urgent.length){
      for(const item of urgent)queue.splice(queue.indexOf(item),1)
      queue.unshift(...urgent)
    }
    return ready
  }
}
