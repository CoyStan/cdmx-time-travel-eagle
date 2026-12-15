import {test} from 'node:test'
import assert from 'node:assert/strict'
import {heights,flight} from '../src/flight.js'
import {cueStride} from '../src/native/cue.js'
import {casting} from '../src/native/company.js'
import {Camera} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'
import {projected} from '../src/native/mark-sprig.js'
import {advanceResponses} from '../src/native/encounters.js'

const {cos,sin,abs,max,round,atan2,PI}=Math
const delta=x=>atan2(sin(x),cos(x))

// Follow an ordinary moving owner. The tie is on the bow. By the
// transfer the paddler is already three metres behind the bird.
function line(fps,{cancel=9,manual=9,aspect=16/9,x=.16,speed=21,angle=PI,mode=0,held=true,hand=0}={}){
  const eagle=raptor(),camera=new Camera()
  camera.aspect=aspect
  const b={id:21,kind:1,x,y:0,z:0,size:1,width:1,a:angle,angle,speed:1.8,risk:.46,courage:.41,disturbance:0}
  const city={boats:[b],markets:[],bridges:[],standards:[]}
  const p=flight(city,heights(),camera,eagle,{instinct:true,wind:stillAir})
  p.reset(0,3.6,26,0,speed)
  const s=p.state,dt=1/fps,rows=[]
  let yaw
  const head={x:0,y:1.65,z:0}
  const wrist=(side)=>{
    const k=(side>0?38:13)*16
    return eagle.palette[k+13]+(.058+12*.077)*side*eagle.palette[k+1]-.092*eagle.palette[k+9]-s.p.y
  }
  for(let i=0;i<round(fps*2.3);i++){
    const t=i/fps
    b.x=x+sin(angle)*1.8*t
    b.z=cos(angle)*1.8*t
    advanceResponses(s,dt)
    const input={snatch:held&&t<cancel,stoop:true,steer:t<manual?0:hand,soar:false,brake:false,vertical:0}
    p.update(dt,t,input,true,mode)
    camera.update()
    head.x=b.x-1.532*sin(angle)
    head.z=b.z-1.532*cos(angle)
    head.y=1.65-.58*(b.response?.down||0)
    const pan=yaw==null?0:abs(delta(camera.rotation.y-yaw))*fps
    yaw=camera.rotation.y
    const lead={x:s.p.x+.2*s.vx,y:s.p.y+.2*s.vy,z:s.p.z+.2*s.vz}
    rows.push({t:s.elapsed,eye:camera.position.array(),track:s.track,bank:s.bank,p:s.p.array(),
      arc:s.swoopArc,hold:s.swoopHold,reach:s.reach,age:s.lastSnatch?s.elapsed-s.lastSnatch.at:null,
      owner:!!projected(camera.matrix,head),bird:!!projected(camera.matrix,s.p),forward:!!projected(camera.matrix,lead),
      angle:abs(delta(yaw-s.track)),pan,left:wrist(-1),right:wrist(1)})
  }
  return {rows,s,b}
}

test('a passing bow, paddler and next two tenths of flight share the manual chase',()=>{
  for(const fps of [24,30,60,90,120]){
    const {rows,s,b}=line(fps)
    const transfer=rows.filter(r=>r.age!=null&&r.age<=.3)
    const approach=rows.filter(r=>r.arc>.35)
    const duration=transfer.filter(r=>r.owner).length/fps
    assert.equal(s.snatches,1)
    assert.equal(s.line.counts.snatch,1)
    assert.equal(s.line.counts.vault,undefined,'J alone is never a timed vault')
    assert.equal(s.line.counts.bow,undefined,'the same pass already earned a snatch')
    assert.equal(s.line.previous,'snatch')
    assert.equal(s.hitCount+s.wingHits+s.touches,0)
    assert.equal(b.response?.snatch,true)
    assert.ok(duration>.12,'lost the owner after '+duration+' at '+fps)
    assert.ok(approach.every(r=>r.bird&&r.forward),'lost the approach at '+fps)
    assert.ok(max(...transfer.map(r=>r.angle))>.79)
    assert.ok(max(...approach.map(r=>r.pan))<5.5)
    assert.ok(rows.at(-1).angle<.125)
  }
})

test('a near miss, release or deliberate bank ends the swing without a snap',()=>{
  for(const fps of [30,60,120]){
    const {rows,s}=line(fps,{cancel:1.29,hand:1,manual:1.29})
    assert.equal(s.snatches,0)
    assert.equal(s.lastMiss?.why,'released')
    assert.ok(max(...rows.map(q=>q.arc))>.89)
    const turn=rows.find(q=>q.t>1.50)
    assert.ok(turn.arc<.05&&turn.bank<-.81)
    assert.ok(max(...rows.map(q=>q.pan))<7.4)
    const watching=line(fps,{held:false}).rows
    assert.ok(watching.every(r=>!r.arc&&!r.hold))
  }
})

test('the talons work on both sides of the boat while the wrists load and pull',()=>{
  for(const x of [-.94,.83]){
    const {rows,s}=line(60,{x})
    assert.equal(s.snatches,1)
    const high=rows.filter(q=>q.age===null&&q.reach>.5)
    const low=rows.filter(q=>q.age>.09&&q.age<.237)
    for(const side of ['left','right']){
      const travel=max(...high.map(q=>q[side]))-Math.min(...low.map(q=>q[side]))
      assert.ok(travel>.41,side+' only moved '+travel)
    }
    const narrow=line(60,{x,aspect:9/16}).rows
    assert.ok(narrow.every(q=>q.bird))
    assert.deepEqual(narrow.map(q=>q.p),rows.map(q=>q.p))
  }
})

test('only a real transfer releases a carrier hand or checks a rowing stroke',()=>{
  const cast=casting(6,2)
  const actor={flowX:0,flowZ:0,halo:1,freedom:0,grade:0,clan:0,a:0,sweep:new Float32Array(16)}
  for(const [type,craft,snatch,pose] of [[4,null,false,4],[4,null,true,7],[6,{},false,6],[6,{},true,8]]){
    const i=cast.count
    actor.response={type,craft,age:.25,side:-1,force:.75,snatch}
    cast.cue(i,1,.4,craft?4:0,0,.1,3,0,actor)
    const first=i*cueStride+12
    assert.deepEqual([...cast.cues.slice(first,first+4)],[pose,.25,-1,.75])
    assert.equal(actor.response.type,type)
  }
})
