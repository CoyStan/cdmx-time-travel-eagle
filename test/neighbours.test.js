import {test} from 'node:test'
import assert from 'node:assert/strict'
import {neighbours} from '../src/native/neighbours.js'
import {clearEncounters,leave,touch,advanceResponses,moment,overboard} from '../src/native/encounters.js'
import {heights} from '../src/flight.js'
import {casting} from '../src/native/company.js'
import {contacts} from '../src/native/commons.js'
import {legRelief} from '../src/native/clearance.js'

function passer(id,x,z,kind=10){
  const p={id,x,z,y:1.6,a:Math.PI,size:1,width:1,kind,lane:{},job:0,drawA:0,
    drawX:x,drawZ:z,gx:x,gz:z,approach:.45,halo:.34,sx:0,sz:0,sample:-1,
    risk:.47,courage:.61,look:0,pitch:0,attend:0,disturbance:0,flowX:0,flowZ:0}
  leave(p)
  return p
}
test('Shattering pots draw a delayed glance and flinch from nearby shoppers with a clear view',()=>{
  const ground=heights(),district=neighbours(ground),s={elapsed:0,p:{x:0,z:-21}}
  clearEncounters(s)
  const a=passer(3,.24,1.02),b=passer(4,2.41,1.28),c=passer(5,.46,7.13)
  const group=[a,b,c]
  ground.add(1,-.8,1.2,2.8,4)
  const info={site:57,count:44,force:.81,vx:-3.1,vz:-15.7}
  moment(s,'shatter',0,2.12,0,info)
  moment(s,'pluck',0,2.61,.161,{...info,count:3})
  function until(time){
    for(;s.elapsed<time;s.elapsed+=1/60){
      district.gather(s)
      district.choose(group)
      for(const p of group){
        district.listen(p,s,1/60)
        district.room(p)
      }
    }
  }
  until(.219)
  assert.equal(a.audience,0)
  until(.72)
  assert.ok(a.audience>.55&&a.still>.13&&a.pitch<-.35&&a.flinch>.12)
  assert.equal(a.notice,-3)
  assert.equal(a.concern,0)
  assert.equal(b.audience+c.audience,0)
  assert.ok(district.local(a))
  until(5.4)
  assert.ok(!district.active&&!district.local(a)&&a.notice===-1)
  assert.equal(s.touches+s.spills+s.falls,0)
})
test('A broken dish checks nearby steps and draws a glance down, once per stack',()=>{
  const ground=heights(),district=neighbours(ground),s={elapsed:0,p:{x:14,z:0}}
  clearEncounters(s)
  const a=passer(1,.067,1.09),carrier=passer(2,0,.93)
  moment(s,'bowl',0,1.6,0,{actor:2,force:.78,shards:6})
  s.elapsed=.063
  moment(s,'bowl',.02,1.6,0,{actor:2,force:.74,shards:6})
  for(let i=5;i<=53;i++){
    s.elapsed=i/60
    district.gather(s)
    district.choose([a,carrier])
    for(const p of [a,carrier])district.listen(p,s,1/60)
    if(i<=16)assert.equal(a.audience,0)
  }
  assert.ok(a.still>.49&&a.pitch<-.44&&a.audience>.6)
  assert.equal(a.notice,-4)
  assert.equal(carrier.audience+a.concern,0)
})

test('A capsize reaches the bank. Passers behind walls and beyond the next inlet keep walking.',()=>{
  const ground=heights(),district=neighbours(ground),s={elapsed:0,p:{x:38,z:0}}
  clearEncounters(s)
  const b={id:11,x:0,z:0,a:0,size:1}
  const r=b.response={actor:b,craft:b,type:overboard,age:0,side:1,span:4.89,down:1,thrown:true}
  s.responders.add(b)
  const bank=passer(1,1,8.5),wall=passer(2,7.3,5.8),far=passer(3,1,15.5)
  const group=[bank,wall,far]
  ground.add(4,-4,4.5,6.5,5)
  for(let i=0;i<115;i++){
    r.age=s.elapsed=i/60
    district.gather(s)
    district.choose(group)
    for(const p of group)district.listen(p,s,1/60)
    if(i<38)assert.equal(bank.audience,0)
  }
  assert.ok(bank.audience>.19&&bank.still>.12&&bank.pitch<-.16)
  assert.equal(bank.notice,b.id)
  assert.equal(wall.still+wall.audience+far.audience,0)
  s.responders.clear()
  for(let i=0;i<216;i++){
    district.gather(s)
    district.listen(bank,s,1/60)
  }
  assert.ok(!district.local(bank)&&bank.notice===-1)
})

