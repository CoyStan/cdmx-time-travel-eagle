import test from 'node:test'
import assert from 'node:assert/strict'
import {cover} from '../src/native/clearance.js'
import {loadCarve,resetCarve,carveSeat} from '../src/native/carve.js'
const {PI,abs,sin,cos,atan2}=Math
const delta=(a,b)=>atan2(sin(a-b),cos(a-b))

function state(side){
  const s={elapsed:2,p:{x:0,y:3,z:0},handSide:-side,handAt:1.956,wall:{side,at:1.977},
    bank:side*1.03,vx:0,vy:0,vz:-18,altitude:2,speed:18,tuck:.95,heldTuck:1,yaw:0,slip:0,
    wingHits:0,hitCount:0,touches:0,impact:0,brake:0}
  resetCarve(s)
  return s
}

test('Wrist first, chest second and eye still following on two hard corners, across the yaw wrap',()=>{
  for(const side of [-1,1])for(const hz of [60,90,120,180]){
    const s=state(side),dt=1/hz
    let chest=0,apart=0
    for(let i=0;i<=hz*.51;i++){
      const age=i*dt
      const dir=side*(age<.054?0:age<.251?1.34:2.85)
      const turn=side*(age<.054?0:age<.251?.093:1.81)
      const start=side*2.66
      s.yaw=delta(start+turn,0)
      s.vx=-18*sin(start+dir)
      s.vz=-18*cos(start+dir)
      s.elapsed+=dt
      loadCarve(s,dt,[])
      const next=s.yaw+s.carveYaw
      if(i)assert.ok(abs(delta(next,chest))<13.36*dt)
      apart=Math.max(apart,abs(s.carveYaw-s.eyeTurn))
      chest=next
      assert.ok(Number.isFinite(carveSeat(s).yaw))
      assert.deepEqual([s.vx,s.vz,s.yaw],[-18*sin(start+dir),-18*cos(start+dir),delta(start+turn,0)])
    }
    assert.ok(apart>.27)
    assert.ok(abs(delta(chest,side*(2.66+2.85)))<.28)
  }
})

test('A high hand opens on the first free stroke and stays tucked under a lintel',()=>{
  for(const side of [-1,1])for(const block of [false,true]){
    const s=state(side)
    const list=block?[cover().block(0,3.45,0,12,2,12)]:[]
    s.wall=null
    s.lastPush={side,hits:0,at:s.elapsed,metres:2.23}
    let peak=0
    for(let i=0;i<66;i++){
      s.elapsed+=1/120
      loadCarve(s,1/120,list)
      peak=Math.max(peak,s.kickSpan)
    }
    if(block)assert.equal(peak,0)
    else assert.ok(peak>.82)
    assert.ok(s.kickSpan<.001)
    resetCarve(s)
    assert.equal(s.kickSpan+s.eyeTurn+s.carveYaw,0)
    assert.equal(s.carveBase,null)
  }
})
