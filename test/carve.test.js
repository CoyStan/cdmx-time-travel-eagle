import test from 'node:test'
import assert from 'node:assert/strict'
import {cover} from '../src/native/clearance.js'
import {resetCarve,loadCarve,carveSeat,cornerLook} from '../src/native/carve.js'
import {glide} from '../scripts/glide.mjs'

test('the leaning shoulder and kick open on opposite sides without an impulse from the lens',()=>{
  for(const side of [-1,1]){
    const s={elapsed:0,wall:{at:0,side},bank:-side*.81,vx:0,vy:0,vz:-22,
      altitude:2,speed:22,tuck:.95,heldTuck:1,yaw:-side*.57,slip:0,wingHits:0,hitCount:0,touches:0}
    resetCarve(s)
    let last=0,wet=0
    for(let i=1;i<=38;i++){
      s.elapsed=i/120
      loadCarve(s,1/120)
      const q=carveSeat(s)
      assert.ok(Math.abs(q.roll-last)<.08)
      last=q.roll
      wet=Math.max(wet,q.load)
    }
    const low={...carveSeat(s)}
    assert.ok(wet>.99&&low.distance<.65&&low.look*side>.17)
    assert.ok(s.carveYaw*side>.31)
    s.lastPush={at:s.elapsed,hits:0,side}
    s.wall=null
    for(let j=0;j<16;j++){s.elapsed+=1/120;loadCarve(s,1/120)}
    const high=carveSeat(s)
    assert.ok(high.distance>low.distance+.17&&high.kick>.93)
    assert.ok(high.look*side<0)
    assert.deepEqual([s.vx,s.vy,s.vz,s.yaw,s.bank],[0,0,-22,-side*.57,-side*.81])
    s.wall={at:s.elapsed,side:-side}
    loadCarve(s,1/120)
    assert.equal(carveSeat(s).kick,0)
  }
})

test('a hard face checks the breast and a boat wreck keeps its own response',()=>{
  for(const grade of ['hard','wreck','scrape']){
    const s={elapsed:1.08,lastHit:{grade,at:1,kind:grade==='wreck'?'boat':'wall'},bank:0,speed:15,
      yaw:0,slip:0,vx:0,vz:-15,altitude:2}
    resetCarve(s)
    loadCarve(s,1/120)
    const q=carveSeat(s)
    assert.equal(q.hard>.96,grade==='hard')
    assert.equal(q.pitch<-.28,grade==='hard')
    assert.equal(q.load+q.kick,0)
    s.elapsed=1.58;loadCarve(s,1/120)
    assert.equal(carveSeat(s).hard,0)
  }
})

test('a sustained tucked wall run carries the pilot at every refresh rate',()=>{
  for(const fps of [24,30,60,120])for(const hand of [-1,1]){
    const {s,summary}=glide({fps,duration:1.75,instinct:true,start:[hand*3.9,3.94,32,0,23],
      layout(g){
        g.cover.block(0,0,0,420,1.6,420)
        for(const side of [-1,1])g.cover.block(10*side,0,0,2,10,411)
      },controls:{tuck:true,steer:hand}})
    assert.equal(s.hitCount+s.wingHits+s.touches,0)
    assert.ok(s.wallMetres>12&&s.carveSide*hand>.91)
    assert.ok(s.speed>16&&s.arm>.92&&summary.error<1e-6)
    assert.ok(s.chaseMotion.fov>56&&s.chaseMotion.fov<78)
  }
})

test('the free shoulder takes the load, coasts through a seam and releases on a new bank',()=>{
  for(const side of [-1,1]){
    const s={elapsed:0,wall:{at:0,side},handSide:side,bank:-side*.86,vx:0,vy:0,vz:-22,
      altitude:2,speed:22,tuck:.95,heldTuck:1,yaw:0,slip:0,impact:0}
    resetCarve(s)
    const advance=(s,n)=>{
      for(let i=0;i<n;i++){s.elapsed+=1/120;loadCarve(s,1/120)}
    }
    advance(s,10)
    assert.ok(s.carveDraw<0)
    advance(s,24)
    assert.ok(s.carveDraw>.78)
    s.wall=null
    const reversed={...s,handSide:-side}
    advance(s,5);advance(reversed,5)
    assert.ok(s.carveBend*side>reversed.carveBend*side+.14)
    assert.ok(s.carveDraw>reversed.carveDraw)
    advance(s,70)
    assert.ok(Math.abs(s.carveDraw)<.0001&&Math.abs(s.carveBend)<.0001)
    assert.equal(s.vx,0)
    assert.equal(s.wall,null)
  }
})

