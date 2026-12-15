import assert from 'node:assert/strict'
import test from 'node:test'
import {cover} from '../src/native/clearance.js'
import {resetCarve,loadCarve,carveSeat,cornerLook} from '../src/native/carve.js'

const dt=1/120
function testPilot(sign){
  const s={p:{x:0,y:3,z:0},vx:0,vy:0,vz:-20,speed:20,altitude:2,slip:0,
    handSide:-sign,handAt:1.89,elapsed:2,bank:sign*.63,yaw:0,slope:0,wall:{at:1.94,side:sign},
    heldTuck:1,impact:0,brake:0,hitCount:0,touches:0,wingHits:0,pushUntil:0,hitTime:0}
  resetCarve(s)
  return s
}
function tick(s,n,list){
  for(let i=0;i<n;i++){s.elapsed+=dt;loadCarve(s,dt,list)}
  return {...carveSeat(s)}
}

test('a narrow plaster face takes priority over the back wall when looking into a bank',()=>{
  for(const sign of [-1,1]){
    const g=cover()
    const s={...testPilot(sign),wall:null}
    const near=g.block(0,0,-2.45,1.69,7,.16)
    const back=g.block(0,0,-3.34,12,7,1.41,sign*.583)
    assert.ok(sign*cornerLook(s,[back])<-.2)
    const expected=cornerLook(s,[near])
    assert.ok(sign*expected>.56)
    assert.equal(cornerLook(s,[back,near]),expected)
    assert.equal(cornerLook(s,[near,back]),expected)
    for(const edge of [{...near,w:.73},{...near,kind:'post'},{...near,d:.42},{...near,crossing:true}])
      assert.equal(Math.abs(cornerLook(s,[edge])),0)
    s.handSide=0
    assert.equal(cornerLook(s,[near,back]),0)
  }
})

test('a loaded outside bank can look through a second bend without moving the wing or driving the bird',()=>{
  for(const sign of [-1,1]){
    const s=testPilot(sign)
    const face=cover().block(0,0,-2.1,12,8,1)
    const base=testPilot(sign)
    const before=tick(base,13,[]),q=tick(s,13,[face])
    assert.ok(sign*s.nextBend>.79)
    assert.ok(sign*(q.yaw-before.yaw)>.21&&q.distance<before.distance&&q.pitch<before.pitch-.12)
    for(const k of ['p','yaw','bank','speed','vx','vy','vz','carveYaw','carveBend','carveLoad','turnLead'])
      assert.deepEqual(s[k],base[k],k)
    for(const change of [{handSide:0},{handSide:sign},{wall:null},{handAt:1.2},{waterRun:{}},{brake:.63},{resting:true},{impact:.21}]){
      const neutral=Object.assign(testPilot(sign),change)
      tick(neutral,12,[face])
      assert.equal(Math.abs(neutral.nextBend),0)
    }
    s.handSide=sign
    tick(s,13,[face])
    assert.ok(Math.abs(s.nextBend)<.042)
    resetCarve(s)
    assert.equal(s.nextBend,0)
  }
})
