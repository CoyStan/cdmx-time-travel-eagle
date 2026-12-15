import assert from 'node:assert/strict'
import test from 'node:test'
import {readWall,resetWalls,pressWall} from '../src/native/wall-flight.js'
import {cover} from '../src/native/clearance.js'

// An outside turn onto the face of a projecting jamb. Always exercise
// the real oriented collision box and check both signs of the bank.
function skim(side,{width=2.116,height=7,depth=.16,age=.17,roll=.72,steer=-side,
  gap=.67,tangent=.84,along=0,tuck=true,brake=false,vertical=0,speed=17}={}){
  const dt=1/120
  const wall=cover().block((1+depth/2)*side,0,along,depth,height,width)
  const vx=speed*side*Math.sqrt(1-tangent*tangent),vz=-speed*tangent
  const input={steer,brake,vertical,tuck}
  const s={manual:true,p:{x:side*(1-gap),y:1.75,z:0},vx,vy:0,vz,dx:vx*dt,dy:0,dz:vz*dt,
    elapsed:2,speed,bank:roll*side,bankRate:0,impact:0,brakingWork:0,work:0,heldTuck:+tuck,
    hitCount:0,wingHits:0,touches:0,checkLeft:0,checkRight:0,moments:[],sequence:0}
  resetWalls(s)
  s.handSide=Math.sign(steer);s.handAt=s.elapsed-age
  const before=[vx,vz,s.dx,s.dz]
  readWall(s,dt,input,0,[wall])
  pressWall(s,dt,input,[])
  assert.equal(s.work,0)
  assert.ok(Math.abs(.5*(speed**2-s.vx*s.vx-s.vz*s.vz)-s.brakingWork)<1e-7)
  if(!s.wall)assert.deepEqual([s.vx,s.vz,s.dx,s.dz],before)
  return s
}

test('a short plaster return can support a fresh turn on either outside wrist',()=>{
  for(const side of [-1,1]){
    const s=skim(side)
    assert.equal(s.wall?.side,side)
    assert.ok(s.wallMetres>.1&&s.vz< -15&&Math.abs(s.vx)<.1)
    assert.ok(s.wallAim.catch&&s.wallAim.reach<.65)
    assert.ok(s.moments.some(event=>event.kind==='scuff'))
  }
})

test('no wrist on a post, low parapet, distant edge, old command or neutral glide',()=>{
  for(const side of [-1,1])for(const change of [{width:1.48},{depth:1.53},{height:2},
    {along:1.24},{gap:.91},{steer:0},{brake:true},{age:.41},{vertical:1},{speed:9}]){
    const s=skim(side,change)
    assert.equal(s.wall,null,JSON.stringify(change))
    assert.equal(s.wallMetres,0)
  }
})

test('after the initial reach a committed bank can still take a steep approach',()=>{
  for(const side of [-1,1]){
    const take=change=>skim(side,{width:27,gap:.78,tangent:.24,age:.43,...change})
    const s=take()
    assert.equal(s.wall?.side,side)
    assert.ok(s.vz< -14&&s.brakingWork>5)
    for(const change of [{steer:0},{roll:-.8},{roll:.34},{age:.53},{brake:true},{gap:1.06},
      {steer:-side*.46},{tangent:.351},{tangent:.51},{vertical:1}]){
      assert.equal(take(change).wall,null,JSON.stringify(change))
    }
  }
})
