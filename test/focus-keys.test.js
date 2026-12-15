import test from 'node:test'
import assert from 'node:assert/strict'
import {flightKeys} from '../src/native/flight-keys.js'
import {focusClock} from '../src/native/focus.js'
import {flight,heights} from '../src/flight.js'
import {Camera} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'

const eq=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<e,`${a} against ${b}`)
function submit(keys,clock,dt,end,add={}){
  keys.sample(dt,end)
  const c={steer:keys.steer,banks:keys.banks,focusEdges:keys.focusEdges,focus:keys.has('KeyZ'),...add}
  const played=clock.step(dt,c)
  return {played,c}
}
test('a squeezed turn spends only the portion actually held in Focus',()=>{
  for(const side of [-1,1])for(const order of [0,1]){
    const z=order?118:110,d=order?110:118
    const keys=flightKeys(),clock=focusClock()
    keys.add('KeyZ',z)
    keys.add('KeyZ',z+1)
    keys.add(side>0?'KeyD':'KeyA',d)
    const {played,c}=submit(keys,clock,.04,140)
    const reference=focusClock()
    const a=reference.tick(.01,false),b=reference.tick(.008,!order)
    const total=a+b+reference.tick(.022,true)
    eq(played,total)
    eq(clock.speed,reference.speed)
    eq(clock.delay,.04-total)
    assert.deepEqual(c.banks.map(q=>[q.steer,q.focus]),[[0,false],[order?side:0,!order]])
    eq(c.banks[0].end,a/played)
    eq(c.banks[1].end,(a+b)/played)
    const held=submit(keys,clock,.04,180)
    assert.equal(held.c.banks,null)
    eq(held.played,reference.tick(.04,true))
    keys.delete('KeyZ',196)
    keys.delete(side>0?'KeyD':'KeyA',196)
    const release=submit(keys,clock,.04,220)
    assert.equal(release.c.banks.length,1)
    const before=reference.tick(.016,true)
    eq(release.played,before+reference.tick(.024,false))
    eq(release.c.banks[0].end,before/release.played)
    assert.equal(release.c.banks[0].steer,side)
    assert.equal(release.c.banks[0].focus,true)
    eq(clock.delay,reference.delay)
  }
})
test('a quick press and release between draws works even with a committed flap',()=>{
  const keys=flightKeys(),clock=focusClock(),control=focusClock()
  keys.add('KeyZ',110)
  keys.add('KeyA',114)
  keys.delete('KeyZ',132)
  const {played,c}=submit(keys,clock,.04,140,{soar:true})
  eq(played,control.tick(.01,false)+control.tick(.022,true)+control.tick(.008,false))
  assert.deepEqual(c.banks.map(q=>[q.focus,q.steer]),[[false,-1],[true,-1]])
  assert.equal(c.focus,false)
  keys.add('KeyZ',148)
  keys.clear()
  assert.equal(submit(keys,clock,.04,180).c.focusEdges,null)
  keys.add('KeyZ',1e9)
  const skew=submit(keys,clock,.04,220)
  assert.equal(skew.c.focusEdges,null)
  assert.equal(skew.c.focus,true)
})

function bend(fps){
  const keys=flightKeys(),clock=focusClock()
  const world={bridges:[],standards:[],boats:[],markets:[]}
  const p=flight(world,heights(),new Camera(),raptor(),{wind:stillAir,instinct:true})
  p.reset(0,6,48,0,22)
  p.update(.016,3,{},false,0)
  const plan=[[225,true,'KeyZ'],[225,true,'KeyD'],[981,false,'KeyD'],[981,false,'KeyZ'],
    [1188,true,'KeyA'],[1196,true,'KeyZ'],[1769,false,'KeyZ'],[1802,false,'KeyA']]
  let elapsed=0
  for(let j=1;j<=2*fps;j++){
    const end=j*1000/fps
    while(plan.length&&plan[0][0]<end){
      const [ms,down,k]=plan.shift()
      if(down)keys.add(k,ms);else keys.delete(k,ms)
    }
    const {played,c}=submit(keys,clock,1/fps,end,{tuck:true,vertical:0})
    elapsed+=played
    p.update(played,3+elapsed,c,true,0)
  }
  const s=p.state
  eq(elapsed+clock.delay,2)
  eq(s.elapsed,elapsed)
  return {elapsed,track:s.track,p:s.p.array(),count:s.focusCount}
}
test('the same two hand changes and Focus edges survive a different refresh rate',()=>{
  const ref=bend(120)
  for(const fps of [24,30,48,60,90,144]){
    const q=bend(fps)
    eq(q.elapsed,ref.elapsed,.0001)
    eq(q.track,ref.track,.032)
    assert.equal(q.count,ref.count)
    assert.ok(Math.hypot(...q.p.map((v,i)=>v-ref.p[i]))<.23)
  }
})
