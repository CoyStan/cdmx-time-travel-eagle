import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

function ride(side,fps,spoiler=()=>{}){
  const trace=[]
  let tapped=false
  const {s,summary}=glide({instinct:true,fps,duration:1.64,start:[side*3.9,3.94,32,0,23],
    layout(g){
      g.cover.block(0,0,0,420,1.6,420)
      for(const sign of [-1,1])g.cover.block(sign*10,0,0,2,10,411)
    },
    controls(t,pilot){
      const q=pilot.state
      const hold=t>=1.15&&t<1.23
      if(hold&&!tapped){pilot.beat();tapped=true}
      if(q.lastPush){
        const age=q.elapsed-q.lastPush.at
        const check=side>0?q.checkRight:q.checkLeft
        trace.push({age,check,clear:side*(q.lastPush.x-q.p.x),kick:side*q.carveKick})
        spoiler(q,age)
      }
      return {tuck:true,steer:t<1.15?side:0,soar:hold}
    }
  })
  assert.equal(s.pushCount,1)
  assert.equal(s.hitCount+s.wingHits+s.touches,0)
  assert.ok(summary.error<.001)
  return t=>trace.find(frame=>frame.age>=t)
}

test('the departing wrist waits for clearance then opens into the checked roll',()=>{
  for(const side of [-1,1])for(const fps of [24,30,60,90,120]){
    const at=ride(side,fps)
    assert.ok(at(.038).check>.41)
    assert.ok(at(.156).kick>.7)
    assert.ok(at(.156).check<.069)
    assert.ok(at(.232).clear>3)
    assert.ok(at(.232).check<.02)
  }
})

test('a fresh obstacle contact cancels the fast wrist release',()=>{
  for(const side of [-1,1]){
    // Simulate a changed contact counter in the saved push. All flight,
    // clearance and wrist queries still use the real wall.
    const at=ride(side,60,q=>{q.lastPush.hits=-1})
    assert.ok(at(.156).check>.34)
    assert.ok(at(.232).check>.25)
  }
})