test('A standing walker has a narrower calf. Loads, seats and shoulders keep their width',()=>{
  const o={actor:passer(3,0,0),w:.24,d:.26,lo:1.6}
  const low=legRelief(o,1.92)
  assert.ok(low>.07&&low<.09)
  assert.ok(legRelief(o,2.34)<low*.5)
  assert.equal(legRelief(o,2.7),0)
  assert.equal(legRelief({...o,load:true},1.92),0)
  assert.equal(legRelief({...o,actor:{job:6,size:1}},1.92),0)
  assert.equal(legRelief({...o,actor:{}},1.92),0)
  assert.equal(legRelief({...o,actor:null},1.92),0)
})
test('A side step starts under acceleration and only coasts after the foot has pushed off',()=>{
  const ground=heights(),bird={p:{x:0,y:1.9,z:0}}
  for(const rate of [24,30,60,90,120,240])for(const side of [-1,1]){
    const p=passer(33,0,0)
    Object.assign(p,{avoidX:0,avoidZ:0,speed:1,approach:1,reserve:1,stop:0,pivot:0})
    const step=1/rate,acceleration=9
    contacts([p],[],bird,ground,null,0)
    p.gx=.415*side
    contacts([p],[],bird,ground,null,step)
    assert.ok(Math.abs(p.svx-side*step*acceleration)<1e-7)
    assert.ok(Math.abs(p.drawX-.5*side*acceleration*step*step)<1e-7)
    assert.equal(p.drawZ,0)
    // A very small correction completes within the next step.
    const targetX=p.svx+side*step*acceleration*.33
    p.gx=p.drawX+targetX*step
    p.sx=0
    const want=p.drawX+targetX*step-.5*side*acceleration*(step*.33)**2
    contacts([p],[],bird,ground,null,step)
    assert.ok(Math.abs(p.drawX-want)<1e-7)
  }
})
function cause(){
  const ground=heights(),district=neighbours(ground),s={elapsed:0,p:{x:0,z:-17,y:2.87},vx:0,vy:0,vz:-21}
  clearEncounters(s)
  const fallen=passer(1,0,0)
  touch(s,{actor:fallen,x:0,z:0},0,2.87,0)
  const step=(walkers,t=1/60)=>{
    s.elapsed+=t
    advanceResponses(s,t)
    district.gather(s)
    district.choose(walkers)
    for(const p of walkers)district.listen(p,s,t)
  }
  return {s,step,district,ground,fallen}
}
test('A companion offers a hand. A porter keeps hold of the load. A wall screens a witness',()=>{
  const {s,fallen,step,ground}=cause()
  const helper=passer(2,.21,1.02),porter=passer(3,-.74,1.1,0),behind=passer(4,1.8,1.29)
  const group=[helper,porter,behind]
  ground.add(1,-.8,1.2,2.8,4)
  for(let i=0;i<12;i++)step(group)
  assert.equal(helper.concern,0)
  for(let i=0;i<61;i++)step(group)
  assert.equal(fallen.response.helper,helper.id)
  assert.ok(helper.concern>.6&&helper.pitch<-.32&&helper.stoppage>.19)
  assert.ok(porter.pitch<-.211&&porter.concern===0)
  assert.equal(behind.attend+behind.concern+behind.still,0)
  const cast=casting(1)
  cast.cue(1,0,0,0,0,0,0,0,helper)
  assert.ok(cast.cues[10]>.5&&Math.abs(cast.cues[11])===1)
  clearEncounters(s)
  assert.equal(helper.stoppage+helper.concern+helper.still+helper.watchTurn,0)
})
test('The span of a seated body keeps the next walker clear of both feet',()=>{
  const {fallen,step,district}=cause()
  const walking=passer(13,.19,.45)
  for(let i=0;i<32;i++)step([walking])
  district.room(walking)
  assert.ok(walking.sx>.41)
  assert.equal(fallen.sx,0)
  for(let i=0;i<264;i++)step([walking])
  assert.equal(district.active,false)
  assert.equal(walking.concern,0)
})
