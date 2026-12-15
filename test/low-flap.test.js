import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {liftCue} from '../src/native/window-stroke.js'

// No terrain, thresholds or future contacts. Only a wingbeat over water.
function fly(speed,{fps=60,press=true,pitch=0}={}){
  let hit=false
  const {trace,summary,s}=glide({instinct:true,start:[0,.27,0,0,speed],duration:1.9,fps,controls(t,pilot){
    const down=t>=.3-1e-7
    if(down&&press&&!hit){pilot.beat();hit=true}
    return {tuck:true,soar:down&&press&&t<.4-1e-7,vertical:t>=.48-1e-7?pitch:0}
  }})
  assert.ok(summary.error<1e-6)
  assert.equal(s.timedCraft,null)
  assert.equal(s.windowPass,null)
  assert.equal(s.hitCount+s.wingHits+s.touches,0)
  return t=>trace.find(x=>x.t>=t-1e-6)
}

test('one low tucked stroke has a repeatable arc across speeds and frame rates',()=>{
  for(const fps of [30,60,120])for(const speed of [17,19,21,24,26,29]){
    const flap=fly(speed,{fps})
    const crest=flap(1.6).y
    assert.ok(crest>2.87&&crest<3.73,[speed,fps,crest].join(' '))
    assert.ok(flap(.47).y<1)
  }
  for(const speed of [17,24,29])assert.ok(fly(speed,{press:false})(1.6).y<.38)
})

test('a pitch command interrupts a tapped climb and keeps the existing momentum',()=>{
  for(const speed of [17,21,26]){
    const down=fly(speed,{pitch:-1}),up=fly(speed,{pitch:1}),level=fly(speed)
    assert.equal(down(.45).vy,up(.45).vy)
    assert.ok(down(.5).vy>0&&down(.5).y>=down(.45).y)
    assert.ok(down(.69).vy<level(.69).vy-1)
    assert.ok(down(1.8).y<.61)
    assert.ok(up(1.8).y>level(1.8).y+1.5)
  }
})

test('a rise cue needs an approaching sill, enough speed and a free stroke',()=>{
  const windowHint={eta:1.24,heightLine:3.53}
  const sample={elapsed:4,speed:16.13,altitude:.42,vy:0,p:{y:.42},heldTuck:.9,windowHint}
  assert.ok(liftCue(sample))
  for(const v of [{heldTuck:.21},{boatLine:true},{wall:{}},{target:{}},{pop:.04},{clearTo:4.1},
    {waterDrive:{}},{speed:15},{windowHint:null},{windowHint:{...windowHint,inside:true}},
    {windowHint:{...windowHint,eta:.25}},{p:{y:2.1}},{vy:1.4}])
    assert.ok(!liftCue({...sample,...v}))
})
