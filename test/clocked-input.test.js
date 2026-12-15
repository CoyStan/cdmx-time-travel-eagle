import test from 'node:test'
import assert from 'node:assert/strict'
import {flightKeys} from '../src/native/flight-keys.js'
import {flight,heights} from '../src/flight.js'
import {Camera} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'

test('the newest bank reaches the pilot within the current draw, after the actual held interval',()=>{
  const b=flightKeys()
  b.add('KeyA',100)
  b.sample(.04,130)
  assert.equal(b.steer,-1)
  assert.deepEqual(b.banks,[{end:.25,steer:0}])
  b.add('KeyD',150)
  b.add('KeyD',155)
  b.delete('KeyA',160)
  b.sample(.04,170)
  assert.equal(b.steer,1)
  assert.deepEqual(b.banks,[{end:.5,steer:-1}])
  b.delete('KeyD',200)
  b.sample(.04,210)
  assert.equal(b.steer,0)
  assert.deepEqual(b.banks,[{end:.75,steer:1}])
  b.sample(.04,250)
  assert.equal(b.banks,null)
})

test('a key delivered after the display timestamp steers on this draw for the actual held duration',()=>{
  const b=flightKeys()
  b.add('KeyD',104)
  b.sample(.02,100,106)
  assert.equal(b.steer,1)
  assert.deepEqual(b.banks,[{end:.9,steer:0}])
  b.delete('KeyD',123)
  b.sample(.02,120,123)
  assert.equal(b.steer,0)
  assert.deepEqual(b.banks,[{end:.97,steer:1}])
})

test('pauses, held aliases and a different event clock cannot leak part of an old bank',()=>{
  const b=flightKeys()
  b.add('KeyA',25)
  b.sample(.02,1000)
  assert.equal(b.banks,null)
  b.add('ArrowLeft',1005)
  b.delete('KeyA',1010)
  b.sample(.02,1020)
  assert.equal(b.banks,null)
  b.delete('ArrowLeft',1025)
  b.sample(.02,1040)
  assert.ok(b.banks)
  b.clear()
  assert.equal(b.banks,null)
  b.add('KeyD',1e9)
  b.sample(.02,1060)
  assert.equal(b.steer,1)
  assert.equal(b.banks,null)
  b.delete('KeyD',1065)
  b.releaseTaps()
  b.sample(.02,1080)
  assert.equal(b.steer,0)
  assert.equal(b.banks,null)
})

// A 1/120 s grid on the reference path lines up with the input changes.
// At 24 Hz three edges occur inside longer displays. The ground and
// pose still use the same 120 Hz force loop and the same given keys.
function line(hz){
  const pilot=flight({bridges:[],boats:[],markets:[],standards:[]},heights(),new Camera(),raptor(),
    {instinct:true,wind:stillAir})
  pilot.reset(0,4.5,56,0,22.8)
  const edges=[[31,1,'KeyD'],[79,0,'KeyD'],[91,1,'KeyA'],[128,0,'KeyA']]
  const b=flightKeys(),dt=1/hz
  let j=0
  for(let i=1;i<=hz*2;i++){
    const end=1000*i*dt
    while(j<edges.length&&edges[j][0]*1000/120<end-.00001){
      const [t,down,key]=edges[j++]
      b[down?'add':'delete'](key,t*1000/120)
    }
    b.sample(dt,end)
    pilot.update(dt,dt*i,{tuck:true,steer:b.steer,banks:b.banks},true,0)
  }
  return pilot.state
}
test('the same clear-air zigzag sampled at 24 or 120 Hz exits on the same heading and line',()=>{
  const a=line(24),b=line(120)
  assert.ok(Math.abs(a.yaw-b.yaw)<.0001)
  assert.ok(a.p.distanceTo(b.p)<.002)
  assert.ok(a.p.x>1&&Math.abs(a.yaw)>.02)
})
