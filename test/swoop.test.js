import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {sprig} from '../src/native/sprigs.js'
import {advanceResponses} from '../src/native/encounters.js'
import {projected} from '../src/native/mark-sprig.js'
import {Camera,V3} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {recording} from '../src/native/recording.js'

function flight({x=0,height=3.6,distance=26,boat=true,angle=0,size=1,speed=21,duration=1.81,
    fps=60,actorSpeed=1.8,layout,control=()=>({}),update,respond=false,attr={}}={}){
  const s=Math.sin(angle),c=Math.cos(angle)
  const owner={id:21,x,z:0,y:boat?0:1.61,size,speed:actorSpeed,width:size,angle,a:angle,
    drawX:x,drawZ:0,drawA:angle,flowX:s*actorSpeed,flowZ:c*actorSpeed,kind:1,disturbance:0,behavior:.5,
    risk:.46,courage:.41,...(!boat&&{sprig:{u:0,v:-.245,y:1.77*size},job:0}),...attr}
  let locked=0,marked=0,low=Infinity,high=0
  const result=glide({instinct:true,duration,fps,start:[0,height,distance,0,speed],
    layout(g,city){
      if(boat)city.boats.push(owner)
      else{
        g.cover.block(0,0,0,160,1.61,160)
        city.nearby=[owner]
      }
      layout?.(g,city,owner)
    },
    controls(t,{state:p}){
      owner.drawX=owner.x=x+s*actorSpeed*t
      owner.drawZ=owner.z=c*actorSpeed*t
      if(respond)advanceResponses(p,1/fps)
      if(p.target){
        locked++
        assert.equal(p.target.owner,owner)
        low=Math.min(low,p.target.range)
        high=Math.max(high,Math.abs(p.swoopTrim))
      }
      if(p.prospect)marked++
      update?.(t,p,owner)
      return {stoop:true,snatch:true,...control(t,p)}
    }})
  return {...result,owner,locked,marked,low,high}
}

test('talons cross the physical tie, including a transverse bow at 24 Hz and a following pass at 120 Hz',()=>{
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const fps of [24,30,60,120]){
    const {s,locked,owner,summary,trace}=flight({angle,fps,x:1.41})
    assert.ok(locked>fps*.7)
    assert.equal(s.snatches,1)
    assert.equal(s.taken.get(owner.id),s.lastSnatch)
    assert.equal(s.lastSnatch.craft,owner.id)
    assert.ok(s.lastSnatch.gap<.25)
    assert.ok(s.lastSnatch.distance>22)
    assert.equal(s.hitCount+s.wingHits+s.touches,0)
    assert.equal(s.line.counts.snatch,1)
    assert.ok(summary.error<1e-6)
    assert.ok(trace.every(row=>row.arm>.72))
  }
})

test('a stationary rack and a moving one can be plucked without hitting or tripping the carrier',()=>{
  for(const actorSpeed of [0,1.21])for(const angle of [-1.71,1.57,.67]){
    const {s,owner}=flight({angle,x:-1.72,boat:false,height:4.6,actorSpeed,respond:true})
    assert.equal(s.taken.size,1)
    assert.equal(s.lastSnatch.actor,owner.id)
    assert.equal(s.lastSnatch.craft,undefined)
    assert.ok(owner.response?.glancing&&owner.response?.snatch)
    assert.ok(owner.response.down>0)
    assert.equal(s.touches+s.falls+s.hitCount+s.wingHits,0)
    assert.equal(s.parcels.size,0)
  }
})

test('a tug heels the boat, interrupts the stroke and never counts as a ram or cargo spill',()=>{
  let peak=0
  const {s,owner}=flight({duration:1.64,respond:true,update(t,s,b){
    if(b.tilt)peak=Math.max(peak,Math.abs(b.tilt.roll)+Math.abs(b.tilt.pitch))
  }})
  assert.equal(s.snatches,1)
  assert.ok(owner.response?.snatch)
  assert.equal(owner.response.noted,s.lastSnatch.id)
  assert.ok(owner.response.hold>.04)
  assert.ok(peak>.16&&peak<.39)
  assert.equal(s.rocks+s.capsizes+s.spills+s.touches+s.lostGoods,0)
  assert.equal(s.moments.filter(e=>e.kind==='tug').length,1)
})

test('a preview does not steer, score or react, and a release or stick override breaks pursuit',()=>{
  const {s:untouched,marked,high}=flight({control:()=>({snatch:false})})
  assert.ok(marked>0)
  assert.equal(high,0)
  assert.equal(untouched.snatches,0)
  assert.equal(untouched.target,null)
  for(const input of [{snatch:false},{steer:1},{vertical:1},{brake:true}]){
    const {s,locked,owner}=flight({control:t=>t>.37?input:{}})
    assert.ok(locked)
    assert.equal(s.snatches,0)
    assert.equal(s.taken.size,0)
    assert.ok(!owner.response?.snatch)
    assert.equal(s.swoopTrim,0)
  }
})

test('an aligned window keeps its cue over a passing owner, while a deliberate snatch still locks',()=>{
  const layout=(_,city)=>{
    const opening={u:0,width:2.8,sill:.6,head:2.88}
    city.flyThroughs=[{id:'market',x:0,y:1.58,z:-9,width:6,depth:10,height:3.3,wall:.37,face:0,
      front:opening,back:opening}]
  }
  let hints=0
  const free=flight({layout,duration:.39,control:()=>({snatch:false}),update(t,p){if(p.windowHint)hints++}})
  assert.ok(hints>10)
  assert.equal(free.marked,0)
  assert.equal(free.locked,0)
  assert.ok(flight({layout,duration:.39}).locked>10)
})

