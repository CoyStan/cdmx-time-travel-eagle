// Convert the web edition to independently fetchable, lossless mesh pages.
// The standalone edition still embeds the original .bin.gz files.
import {readFileSync,writeFileSync,mkdirSync,readdirSync,statSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {MeshoptEncoder as encoder} from 'meshoptimizer/encoder'
import {MeshoptDecoder as decoder} from 'meshoptimizer/decoder'
import {STRIDE} from '../src/native/materials.js'
import {unpackPage} from '../src/native/unpack-page.js'

// A header, interleaved vertices, exact index sequence and optional records.
// Triangle-list compression can rotate a triangle. Use index sequences here
// so face order and every animated attribute survive byte for byte.
function meshPages(raw,offset,header,save){
  const pages=[]
  let segments=[],buffers=[],packed=0,decoded=0
  function flush(){
    if(!packed)return
    const page=Buffer.concat(buffers)
    const wire=gzipSync(page,{level:6})
    const file=save(wire)
    const record={file,wire:wire.length,raw:page.length,decoded,segments}
    const out=Buffer.allocUnsafe(decoded)
    unpackPage(decoder,record,gunzipSync(wire),out)
    if(!out.equals(raw.subarray(offset-decoded,offset)))throw Error('Geometry changed in '+file)
    pages.push(record)
    segments=[];buffers=[];packed=decoded=0
  }
  function append(stride,bytes){
    if(!bytes)return
    if(packed+bytes>12*1024*1024)flush()
    const input=raw.subarray(offset,offset+bytes)
    const result=stride===STRIDE?encoder.encodeVertexBuffer(input,bytes/stride,stride):
      stride===4?encoder.encodeIndexSequence(input,bytes/stride,stride):input
    buffers.push(result)
    segments.push([stride,bytes,result.length])
    decoded+=bytes;packed+=result.length;offset+=bytes
  }
  const start=(raw.readUInt32LE()+7)&~3
  append(0,start)
  for(const [stride,count,step] of [[STRIDE,header.nv,290000],[4,header.ne,1450000]]){
    for(let i=0;i<count;i+=step)append(stride,Math.min(count-i,step)*stride)
  }
  append(0,raw.length-offset)
  flush()
  if(offset!==raw.length)throw Error('Incomplete mesh')
  return pages
}

export async function flightAssets(root){
  await Promise.all([encoder.ready,decoder.ready])
  mkdirSync(root+'flight',{recursive:true})
  const files={}
  let before=0,after=0
  for(const dir of ['art','env']){
    for(const name of readdirSync(root+dir).sort()){
      if(!/\.(?:jpg|webp|png|gz)$/.test(name)||name==='alto.bin.gz')continue
      const file=dir+'/'+name
      const wire=statSync(root+file).size
      if(!name.endsWith('.gz')){files[file]=[{file,wire}];continue}
      const gzip=readFileSync(root+file)
      const bytes=gzip.readUInt32LE(gzip.length-4)
      files[file]=[{file,wire,raw:bytes}]
      if(wire<750000)continue
      const raw=gunzipSync(gzip)
      const n=raw.readUInt32LE()
      if(n>raw.length-4||raw[4]!==123)continue
      let header
      try{header=JSON.parse(raw.subarray(4,4+n))}catch{continue}
      if(header.version!==1||!header.models||!header.nv||!header.ne)continue
      const expected=((n+7)&~3)+header.nv*STRIDE+header.ne*4+(header.count||0)*112
      if(expected!==raw.length)continue
      const pages=meshPages(raw,0,header,data=>{
        const hash=createHash('sha256').update(data).digest('hex').slice(0,16)
        const path='flight/'+name.split('.')[0]+'-'+hash+'.bin.gz'
        writeFileSync(root+path,data)
        return path
      })
      files[file]=pages
      before+=wire;after+=pages.reduce((n,p)=>n+p.wire,0)
    }
  }
  console.log('Verified lossless mesh transfer:',before,'→',after,'bytes')
  return files
}
