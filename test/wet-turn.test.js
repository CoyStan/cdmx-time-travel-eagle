import test from 'node:test'
import assert from 'node:assert/strict'
import {bend} from '../scripts/check-wet-turn.mjs'
import {wetArc} from '../src/native/plunge.js'
import {cover} from '../src/native/clearance.js'

test('the water check follows the committed side and retains a wall across the actual bend',()=>{
  const c=cover(),s={p:{x:0,y:-1.4,z:0},vx:0,vz:-23}
  const wall=c.block(0,-4,-10,45,9,1,0,'wall')
  assert.ok(wetArc(s,[wall],0)<.43)
  assert.ok(wetArc(s,[wall],4.1)>.65)
  assert.ok(wetArc(s,[wall],-4.1)>.65)
  const landing=c.block(-5,-4,-5.47,4,9,1,0,'wall')
  assert.ok(wetArc(s,[wall,landing],4.1)<.4)
  assert.ok(wetArc(s,[wall,landing],-4.1)>.65)
})

test('a loaded underwater reversal can clear a hull and carry speed back up either side',()=>{
  for(const fps of [24,30,60,120,165])for(const side of [-1,1]){
    const {s,details:d,trace}=bend({fps,side,x:7.46,begin:7/6,end:2,kick:2,
      boat:{x:side*4.366,z:237.51}})
    assert.ok(d.clean&&d.precise&&d.energy<1e-6)
    assert.equal(d.keel,34)
    assert.equal(d.hit+d.wing,0)
    assert.ok(d.angle>159&&d.angle<201&&d.bank>61&&d.bank<71)
    assert.ok(d.exit>21&&d.exit<d.speed+1)
    assert.ok(d.arm>.88&&trace.every(p=>p.y> -3.271))
    assert.ok(s.lastBreach.reverse&&Math.sign(s.lastBreach.turn)===-side)
    assert.equal(s.line.counts.reversal,1)
    assert.equal(s.line.counts.keel,1)
    assert.equal(s.line.counts.rise,1)
  }
})

test('a tucked dive keeps more speed on the long line and reversing the stick cancels the turn',()=>{
  const options={begin:7/6,end:2,kick:2,x:7.46}
  const full=bend(options),tuck=bend({...options,tuck:true}),flip=bend({...options,flip:1.56})
  assert.ok(tuck.details.exit>full.details.exit)
  for(const r of [tuck,flip]){
    assert.ok(r.details.clean&&Math.abs(r.details.heading)<95)
    assert.equal(r.s.line.counts.reversal,undefined)
    assert.ok(r.details.energy<1e-6)
  }
})
