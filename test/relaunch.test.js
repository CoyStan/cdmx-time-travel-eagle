import test from 'node:test'
import assert from 'node:assert/strict'
import {V3,Camera} from '../src/native/math.js'
import {recording} from '../src/native/recording.js'
import {resumeFlight,resumeNeighbours} from '../src/native/relaunch.js'
import {raptor} from '../src/native/raptor.js'
import {flick} from '../src/native/instinct.js'

function trace(){
  const bird=raptor()
  const life={boats:[],people:[],near:[],population:0}
  const tape=recording(bird,new Camera(),life)
  const s={p:new V3(3,.4,60),speed:20,vx:0,vy:0,vz:-20,manual:true,track:0,yaw:0,tuck:.84,
    impact:0,breach:0,elapsed:1,airStart:2,responders:new Set(),moments:[],bank:1.04,
    clearTo:1.75,settleUntil:1.25,tailUntil:.6,freeTail:0,strokePower:.93,phase:1.47,
    heldTuck:.86,carry:5,score:200,rebound:107,wingHits:3,beating:true,firstStroke:false}
  const write=t=>{
    s.elapsed=t;s.p.z=80-20*t
    bird.root.position.copy(s.p)
    bird.update(1/60,{...s,time:10+t,pitch:0,skim:0,altitude:.4})
    tape.capture(s,10+t)
  }
  return {bird,s,write,tape,life}
}

test('a new approach retains motion and wind time, and clears the old score and collision impulse',()=>{
  const {bird,s,write,tape}=trace()
  write(1);write(1.1);write(1.2)
  const wings=bird.remember()
  write(1.3);write(1.41)
  const take=tape.open(s,11.41)
  const site=take.launch(1.23)
  assert.equal(site.at,11.2)
  assert.deepEqual(site.start,[3,.4,56,0,20])
  assert.deepEqual(site.wings,wings)
  const fresh={p:new V3(),elapsed:0,score:0,rebound:0,wingHits:0}
  bird.reset()
  resumeFlight(fresh,site,bird)
  assert.deepEqual(bird.remember(),wings)
  assert.equal(fresh.elapsed,0)
  assert.equal(fresh.airStart,3.2)
  assert.equal(fresh.vz,-20)
  assert.equal(fresh.heldTuck,.86)
  assert.equal(fresh.bank,1.04)
  assert.ok(fresh.beating&&!fresh.firstStroke)
  assert.ok(Math.abs(fresh.settleUntil-.05)<1e-8&&Math.abs(fresh.clearTo-.55)<1e-8)
  assert.equal(fresh.tailUntil,0)
  assert.ok(!fresh.rebound&&!fresh.wingHits&&!fresh.score)
  assert.equal(take.launch(1.41).at,11.41)
})

test('practice goes back to clear air during a collision or dive and never picks a later pose',()=>{
  const {s,write,tape}=trace()
  s.waterRun={};write(1)
  s.waterRun=null;write(1.15);write(1.2)
  s.lastHit={at:1.23};write(1.3)
  s.waterRun={};write(1.64)
  s.waterRun=null;s.breach=.8;write(2)
  s.breach=0;s.impact=.32;write(2.25)
  s.impact=0;s.lastGoods={at:2.24};write(2.41)
  write(2.75)
  const take=tape.open(s,12.75)
  assert.equal(take.launch(1.12),null)
  for(const t of [1.2,1.29,1.7,2.3,2.69])assert.equal(take.launch(t).at,11.2)
  assert.equal(take.launch(2.75).at,12.75)
})

test('a departure mid-skip retains only unspent work and cannot reclaim the award',()=>{
  const {s,write,tape,bird}=trace()
  write(1)
  s.waterDrive={spent:21,start:1.118,request:1.02,origin:[3,.26,60],strength:1,
    left:false,right:{x:3.1,y:-.01,z:56,at:1.2}}
  s.skipUntil=1.779;s.skipGuard=2.372;s.skimLength=8.6
  write(1.2)
  s.waterDrive.spent=63.5;s.waterDrive.right=false
  write(1.28)
  s.waterDrive=null
  write(1.42)
  const take=tape.open(s,11.42),site=take.launch(1.202)
  for(let i=0;i<3;i++){
    const fresh={p:new V3()}
    resumeFlight(fresh,site,bird,[])
    const q=fresh.waterDrive
    assert.equal(q.spent,21)
    assert.ok(q.dirty&&Math.abs(q.request+.18)<1e-7&&Math.abs(q.start+.082)<1e-7)
    assert.equal(q.right.at,0)
    assert.equal(q.left,false)
    assert.ok(Math.abs(fresh.skipUntil-.579)<1e-7)
    assert.ok(Math.abs(fresh.skipGuard-1.172)<1e-7)
    assert.equal(fresh.skipLead,8.6)
    assert.ok(!fresh.skimLength)
    q.spent=32;q.right=false
  }
  assert.equal(take.launch(1.42).waterDrive,null)
})

