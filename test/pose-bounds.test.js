import assert from 'node:assert/strict'
import test from 'node:test'
import {poseBounds} from '../src/native/pose-bounds.js'
import {visibilityRanges} from '../src/native/levels.js'
import {surf} from '../src/native/materials.js'

function sample(){
  const models={}
  const vertices=new Uint8Array(40*6)
  const p=new Float32Array(vertices.buffer)
  const w=new Uint16Array(vertices.buffer)
  for(let i=0;i<6;i++){
    const name=i===5?'other':'actor11'+i
    models[name]={id:i,name,nv:1,v:i,e:0,ne:3,capacity:1}
    vertices[40*i+27]=i===2?surf.brocade:surf.skin
    p.set([i*.1,1.7-i*.1,0],10*i)
    w.set([(2<<10)+576,(4<<10)+447,i===0?21535:0,i===0?65535:0],20*i+14)
  }
  return {models,vertices,w}
}

test('All five skin levels share the same extent and skip packed face IDs',()=>{
  const {models,vertices}=sample()
  const data=poseBounds(models,vertices)
  const {list}=visibilityRanges(Object.values(models))
  for(let i=0;i<5;i++)assert.equal(list[8*i+7],1)
  assert.equal(list[47],0)
  assert.deepEqual([data[11],data[19],data[27]],[2,4,-1])
  for(const pos of [8,16]){
    assert.ok(data[pos]-data[pos+4]<=.000001)
    assert.ok(data[pos]+data[pos+4]>=.39999)
    assert.ok(data[pos+1]+data[pos+5]>1.69999)
    assert.ok(data[pos+6]>.11)
    assert.ok(data[pos+7]>.132)
  }
})
test('Reject malformed skin data before relying on convexity',()=>{
  const {models,vertices,w}=sample()
  w[14]++
  assert.throws(()=>poseBounds(models,vertices),/sum to one/)
  w[14]=32768+576
  assert.throws(()=>poseBounds(models,vertices),/outside the pose/)
})
