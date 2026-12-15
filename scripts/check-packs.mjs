// Check every triangle after surface sorting and fracture seam upload.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {STRIDE} from '../src/native/materials.js'
import {packs} from '../src/native/pack-parts.js'
import {packGeometry} from '../src/native/pack-mesh.js'
import {groupSurfaces} from '../src/native/levels.js'

const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const n=bytes.readUInt32LE(0),pack=JSON.parse(bytes.toString('utf8',4,n+4))
const v=bytes.subarray((n+7)&~3)
const f=new Uint32Array(v.buffer,v.byteOffset+STRIDE*pack.nv,pack.ne)
const meshes=Object.entries(pack.models).filter(([name])=>/^actor[067][0-4]$/.test(name))
groupSurfaces(Object.fromEntries(meshes),v,f)
const before=new Map(meshes.map(([name,m])=>[name,{
  p:Buffer.from(v.subarray(STRIDE*m.v,STRIDE*(m.v+m.nv))),
  e:f.slice(m.e,m.e+m.ne)
}]))
const offset=12345+pack.nv
const extra=Buffer.from(packGeometry(pack,v,f,offset))
let seams=0
const result={}
for(const [name,m] of meshes){
  const [kind,lod]=name.slice(5).split('').map(Number)
  const {p,e}=before.get(name)
  const {parts}=packs[kind]
  const originals=Buffer.alloc(STRIDE)
  const labels=new Set()
  const seen=new Set()
  let changed=0,tagged=0
  for(let i=0;i<m.ne;i+=3){
    let first=-1
    for(let j=i;j<i+3;j++){
      const orig=e[j]*STRIDE
      const k=m.v+f[m.e+j]
      const source=k>=offset?extra:v
      const a=(k>=offset?k-offset:k)*STRIDE
      const tag=source.readUInt16LE(a+28)===3071&&!source.readUInt16LE(a+30)&&
        !source.readUInt16LE(a+34)&&!(source.readUInt16LE(a+32)&1023)?source.readUInt16LE(a+32)>>10:0
      if(!tag){
        assert.equal(f[m.e+j],e[j])
        assert.ok(p.compare(source,a,a+STRIDE,orig,orig+STRIDE)===0)
      }else{
        assert.ok(tag<=parts.length)
        if(k>=offset)seen.add(k)
        if(j===i)tagged++
        labels.add(tag)
        source.copy(originals,0,a,a+STRIDE)
        originals.writeUInt16LE(0,32)
        assert.ok(originals.compare(p,orig,orig+STRIDE)===0)
        changed++
      }
      if(first===-1)first=tag
      else assert.equal(tag,first,name+' split triangle '+i)
    }
  }
  if(lod===3)assert.equal(changed,0)
  else{
    assert.ok(tagged>0)
    if(lod===0)assert.equal(labels.size,parts.length)
  }
  seams+=seen.size
  result[name]={tagged,labels:labels.size,seams:seen.size}
}
assert.equal(extra.byteLength,seams*STRIDE)
console.log(JSON.stringify({seams,bytes:extra.byteLength,result},null,2))