test('the chosen launch still owns its springs after the ring buffer turns over',()=>{
  const {s,write,tape}=trace()
  for(let i=0;i<=40;i++)write(1+i/60)
  const take=tape.open(s,10+s.elapsed)
  const site=take.launch(1.5),copy=structuredClone(site)
  take.close()
  s.bank=-1.01;s.strokePower=0;s.heldTuck=.1;s.tuck=0
  for(let i=41;i<700;i++)write(1+i/60)
  assert.deepEqual(site,copy)
  const again=tape.open(s,10+s.elapsed)
  assert.ok(again.first>2)
  assert.equal(again.launch(again.first).at,10+again.first)
})

test('the first stroke off a replay can vault only the corresponding fresh boat',()=>{
  const {s,write,bird,tape}=trace()
  write(1);write(1.1)
  s.vault={id:41,hull:{}}
  s.boatLine=true;s.boatETA=.38;write(1.3);write(1.4)
  const point=tape.open(s,11.4).launch(1.3),craft={id:41}
  for(const boats of [[{id:9},craft],[]]){
    const fresh={instinct:true,p:new V3(),elapsed:0}
    resumeFlight(fresh,point,bird,boats)
    flick(fresh)
    if(boats.length){
      assert.equal(fresh.timedCraft,craft)
      assert.equal(fresh.snap,1.55)
    }else{
      assert.equal(fresh.boatLine,false)
      assert.ok(!fresh.timedCraft)
      assert.equal(fresh.boatETA,Infinity)
    }
  }
})

test('practice keeps an approaching duck and side step but never restores a capsized crew',()=>{
  const {s,write,tape,life,bird}=trace()
  const p={id:0,y:1.44,drawX:4,drawZ:56,approach:.54,awayX:-.7,avoidZ:.26,svx:.47,disturbance:.31}
  const b={id:1,x:3,z:52,sweep:[],disturbance:.6631,flinch:-.16,turnAway:-1,nodRate:.12}
  const other={id:2,x:1,z:58,sweep:[],disturbance:.96,rider:{id:3,flinch:.82}}
  life.people=life.near=[p];life.boats=[b,other];life.riders=[other.rider];life.population=4
  s.hulls=new Set([{hull:{at:.1,craft:2}}])
  s.reflex=.451;s.timedCraft=b
  write(1);write(1.1);write(1.2)
  b.disturbance=b.flinch=b.turnAway=b.nodRate=0
  other.disturbance=other.rider.flinch=0
  p.approach=p.awayX=p.avoidZ=p.svx=p.disturbance=0
  write(1.3);write(1.4)
  const point=tape.open(s,11.4).launch(1.21)
  const fresh={p:new V3(),elapsed:0}
  resumeFlight(fresh,point,bird,life.boats)
  assert.equal(fresh.timedCraft,b)
  assert.equal(fresh.reflex,.451)
  assert.ok(!fresh.hulls)
  for(let i=0;i<2;i++){
    resumeNeighbours(point,life)
    assert.equal(b.disturbance,.6631)
    assert.equal(b.flinch,-.16)
    assert.equal(b.nodRate,.12)
    assert.equal(other.disturbance,0)
    assert.equal(other.rider.flinch,0)
    assert.ok(p.prepared&&Math.abs(p.approach-.54)<1e-6&&Math.abs(p.awayX+.7)<1e-6)
    assert.ok(Math.abs(p.svx-.47)<1e-6&&Math.abs(p.disturbance-.31)<1e-6)
    b.disturbance=b.flinch=p.approach=p.svx=0
  }
})
