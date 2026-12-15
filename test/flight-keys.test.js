import test from 'node:test'
import assert from 'node:assert/strict'
import {flightKeys} from '../src/native/flight-keys.js'

test('a turn across two held keys follows the newest physical direction on each axis',()=>{
  const b=flightKeys()
  b.add('ArrowLeft',39);b.add('KeyS',48);b.add('ShiftLeft',49)
  const read=()=>{b.sample(1/60);return [b.steer,b.vertical]}
  assert.deepEqual(read(),[-1,1])
  b.add('KeyD',238)
  assert.deepEqual(read(),[1,1])
  b.add('ArrowUp',271)
  b.add('ArrowLeft',274) // hardware repeat
  assert.deepEqual(read(),[1,-1])
  b.delete('KeyD',395)
  assert.deepEqual(read(),[-1,-1])
  b.add('KeyA',433)
  b.delete('ArrowLeft',481)
  assert.deepEqual(read(),[-1,-1])
  b.delete('ArrowUp',504)
  assert.deepEqual(read(),[-1,1])
  assert.ok(b.has('ShiftLeft'))
  b.clear()
  assert.deepEqual(read(),[0,0])
  assert.ok(!b.has('ShiftLeft'))
})

test('a tap between draws is charged for its duration on a single input sample',()=>{
  for(const hz of [24,30,60,90,120,144]){
    const b=flightKeys()
    b.add('KeyA',500)
    b.add('ArrowDown',501)
    b.delete('KeyA',512)
    b.delete('ArrowDown',502)
    b.sample(1/hz)
    assert.ok(Math.abs(b.steer+Math.min(1,.012*hz))<1e-9)
    assert.ok(Math.abs(b.vertical-Math.min(1,hz/120))<1e-9)
    b.sample(1/hz)
    assert.equal(b.steer,0);assert.equal(b.vertical,0)
  }
})

test('a held key beats a short tap, and menu clearing cannot trigger a new bank',()=>{
  const b=flightKeys()
  b.add('KeyD',300)
  b.sample(1/60)
  b.add('KeyA',308)
  b.delete('KeyA',317)
  b.sample(1/60)
  assert.equal(b.steer,1)
  b.add('ArrowDown',326);b.delete('ArrowDown',336)
  b.releaseTaps()
  b.sample(1/60)
  assert.equal(b.steer,1);assert.equal(b.vertical,0)
  b.add('KeyW',345)
  b.clear();b.delete('KeyW',363)
  b.sample(1/30)
  assert.equal(b.steer,0);assert.equal(b.vertical,0)
})
