// Assemble a graphics-only overlay on the gameplay library. Keep model
// names and all contact samples from the receiving build. Never write
// into either input. Both streams contain little-endian, mesh-local indices.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const stride=40
export function unpack(path){
  const bytes=gunzipSync(readFileSync(path))
  const size=bytes.readUInt32LE(),base=(size+7)&~3
  const lib=JSON.parse(bytes.toString('utf8',4,4+size))
  assert.equal(lib.version,1)
  const start=base+stride*lib.nv
  assert.equal(bytes.length,start+lib.ne*4)
  function part(name){
    const m=lib.models[name]
    assert(m,'Missing '+name+' in '+path)
    return {m,v:bytes.subarray(base+stride*m.v,base+stride*(m.v+m.nv)),e:bytes.subarray(start+4*m.e,start+4*(m.e+m.ne))}
  }
  return {lib,part,path}
}
export function pack(file,header,entries){
  const models={},vertices=[],elements=[]
  let nv=0,ne=0
  for(const [name,{m,v,e}] of entries){
    assert.equal(v.length,m.nv*stride)
    assert.equal(e.length,m.ne*4)
    assert(!models[name])
    models[name]={...m,v:nv,e:ne}
    vertices.push(v);elements.push(e)
    nv+=m.nv;ne+=m.ne
  }
  const raw=Buffer.from(JSON.stringify({...header,nv,ne,models}))
  const head=Buffer.alloc((raw.length+7)&~3)
  head.writeUInt32LE(raw.length);raw.copy(head,4)
  const result=gzipSync(Buffer.concat([head,...vertices,...elements]),{level:5})
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,result,{flag:'wx'})
  return {nv,triangles:ne/3,bytes:result.length}
}
export const contracts=['contact','shafts','head','feet','tips','tail']
export function assembleArt({original,dressed,city,out,substitute=()=>false}){
  if(existsSync(out))throw Error('Specify a fresh file for the art overlay')
  const native=unpack(original)
  const bird=unpack(dressed)
  const scenery=city?unpack(city):null
  const m=native.lib.models.wings,b=bird.lib.models.wings
  assert.deepEqual(b.shafts,m.shafts,'Mismatched joint bank. Rebuild with --plumage --fit-joint and the correct reference.')
  assert.deepEqual(b.feet,m.feet,'Talon offsets differ')
  assert.equal(b.tips.length,14)
  const draw=Object.keys(native.lib.models)
  for(const name of Object.keys(scenery?.lib.models||{})){
    if(substitute(name)&&!native.lib.models[name])draw.push(name)
  }
  const changes=[]
  const entries=draw.map(name=>{
    const take=bird.lib.models[name]?bird:scenery&&substitute(name)?scenery:native
    const part=take.part(name)
    if(name==='wings')for(const field of contracts)part.m[field]=m[field]
    if(take!==native)changes.push(name)
    return [name,part]
  })
  const header={...native.lib,details:{...native.lib.details,...bird.lib.details},textures:{...native.lib.textures,...bird.lib.textures}}
  return {changes,...pack(out,header,entries)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [original,dressed,out]=process.argv.slice(2)
  if(!out)throw Error('Supply original, fitted bird, output')
  console.log(JSON.stringify(assembleArt({original,dressed,out}),null,2))
}
