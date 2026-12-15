import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

// Start before the entrance so there is time to tuck. No roof, wind,
// moving targets or obstacles on the pitch axis to trigger a pull-out.
function squeeze(fps,speed,pressure,tuck=true,gap=1.04){
  const tail=[]
  const run=glide({instinct:true,fps,duration:1.21,start:[0,6.1,32,0,speed],
    layout(g){
      g.cover.block(0,0,0,420,1.6,420)
      if(gap)for(const side of [-1,1])g.cover.block(side*(gap+1),0,2,2,16,48)
    },
    controls(t,pilot){
      const s=pilot.state
      tail.push({load:s.tailLoad,arm:s.armLift,fan:s.fan,tuck:s.tuck})
      return {tuck,vertical:t>=.42&&t<.71?pressure:0}
    }})
  return {...run,tail}
}

test('a held tuck and a quarter second of back pressure can lift the bird clear on stored airspeed',()=>{
  for(const fps of [24,30,60,90,120]){
    const straight=squeeze(fps,14.5,0),rise=squeeze(fps,14.5,1),tap=squeeze(fps,14.5,.31)
    for(const r of [straight,tap,rise]){
      assert.equal(r.s.hitCount+r.s.wingHits+r.s.touches,0)
      assert.equal(r.summary.beats,0)
      assert.equal(r.summary.work,0)
      assert.ok(r.summary.error<.0001)
      assert.ok(Math.abs(r.s.p.x)<.00001)
    }
    assert.ok(rise.summary.dy>straight.summary.dy+.46)
    assert.ok(tap.summary.dy>straight.summary.dy+.055&&tap.summary.dy<rise.summary.dy-.085)
    assert.ok(rise.summary.speed<straight.summary.speed-.14)
    assert.ok(straight.tail.every(q=>q.load===0&&q.arm===0))
    assert.ok(rise.tail.some(q=>q.load>.85&&q.fan>.85&&q.arm>.115))
    assert.ok(rise.tail.filter(q=>q.load>.09).every(q=>q.tuck>.736))
    assert.ok(rise.tail.at(-1).load<.017)
  }
})

test('dive, open hands and fast flight leave the tuck control idle',()=>{
  for(const [speed,pull,tuck] of [[16,-1,true],[24,1,true],[15,1,false]]){
    const {tail}=squeeze(60,speed,pull,tuck,0)
    assert.ok(tail.every(q=>q.load===0&&q.arm===0))
  }
})
