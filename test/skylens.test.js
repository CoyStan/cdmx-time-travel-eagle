import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {skylens} from '../scripts/scenery/skylens.mjs'
import {STRIDE} from '../src/native/materials.js'

test('The two sides of a blade see different horizons in a 2 cm gap',()=>{
  const nv=5,start=4
  const raw=Buffer.alloc(start+STRIDE*nv+6*4)
  const ptr=i=>start+i*STRIDE
  for(const [i,p] of [[0,0,0],[-5,.02,-5],[5,.02,-5],[5,.02,5],[-5,.02,5]].entries()){
    for(let k=0;k<3;k++)raw.writeFloatLE(p[k],ptr(i)+k*4)
    raw.writeInt8(127,ptr(i)+13)
  }
  Buffer.from(Uint32Array.of(1,3,2,1,4,3).buffer).copy(raw,ptr(nv))
  const old=Buffer.from(raw)
  skylens({raw,nv,models:[{v:0,e:0,ne:6,nv}],start})
  const [upper,lower,nearUpper,nearLower]=raw.subarray(ptr(0)+36,ptr(1))
  assert.ok(upper<55&&nearUpper>upper+28&&nearUpper<149)
  assert.ok(lower>249&&nearLower>252)
  for(let i=0;i<nv;i++)assert.deepEqual(raw.subarray(ptr(i),ptr(i)+36),old.subarray(ptr(i),ptr(i)+36))
  assert.deepEqual(raw.subarray(ptr(nv)),old.subarray(ptr(nv)))
})
test('The live runner asset preserves object order, matched baskets and finite bounds at all three levels',()=>{
  const raw=gunzipSync(readFileSync('public/art/runners.bin.gz'))
  const n=raw.readUInt32LE(0)
  const {nv,ne,models,count}=JSON.parse(raw.subarray(4,4+n))
  const start=(n+7)&~3
  const data=start+nv*STRIDE+4*ne
  const bounds=data+80*count
  assert.equal(raw.byteLength,bounds+32*count)
  assert.ok(count>2000&&count%2===0)
  const lookup=new Map(models.map(m=>[m.name,m]))
  for(const m of models){
    assert.ok(m.v+m.nv<=nv&&m.e+m.ne<=ne&&m.ne%3===0)
    if(m.street){
      assert.ok(lookup.has(m.street.middle)&&lookup.has(m.street.remote))
      assert.ok(m.street.first>3&&m.street.second>m.street.first)
    }
    for(let i=0;i<m.nv;i++){
      const v=start+(m.v+i)*STRIDE
      assert.ok(Number.isFinite(raw.readFloatLE(v)+raw.readFloatLE(v+4)+raw.readFloatLE(v+8)))
      assert.ok(raw[v+36]<=raw[v+38]&&raw[v+37]<=raw[v+39])
    }
  }
  for(let i=0;i<count;i+=2){
    const a=data+i*80,b=a+80
    const model=j=>models[raw.readFloatLE(bounds+j*32+24)]
    const type=model(i).name.replace('runner','seedBasket')
    assert.equal(model(i+1).name,type)
    const y=raw.readFloatLE(a+28)+.014*raw.readFloatLE(a+20)
    const top=raw.readFloatLE(b+28)+raw.readFloatLE(b+20)
    assert.ok(Math.abs(y-top)<.000005)
    for(let r=0;r<3;r++)for(let c=0;c<4;c++)
      if(r!==1)assert.equal(raw.readFloatLE(a+16*r+4*c),raw.readFloatLE(b+16*r+4*c))
  }
})
