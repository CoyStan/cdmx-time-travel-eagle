import assert from 'node:assert/strict'
import test from 'node:test'
import {resetCarve,loadCarve,carveSeat} from '../src/native/carve.js'
import {focusInput,resetTurn} from '../src/native/focus-turn.js'
import {cover} from '../src/native/clearance.js'

const dt=1/120
function launch(sign,change={}){
  const s={p:{x:0,y:3,z:0},vx:0,vy:0,vz:-20,speed:20,altitude:2,slip:0,
    handSide:-sign,handAt:1.89,elapsed:2,bank:sign*.63,yaw:0,slope:0,wall:{at:1.94,side:-sign},
    heldTuck:1,impact:0,brake:0,hitCount:0,touches:0,wingHits:0,pushUntil:0,hitTime:0}
  resetCarve(s)
  resetTurn(s)
  return Object.assign(s,change)
}
function face(z=-2.25,height=9){return cover().block(0,0,z,14,height,1)}
function tick(s,count=19,list=[face()],input={focus:true,steer:s.handSide}){
  for(let i=0;i<count;i++){
    s.elapsed+=dt
    focusInput(s,input,dt,0)
    loadCarve(s,dt,list)
  }
  return {...carveSeat(s)}
}

test('a held slow bank turns the breast and eye toward the selected hand without changing the course',()=>{
  for(const sign of [-1,1]){
    const s=launch(sign),camera=tick(s)
    assert.equal(s.focusHand,sign)
    assert.equal(s.focusTurn,0)
    assert.ok(sign*s.turnSeat>.82&&sign*s.turnLead>.67)
    assert.ok(sign*s.carveYaw>.5&&sign*camera.yaw>.56&&camera.pivot>.82)
    assert.deepEqual([s.p,s.vx,s.vy,s.vz,s.yaw,s.speed,s.bank,s.handSide],
      [{x:0,y:3,z:0},0,0,-20,0,20,sign*.63,-sign])
    const low=tick(launch(sign,{ceiling:4.16}))
    assert.ok(low.pitch>camera.pitch+.4)
    assert.ok(Math.abs(low.yaw-camera.yaw)<.001)
    resetCarve(s)
    resetTurn(s)
    assert.deepEqual([s.turnSeat,s.turnLead,s.focusHand,carveSeat(s).pivot],[0,0,0,0])
  }
})

test('centred or free steering cannot start the overhead turn and a room or a low ledge never triggers it',()=>{
  for(const sign of [-1,1]){
    for(const change of [{wall:null},{wall:{at:2,side:sign}},{waterRun:{}},{impact:.14},
      {entryPitch:1},{resting:true},{windowPass:{error:0,eta:.045,across:0}},{brake:.6},
      {vz:0},{vz:-8},{handSide:0},{handSide:-.18*sign}]){
      const s=launch(sign,change)
      assert.equal(tick(s).pivot,0,JSON.stringify(change))
      assert.equal(s.turnSeat,0)
    }
    for(const change of [{focus:false},{plunge:true},{brake:true}]){
      const s=launch(sign)
      tick(s,20,[face()],{focus:true,steer:-sign,...change})
      assert.equal(s.focusHand,0)
      assert.equal(s.turnLead,0)
    }
    for(const list of [[],[face(-8)],[face(-1.6,.63)],[{...face(),crossing:true}]]){
      const s=launch(sign)
      assert.equal(tick(s,20,list).pivot,0)
    }
  }
})

test('the pilot can centre or cross the bank while the body catches a reversal',()=>{
  for(const sign of [-1,1]){
    const s=launch(sign)
    tick(s)
    s.yaw=-sign*2.32
    tick(s,20,[])
    assert.ok(sign*s.carveYaw>1.86)
    s.handSide=0
    s.wall=null
    const coast=tick(s,13,[],{focus:false})
    assert.ok(coast.pivot===0&&sign*coast.yaw>1.86)
    s.handSide=sign
    tick(s,12,[])
    assert.ok(sign*s.turnSeat<.075&&sign*s.turnLead<.51)
    s.wall={side:sign,at:s.elapsed}
    s.yaw=0
    const reverse=tick(s)
    assert.ok(sign*reverse.yaw<-.56&&reverse.pivot>.8)
    s.handSide=0
    s.impact=.2
    tick(s,30,[])
    assert.ok(Math.abs(s.turnSeat)<.03&&Math.abs(s.turnLead)<.03)
  }
})
