import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {cover} from '../src/native/clearance.js'
import {bankLoad,reboundCue} from '../src/native/impacts.js'
import {scuff} from '../src/native/debris.js'

// Turn into the bank after immersion while pulling out of the dive.
function quay({side,fps,lane=2.06,tap=0,repeat=false}){
  let press=null,first=null,stroke=null
  const run=glide({fps,start:[0,.247,8.1,0,17],instinct:true,duration:2.54,
    layout:g=>{
      const x=side*lane
      g.add(Math.min(x,x+side*6),-90,Math.max(x,x+side*6),72,1.72)
      g.cover.block(x,-.21,0,.69,2,75)
    },
    controls(t,pilot){
      const s=pilot.state
      if(!first&&s.lastHit){
        first=s.lastHit
        if(tap)press=t+tap
      }
      if(press!=null&&t>=press&&(!stroke||repeat&&s.waterRun)){
        if(!stroke){
          assert.ok(reboundCue(s))
          stroke={wet:!!s.waterRun}
        }
        pilot.beat()
        assert.ok(!reboundCue(s))
      }
      return {plunge:t<1.5,steer:t>=.45&&t<1-1e-7?side:0,vertical:t<1.5?-1:0}
    }})
  return {...run,first,stroke}
}

test('Catch the lip on the rise and roll clear without bouncing into the same ledge again',()=>{
  for(const fps of [24,30,60,120])for(const side of [-1,1]){
    const {first,s,summary}=quay({side,fps,lane:2.82})
    assert.equal(first.normal[1],-1)
    assert.equal(first.submerged,true)
    assert.equal(first.reserve,0)
    assert.equal(s.hitCount,1)
    assert.equal(s.line.counts.rise,undefined)
    assert.ok(!s.lastBreach.clean&&s.lastBreach.speed>12.9&&s.lastBreach.at<1.54)
    assert.ok(summary.error<1e-6)
  }
})

test('One recovery press works on either side of the surface without stacking',()=>{
  for(const fps of [24,30,60,120])for(const side of [-1,1]){
    const plan={fps,side}
    const plain=quay(plan),early=quay({...plan,tap:.16})
    const spam=quay({...plan,tap:.16,repeat:true}),late=quay({...plan,tap:.471})
    const {first,s,stroke}=early
    assert.equal(first.grade,'glance')
    assert.ok(first.submerged&&first.reserve>0&&first.reserve<=.76*first.energy)
    assert.ok(stroke.wet&&!late.stroke.wet)
    assert.equal(s.reboundCount,1)
    assert.equal(spam.s.reboundCount,1)
    assert.equal(late.s.reboundCount,1)
    assert.equal(plain.s.reboundCount,0)
    assert.deepEqual(spam.s.lastBreach,s.lastBreach)
    assert.ok(s.lastBreach.speed>plain.s.lastBreach.speed+.57)
    assert.equal(s.lastBreach.clean,false)
    assert.ok(early.summary.error<1e-6&&late.summary.error<1e-6)
  }
})

test('At a joint between overlapping steps the nearest foundation determines the open side',()=>{
  for(const side of [-1,1])for(const angle of [0,.61,Math.PI/2]){
    const c=Math.cos(angle),s=Math.sin(angle),space=cover()
    const pier=space.block(3*side*c,-8,-3*side*s,3.76,10,24,angle)
    const lip=space.block(-.17*side*c,-.21,.17*side*s,.39,1,6,angle)
    const before=[side*12*c+15*s,6.36,-side*12*s+15*c]
    const r=bankLoad(lip,{nx:0,ny:-1,nz:0},...before,0,{x:0,y:-.43,z:0},[lip,pier])
    assert.ok(r.vy<0&&side*(r.vx*c-r.vz*s)<0)
    assert.ok(Math.hypot(r.vx,r.vy,r.vz)<Math.hypot(...before))
  }
})

test('A wet impact vents air from the stone face and reproduces it on seeking',()=>{
  const e={kind:'strike',id:145,surface:'wall',submerged:true,fixed:true,x:3,y:-1.55,z:58,
    nx:-1,ny:0,nz:0,closing:14,vx:14,vy:1,vz:-16}
  const first=12,n=81
  const samples=force=>{
    const a=new Float32Array(first+n*12)
    const count=scuff(a,first,n,n-5,{...e,force},.34)
    assert.ok(a.subarray(0,first).every(x=>x===0))
    for(let i=0;i<count;i++){
      const j=first+(i+n-5)%n*12
      assert.equal(a[j+11],7)
      assert.ok(a[j]<3&&a[j+4]<0&&a[j+1]<0&&a[j+8]>0)
    }
    return {a,count}
  }
  assert.ok(samples(.18).count<samples(.89).count)
  assert.deepEqual(samples(.85),samples(.85))
})
