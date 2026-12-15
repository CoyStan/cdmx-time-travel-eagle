import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

function flag(standing=false,a=0,fps=60){
  const c=Math.cos(a),s=Math.sin(a)
  return glide({start:[28*s,1.68,28*c,a,21],duration:2.1,fps,instinct:true,controls:{stoop:true},
    layout(g){
      g.cover.block(0,7.94,0,3,.236,.174,a,'post')
      const x=standing?.11:1.62
      g.cover.post(c*x,0,-s*x,.14,8.5,'post')
      g.cover.block(0,4.95,0,1.73,3.11,.065,a,'cloth')
    }})
}

test('a raised yard above an open channel lets a skimming eagle pass below in either direction',()=>{
  for(const a of [0,.776,Math.PI])for(const fps of [24,30,60,120]){
    const {s,trace,summary}=flag(false,a,fps)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(trace.every(q=>q.y<1.71&&q.arm>.98))
    assert.ok(s.bestSkim>12)
    assert.ok(summary.error<1e-6)
  }
})

test('the supporting mast stays solid and the pilot still reads a genuine head-on obstruction',()=>{
  const {s,trace}=flag(true)
  assert.ok(s.moments.some(e=>e.kind==='brace'&&e.surface==='post'&&e.closing>15))
  assert.equal(s.wallClamps,1)
  assert.equal(s.hitCount+s.pushCount,0)
  assert.ok(Math.abs(s.vx)>15&&s.p.x< -3)
  assert.ok(trace.every(q=>Math.hypot(q.x-.11,q.z)>.52&&q.y<2))
})
