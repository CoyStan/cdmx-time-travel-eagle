import test from 'node:test'
import assert from 'node:assert/strict'
import {keelWash} from '../src/native/keel-wash.js'
import {traffic,cover} from '../src/native/clearance.js'
import {readHull,updateHulls,hullWaves} from '../src/native/hulls.js'
import {clearEncounters,rollDeck,rock} from '../src/native/encounters.js'
const {abs,min,sin,cos}=Math

function water({size=1,moored=false,rider=false,speed=0,yaw=0}={}){
  const s={elapsed:2,speed:24,vx:0,vy:-7,vz:-23,p:{x:0,y:-.018,z:0}}
  clearEncounters(s)
  const b={x:0,z:0,id:4,a:yaw,size,speed,kind:1,moored,risk:.14,
    sweep:new Float32Array(12),alarm:0}
  if(rider)b.rider={id:5,riding:true,risk:.44,x:0,z:0,along:.66,across:.06,alarm:0}
  const moving=[]
  const dt=1/60
  traffic(moving,s.p,{boats:[b]},dt)
  function splash(x,z,extra=[],force=1){
    s.p.x=x*cos(yaw)+z*sin(yaw)
    s.p.z=z*cos(yaw)-x*sin(yaw)
    s.vx=-23*sin(yaw);s.vz=-23*cos(yaw)
    s.lastPlunge={at:s.elapsed,force}
    keelWash(s,dt/2,dt,moving,[...moving,...extra])
    return b.hull
  }
  return {s,b,moving,splash}
}
function dive({x=.22,depth=1.4,speed=24,rate=120}={}){
  const {s,b,moving}=water()
  s.p.x=x;s.p.y=-depth;s.depth=depth;s.speed=speed
  s.vy=0;s.vz=-speed;s.waterRun={}
  for(let i=1;i<=rate;i++){
    s.elapsed=2+i/rate;s.p.z=(.51-i/rate)*speed
    keelWash(s,1/rate,1/rate,moving,moving)
  }
  return {s,b,q:b.hull}
}
const strength=q=>q.waves.reduce((sum,e)=>sum+e.lift,0)

test('a splash travels to the near side first, reversing heel across either rail',()=>{
  const a=water().splash(-1.72,0),b=water().splash(1.72,0),c=water({yaw:1.44}).splash(1.72,0)
  assert.equal(a.waves.length,6)
  const first=Math.min(...a.waves.map(w=>w.start))
  assert.ok(first>2.21)
  const before=readHull(a,first-.01)
  assert.equal(abs(before.roll)+abs(before.heave),0)
  assert.equal(before.done,false)
  const z=readHull(a,first+.09)
  assert.ok(z.roll<-.024&&z.heave>.01)
  for(let i=0;i<221;i++){
    const t=2+i/60
    const l=readHull(a,t),r=readHull(b,t),rot=readHull(c,t)
    assert.ok(abs(l.roll+r.roll)<1e-7&&abs(l.heave-r.heave)<1e-7)
    assert.ok(abs(r.roll-rot.roll)<1e-7&&abs(r.pitch-rot.pitch)<1e-7)
    assert.ok(abs(l.heave)<.136&&abs(l.roll)<.23&&abs(l.pitch)<.072)
  }
  assert.equal(readHull(b,6).done,true)
})

test('a moving bow meets the wave sooner, the loaded and the moored hull give less',()=>{
  const soon=q=>min(...q.waves.map(e=>e.start))
  const first=water().splash(0,4)
  const coming=water({speed:1.6}).splash(0,4)
  const leaving=water({speed:-1.6}).splash(0,4)
  assert.ok(soon(coming)<soon(first)&&soon(first)<soon(leaving))
  const tied=water({moored:true}).splash(0,4)
  const loaded=water({rider:true}).splash(0,4)
  assert.ok(strength(tied)<strength(first)*.54)
  assert.ok(strength(loaded)<strength(first))
  const crest=readHull(first,soon(first)+.142)
  assert.ok(crest.pitch<-.01&&abs(crest.roll)<.0001)
})

test('pressure runs from bow to stern with speed, depth and offset, without a hit',()=>{
  const a=dive(),b=dive({depth:2.78}),c=dive({speed:14}),d=dive({x:1.26})
  assert.equal(a.q.waves.length,6)
  assert.ok(a.q.waves.every(e=>e.under))
  assert.deepEqual(a.q.waves.map(e=>e.end),[1,1,0,0,-1,-1])
  assert.ok(strength(a.q)>strength(b.q)*1.74&&strength(a.q)>strength(c.q)*2.6)
  assert.ok(strength(a.q)>strength(d.q))
  assert.equal(a.s.washed,1)
  assert.equal(a.s.rocks+a.s.capsizes+a.s.touches+a.s.moments.length,0)
  assert.equal(dive({x:4.64}).q,undefined)
  for(const rate of [50,60,90,144,240]){
    const q=dive({rate}).q
    assert.equal(q.waves.length,6)
    for(let i=0;i<6;i++)assert.ok(abs(q.waves[i].start-a.q.waves[i].start)<1e-8)
  }
})

test('walls cut off both rails while high bridge decks leave the water open',()=>{
  function barrier(y){
    const space=cover(),list=[]
    space.block(1.08,y,0,.22,2,12)
    space.query(list,1,0,0,7)
    return list
  }
  assert.ok(!water().splash(2.2,0,barrier(-1)))
  assert.ok(water().splash(2.2,0,barrier(2.07)))
  assert.ok(!water().splash(-8,0))
  assert.ok(!water().splash(2,0,[],.003))
})

test('crew, hull and water receive one disturbance. A direct blow takes over continuously',()=>{
  const {b,s,splash}=water({rider:true})
  const q=splash(1.55,0)
  const first=min(...q.waves.map(w=>w.start))
  s.elapsed=first-.03;updateHulls(s)
  assert.equal(b.alarm,0)
  s.elapsed=first+.098;updateHulls(s)
  const tilt=b.tilt,sources=[]
  assert.ok(tilt.roll>.013&&b.alarm>.17&&b.rider.alarm>.1)
  rollDeck(b)
  assert.ok(abs(b.sweep[8]-tilt.roll)<1e-6)
  hullWaves(s,sources,1/60)
  assert.ok(sources.some(e=>e.kind==='rail'&&abs(e.amplitude)>.06))
  const impact=rock(s,b,-.62,.61,0,11,0,0,11)
  assert.ok(impact&&!impact.wash)
  assert.ok(abs(tilt.roll-b.tilt.roll)<1e-6)
  assert.equal(s.rocks,1)
  splash(-1.2,0)
  assert.equal(b.hull,impact)
  clearEncounters(s)
  assert.equal(b.alarm+b.rider.alarm+s.washed,0)
  assert.ok(!b.tilt&&!b.hull)
})

test('later impulses leave retained samples and arbitrary backwards seeks untouched',()=>{
  const {b,s,splash}=water()
  const q=splash(1.7,.77),pose=readHull(q,2.481)
  s.elapsed=2.51
  const r=splash(-1.81,.27)
  assert.notEqual(q,r)
  assert.equal(q.waves.length,6)
  assert.equal(r.waves.length,12)
  const expected=readHull(r,2.95)
  for(const t of [3.61,2.58,4.171,2.674,2.95]){
    s.elapsed=t
    updateHulls(s)
  }
  assert.deepEqual(readHull(q,2.481),pose)
  assert.deepEqual(b.tilt,expected)
  s.elapsed=8
  updateHulls(s)
  assert.equal(s.hulls.size,0)
  assert.ok(!b.hull&&!b.tilt)
})
