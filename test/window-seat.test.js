import test from 'node:test'
import assert from 'node:assert/strict'
import {loadCarve,carveSeat,resetCarve} from '../src/native/carve.js'
import {openings,resetOpenings} from '../src/native/openings.js'

const door={u:0,width:2.2,sill:.45,head:2.53}
const room={id:'loft',x:0,y:1,z:0,width:6,depth:12,height:3,face:0,front:door,back:door}
function flight(){
  const s={p:{x:0,y:2.45,z:3},speed:20,vx:0,vy:0,vz:-20,yaw:0,bank:0,slip:0,elapsed:2,
    altitude:1.45,heldTuck:1,windowView:1,windowPass:{r:room,entry:door,exit:door,error:0,across:0,eta:.26},
    hitCount:0,wingHits:0,touches:0,wallTap:-1,moments:[]}
  resetCarve(s)
  return s
}
test('the chase keeps its shoulder in an offset loft and releases with the tuck',()=>{
  for(const side of [1,-1]){
    const s=flight()
    for(let i=0;i<48;i++){
      s.windowPass.error=i<16?side*.28:-side*.22
      loadCarve(s,1/120,[])
      assert.ok(s.roomSide*side<0)
    }
    const q=carveSeat(s)
    assert.ok(q.yaw*side<-.35&&q.look*side>.17&&q.distance<.66)
    assert.deepEqual([s.vx,s.vy,s.vz,s.yaw,s.bank],[0,0,-20,0,0])
    s.heldTuck=0
    for(let i=0;i<74;i++)loadCarve(s,1/120,[])
    assert.ok(Math.abs(carveSeat(s).yaw)<.001)
    s.windowPass=null;s.windowView=0
    loadCarve(s,1/120,[])
    assert.equal(s.roomSide,0)
  }
})
test('the frame checks a shoulder only on the actual break and a later stone hit takes precedence',()=>{
  for(const side of [1,-1]){
    const s=flight()
    s.moments.push({kind:'draught',at:1.95})
    loadCarve(s,1/120,[])
    assert.equal(s.lathHit,0)
    s.moments.push({kind:'shutter',at:1.95,force:20,u:.44*side,direction:1,across:0})
    loadCarve(s,1/120,[])
    assert.ok(s.lathHit>.97&&s.lathBank*side>.35)
    s.elapsed=2.12
    loadCarve(s,1/120,[])
    assert.ok(s.lathReturn>.96&&s.lathBank*side<-.145)
    s.lastHit={grade:'hard',kind:'wall',at:2.08,normal:[0,0,1]}
    loadCarve(s,1/120,[])
    assert.equal(s.lathReturn,0)
    assert.equal(s.lathBank,0)
    s.elapsed=2.8
    loadCarve(s,1/120,[])
    assert.equal(s.lathHit+s.lathReturn,0)
  }
})
test('a lateral shop overlapping the plan cannot take the print room exit away',()=>{
  const stall={...room,id:'stall',depth:8,z:3,face:Math.PI*.5}
  for(const rooms of [[room,stall],[stall,room]]){
    const s=flight()
    const doors=openings({flyThroughs:rooms})
    resetOpenings(s)
    doors.gather(s)
    s.p.z=6.12
    doors.read(s,{tuck:true},.016)
    s.p.z=5.8
    doors.trace(s,.016)
    assert.equal(s.threshold.r.id,'loft')
    s.p.z=3.5
    assert.equal(doors.read(s,{tuck:true},.016).r.id,'loft')
    s.threshold=null
    assert.equal(doors.read(s,{tuck:true},.016).r.id,'stall')
  }
})
