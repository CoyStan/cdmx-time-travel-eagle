import test from 'node:test'
import assert from 'node:assert/strict'
import {segments,impactRecords,impactFront,impactWater} from '../src/native/impact-water.js'
const bow={kind:'wreck',at:1.7833333333333294,id:1,x:4.251727,z:227.909472,cx:4.36567,cz:224.56983,
  vx:-.451,vz:-26.968,heading:0,width:1.183,length:6.566,closing:26.968,cruise:2.107,seed:96766151}

test('the water front needs a fast, finite collision and a real hull',()=>{
  for(const change of [{kind:'strike'},{kind:'scuff'},{kind:'spill'},{closing:1.4},{vx:NaN},{x:Infinity},
    {heading:NaN},{vz:0,vx:0},{length:0},{width:0}]){
    assert.equal(impactFront({...bow,...change}),null)
  }
  assert.equal(impactFront(null),null)
  const e=Object.freeze({...bow})
  const sheet=impactFront(e)
  assert.ok(sheet.every(Number.isFinite))
  assert.equal(sheet.length,4*(segments+1)*12)
  assert.deepEqual(sheet,impactFront({...e}))
  assert.notDeepEqual(sheet,impactFront({...e,seed:521}))
  assert.deepEqual(e,bow)
})
test('the sheet tracks the heading, energy and birth of the hull contact',()=>{
  const a=impactFront(bow)
  const b=impactFront({...bow,heading:Math.PI/2,x:bow.z,z:-bow.x,cx:bow.cz,cz:-bow.cx,vx:bow.vz,vz:-bow.vx})
  const slow=impactFront({...bow,closing:8})
  for(let k=0;k<a.length;k+=12){
    assert.ok(a[k+3]>=0&&a[k+3]<.24)
    assert.ok(a[k+5]>0&&a[k+5]<19.01&&slow[k+5]<a[k+5])
    assert.ok(a[k+7]>=0&&a[k+7]<1.17)
    for(const off of [0,4]){
      assert.ok(Math.abs(a[k+off+2]-b[k+off])<.0001)
      assert.ok(Math.abs(a[k+off]+b[k+off+2])<.0001)
    }
    assert.equal(a[k+3],b[k+3])
    assert.equal(a[k+5],b[k+5])
  }
})
test('aerosol uploads respect the shared slots and the replay clock',()=>{
  const calls=[]
  const gpu={buffer(){},write(target,data,start){calls.push([data.slice(),start])}}
  const state={elapsed:2.1,moments:Array.from({length:8},(_,i)=>({...bow,at:1.28+i*.1}))}
  const saved=globalThis.GPUBufferUsage
  globalThis.GPUBufferUsage??={INDEX:16}
  const field=impactWater(gpu,null,920)
  const n=field.update(state,4)
  assert.equal(n,12)
  assert.equal(calls.length,3)
  assert.equal(calls.at(-1)[1]+calls.at(-1)[0].byteLength,(920+impactRecords)*48)
  const first=impactFront(state.moments.at(-1))
  assert.ok(Math.abs(calls[0][0][3]-first[3]-(4-2.1+1.98))<.00001)
  field.update({...state,elapsed:2.115},4.015)
  assert.equal(calls.length,3)
  assert.equal(field.update({...state,elapsed:4},5.9),0)
  assert.equal(field.update({...state,elapsed:1.3},10),4)
  assert.equal(calls.length,4)
  if(saved===undefined)delete globalThis.GPUBufferUsage
})
