import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {transfer,readHull} from '../src/native/hulls.js'
import {oar} from '../src/native/stroke.js'
import {traffic} from '../src/native/clearance.js'
import {casting} from '../src/native/company.js'
import {clearEncounters,advanceResponses,displacedWater,rock,rollDeck,overboard,reel} from '../src/native/encounters.js'

const {PI,sin,cos,abs}=Math
function setup(double=false,tied=false){
  const s={elapsed:1}
  clearEncounters(s)
  const b={a:0,x:0,z:0,id:4,kind:double?4:1,speed:0,size:1,risk:.36,courage:.5,
    moored:tied,moving:1,stroke:0,sweep:new Float32Array(12)}
  if(double)b.rider={riding:true,id:5,along:.876,across:0,x:0,z:.876,risk:.71,
    localSize:.9,seat:[.876,0,.9,0],sweep:b.sweep}
  if(!tied)oar(b)
  return {b,s}
}
const pass=(s,b,speed=24,wing=0)=>rock(s,b,-.779,.39,0,speed,0,0,speed,wing)
const next=(s,t)=>{s.elapsed=1+t;advanceResponses(s,1/60)}

test('Mirrored broadside impacts reverse roll. A fore and aft hit pitches instead',()=>{
  const {b}=setup()
  for(const yaw of [0,-PI*.5,1.176,-3.68]){
    b.a=yaw
    const c=cos(yaw),a=sin(yaw)
    for(const i of [-1,1]){
      const q=transfer(b,-i*.74*c,.39,i*.74*a,24*i*c,0,-24*i*a,24)
      assert.ok(q.flip&&q.side===i)
      q.at=1
      assert.ok(abs(readHull(q,2.44).roll+i*PI)<.07)
      assert.ok(abs(q.pitch)<1e-6)
      const end=transfer(b,-i*3.17*a,.34,-i*3.17*c,24*i*a,0,24*i*c,24)
      assert.ok(!end.flip&&end.roll<.001&&abs(end.pitch)>.05)
    }
  }
})

test('Near rail, midships and far rail plunges with the same velocity transfer different moments',()=>{
  const {b}=setup()
  const drop=x=>transfer(b,x,.91,.63,0,-27,0,27)
  assert.equal(drop(0).flip,false)
  assert.ok(drop(.49).flip&&drop(-.49).flip)
  assert.equal(drop(-.49).side,-1)
  assert.equal(drop(.49).side,1)
  assert.ok(transfer(b,-.8,.38,0,5,0,24,5).roll<.18)
})

test('A graze can become a capsize once. Both occupants splash and climb back, without direct touches',()=>{
  const {s,b}=setup(true)
  assert.equal(pass(s,b,30,-1).kind,'rock')
  assert.equal(b.rider.response.type,reel)
  s.elapsed+=1/120
  const event=pass(s,b)
  assert.equal(event.kind,'capsize')
  assert.equal(pass(s,b),undefined)
  assert.equal(b.response.type,overboard)
  assert.equal(b.rider.response.type,overboard)
  assert.equal(s.capsizes,1)
  assert.equal(s.spills,2)
  assert.equal(s.touches,0)
  assert.equal(s.hulls.size,1)
  next(s,.28)
  const waves=[]
  displacedWater(s,waves,1/60)
  assert.equal(waves.length,2)
  for(const wave of waves){
    assert.equal(wave.kind,'rail')
    assert.equal(wave.roll,b.tilt.roll)
    assert.ok(Number.isFinite(wave.roll))
  }
  assert.ok(waves[0].amplitude*waves[1].amplitude<0)
  next(s,1.61)
  assert.ok(abs(b.tilt.roll)>3.01&&abs(b.tilt.heel)<.1&&b.tilt.hold>.98)
  oar(b)
  rollDeck(b)
  const actors=casting(2,2)
  actors.cue(0,0,.5,4,0,0,1.61,0,b)
  actors.cue(1,0,.5,8,0,0,1.61,0,b.rider)
  assert.ok(abs(actors.strokes[8])<.08&&abs(actors.strokes[12])>3)
  assert.ok(abs(actors.strokes[16+12]-.876)<.001)
  const list=[]
  traffic(list,{x:0,y:.38,z:0},{boats:[b]},.017)
  assert.equal(list.length,3)
  assert.ok(list[0].hi<.45&&list[0].lo<-.29)
  next(s,3.57)
  assert.ok(abs(b.tilt.roll)<.26)
  for(const kind of ['splash','clamber'])assert.equal(s.moments.filter(e=>e.kind===kind).length,2)
  next(s,5.01)
  assert.equal(s.responders.size+s.hulls.size,0)
  assert.equal(b.tilt,null)
  assert.ok(!b.response&&!b.rider.response)
})

test('Tethers keep a moored boat upright. The next launch clears its jolt and crew',()=>{
  const {b,s}=setup(true,true)
  b.kind=6
  assert.equal(pass(s,b,32).kind,'rock')
  next(s,.161)
  rollDeck(b)
  const angle=b.sweep[8]
  assert.ok(abs(angle)>.05&&abs(angle)<.65)
  rollDeck(b)
  assert.equal(angle,b.sweep[8])
  assert.equal(b.rider.response.type,reel)
  assert.equal(b.response,undefined)
  clearEncounters(s)
  assert.equal(b.hull,null)
  assert.equal(b.sweep[8],0)
  assert.equal(s.hulls.size+s.rocks+s.responders.size,0)
})

test('A live swept hit can rock or overturn the same hull at different approach speeds',()=>{
  for(const fps of [24,30,60,120,165])for(const speed of [13,28]){
    const {b}=setup()
    b.a=PI/2
    const {s,summary}=glide({fps,instinct:true,duration:2.37,start:[0,.28,18,0,speed],
      layout:(_,c)=>c.boats.push(b),controls(t,p){
        advanceResponses(p.state,1/fps)
        return {vertical:-1,stoop:true,tuck:true}
      }})
    assert.equal(s.hitCount,1)
    assert.equal(s.capsizes,+(speed===28))
    assert.ok(s.lastHull.force>.52&&s.lastHull.force<=1)
    assert.ok(summary.speed>10&&Math.hypot(s.p.x,s.p.z)>8)
  }
})
