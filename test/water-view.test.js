import test from 'node:test'
import assert from 'node:assert/strict'
import {waterBoom} from '../src/native/replay.js'
import {smooth} from '../src/native/math.js'

test('A side view stays on the near side of the surface and eases through with the eagle',()=>{
  for(let n=0;n<=16;n++){
    const phase=n/16
    let prev
    for(let i=-3100;i<=3900;i++){
      const y=i/1000
      const height=waterBoom(y,phase)
      if(Math.abs(y)<.33)assert.ok(Math.abs(height)<.037)
      assert.equal(Math.sign(y+height),Math.sign(y))
      if(prev!=null){
        // No freeze, reversal or vertical velocity jump at the crossover.
        const v=(y+height-prev)*1000
        assert.ok(v>.68&&v<1.33)
      }
      prev=y+height
    }
  }
  const phase=smooth(-.26,.58,-.032)
  const eye=-.161+waterBoom(-.161,phase)
  assert.ok(eye<-.15&&eye>=-.161)
  assert.equal(waterBoom(-2.32,0),.358)
})
