// Run a held look and its forward-facing control through identical pilots
// and populations. This bench exercises contacts without rendering.
import assert from 'node:assert/strict'
import {field,flights} from './flight-lines.mjs'
import {glance} from '../src/native/glance.js'
import {focusClock} from '../src/native/focus.js'

const world=field()
const {pilot,s,life,camera}=world
const look=glance({...world,view:{resetHistory(){}}}),clock=focusClock()
function trial(name,back,focus){
  const {start,input,duration}=flights[name]
  let time=3,wall=0,watch=0
  const at=name==='crew'?1.96:.39
  life.restart()
  life.update(time,0,camera,s,true)
  pilot.reset(...start)
  s.firstDive=true
  pilot.update(.016,time,{},false,0)
  life.update(time,0,camera,s)
  look.release()
  clock.restart()
  const poses=[]
  while(s.elapsed<=duration){
    const dt=clock.tick(1/60,focus&&s.elapsed>at-.14&&s.elapsed<at+.826)
    wall+=1/60
    time+=dt
    pilot.update(dt,time,input,true,0)
    const primary=look.apply(s,dt,back&&s.elapsed>at+.121,false)
    if(look.mode==='watch')watch+=dt
    life.update(time,dt,camera,s,false,primary)
    look.restore()
    poses.push([s.elapsed,s.speed,s.p.x,s.p.y,s.p.z,s.yaw,s.bank,s.lastTouch?.actor,s.line.best,s.arm,
      camera.fov,...camera.position.array(),...camera.rotation.array()])
  }
  assert.equal(s.hitCount,0)
  assert.ok(Math.abs(s.elapsed+clock.delay-wall)<1e-8)
  if(back)assert.ok(watch>1.1)
  else assert.equal(watch,0)
  const moments=s.moments.map(({kind,actor,at})=>[kind,actor,at])
  console.log(name,back?'held':'ahead',focus?'focus':'real time',poses.length,watch.toFixed(2),moments.map(e=>e[0]).join(' '))
  return {poses,moments}
}
for(const name of ['crew','market'])for(const focus of [false,true]){
  const reference=trial(name,false,focus)
  const observed=trial(name,true,focus)
  assert.deepEqual(observed,reference)
}