test('an opaque wall, an impossible overhead dive and an unmarked hull cannot win a lock',()=>{
  for(const opts of [{layout:g=>g.cover.block(0,0,14,32,13,1.2)},{height:18},{attr:{sprig:false}},{attr:{moored:true}}]){
    const {s,locked,marked}=flight({duration:.46,...opts})
    assert.equal(locked+marked,0)
    assert.equal(s.target,null)
    assert.equal(s.snatches,0)
  }
})

test('one hold only spends one tie, the carried flowers scatter and the first actor stays marked as taken',()=>{
  const {s}=flight({duration:4.16,layout(g,city,p){
    city.boats.push({...p,id:p.id+1,z:-27,a:0,angle:0,speed:0})
  }})
  assert.equal(s.snatches,1)
  assert.equal(s.taken.size,1)
  assert.equal(s.carry,null)
  assert.equal(s.loose.length,1)
  assert.ok(s.swoopSpent)
  // Holding through the second hull neither retargets nor buys a
  // vault. The jolt breaks the grip at contact, once.
  const wreck=s.moments.find(e=>e.kind==='wreck')
  assert.equal(s.wrecks.size,1)
  assert.ok(wreck.at>s.lastSnatch.at+1.2)
  assert.equal(s.loose[0].at,wreck.at)
})

test('the city hook receives the owner once and the mark follows the unscaled local frame',()=>{
  const attached=sprig({id:9,x:14,y:2,z:-5,yaw:Math.PI/2,size:.91,sprig:{u:-.42,y:1.58,v:.2}},false)
  assert.equal(attached.x,14.2)
  assert.equal(attached.y,3.58)
  assert.equal(attached.z,-4.58)
  const caught=[]
  const {owner,s}=flight({layout(g,city){city.onSnatch=(actor,event)=>caught.push([actor,event])}})
  assert.equal(caught.length,1)
  assert.equal(caught[0][0],owner)
  assert.equal(caught[0][1],s.lastSnatch)
})

test('a projected lock stays on the flower in a bank and vanishes behind the lens',()=>{
  const c=new Camera()
  c.position.set(4,6,10)
  c.rotation.set(-.12,.46,.48)
  c.update()
  const a=c.getWorldDirection().multiplyScalar(19)
  const place=projected(c.matrix,new V3().copy(c.position).add(a))
  assert.ok(Math.abs(place.u-50)<.001&&Math.abs(place.v-50)<.001)
  assert.ok(!projected(c.matrix,new V3().copy(c.position).sub(a)))
})

test('a replay can scrub both directions across a transfer without altering live ownership',()=>{
  const eagle=raptor(),camera=new Camera()
  const tape=recording(eagle,camera,{boats:[],people:[],near:[],population:0})
  const s={p:new V3(0,3,7),speed:22,manual:true,elapsed:0,moments:[],responders:new Set(),impact:0,
    carry:null,taken:new Map(),loose:[]}
  const e={kind:'snatch',actor:2,at:.791,id:1,foot:0,x:0,y:2.7,z:7}
  const d={at:3.11,x:0,y:2.8,z:-24}
  for(let i=1;i<=160;i++){
    s.elapsed=i/30
    if(i===24){s.carry=e;s.moments.push(e);s.taken=new Map([[2,e]])}
    if(i===94){s.carry=null;s.loose=[d]}
    tape.capture(s,1+s.elapsed)
  }
  const take=tape.open(s,s.elapsed+1)
  for(const t of [.796,3.12,2.7,.78,.81,4,.64]){
    take.read(t)
    assert.equal(take.s.taken.has(2),t>=e.at)
    assert.equal(take.s.carry===e,t>=e.at&&t<d.at)
    assert.equal(s.carry,null)
    assert.equal(s.taken.get(2),e)
  }
  take.close()
})

test('a long moving hull uses the city dimensions and a local tie instead of the canoe stations',async()=>{
  const {traffic,intersect}=await import('../src/native/clearance.js')
  const {boatFloor}=await import('../src/native/passages.js')
  const b={a:Math.PI*.5,id:7,x:0,z:0,width:1.82,length:11.3,deck:1.31,speed:2,spin:.3,draft:.49}
  const rows=[]
  traffic(rows,{x:0,y:1,z:4},{boats:[b]},.025)
  assert.equal(rows.length,3)
  assert.ok(rows.every(q=>q.hi===b.deck&&q.lo===-b.draft&&q.craft===b))
  const hit=(x,y,z)=>rows.some(q=>intersect({at:1},q,x,y,z,0,0,0,.008))
  assert.ok(hit(5.38,1.25,-.59))
  assert.ok(hit(2.39,1.06,.86))
  assert.ok(!hit(5.38,1.41,-.59)&&!hit(2.39,1.06,.936))
  assert.ok(rows[2].dz<0&&rows[0].dz>0)
  assert.ok(boatFloor([b],5.15,0,22,0,-1)>2)
  const {s}=flight({attr:{...b,a:0,angle:0,sprig:{u:-.15,v:2.6,y:2.33}}})
  assert.equal(s.snatches,1)
  assert.equal(s.hitCount+s.wingHits+s.touches,0)
})
