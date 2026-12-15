import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

// Take the same loaded kick in a street and on water. Roll briefly
// off the button before steering back at the wall that just launched us.
// Delay is measured at the physical tail command, never at the key map.
function corridor(dry,fps,side,mode){
  let start,turn,at90,fired=false
  const {s,summary}=glide({fps,duration:1.7,start:[3.9*side,dry?3.94:.36,36,0,23],instinct:true,
    layout(g){
      if(dry)g.cover.block(0,0,0,420,1.6,420)
      for(const sign of [-1,1])g.cover.block(sign*10,0,0,2,dry?10:1.64,411)
    },
    controls(t,pilot){
      const s=pilot.state
      if(!fired&&s.wall?.metres>2.42){pilot.beat();fired=true}
      const age=s.lastPush?s.elapsed-s.lastPush.at:0
      let steer=side
      if(age>0&&age<.058){
        if(mode==='centre')steer=0
        if(mode==='reverse')steer=-side
      }
      if(age>=.058){
        start??=t
        if(-side*s.turn>.168)turn??=t-start
        if(t-start>=.09-.5/fps)at90??=-side*s.turn
      }
      if(age>.23)steer=0
      return {steer,tuck:dry,stoop:!dry,focus:mode==='focus'&&age>=.058&&age<=.23}
    }})
  assert.equal(s.pushCount,1)
  assert.equal(s.lastPush.side,side)
  assert.ok(summary.error<1e-6)
  return {turn,at90,hits:s.hitCount+s.wingHits+s.touches}
}

for(const dry of [false,true])for(const side of [1,-1]){
  test('fresh bank has the tail on the next stroke, '+(dry?'street':'canal')+' side '+side,()=>{
    for(const fps of [24,30,60,90,120]){
      const hold=corridor(dry,fps,side,'hold')
      assert.ok(hold.turn>.115&&hold.at90<.02)
      assert.equal(hold.hits,0)
      for(const mode of ['centre','reverse','focus']){
        const q=corridor(dry,fps,side,mode)
        // A reversal can take two samples at faster refresh rates.
        assert.ok(q.turn<=Math.min(2/fps,.042)+1e-6,mode+' at '+fps+' Hz after '+q.turn)
        assert.ok(q.at90>.9)
        if(mode!=='focus')assert.equal(q.hits,0)
      }
    }
  })
}
