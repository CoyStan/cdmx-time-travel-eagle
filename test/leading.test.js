import {test} from 'node:test'
import assert from 'node:assert/strict'
import {strokeClearance} from '../src/native/leading.js'
const raised={x:0,z:0,c:1,s:0,lo:-1,hi:1.6,w:4,d:3,kind:'quay'}
function fly(x,z,overrides={},box=raised){
  const eagle={p:{x,z,y:2.07},altitude:2.07,floor:0,vx:0,vy:0,vz:-16,...overrides}
  return strokeClearance(eagle,[box])
}
test('A raised bank gives the wrist time to lift, including along rotated edges',()=>{
  for(const hz of [30,60,120]){
    let prior=2.07
    for(let i=0;i<=hz;i++){
      const t=i/hz
      const room=fly(.01,3.028+(1-t)*16)
      assert.ok(room<=prior+1e-6&&room>=.46999)
      assert.ok((prior-room)*hz<17)
      prior=room
    }
    assert.ok(prior<.471)
  }
  const a=Math.PI*.25,s=Math.sin(a),c=Math.cos(a)
  const facing=fly(3.67*s,3.67*c,{vx:-16*s,vz:-16*c},{...raised,s,c})
  assert.ok(Math.abs(facing-fly(0,3.67))<.0001)
})
test('No predictive lift for a miss, an overhang, a tree or an outgoing bank',()=>{
  assert.equal(fly(4.1,3.52),2.07)
  assert.equal(fly(0,3.52,{vz:16}),2.07)
  for(const part of [{hi:3,lo:2.76},{round:true},{kind:'cloth'},{craft:{}}]){
    assert.equal(fly(0,3.52,{}, {...raised,...part}),2.07)
  }
})
