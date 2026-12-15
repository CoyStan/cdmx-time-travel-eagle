import test from 'node:test'
import assert from 'node:assert/strict'
import {attend} from '../src/native/attention.js'

function observer(){
  return {look:0,pitch:0,attend:1,risk:.81,disturbance:.7,gazeRate:0,nodRate:0}
}
test('an eagle crossing behind a porter keeps the gaze over the same shoulder',()=>{
  for(const hz of [30,60,120]){
    const p=observer()
    for(let i=0;i<hz;i++)attend(p,2.321,.41,1/hz)
    assert.ok(p.look>1.19)
    for(let i=0;i<hz;i++){
      attend(p,(i%2?1:-1)*(Math.PI-.054),.41,1/hz)
      assert.ok(p.look>1.19)
    }
    for(let i=0;i<hz;i++){
      const before=p.look
      attend(p,-1.248,.14,1/hz)
      assert.ok(Math.abs(p.look-before)*hz<6.5)
    }
    assert.ok(p.look< -1.19)
  }
})
test('a held review frame cannot change an ongoing reaction',()=>{
  const p=observer()
  for(let j=0;j<6;j++)attend(p,1.16,.684,1/60)
  const before={...p}
  attend(p,-.784,-.662,0)
  assert.deepEqual(p,before)
  p.attend=0
  for(let j=0;j<60;j++)attend(p,-2,.63,1/60)
  assert.ok(Math.hypot(p.look,p.pitch)<.001)
})
