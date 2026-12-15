import {test} from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

function pass(fps,eta,angle=0,cancel=false){
  let press,ready,craft
  const boat={id:19,kind:angle?1:0,size:angle?1.066:1,speed:0,x:0,z:0,a:angle,courage:.6,risk:.43}
  const run=glide({instinct:true,duration:3.3,fps,
    start:angle?[0,1.9,24,0,17.5]:[0,.32,28,0,16.8],
    layout:(_,c)=>c.boats.push(boat),
    controls(t,pilot){
      const s=pilot.state
      if(press==null&&eta>0&&s.boatLine&&s.boatETA<=eta){
        press=t
        ready=s.boatETA
        const v=[s.vx,s.vy,s.vz]
        pilot.beat()
        craft=s.timedCraft
        assert.deepEqual([s.vx,s.vy,s.vz],v)
      }
      return {stoop:true,vertical:cancel&&press!=null?-1:0}
    }})
  assert.ok(run.summary.error<1e-7)
  return {...run,press,ready,craft,boat}
}
test('a fresh vault can turn a low dive into lift on the same bow without erasing a late hit',()=>{
  for(const fps of [30,60,120]){
    for(const angle of [0,.91]){
      const clear=pass(fps,angle?.25:.2,angle)
      assert.equal(clear.craft,clear.boat)
      assert.equal(clear.s.hitCount+clear.s.wingHits+clear.s.touches,0)
      assert.equal(clear.s.line.counts.vault,1)
      assert.equal(clear.s.wrecks.size,0)
      for(const eta of [0,.10]){
        const hit=pass(fps,eta,angle)
        assert.equal(hit.s.line.counts.split,1)
        assert.equal(hit.s.line.counts.vault,undefined)
        assert.ok(!hit.craft)
        const n=Math.floor(clear.press*fps)
        for(let i=0;i<n;i++)assert.deepEqual(hit.trace[i],clear.trace[i])
      }
    }
  }
})
test('dive held after a vault returns to the water and nose down can still cancel the pull',()=>{
  for(const fps of [30,60,120]){
    const clear=pass(fps,.46)
    assert.equal(clear.s.line.counts.vault,1)
    assert.ok(clear.summary.peak<4.5)
    assert.ok(clear.trace.some(q=>q.t>=clear.press+.85&&q.t<=clear.press+2.04&&q.y<.41))
    const cancel=pass(fps,.29,0,true)
    assert.equal(cancel.craft,cancel.boat)
    assert.equal(cancel.s.line.counts.split,1)
    assert.equal(cancel.s.line.counts.vault,undefined)
    assert.equal(cancel.s.timedCraft,null)
  }
})
