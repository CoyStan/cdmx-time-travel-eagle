import test from 'node:test'
import assert from 'node:assert/strict'
import {Camera} from '../src/native/math.js'
import {cover} from '../src/native/clearance.js'
import {highlights} from '../src/native/replay.js'
import {impactName,impactValue,impactAngle,impactView} from '../src/native/impact-view.js'

const strike={at:2,x:0,y:1.9,z:0,side:-1,kind:'strike',grade:'hard',fixed:true}
const point=t=>({x:t<2?0:(t-2)*8.4,y:1.9,z:.389+Math.abs(t-2)*(t<2?20:9.4)})

test('a continuing scrape is one replay choice and a later strike is a new one',()=>{
  const rub={...strike,grade:'scrape',at:1.944}
  const glance={...strike,grade:'glance',at:2.49}
  assert.deepEqual(highlights([rub,strike,glance],strike),[null,strike,glance])
  assert.ok(impactValue(strike)>impactValue(glance)&&impactValue(glance)>impactValue(rub))
  assert.equal(impactName(strike),'Hard rebound')
  assert.equal(impactName(glance),'Glancing blow')
  assert.equal(impactName(rub),'Scrape')
  assert.equal(impactValue({...strike,submerged:true}),0)
  assert.equal(impactValue({...strike,fixed:false}),0)
})

test('a moving branch, a net and a hanging mat get separate views without replacing a market contact',()=>{
  const branch={kind:'branch',at:1,index:0,force:.52}
  const net={kind:'cloth',at:1.102,net:true}
  const reed={kind:'cloth',at:1.692,drapes:[{style:'screen',reed:true}],force:.73}
  const market={kind:'cloth',at:1.71,site:9,index:1}
  const events=[branch,net,reed,market]
  assert.deepEqual(highlights(events,market),[null,...events])
  assert.deepEqual(events.map(impactName),['Branch clip','Fishing net','Reed screen',undefined])
})

test('a replay can pan and reverse through a tight bay without crossing its walls or jumping on seek',()=>{
  const walls=cover()
  walls.block(0,0,-2.5,20,6,5)
  walls.block(-1.21,0,2,.49,6,4)
  walls.block(1.37,0,2,.42,6,4)
  walls.block(0,3.12,2,5,.61,4)
  const camera=new Camera()
  const frame=impactAngle(strike,{cover:walls},point)
  function read(age,orbit=0){
    const s={elapsed:2+age,p:point(2+age)}
    impactView(strike,frame,camera,s,orbit)
    const {x,y,z}=camera.position
    assert.ok(z>.1)
    if(z<4)assert.ok(x>-.965&&x<1.16&&y<3.12)
    assert.ok(y>0)
    const shot=[...camera.position.array(),...camera.rotation.array(),camera.fov]
    assert.ok(shot.every(Number.isFinite))
    return shot
  }
  const first=read(.101)
  for(let j=-80;j<=80;j++)read(j/200,j*.091)
  assert.deepEqual(read(.101),first)
  const again=impactAngle(strike,{cover:walls},point)
  for(const k of ['angle','rise','distance','left','right'])assert.equal(again[k],frame[k])
})
