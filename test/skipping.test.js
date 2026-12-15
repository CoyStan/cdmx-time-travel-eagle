import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {inStride,skipCue,skipReady} from '../src/native/skipping.js'
import {liftGrains,shedWater,wingWaves} from '../src/native/downwash.js'
import {highlights} from '../src/native/replay.js'

function skip({fps=60,speed=21,press=.425,hold=.093,pace=1.33,limit=1,duration=1.25,modify}={}){
  let next=press,last=-5,taps=0
  const r=glide({instinct:true,fps,start:[0,.26,120,0,speed],duration,
    controls(t,pilot){
      if(t+1e-7>=next&&taps<limit){
        taps++
        pilot.beat();last=t;next=t+pace
      }
      const input={stoop:true,soar:t-last<hold-1e-7}
      if(modify)modify(input,pilot.state,t)
      return input
    }})
  return {...r,events:r.s.moments.filter(e=>e.kind==='skip'),taps}
}

test('A skip spends one loaded beat on speed and pulls a jet off each rising claw',()=>{
  for(const fps of [24,30,48,50,60,90,120,144,165,240]){
    const {s,summary,events}=skip({fps})
    assert.equal(s.beats,1)
    assert.equal(events.length,1)
    const [e]=events
    assert.ok(e.precise&&e.start>.51&&e.start<.59)
    assert.ok(e.outgoing>e.incoming+2.85&&e.work<=63.5&&e.work>60)
    assert.ok(summary.peak<.91&&summary.peak>.78&&e.peak>.9)
    assert.ok(summary.error<1e-7&&summary.peak>0)
    assert.ok(!s.waterDrive&&!s.pop&&!s.timedCraft)
    assert.deepEqual(highlights(s.moments,e),[null,e])
    const jets=s.downwash.filter(q=>q.trail)
    assert.equal(jets.length,2)
    const out=[]
    wingWaves({...s,elapsed:jets[1].at+.05},out,.033)
    assert.ok(out.some(q=>q.foam>.25&&q.amplitude<0))
    const air=new Float32Array(12*96+8)
    for(const q of jets){
      assert.ok(q.at>e.start+.064&&q.at<e.start+.149)
      assert.ok(q.y===0&&q.lift>1.9&&q.x*q.side>.05&&q.vz< -5)
      const n=liftGrains(air,8,96,73,q,20)
      assert.ok(n>51&&n<=87)
      assert.ok(air.every(Number.isFinite)&&air.slice(0,8).every(v=>!v))
      for(let i=0;i<n;i++){
        const j=8+12*((73+i)%96)
        assert.ok(air[j+3]>=20&&air[j+3]<=20.025&&air[j+5]>0&&air[j+6]<0)
      }
    }
  }
})

test('The next tap can arrive on the descent. Rapid taps keep the arc low and the work bounded',()=>{
  const coast=skip({limit:0,duration:8})
  for(const pace of [.73,.84,.96,1.19,1.33,1.5]){
    const {summary,events,taps}=skip({pace,duration:8,limit:10})
    assert.ok(summary.distance>coast.summary.distance+20)
    assert.ok(summary.fastest<31.5&&summary.peak<1.07)
    assert.ok(summary.error<1e-6)
    assert.ok(events.length>=3&&events.length<=taps)
    for(let i=1;i<events.length;i++)assert.ok(events[i].start>events[i-1].start+.65)
  }
})

test('Holding a flap, waiting late, climbing and folding each have a distinct result',()=>{
  const hold=skip({hold:5,duration:4.6})
  assert.equal(hold.events.length,1)
  assert.ok(hold.s.beats>8)
  const late=skip({press:.98,duration:2})
  assert.equal(late.events.length,1)
  assert.ok(!late.events[0].precise&&late.events[0].work<42)
  const climb=skip({modify:(a,s,t)=>{if(t>.41)a.stoop=false}})
  assert.equal(climb.events.length,0)
  assert.ok(climb.summary.peak>2.4)
  for(const key of ['brake','tuck','plunge']){
    const r=skip({modify:(a,s,t)=>{if(t>.48)a[key]=true}})
    assert.ok(!r.s.waterDrive&&!r.events.length)
  }
})

test('Only clear wet approaches offer a skip. A moving bow, dive and recovery take priority',()=>{
  const ready={p:{y:.26},skim:1,manual:true,floor:0,speed:21,elapsed:3,skipUntil:0,ceiling:2.11,
    boatETA:Infinity,heldTuck:0,impact:0,recovery:0,bank:.11,skimLength:7}
  assert.ok(skipCue(ready)&&inStride(ready))
  assert.ok(skipCue({...ready,skimLength:38})&&!skipCue({...ready,skimLength:24}))
  assert.ok(skipReady({...ready,boatETA:1})&&!skipCue({...ready,boatETA:1}))
  for(const patch of [{p:{y:2}},{floor:2},{manual:false},{speed:10},{speed:31.1},
    {waterRun:{}},{entryPitch:.7},{skipUntil:4},{rebound:1},{ceiling:1.14},
    {boatLine:true},{boatETA:.45},{heldTuck:.78},{impact:.16},{recovery:.79},{bank:-1.17}]){
    assert.ok(!skipReady({...ready,...patch}),JSON.stringify(patch))
  }
})

test('A dry foot never throws a jet, and a second crossing cannot duplicate one',()=>{
  const s={waterDrive:{start:1,strength:.98,spent:10},floor:0,beats:2,yaw:0,elapsed:1.06,downwash:[]}
  const feet=[{x:-.1,y:-.04,z:9},{x:.1,y:.06,z:9}]
  shedWater(s,feet)
  assert.equal(s.downwash.length,0)
  s.elapsed+=.04
  feet[0].z-=1;feet[0].y=.06
  shedWater(s,feet)
  assert.equal(s.downwash.length,1)
  const [q]=s.downwash
  assert.ok(Math.abs(q.at-1.076)<1e-8&&Math.abs(q.z-8.6)<1e-8)
  s.elapsed+=.01;feet[0].y=-.04;shedWater(s,feet)
  s.elapsed+=.01;feet[0].y=.02;shedWater(s,feet)
  assert.equal(s.downwash.length,1)
})
