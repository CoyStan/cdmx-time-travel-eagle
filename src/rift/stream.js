// @ts-check
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {unpackCity,reuseVertices} from './pack.js'
import {cityBounds} from './visibility.js'
import {horizonIndices} from './horizon.js'
import {roofGrid} from './space.js'

export async function decodeCity(pack,data){
  await MeshoptDecoder.ready
  const vertices=new Uint8Array(pack.nv*pack.stride),indices=new Uint32Array(pack.ni)
  const boxes=unpackCity(MeshoptDecoder,pack,data,vertices,new Uint8Array(indices.buffer))
  reuseVertices(pack.batches,vertices,indices)
  const bounds=cityBounds(pack,vertices,indices)
  const far=horizonIndices(pack,vertices,indices,bounds)
  return {heroes:pack.heroes,bounds,vertices,indices,far,boxes,grid:roofGrid(boxes)}
}

// Some static hosts send Content-Encoding: gzip and the browser has
// already expanded the response. Inspect the bytes before inflating.
export async function readCity(response,pack,progress){
  if(!response.ok)throw Error('City download failed ('+response.status+')')
  const data=new Uint8Array(pack.bytes.reduce((n,b)=>n+b,0))
  const total=Number(response.headers.get('content-length'))
  let received=0,used=0
  const input=response.body.pipeThrough(new TransformStream({transform(chunk,controller){
    received+=chunk.length
    if(total)progress(Math.min(1,received/total))
    controller.enqueue(chunk)
  }}))
  const [header,body]=input.tee()
  const reader=header.getReader()
  const prefix=[]
  while(prefix.length<2){
    const {value,done}=await reader.read()
    if(done)break
    prefix.push(...value.subarray(0,2))
  }
  reader.cancel()
  const stream=prefix[0]===31&&prefix[1]===139?body.pipeThrough(new DecompressionStream('gzip')):body
  const chunks=stream.getReader()
  for(;;){
    const {value,done}=await chunks.read()
    if(done)break
    data.set(value,used)
    used+=value.length
  }
  if(used!==data.length)throw Error('Incomplete city download')
  return data
}
