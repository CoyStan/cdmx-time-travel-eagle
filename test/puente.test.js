import test from 'node:test'
import assert from 'node:assert/strict'
import {crossing} from '../src/native/puente.js'
import {burners} from '../src/native/incense.js'
const bridge={x:-94.0431848836597,z:-329.5,span:17.42,rot:true}
function visit(bridges=[bridge]){
  const city={bridges,smoke:[]}
  const people=[]
  crossing(city,(x,y,z,yaw,job,lane,speed,radius,phase)=>{
    const p={x,y,z,yaw,job,lane,speed,radius,phase}
    people.push(p)
    return p
  })
  return {city,people}
}
test('Porters form two moving lines inside the rope rail',()=>{
  const {people}=visit()
  const moving=people.filter(p=>p.lane)
  assert.equal(moving.length,9)
  assert.equal(people.length,17)
  for(const p of moving){
    assert.ok(p.radius>0&&p.radius<1.252)
    assert.equal(p.lane.bridge,bridge)
    const t=9.68333
    const s=p.speed*t+p.phase
    const u=s<p.lane.length?s:2*p.lane.length+Math.PI*p.radius-s
    assert.ok(Math.abs(p.z-u-p.lane.z)<1.e-4)
    assert.ok(Math.abs(p.z-bridge.z)<bridge.span/2)
    assert.ok(p.size>.88&&p.size<1.1&&Number.isFinite(p.rate))
  }
})
test('Six pots have separate grids for steam, heat and fuel',()=>{
  const {city}=visit()
  const a=burners(city)
  assert.ok(a.every(Number.isFinite))
  assert.equal(a.length,30*12)
  for(const [code,quantity] of [[1,12],[2,12],[3,6]])
    assert.equal(a.filter((q,i)=>i%12===11&&q===code).length,quantity)
})
test('A city without these stairs and bridge does not gain a crowd or stoves',()=>{
  const {city,people}=visit([])
  assert.equal(city.smoke.length,0)
  assert.equal(people.length,0)
})
