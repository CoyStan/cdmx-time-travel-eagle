import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {resetCarve,loadCarve,carveSeat} from '../src/native/carve.js'
import {wallTap} from '../src/native/wall-flight.js'

test('a held bank keeps its weight across a recess but gets no extra stone or propulsion',()=>{
  for(const side of [-1,1])for(const fps of [24,30,60,90,120]){
    const gap=[]
    let contact=0,rejoined=false
    const {s,summary}=glide({instinct:true,fps,duration:1.88,start:[side*3.9,3.94,32,0,23],
      layout(g){
        g.cover.block(0,0,0,420,1.6,420)
        for(const d of [1,-1])g.cover.block(side*10,0,10+d*31.4,2,10,60)
      },
      controls(t,p){
        const v=p.state
        if(v.wall){
          assert.equal(v.wall.side,side)
          if(gap.length)rejoined=true
          contact++
        }else if(contact){
          gap.push({metres:v.wallMetres,tip:side*v.carveSide,body:side*v.carveFollow,
            load:v.carveLoad,at:v.wallPalm?.at,last:v.lastPress.last})
        }
        return {steer:side,tuck:true}
      }})
    assert.ok(rejoined&&gap.length>=2)
    for(const q of gap){
      assert.equal(q.metres,gap[0].metres)
      assert.equal(q.at,gap[0].at)
      assert.equal(q.last,gap[0].last)
      assert.ok(q.load>.82&&q.body>.82)
    }
    assert.ok(gap.at(-1).tip<.5&&s.wallMetres>19)
    assert.equal(s.pushCount+s.wingHits+s.touches+s.hitCount,0)
    assert.ok(summary.error<.001)
  }
})

function ready(side){
  const t=2
  const s={elapsed:t,wall:null,handSide:side,handAt:1.6,lastPress:{side,last:t,metres:3,hits:0},
    wallPalm:{side,at:t},speed:20,vx:0,vy:0,vz:-20,p:{x:2,y:3,z:-4},bank:-side*.7,altitude:2,
    yaw:0,slip:0,heldTuck:1,impact:0,brake:0,hitCount:0,touches:0,wingHits:0,pushUntil:0,hitTime:0}
  resetCarve(s)
  s.carveSide=s.carveFollow=side
  s.carveLoad=1
  return s
}
const tick=(s,count)=>{
  for(let i=0;i<count;i++){s.elapsed+=1/120;loadCarve(s,1/120)}
  return carveSeat(s)
}

test('lifting or changing hand, a stroke, a room or a collision releases the shoulder',()=>{
  for(const side of [-1,1]){
    const held=ready(side)
    assert.ok(tick(held,13).load>.85)
    for(const change of [{handSide:0},{handSide:-side},{handAt:2.001},{wallPalm:null},
      {lastPush:{side,at:2,hits:0,metres:3}},{brake:.34},{speed:9.4},{wingHits:1},{touches:1},
      {hitCount:1,impact:.21},{waterRun:{}},{entryPitch:1},{windowPass:{}}]){
      const s=Object.assign(ready(side),change)
      assert.ok(tick(s,13).load<.42)
      assert.ok(Math.abs(s.carveFollow)<.42)
    }
    const coast=ready(side)
    tick(coast,25)
    assert.equal(wallTap(coast),false)
    assert.ok(tick(coast,42).load<.06)
  }
})

test('a steep counterturn opens only on real contact and an opposing hand, and respects a low beam',()=>{
  for(const side of [-1,1]){
    const cut=()=>Object.assign(ready(side),{handSide:-side,wall:{at:2,side},yaw:-side*1.3})
    const s=cut(),q=tick(s,17)
    assert.ok(s.carveArc*side>.91&&q.arc>.91&&s.carveSpan>.83)
    assert.deepEqual([s.p,s.vx,s.vy,s.vz,s.bank,s.yaw],[{x:2,y:3,z:-4},0,0,-20,-side*.7,-side*1.3])
    const low=Object.assign(cut(),{ceiling:4.2})
    assert.ok(tick(low,17).pitch>q.pitch+.27)
    for(const change of [{handSide:side},{handSide:0},{wall:null},{yaw:0},{speed:6},{impact:.25}]){
      const idle=Object.assign(cut(),change)
      tick(idle,17)
      assert.equal(idle.carveArc,0)
      assert.equal(idle.carveSpan,0)
    }
    s.handSide=side
    tick(s,24)
    assert.ok(Math.abs(s.carveArc)<.03)
    resetCarve(s)
    assert.equal(s.carveArc+s.carveFollow+s.carveSpan,0)
  }
})
