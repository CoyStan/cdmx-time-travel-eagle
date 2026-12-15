import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera} from 'three'
// Reference controller used for clearance assistance in the guide.
// Explicitly retain its automatic hops and directed dive expectations.
// Manual aerodynamics are exercised separately in soaring.test.js.
import {assistedFlight as flight,heights} from '../src/flight.js'

function setup() {
  const ground=heights()
  const city={bridges:[],boats:[],markets:[]}
  const camera=new PerspectiveCamera(52,1.6,.12,9700)
  const pilot=flight(city,ground,camera,{root:new Group(), update(){}})
  const {state}=pilot
  function tick(duration,input={},fps=60){
    const controls={steer:0,vertical:0,soar:false,stoop:false,brake:false,...input}
    for(let i=0;i<Math.round(duration*fps);i++){
      pilot.update(1/fps,i/fps,controls,true,0)
      assert.ok(Number.isFinite(camera.position.y))
      assert.ok(state.p.y>=ground.at(state.p.x,state.p.z)+.23)
    }
  }
  return {pilot,city,ground,state,tick}
}
test('Diving transitions to a controlled skim and preserves momentum for a climb',()=>{
  const {tick,state}=setup()
  tick(2.4,{stoop:true})
  assert.ok(state.skim>.95 && state.p.y<.26)
  const speed=state.speed
  assert.ok(speed>34)
  tick(1.2,{vertical:1})
  assert.ok(state.p.y>12 && state.speed<speed && state.skim<.1)
})
test('Flapping adds lift and reversals bank the bird smoothly',()=>{
  const {tick,state,pilot}=setup()
  const start=state.p.y
  pilot.beat();tick(.4)
  assert.ok(state.flap>.8 && state.p.y>start)
  tick(.55,{steer:-1});assert.ok(state.bank>.75 && state.yaw>.6)
  tick(.04,{steer:1});assert.ok(state.bank>0)
  tick(.46,{steer:1});assert.ok(state.bank<-.8)
  tick(1.3);assert.ok(Math.abs(state.bank)<.01)
})
test('Low flight threads an arch and then clears a cluster of stepped roofs',()=>{
  const {pilot,city,ground,state,tick}=setup()
  pilot.reset(0,.25,4)
  city.bridges.push({x:0,z:0,span:18,rot:false})
  ground.add(-7,-30,7,-14,1.6)
  ground.add(-6,-27,6,-18,7.8)
  ground.add(-5,-25,5,-21,9.6)
  tick(.2,{stoop:true})
  assert.ok(state.under && state.p.y<.26)
  tick(1,{stoop:true})
  assert.ok(state.p.y>8)
})
test('Steering and altitude hold up across different frame rates',()=>{
  const run=fps=>{
    const {tick,state}=setup()
    tick(.7,{vertical:-.48,steer:.45},fps)
    tick(1.5,{steer:-.65,soar:true},fps)
    tick(.8,{},fps)
    return state.p
  }
  assert.ok(run(30).distanceTo(run(120))<.03)
})
test('Long flights return to the island before reaching the mountains',()=>{
  const {state,tick}=setup()
  tick(121,{soar:true},30)
  assert.ok(Math.hypot(state.p.x,state.p.z)<945)
  assert.ok(state.p.y<=264)
})
test('A canoe crossing broadside prompts a smooth hop over its paddler',()=>{
  const {pilot,state,city,tick}=setup()
  pilot.reset(0,.24,19,0,39)
  city.boats.push({x:1.61,z:0,a:Math.PI/2,size:1,speed:0})
  let y=0
  for(let i=0;i<240&&state.p.z>0;i++){tick(1/120,{stoop:true},120);y=state.p.y}
  assert.ok(state.p.z<=0,'Assisted approach never crossed the canoe')
  assert.ok(y>2.35)
  tick(.79,{stoop:true})
  assert.ok(state.skim>.96)
})
