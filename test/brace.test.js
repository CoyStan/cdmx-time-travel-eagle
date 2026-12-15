import test from 'node:test'
import assert from 'node:assert/strict'
import {brace,wristResponse} from '../src/native/brace.js'
import {cover} from '../src/native/clearance.js'
const state={p:{x:0,y:2,z:0},yaw:0,bank:0,vx:0,vy:0,vz:-20}
test('Each wrist anticipates its own side independently of a central strike',()=>{
  const space=cover(),objects=[]
  const trunk=space.post(0,0,-1.91,.12,3,'trunk')
  const post=space.post(1.2,0,-1.38,.09,3,'post')
  const who=space.post(-1.2,0,-1.38,.09,3,'crowd')
  const leaf=space.post(0,0,-1.23,.37,3,'leaves')
  space.query(objects,0,2,0,5)
  for(const hz of [30,60,120]){
    const run=(list,change={})=>brace({...state,...change},list,1/hz)
    const [left,right]=run([trunk])
    assert.equal(left,right)
    assert.ok(left>.2&&left<.6)
    assert.equal(run([post])[0],0)
    assert.equal(run([who])[1],0)
    assert.ok(run(objects).every(x=>x>left))
    assert.equal(run([leaf]),undefined)
    assert.equal(run([{...post,dz:-20/hz}]),undefined)
    assert.equal(run(objects,{vz:20}),undefined)
    assert.equal(run(objects,{p:{x:0,y:5,z:0}}),undefined)
  }
})
test('Wrist yields under load and opens without a jump on repeated contacts',()=>{
  for(const hz of [30,60,120]){
    const step=wristResponse(),dt=1/hz
    let previous=0,peak=0
    for(let i=0;i<2*hz;i++){
      const force=i<hz/3||i>hz/2&&i<hz*.65?1:0
      const {fold,drag}=step(force,force,dt,false)
      assert.ok((fold-previous)*hz<=8.131&&(fold-previous)*hz>=-4.911)
      assert.ok(drag>=0&&drag<=1)
      peak=Math.max(peak,fold)
      previous=fold
    }
    assert.ok(peak>.95&&previous<.001)
    assert.deepEqual(step(.6,.8,0,true),{fold:.6,drag:.8})
  }
})
