import test from 'node:test'
import assert from 'node:assert/strict'
import {gaze} from '../src/native/gaze.js'
import {mat4,vec3} from 'gl-matrix'

const yaw=m=>Math.atan2(m[8],m[10])
const delta=x=>Math.atan2(Math.sin(x),Math.cos(x))
test('The skull keeps the same neck pivot through a bank, stroke and change of bearing',()=>{
  for(const hz of [30,60,120]){
    const body=mat4.create(),head=mat4.create(),look=gaze(),dt=1/hz
    const a=vec3.create(),b=vec3.create()
    let prev=0,peak=0,minAngle=0,maxAngle=0
    for(let i=0;i<5*hz;i++){
      const t=i/hz,turn=Math.sin(t*3.47),bank=.868*turn
      const heading=3.05+t*.461
      mat4.fromTranslation(body,[213,2.7,-358])
      mat4.rotateY(body,body,heading)
      mat4.rotateZ(body,body,bank)
      mat4.rotateX(body,body,.06*Math.sin(17.6*t))
      look(head,body,heading,t,dt,i===0,bank,0,.461,turn,0,0,0,0,.66,0)
      vec3.transformMat4(a,[0,.017,-.213],body)
      vec3.transformMat4(b,[0,.017,-.213],head)
      assert.ok(vec3.distance(a,b)<.00009)
      assert.ok(Math.abs(mat4.determinant(head)-1)<.000001)
      assert.ok(Math.abs(head[1])<.12)
      const angle=yaw(head)
      if(i)peak=Math.max(peak,Math.abs(delta(angle-prev))*hz)
      minAngle=Math.min(minAngle,delta(angle-heading));maxAngle=Math.max(maxAngle,delta(angle-heading))
      prev=angle
    }
    assert.ok(peak<4.65)
    assert.ok(minAngle<-.162&&maxAngle>.217)
  }
})
test('A paused look holds, and a cut to another heading resets it without unwinding a turn',()=>{
  const head=mat4.create(),body=mat4.create(),look=gaze()
  function pose(t,angle,dt,reset){
    look(head,body,angle,t,dt,reset,0,0,0,0,0,0,0,0,1,0)
    return yaw(head)
  }
  const a=pose(32,-2.983,1/60,true)
  for(let i=0;i<20;i++)assert.equal(pose(32,-2.983,0,false),a)
  assert.ok(Math.abs(pose(0,.1,1/60,true)-.1)<.05)
})
