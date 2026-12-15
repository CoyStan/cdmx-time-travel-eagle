import test from 'node:test'
import assert from 'node:assert/strict'
import {saveLine,resumeLine} from '../src/native/saved-line.js'
import {resetWalls,pressWall} from '../src/native/wall-flight.js'
import {focusClock} from '../src/native/focus.js'
import {resetTurn,judgeTurn} from '../src/native/focus-turn.js'
import {resetLine} from '../src/native/lines.js'
import {openings,resetOpenings,windowAngle} from '../src/native/openings.js'
import {tapExit,prepareExit,traceExit} from '../src/native/window-stroke.js'
import {clearEncounters} from '../src/native/encounters.js'
import {swoop,resetSwoop} from '../src/native/swoop.js'
import {cover} from '../src/native/clearance.js'

function fresh(){
  const s={p:{x:0,y:2,z:-4.91},manual:true,elapsed:0,speed:20,vx:0,vy:0,vz:-20,bank:0,
    heldTuck:1,tuck:1,recovery:0,impact:0,hitCount:0,wingHits:0,work:0,dx:0,dz:0,brakingWork:0}
  clearEncounters(s);resetLine(s);resetTurn(s);resetWalls(s);resetOpenings(s)
  return s
}
test('a first-frame exit can finish the stroke but cannot award an old window',()=>{
  const hole={u:0,width:2.7,sill:1,head:3}
  const r={id:'one',face:0,x:0,y:0,z:0,height:4,width:7,depth:10,front:hole,back:hole}
  const city={flyThroughs:[r]}
  const prior=fresh()
  prior.elapsed=1
  prior.threshold={r,at:.5,hits:0,minSpeed:18,side:1,fold:.45,clean:true,entry:[0,2,5]}
  const saved=saveLine(prior)
  prior.threshold.entry[0]=-100
  for(let i=0;i<2;i++){
    const s=fresh(),rooms=openings(city)
    s.windowView=1
    resumeLine(s,saved)
    rooms.gather(s)
    assert.deepEqual(s.threshold.entry,[0,2,5])
    assert.ok(Number.isFinite(windowAngle(s,3,.235)))
    assert.ok(tapExit(s))
    s.p.z=-5.08
    s.elapsed=1/120
    rooms.trace(s,1/120)
    assert.equal(s.lastWindow.room,'one')
    assert.ok(s.lastWindow.inherited)
    assert.ok(!s.windowCount)
    prepareExit(s,1/120,{})
    assert.equal(s.exitDrive.start,s.elapsed)
    s.exitDrive.spent=30;s.speed+=1.4
    traceExit(s)
    assert.equal(s.line.total,0)
    assert.equal(s.bursts,0)
    assert.ok(!tapExit(s))
  }
})
test('a queued wall push preserves its pressure once, with fresh points on the next stroke',()=>{
  const before=fresh()
  before.elapsed=1.6
  const solid={lo:0,hi:3}
  const plane={side:-1,nx:1,nz:0,tx:0,tz:-1,skin:.54,clear:.54,first:0,end:14,across:8,eta:0}
  before.wallAim={...plane,solid}
  before.wall={side:-1,nx:1,nz:0,at:1.51,last:1.6,hits:0,metres:3.1,awarded:true}
  before.wallTap=1.77;before.pushSide=-1
  before.lastPush={at:1.18,side:1,nx:-1,nz:0,hits:0,chain:2,braceUntil:1.72}
  const saved=saveLine(before)
  assert.ok(!saved.wallAim.solid)
  const s=fresh()
  resumeLine(s,saved)
  assert.equal(s.lastPush.chain,0)
  assert.equal(s.wall,s.lastPress)
  s.wallAim={...plane,solid}
  s.elapsed=.008
  pressWall(s,1/120,{steer:1})
  assert.ok(s.work>90&&s.wallTap<0)
  assert.equal(s.lastPush.momentum,3)
  assert.equal(s.lastPush.chain,0)
  assert.equal(s.line.total,0)
  assert.equal(s.pushCount,0)
  assert.equal(saved.lastPress.metres,3.1)
})
test('a focus restart retains the time scale and release arc without claiming the old turn',()=>{
  const clock=focusClock()
  clock.restart(.25)
  assert.equal(clock.tick(1/60,true),1/240)
  const s=fresh(),prior=fresh()
  prior.elapsed=3
  prior.corner={x:2,y:2,z:4,at:2.73,apex:[1,2,3],dir:1,swing:Math.PI,track:0,low:3,
    min:15,bank:.75,length:8,peak:1,release:2.973,touches:0}
  const tape=saveLine(prior)
  resumeLine(s,tape)
  s.corner.apex[2]=-1
  s.track=0;s.elapsed=.08;s.altitude=2
  judgeTurn(s,1/120)
  assert.equal(s.corner,null)
  assert.equal(s.focusCount,0)
  assert.equal(tape.corner.apex[2],3)
})
test('a close replay lock still requires a held button and a visible live offering',()=>{
  const prior=fresh()
  prior.elapsed=2.14
  prior.target={id:10,boat:true,foot:0,start:24,height:3.8,x:0,y:1.7,z:-6.5,at:1}
  const tape=saveLine(prior)
  const again=({snatch=true,hidden=false,dz=0,id=10,sprig={y:1.7}}={})=>{
    const s=fresh(),ground={cover:cover()}
    resetSwoop(s)
    resumeLine(s,tape)
    s.track=s.yaw=0
    const boat={id,x:0,y:0,z:-6.5+dz,angle:0,size:1,sprig}
    if(hidden)ground.cover.block(0,0,-5.6,4,3,.2)
    const a=swoop({boats:[boat]},ground,cover())
    a.gather()
    a.aim(s,{snatch},1/120)
    assert.equal(s.resumeLock,null)
    assert.equal(s.line.total,0)
    if(s.target)assert.equal(s.target.owner,boat)
    return s.target
  }
  assert.equal(again().id,10)
  for(const change of [{snatch:false},{hidden:true},{dz:1.29},{id:11},{sprig:false}])assert.equal(again(change),null)
})
