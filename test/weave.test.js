import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

function slalom(fps,options={}){
  const {height=.38,speed=25,controls=t=>({steer:t<.86?1:t<2.06?-1:t<3.42?1:-1,stoop:true})}=options
  return glide({start:[0,height,278,0,speed],duration:options.duration||4.66,instinct:true,controls,fps})
}
test('A low reversal earns points only after both bends and conserves the energy budget',()=>{
  for(const fps of [24,30,60,75,120,144]){
    const {s,trace,summary}=slalom(fps)
    assert.ok(Math.max(...trace.map(q=>q.bank))>.85&&Math.min(...trace.map(q=>q.bank))<-.85)
    const scores=s.moments.filter(e=>e.kind==='weave')
    assert.equal(s.line.counts.weave,scores.length)
    assert.equal(scores.length,3)
    assert.deepEqual(scores.map(e=>e.side),[1,-1,1])
    assert.ok(scores[0].at>1.08&&scores[0].at<1.65)
    for(const e of scores){
      assert.ok(e.turn>=.27&&e.bank>=.58&&e.at>e.pass+.5&&e.speed>=14)
    }
    assert.equal(s.touches+s.wingHits+s.hitCount,0)
    assert.ok(summary.error<1e-7)
  }
})
test('High, tiny, slow and single turns earn no low weave',()=>{
  for(const options of [{height:96},
    {controls:t=>({stoop:true,steer:1})},
    {controls:t=>({stoop:true,steer:t%2<1?.21:-.21})},
    {controls:t=>({stoop:true,steer:t%2<1?1:-1,brake:true}),speed:10.63,duration:2.1},
    {controls:t=>({stoop:true,steer:t%.2<.1?1:-1})},
    {controls:t=>({stoop:true,steer:t<.92?1:t<1.84?0:-1})}
  ]){
    assert.ok(!slalom(60,options).s.line.counts.weave,JSON.stringify(options))
  }
})
test('a tucked weave needs a deliberate fold across both halves of the turn',()=>{
  for(const mode of [0,1,2]){
    const {s}=slalom(60,{duration:2.06,controls:t=>({
      stoop:true,steer:t<.86?1:-1,tuck:mode===2||mode===1&&t>.84
    })})
    const passes=s.moments.filter(e=>e.kind==='weave')
    assert.ok(passes.length)
    assert.equal(passes[0].manual,mode===2)
  }
})
test('A forced roll or a checked wrist between banks interrupts the link',()=>{
  for(const key of ['hitCount','wingHits','touches']){
    let made=false
    const {s}=slalom(60,{duration:1.8,controls(t,pilot){
      if(t>=.795&&!made){made=true;pilot.state[key]++}
      return {stoop:true,steer:t<.86?1:-1}
    }})
    assert.ok(made&&!s.line.counts.weave)
  }
})
