import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {cutSurfaces as arches} from '../src/native/arch-cut.js'
import {cutSurfaces as wrap} from '../src/native/waist-cut.js'

test('Real meshes keep lashes, expression indices and a normalized hem binding',()=>{
  const raw=gunzipSync(readFileSync(new URL('../public/art/sculpt.bin.gz',import.meta.url)))
  const size=raw.readUInt32LE(0),start=(size+7)&~3
  const pack=JSON.parse(raw.subarray(4,4+size))
  const v=new Uint8Array(raw.buffer,raw.byteOffset+start,pack.nv*40)
  const models=Object.entries(pack.models).filter(([k])=>/^actor\d+0$/.test(k)||/^actor11[123]$/.test(k))
  const old=models.map(([,m])=>v.slice(40*m.v,40*(m.v+m.nv)))
  const actual=new Float32Array(v.buffer,v.byteOffset,v.length/4)
  const bone=new Uint16Array(v.buffer,v.byteOffset,v.length/2)
  arches(pack,v)
  wrap(pack,v)
  assert.ok(pack.fittedBrows>3000)
  assert.ok(pack.seatedFit>3000)
  const changed=new Set()
  let shoulder=0,lap=0
  for(const [i,[id,m]] of models.entries()){
    const base=old[i],original=new Float32Array(base.buffer)
    let eyelash=0
    for(let j=0;j<m.nv;j++){
      const k=j+m.v,tag=v[k*40+27],u=actual[k*10+4],q=actual[k*10+5]
      const hair=tag===52&&(Math.abs(u+1.1)<1e-5||Math.abs(u+.6)<1e-5||Math.abs(u+.1)<1e-5)
      const brow=(tag===22&&u>.5&&q<.5)||(hair&&eyelash>=870)
      if(hair)eyelash++
      const panel=tag===51&&u>=7.98&&u<=9.02&&/^actor11[0123]$/.test(id)
      for(let c=0;c<40;c++){
        if(v[40*k+c]===base[40*j+c])continue
        if(brow&&c>=8&&c<=11&&id.endsWith('0')){
          const d=actual[10*k+2]-original[10*j+2]
          assert.ok(Math.abs(d)<.00362)
          changed.add(id)
          continue
        }
        if(panel&&(c<4||(c>=8&&c<=14)||(c>=28&&c<=31)))continue
        assert.fail(id+' '+j+' changed channel '+c+' on material '+tag)
      }
      if(panel&&id==='actor110'){
        const a=bone[20*k+14],b=bone[20*k+15]
        assert.equal((a&1023)+(b&1023),1023)
        if(b){
          assert.equal(b>>10,1)
          shoulder++
        }else lap++
      }
    }
  }
  assert.equal(changed.size,13)
  assert.ok(shoulder>700&&lap>900)
})