test('on a hard face the arm carries through the loss of speed, then the free wing catches',()=>{
  for(const side of [-1,1])for(const hz of [30,60,90,120]){
    const s={elapsed:.98,bank:0,speed:21,yaw:0,slip:0,vx:0,vz:-21,altitude:2,heldTuck:1}
    resetCarve(s)
    loadCarve(s,1/hz)
    const approach=carveSeat(s).distance
    s.lastHit={id:14,at:1,side,kind:'wall',grade:'hard',normal:[0,0,1],closing:19,speed:21}
    s.speed=13;s.vx=-side*12;s.vz=5
    for(let i=0;i<=hz*.64;i++){
      const age=i/hz
      s.elapsed=1+age
      loadCarve(s,1/hz)
      const seat=carveSeat(s)
      if(!i)assert.equal(seat.distance,approach)
      if(age>.065&&age<.097){
        assert.ok(seat.distance<=approach-.19&&seat.roll*side<-.165)
        assert.ok(s.stoneSwing*side>.81&&s.stoneFan<.05)
      }
      if(age>.21&&age<.254){
        assert.ok(s.stoneFan>.91&&s.stoneSwing*side<-.06)
        assert.ok(!seat.lag)
      }
      assert.deepEqual([s.vx,s.vz,s.speed,s.bank,s.yaw],[-side*12,5,13,0,0])
    }
    assert.ok(!s.stoneHit&&!s.stoneFan&&!s.stoneCheck&&!s.stoneLag&&!s.stoneSwing)
  }
})

test('a low rail, submerged shoulder or overhead strike leaves the plunge and vault views alone',()=>{
  for(const different of [{normal:[0,-1,0]},{submerged:true},{kind:'boat'},{kind:'paddler'},{grade:'glance'}]){
    const s={elapsed:1.078,bank:0,speed:14,yaw:0,slip:0,vx:0,vz:14,altitude:2,
      lastHit:{at:1,kind:'wall',grade:'hard',side:1,normal:[0,0,1],speed:21,closing:19,...different}}
    resetCarve(s)
    loadCarve(s,1/120)
    const q=carveSeat(s)
    assert.ok(!s.stoneHit&&!s.stoneFan&&!s.stoneCheck&&!s.stoneLag&&!s.stoneSwing)
    assert.deepEqual([q.roll,q.look,q.pitch,q.distance,q.fov],[0,0,0,1,0])
  }
})

test('the eye can lead an outside catch but only on the chosen hand',()=>{
  for(const side of [-1,1]){
    const o=cover().block(side*2.8,0,0,2,8,32)
    const s={elapsed:1,handAt:.837,handSide:-side,p:{x:0,y:2.1,z:0},vx:13.7*side,vy:0,vz:-10.9}
    const before={...s}
    assert.ok(cornerLook(s,[o])*side>.21)
    assert.deepEqual(s,before)
    for(const q of [{handSide:0},{handAt:.381},{impact:.27},{windowPass:{}},{vx:-s.vx}])
      assert.equal(Math.abs(cornerLook({...s,...q},[o])),0)
  }
})

test('the chase comes to shoulder height during a low loaded tuck and releases above the roofs',()=>{
  const s={bank:.62,speed:18,altitude:3.2,heldTuck:1,carveLoad:.92,carveDraw:.4}
  const q=carveSeat(s)
  assert.ok(q.lowLoad>.89&&q.pitch>.09)
  s.heldTuck=0
  assert.ok(carveSeat(s).pitch<-.24)
  s.heldTuck=1
  for(const other of [{altitude:20},{stoneHit:1},{speed:6},{windowView:1},{carveLoad:0}]){
    const seat=carveSeat({...s,...other})
    assert.equal(seat.lowLoad,0)
  }
})
