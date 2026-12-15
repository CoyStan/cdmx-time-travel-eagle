// Run the shipping CPU controller, people, boats and contact rigs from
// the art pack. Compare a clean attempt to the same inputs with two
// replays and multiple seeks in the middle of the flight.
import assert from 'node:assert/strict'
import {course} from './flight-bench.mjs'
import {flight} from '../src/flight.js'
import {Camera} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {recording} from '../src/native/recording.js'
const {pack,city,ground,life}=course()
const eagle=raptor(pack.models.wings),camera=new Camera()
const pilot=flight(city,ground,camera,eagle,{instinct:true}),s=pilot.state
function snapshot(){
  return {p:s.p.array(),speed:s.speed,bank:s.bank,dir:s.yaw,t:s.elapsed,
    events:s.moments.slice(),eye:camera.position.array(),rotation:camera.rotation.array(),
    fov:camera.fov,skin:eagle.palette.slice(),
    response:[...s.responders].map(p=>[p.id,p.x,p.z,p.response.age]),
    boats:life.boats.map(b=>[b.x,b.z,b.delay,b.drift]),
    nearby:city.nearby.map(p=>[p.id,p.drawX,p.drawZ,p.drawA])}
}
function test(start,replay){
  const dt=1/60,control={stoop:true,vertical:-1}
  const tape=recording(eagle,camera,life)
  life.restart()
  life.update(3,0,camera,s,true)
  pilot.reset(...start)
  for(let i=0;i<40;i++)pilot.update(dt,3,{},false,0)
  life.update(3,0,camera,s)
  for(let i=1;i<=318;i++){
    const time=3+i*dt
    pilot.update(dt,time,control,true,0)
    life.update(time,dt,camera,s)
    tape.capture(s,time)
    if(replay&&[131,282].includes(i)){
      const saved=snapshot()
      const take=tape.open(s,time)
      assert.ok(take)
      const play=t=>{
        const clock=take.read(t)
        life.update(clock,dt,camera,take.s)
        assert.ok(Number.isFinite(camera.position.y))
      }
      for(let j=0;j<88;j++)play(.1+j*.0237)
      for(const j of [2,.1,1.96,.57,1.61,3.91,4.25,2.4])play(j)
      take.close()
      assert.deepEqual(snapshot(),saved)
    }
  }
  return snapshot()
}
for(const start of [[5.03,8.8,271,.019,24],[-35.65,3.07,234,0,21]]){
  const before=test(start,false),after=test(start,true)
  assert.deepEqual(after,before)
  assert.ok(after.events.some(e=>e.actor!==undefined))
  console.log('Matched live state after two replays',after.p,after.events.map(e=>e.kind))
}
