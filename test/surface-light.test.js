import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {validateIrradiance,sunlight,activeSky,activeSurfaces} from '../src/native/surface-light.js'

test('Flight and all four Blender views use the traced directions',()=>{
  const directions=[
    ['low',[-.426,.169,-.86]],
    ['high',[-.37076986,.61341602,-.69731665]],
    ['lake',[-.63485396,.61341602,.46976721]],
    ['bridge',[-.19600476,.61341602,-.76505095]],
    ['court',[-.78282237,.61341602,-.10445081]]
  ]
  for(const [key,expected] of directions){
    const v=sunlight('?sun='+key+'&review=buffer'),m=Math.hypot(...expected)
    assert(Math.abs(Math.hypot(...v)-1)<1e-7)
    for(let i=0;i<3;i++)assert(Math.abs(v[i]-expected[i]/m)<1e-7)
  }
  assert.deepEqual(sunlight('?sun=missing'),sunlight())
})

test('Truncated, conflicting or oversized surface tables fail at load time',()=>{
  const black=Uint32Array.of(0x31454741,4,0,0)
  assert.equal(validateIrradiance(black).regions,0)
  const field=Uint32Array.of(black[0],32,2,48,-1,0,0,4,1,1,1,20,1,0,0,4,1,1,1,26,...Array(12).fill(0))
  assert.equal(validateIrradiance(field).bytes,128)
  for(const [i,v] of [[0,0],[1,30],[2,43],[3,0],[3,5000],[7,1],[8,0],[15,17],[16,65535],[11,18],[19,25],[19,27]]){
    const bad=field.slice()
    bad[i]=v
    assert.throws(()=>validateIrradiance(bad))
  }
  assert.throws(()=>validateIrradiance(new Int32Array(field.buffer)))
})

test('Every live surface row addresses the packed light bytes of its own district',()=>{
  const data=gunzipSync(readFileSync('public/art/irradiance.bin.gz'))
  const field=activeSurfaces(new Uint32Array(data.buffer,data.byteOffset,data.length/4),false)
  const {regions}=validateIrradiance(field)
  assert(regions>0&&data.length<=128*1024**2)
  let texels=0
  for(let i=0;i<regions;i++){
    const header=4+8*i
    const [n,w,m,h,base]=field.subarray(header+3,header+8)
    const first=base+6*w*m*h,end=i===regions-1?field.length:field[header+15]
    let words=first
    for(let k=base;k<first;k++){
      const page=field[k]
      if(!page)continue
      assert(page>=first&&page+n<=end)
      let word=n
      for(let j=0;j<n;j++){
        const mask=field[page+j]
        assert((mask>>>16)===word&&((mask&65535)>>>n)===0)
        for(let b=mask&65535;b;b&=b-1){word+=2;texels++}
      }
      assert(page+word<=end)
      words+=word
    }
    assert.equal(words,end)
  }
  assert(texels>0)
})

test('Angular tables preserve solid-face distances and both RGB means',()=>{
  const header=[1,96,-2,0,0,2,1,1,1]
  const plain=Uint32Array.of(0x31434741,23,...header,12,0x80000001,0xfa010203,3,4,5,6,0xfa070809,10,11,12,13)
  const shared=Uint32Array.of(0x31434742,25,...header,22,1,0xfa,3,4,5,6,10,11,12,13,0x80000001,0x010203,0x070809)
  for(const high of [false,true]){
    const a=activeSky(plain,high),b=activeSky(shared,high)
    assert.deepEqual(b.slice(1),a.slice(1))
    assert.equal(a.length,18)
    assert.equal(b[12],0x80000001)
    assert.equal(b[13],high?0xfa070809:0xfa010203)
  }
  for(const [i,v] of [[1,15],[3,0],[7,255],[11,13],[12,0],[23,1<<24],[24,1<<24]]){
    const bad=shared.slice()
    bad[i]=v
    assert.throws(()=>activeSky(bad,true))
  }
})

test('The two angular volumes place the same geometry around moving subjects',()=>{
  const raw=gunzipSync(readFileSync('public/art/compass.bin.gz'))
  const packed=new Uint32Array(raw.buffer,raw.byteOffset,raw.length/4)
  const a=activeSky(packed,false),b=activeSky(packed,true)
  assert(a[2]>0)
  assert.equal(a.length,b.length)
  let used=0,changed=0
  for(let i=4+8*a[2];i<a.length;i+=6){
    assert.equal(a[i],b[i])
    if(!a[i])continue
    assert.equal(a[i]>>>31,1)
    used++
    changed+=a[i+1]!==b[i+1]
  }
  assert(used>10&&changed>used*.9)
})

test('Two sun elevations keep independent surface slopes and solar power on one face',()=>{
  const derivative=(du,dv,k)=>du|(dv<<6)|(k<<12)
  const gradients=derivative(23,17,3)|(derivative(44,27,13)<<16)
  const source=Uint32Array.of(0x32454741,23,1,144,12,0,16,2,1,1,1,12,0,0,0,18,0,0,0x20002,0x50000,
    0xeb414243,0x12131415,gradients)
  const low=activeSurfaces(source,false),high=activeSurfaces(source,true)
  for(const field of [low,high]){
    assert.equal(field[1],22)
    assert.equal(field[19],0x40000)
    assert.equal(field[20]>>>24,0xeb)
    assert.equal(field[21]>>>24,0x12)
    assert.equal(validateIrradiance(field).bytes,88)
  }
  assert.deepEqual([...low.slice(-2)],[0xeb414243,0x12331117])
  assert.deepEqual([...high.slice(-2)],[0xeb131415,0x12dd1b2c])
  for(const [i,v] of [[15,17],[15,0],[18,0x20010],[19,0x40000],[19,0x50001]]){
    const broken=source.slice()
    broken[i]=v
    assert.throws(()=>activeSurfaces(broken,false))
  }
})
