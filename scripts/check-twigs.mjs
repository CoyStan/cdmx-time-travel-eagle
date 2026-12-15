// Test the private upload copy used by assets.js. Every stem and blade
// must share its own tag, without disturbing the alpha strips or wind
// data touched by the flight solver.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {STRIDE,surf} from '../src/native/materials.js'
import {markBuds} from '../src/native/foliage.js'
import {treeTemplates} from '../src/native/boughs.js'
const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const end=bytes.readUInt32LE(0)+4
const pack=JSON.parse(bytes.toString('utf8',4,end))
const raw=bytes.subarray((end+3)&~3)
const sha=()=>createHash('sha256').update(raw).digest('hex')
const original=sha(),prior=treeTemplates(pack,raw),groups=[]
assert.equal(prior.filter(Boolean).length,6)
for(let type=0;type<6;type++){
  const m=pack.models['crown'+type+'4']
  if(!m)continue
  assert.equal(m.nv%122,0)
  for(let index=0;index<m.nv;index+=122){
    const start=(m.v+index)*STRIDE
    const words=new Uint32Array(122)
    for(let j=0;j<122;j++){
      const k=start+j*STRIDE
      // The first lateral carries four blades before the second stem.
      const wood=j<18||j>=46&&j<52
      assert.equal(raw[k+27],wood?surf.bark:surf.blade)
      words[j]=raw.readUInt32LE(k+36)
    }
    groups.push({type,start,words})
  }
}
const count=markBuds(pack,raw)
assert.ok(count>0)
assert.equal(count,groups.length)
assert.deepEqual(treeTemplates(pack,raw),prior)
const tagged=sha()
assert.notEqual(tagged,original)
assert.equal(markBuds(pack,raw),count)
assert.equal(sha(),tagged)
const species={}
for(const {type,start,words} of groups){
  species[type]=(species[type]||0)+1
  const key=raw.readUInt32LE(start+36)
  assert.ok((key>>>24)>0)
  for(let j=0;j<122;j++){
    const k=start+j*STRIDE+36
    assert.equal(raw.readUInt32LE(k),key)
    raw.writeUInt32LE(words[j],k)
  }
}
assert.equal(sha(),original)
console.log(JSON.stringify({original,tagged,groups:count,vertices:count*122,species,templates:prior.length},null,2))
