import test from 'node:test'
import assert from 'node:assert/strict'
import {STRIDE,masked,surf,pigmentSlot} from '../src/native/materials.js'
import {cutSurfaces} from '../src/native/woodland-cut.js'
import {underleaf} from '../src/native/underleaf.js'

test('Distant trees replace only their own ranges with crossed cuts',()=>{
  const models={},textures={}
  const v=new Uint8Array(6*33*STRIDE).fill(127)
  const e=new Uint32Array(6*51).fill(200)
  for(let species=0;species<6;species++){
    models['crown'+species+'7']={v:species*33,nv:33,e:species*51,ne:51}
  }
  cutSurfaces({models,textures},v,e)
  assert.ok(masked(surf.woodland))
  assert.equal(textures[pigmentSlot(surf.woodland)],'art/woodland.webp')
  assert.throws(()=>cutSurfaces({models,textures:{48:'other.webp'}},v,e),/layer in use/)
  const f=new Float32Array(v.buffer)
  for(let species=0;species<6;species++){
    const {v:first,nv,ne,e:begin,min,max}=models['crown'+species+'7']
    assert.deepEqual([nv,ne],[32,48])
    assert.equal(e[begin+ne],200)
    assert.equal(v[(first+nv)*STRIDE],127)
    assert.equal(new Set(e.slice(begin,begin+ne)).size,32)
    const transverse=[0,0,0]
    for(let j=0;j<8;j++){
      const pos=[new Set(),new Set(),new Set()]
      for(let i=0;i<4;i++){
        const at=(first+j*4+i)*STRIDE
        assert.equal(v[at+27],surf.woodland)
        for(let k=0;k<3;k++){
          const value=f[at/4+k]
          assert.ok(value>=min[k]-.0001&&value<=max[k]+.0001)
          pos[k].add(value)
        }
        assert.equal(f[at/4+4],(j+(i&1))*.125)
        assert.equal(f[at/4+5],(species+(i>>1))*.125)
      }
      assert.deepEqual(pos.map(a=>a.size).sort(),[1,2,2])
      transverse[pos.findIndex(a=>a.size===1)]++
    }
    assert.deepEqual(transverse.sort(),[2,3,3])
  }
})

test('Two light samples per vertex leave displacement and phase intact',()=>{
  const models={}
  const v=new Uint8Array(29*STRIDE).fill(27)
  const input=new ArrayBuffer(8+29*6)
  const src=new DataView(input),dst=new DataView(v.buffer)
  src.setUint32(0,144,true)
  src.setUint32(4,29,true)
  let i=0
  const tips=[]
  for(let t=0;t<6;t++)for(let j=0;j<5;j++){
    if(j===4&&t===4)continue
    models['crown'+t+j]={v:i,nv:1}
    if(j===4){
      tips.push(i)
      v[i*STRIDE+27]=t&1?surf.bark:surf.blade
    }
    src.setUint32(8+i*6,1,true)
    src.setUint8(12+i*6,i*9)
    src.setUint8(13+i*6,255-i*9)
    i++
  }
  const prior=v.slice()
  assert.equal(underleaf({models},v,input),29)
  for(i=0;i<29;i++){
    const k=i*STRIDE
    const tip=tips.includes(i)
    const n=tip?34:36
    assert.deepEqual(v.slice(k,k+n),prior.slice(k,k+n))
    if(tip){
      assert.deepEqual(v.slice(k+36,k+40),prior.slice(k+36,k+40))
      const code=dst.getInt16(k+34,true)-1
      assert.ok(code>=0&&code<16384)
      assert.equal(code&127,Math.round(i*9*127/255))
      assert.equal(code>>7,Math.round((255-i*9)*127/255))
    }else assert.deepEqual([...v.slice(k+36,k+40)],[i*9,255-i*9,i*9,255-i*9])
  }
  src.setUint32(8,3,true)
  assert.throws(()=>underleaf({models},v,input),/layout/)
})
