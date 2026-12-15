import test from 'node:test'
import assert from 'node:assert/strict'
import {recover} from '../scripts/raptor/release.mjs'
import {gauges} from '../scripts/raptor/length.mjs'
import {raptor} from '../src/native/raptor.js'

const neutral={time:0,manual:true,speed:15,altitude:32,pitch:0,bank:0,skim:0,tuck:0,strokePower:0,phase:0}
const hand=gauges()
const primaries=m=>{
  const q=hand(m)
  assert.equal(q.length,54)
  return [...q.slice(0,10),...q.slice(27,37)]
}
test('The two groups of primary tips slide past the tail on their own sides of a tuck',()=>{
  for(const altitude of [1.6,7]){
    const bird=raptor(hand)
    for(let i=0;i<160;i++){
      const time=i/120
      bird.update(1/120,{...neutral,time,altitude,tuck:.972,heldTuck:1,
        speed:22,gust:.37*Math.sin(time*2),bank:.42*Math.cos(time*5.1)})
      if(i<33||i%5)continue
      for(const {tip:[x],i:index,curve} of primaries(bird.palette)){
        assert.ok(x*(index<27?-1:1)>64,'shaft crossed under tail '+index+' at '+time)
        assert.ok(Math.abs(curve-1)<.025)
      }
    }
  }
})
test('In a tucked cutback only the high arm can row, given space, then close again on approach',()=>{
  for(const side of [-1,1])for(const clear of [true,false]){
    const bird=raptor(hand),open=side>0?27:0
    const distance=clear?3:.76
    function span(k){
      return Math.max(...hand(bird.palette).slice(k,k+10).map(q=>Math.abs(q.tip[0])))
    }
    const pose={...neutral,altitude:3,focusTurn:1,tuck:.975,heldTuck:1,
      gapLeft:distance,gapRight:distance,speed:22}
    for(let i=0;i<112;i++){
      bird.update(1/120,{...pose,time:i/120,bank:i<45?0:side,windowFold:i>=95?1:0})
      if(i===91){
        assert.ok(clear?span(open)>740:span(open)<350)
        assert.ok(span(27-open)<350)
        const saved=bird.remember()
        const other=raptor(hand)
        other.restore(saved)
        assert.deepEqual(other.remember(),saved)
      }
    }
    assert.ok(span(open)<350)
  }
})
test('Both hands preserve shaft length when a downstroke gives way to a stoop and flare',()=>{
  const bird=raptor(hand)
  assert.equal(hand.shafts.length,22)
  for(let i=0;i<156;i++){
    const t=i/60
    bird.update(1/60,{...neutral,time:t,speed:19+9*t,phase:12.64*t,
      bank:.737*Math.sin(t*2.4),pitch:.916*Math.sin(t*2.7),strokePower:i<44?.92:0,
      incidence:.16*Math.cos(t*3.1),load:.59*Math.cos(t*2.1),tuck:i>43&&i<106?1:0})
    if(i%3===0){
      for(const {i:index,curve,corner} of primaries(bird.palette)){
        assert.ok(Math.abs(curve-1)<.025,'Length '+curve+' on feather '+index+' at '+i)
        assert.ok(corner<1.18,'Local strain '+corner+' on feather '+index+' at '+i)
      }
    }
  }
})
test('A bank over a sudden 1.6 m drop releases the low wrist smoothly at all display rates',()=>{
  for(const hz of [30,60,120]){
    const bird=raptor(hand),dt=1/hz
    const pose={...neutral,bank:.64,altitude:.747}
    for(let i=0;i<hz;i++)bird.update(dt,{...pose,time:i*dt})
    let hand0=primaries(bird.palette)
    const initial=hand0
    let peak=0
    for(let i=0;i<hz*.45;i++){
      bird.update(dt,{...pose,time:1+i*dt,altitude:2.347})
      const next=primaries(bird.palette)
      for(let j=0;j<20;j++){
        const d=next[j].tip.map((x,k)=>x-hand0[j].tip[k])
        peak=Math.max(peak,hz*Math.hypot(...d)*.001)
      }
      hand0=next
    }
    const dropped=initial.some((a,j)=>a.tip[1]-hand0[j].tip[1]>460)
    assert.ok(dropped,'The wing never unloaded at '+hz)
    assert.ok(peak<7.25,'Wing jumped at '+peak+' m/s, '+hz+' Hz')
  }
})

test('Releasing the stroke preserves the momentum of the hand at every phase',()=>{
  for(const {hz,active,peak,rows} of recover(raptor,hand)){
    assert.equal(rows.length,24)
    assert.ok(peak<1.32*active,'Recovery peaked at '+peak+' m/s after '+active+' m/s at '+hz+' Hz')
  }
})
