import {test} from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {leavingFace} from '../src/native/contact.js'
import {cover} from '../src/native/clearance.js'

function slot(fps,side,{across=.36,override,held=true}={}){
  let peak=0,bearing=0,before,after
  const run=glide({
    start:[0,2.89,24,0,22],duration:override ? .48 : 2.3,fps,instinct:true,
    layout(g){
      g.cover.post(across*side,0,4,.125,5)
      g.cover.post(-1.3*side,0,4,.125,5)
    },
    controls(t,{state:s}){
      peak=Math.max(peak,Math.abs(s.threadTurn))
      bearing=Math.max(bearing,Math.abs(s.yaw))
      const sent=override&&t>=.4
      if(before!==undefined)after??=[s.threadTurn,s.tailUntil]
      if(sent)before??=s.threadTurn
      return {stoop:true,tuck:held,...(sent?override:{})}
    }
  })
  return {...run,peak,bearing,before,after}
}

test('a tucked line stays true to the post and the glance loads a foot on that post',()=>{
  for(const fps of [24,30,60,120])for(const side of [-1,1]){
    const {s,summary,peak,trace}=slot(fps,side)
    assert.equal(peak,0)
    const impact=s.moments.find(e=>e.kind==='plant')
    assert.equal(s.lastSlide?.solid.kind,'post')
    assert.equal(s.hitCount+s.wallClamps+s.footKicks,0)
    assert.ok(impact.at>.84&&impact.at<.96)
    assert.ok(trace.filter(f=>f.z>5).every(f=>Math.abs(f.x)<1e-4))
    assert.ok(summary.error<1e-5)
    const open=slot(fps,side,{across:.73})
    assert.equal(open.peak,0)
    assert.equal(open.s.hitCount+open.s.wingHits,0)
    assert.ok(open.s.moments.some(e=>e.kind==='thread'))
    assert.ok(Math.abs(open.s.p.x)<1e-4)
  }
})

test('a bank, pitch, brake, stroke or release never has to cancel a hidden correction',()=>{
  for(const override of [{steer:.05},{steer:-.05},{vertical:-1},{vertical:1},
    {brake:true},{soar:true},{stoop:false},{tuck:false}]){
    const {before,after,peak}=slot(120,1,{override})
    assert.equal(before,0)
    assert.equal(peak,0)
    assert.deepEqual(after,[0,0])
  }
})

test('a straight stoop commits to a post while a clear line past it stays straight',()=>{
  for(const side of [-1,1]){
    const soft=slot(60,side,{held:false})
    assert.equal(soft.peak,0)
    assert.equal(soft.s.lastSlide?.solid.kind,'post')
    assert.equal(soft.s.hitCount+soft.s.footKicks,0)
    const safe=slot(60,side,{across:.73,held:false})
    assert.equal(safe.peak,0)
    assert.equal(safe.s.hitCount+safe.s.wingHits,0)
    assert.ok(Math.abs(safe.s.p.x)<1e-4)
    for(const override of [{steer:.04},{steer:-.11},{brake:true},{soar:true},{vertical:-1},{stoop:false}]){
      const {before,after}=slot(60,side,{held:false,override})
      assert.equal(before,0)
      assert.deepEqual(after,[0,0])
    }
  }
})

test('A trailing feather clear of a wall can leave the margin without another strike',()=>{
  for(const a of [0,.773,-1.73,Math.PI/2]){
    const o=cover().block(2,0,3,8,4,.4,a)
    const x=o.x+o.s*.28,z=o.z+o.c*.28
    assert.ok(leavingFace(o,x,z,o.s,o.c))
    assert.ok(!leavingFace(o,x,z,-o.s,-o.c))
    assert.ok(!leavingFace(o,x,z,o.c,-o.s))
    assert.ok(!leavingFace(o,o.x,o.z,o.s,o.c))
  }
})
