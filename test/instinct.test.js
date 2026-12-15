import {test} from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {touch,advanceResponses,displacedWater,clearEncounters,anchor,stumble,brace,fall,sit,overboard,reel} from '../src/native/encounters.js'

function pass(fps,method='swoop'){
  let tapped=false
  const boat={a:0,x:0,z:0,id:23,kind:0,speed:0,size:1,risk:.2,courage:.5}
  const run=glide({start:[0,.28,32,0,23],duration:3.1,instinct:true,fps,
    layout:(_,c)=>c.boats.push(boat),controls:(t,p)=>{
      if(!tapped&&method==='tap'&&p.state.boatETA<.37){p.beat();tapped=true}
      return {stoop:true,vertical:method==='low'?-1:0}
    }})
  return {...run,boat}
}

test('A clean vault clears an upright rower. Timing the lift earns more at each refresh rate',()=>{
  let previous
  for(const fps of [30,60,120]){
    const plain=pass(fps),tap=pass(fps,'tap')
    for(const run of [plain,tap]){
      assert.ok(run.summary.error<.00001)
      assert.ok(run.s.speed>19&&run.s.p.z<-25)
      assert.ok(run.s.bestSkim>10)
    }
    assert.equal(plain.s.lastWreck.craft,23)
    assert.equal(plain.s.hitCount,1)
    assert.equal(plain.s.line.counts.vault,undefined)
    assert.equal(tap.s.hitCount+tap.s.touches,0)
    assert.equal(tap.s.line.counts.vault,1)
    const precise=tap.s.moments.find(e=>e.kind==='vault')
    assert.equal(precise.craft,23)
    assert.ok(precise.precise&&tap.s.line.points>plain.s.line.points)
    assert.ok(precise.peak>2.2&&tap.s.p.z<plain.s.p.z-2)
    if(previous)assert.ok(plain.s.p.distanceTo(previous)<.01)
    previous=plain.s.p
  }
})

test('A lower line dislodges the rower. Contact, splash, recovery and reset are separate',()=>{
  const boat={a:0,x:0,z:0,id:7,kind:3,speed:0,size:1.065,courage:.52,risk:.49}
  // A dive that reaches the rower above the gunwale can still throw
  // the crew without charging the hull underneath.
  const {s}=glide({start:[0,8.8,22,0,24],duration:2.81,instinct:true,
    controls:{stoop:true},layout:(_,city)=>city.boats.push(boat)})
  assert.equal(s.spills,1)
  assert.equal(s.hitCount,0)
  assert.equal(s.line.counts.vault,undefined)
  assert.equal(s.touches,1)
  assert.equal(s.wrecks.size,0)
  assert.ok(s.speed>16)
  assert.equal(boat.response.type,overboard)
  const hit=s.lastTouch
  for(const t of [.19,.43,.58,.89,1.14,2.41,3.54]){
    s.elapsed=hit.at+t
    advanceResponses(s,1/60)
    const src=[]
    displacedWater(s,src,1/60)
    if(t<.4)assert.equal(src.length,0)
    if(t===.58)assert.ok(src.length>0&&src[0].amplitude>3)
    if(t===1.14)assert.ok(src.length>=3&&boat.response.hold>.9)
  }
  assert.equal(s.moments.filter(e=>e.kind==='splash').length,1)
  assert.equal(s.moments.filter(e=>e.kind==='clamber').length,1)
  s.elapsed=hit.at+5
  advanceResponses(s,1/60)
  assert.equal(boat.response,null)
  assert.equal(s.responders.size,0)
  clearEncounters(s)
  assert.equal(s.spills+s.moments.length,0)
})

test('A committed fast dive can reach the water under a bridge without automatic deck clearance',()=>{
  const run=(start,z,duration)=>glide({start,instinct:true,duration,controls:{stoop:true},
    layout:(_,city)=>city.bridges.push({x:0,z,span:18,rot:0})})
  const under=run([0,.29,65,0,24],16,3)
  assert.equal(under.s.line.counts.span,1)
  assert.ok(under.s.bestSkim>60&&under.s.speed>19)
  const above=run([0,61,79,0,25],-16,4)
  assert.equal(above.s.hitCount,0)
  assert.ok(above.s.p.z<-18&&above.s.speed>32)
  assert.ok(above.trace.every(f=>Math.abs(f.z+16)>2||f.y<1.86))
})

test('Changing bank above a moving line leaves a deliberate low approach available',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const approach=vertical=>glide({fps,instinct:true,start:[-6*side,.4,22.5,0,21],duration:1.975,
      controls:(t,pilot)=>{
        if(vertical===0&&Math.abs(t-.4)<1e-6)pilot.beat()
        return {stoop:true,steer:t<.833?side:-side,vertical}
      },
      layout:(_,c)=>c.boats.push({a:0,x:7*side,z:3.5,id:23,kind:0,speed:0,size:1,risk:.2,courage:.5})})
    const high=approach(0),low=approach(-1)
    assert.equal(high.s.hitCount+high.s.wingHits+high.s.touches,0)
    assert.equal(high.s.line.counts.bow,1)
    assert.equal(high.s.line.counts.vault,undefined)
    assert.ok(high.summary.speed>19)
    assert.ok(high.trace.some(f=>f.bank*side>1.07))
    assert.ok(high.trace.some(f=>f.bank*side<-.87))
    assert.ok(low.s.touches+low.s.hitCount>0)
    assert.equal(low.s.line.counts.vault,undefined)
    assert.ok(low.summary.peak+1<high.summary.peak&&low.summary.speed<high.summary.speed-2)
  }
})

test('a bank can take either side of the deck and plant on a post outside the gap',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const run=(height,z=21.5)=>glide({fps,instinct:true,start:[-6*side,height,z,0,21],duration:1.97,
      controls:t=>({stoop:height<4,tuck:height>=4,steer:t<.833?side:-side}),
      layout:(_,c)=>c.bridges.push({x:0,z:0,span:24,rot:false})})
    const under=run(3.27),above=run(5.1)
    for(const result of [under,above]){
      assert.equal(result.s.hitCount+result.s.wingHits,0)
      assert.ok(result.s.p.z< -4)
    }
    assert.equal(under.s.line.counts.span,1)
    assert.ok(under.trace.every(f=>Math.abs(f.z)>1.8||f.y<1.6))
    assert.ok(above.trace.every(f=>Math.abs(f.z)>1.8||f.y>3.7))
    const outside=run(3.27,25.5)
    assert.equal(outside.s.hitCount,0)
    assert.ok(outside.s.moments.some(e=>e.kind==='brace'&&e.surface==='post'))
  }
})

test('An alley gathers both wrists without a body hit, then gives the span back',()=>{
  const result=glide({start:[0,2.56,32,0,23],duration:3.1,instinct:true,
    layout:g=>{g.add(-20,-14,-1,8,4);g.add(1,-14,20,8,4)},controls:{stoop:true}})
  assert.equal(result.s.hitCount+result.s.wingHits,0)
  assert.equal(result.s.line.counts.thread,1)
  assert.ok(Math.min(...result.trace.map(q=>q.area))<.31)
  assert.ok(result.s.wingArea>.48)
  assert.ok(result.s.speed>19)
})

test('Glances, direct contact and prior occupation change the recovery. The planted foot holds its ground',()=>{
  function bump({a=0,job=0,wing=0,boat=false,speed=21}={}){
    const s={elapsed:0,vx:0,vz:speed,vy:0}
    clearEncounters(s)
    const p={id:5,drawA:a,drawX:1,drawZ:1,flowX:1,flowZ:1,authority:.4,risk:.5,courage:.4,approach:.3,size:1,sample:-1,job,lane:{}}
    const o={x:1,z:1,...(boat?{craft:Object.assign(p,{a,x:1,z:1})}:{actor:p})}
    assert.ok(touch(s,o,1,1,1,wing))
    assert.ok(!touch(s,o,1,1,1,1))
    return {s,p}
  }
  const {s,p}=bump()
  assert.equal(p.response.type,fall)
  assert.equal(bump({a:Math.PI}).p.response.type,sit)
  assert.equal(bump({wing:1}).p.response.type,stumble)
  assert.equal(bump({job:5}).p.response.type,brace)
  assert.equal(bump({boat:true,wing:-1}).p.response.type,reel)
  s.elapsed=.89
  advanceResponses(s,1/60)
  p.drawX+=.7
  anchor(p)
  assert.equal(p.drawX,1)
  assert.equal(p.flowX,0)
  clearEncounters(s)
  assert.equal(p.response,null)
  assert.equal(p.stoppage,0)
})

test('A wing followed by the breast upgrades a single encounter, even on the next frame',()=>{
  const s={elapsed:1,vx:0,vy:0,vz:-23}
  clearEncounters(s)
  const craft={id:5,a:0,x:0,z:0,risk:.85,courage:.32,size:1}
  const o={x:0,z:-1.532,craft}
  assert.ok(touch(s,o,.1,1.2,-1.2,1))
  assert.equal(craft.response.type,reel)
  const id=s.lastTouch.id
  s.elapsed+=.015
  advanceResponses(s,.015)
  assert.ok(touch(s,o,-.12,1.3,-1.3,0))
  assert.equal(craft.response.type,overboard)
  assert.equal(s.lastTouch.id,id)
  assert.equal(s.lastTouch.wing,0)
  assert.equal(s.lastTouch.side,1)
  assert.equal(s.moments.length,1)
  assert.equal(s.touches,1)
  assert.equal(s.spills,1)
  s.elapsed+=.5
  advanceResponses(s,.5)
  assert.deepEqual(s.moments.map(e=>e.kind),['overboard','splash'])
})

test('The first dive can meet the stern anywhere in its pull-out, even with a tall upright crew',()=>{
  for(const z of [22,26,29,34,38,48]){
    const crew={a:0,x:0,z:0,id:7,kind:3,speed:0,size:1.065,courage:.52,risk:.49}
    const {s,trace}=glide({start:[0,8.8,z,0,24],duration:2.81,instinct:true,
      controls:{stoop:true},layout:(_,city)=>city.boats.push(crew)})
    assert.ok(s.hitCount+s.touches>=1)
    assert.equal(s.line.counts.vault,undefined)
    assert.equal(s.spills,1)
    assert.ok(trace.find(q=>q.z<=-1.53).y<2.4)
    if(z>=34)assert.equal(s.lastWreck?.craft,crew.id)
  }
})

test('a level tuck clears a ledge, a low miss takes a real step up its face',()=>{
  for(const fps of [30,60,120])for(const speed of [17,23]){
    const line=stoop=>glide({fps,duration:3,start:[0,3.56,31,0,speed],instinct:true,
      controls:(t,{state:s})=>s.p.z<-.36?{stoop:true}:{stoop,tuck:true},layout:g=>{
        g.add(-10,-200,10,100,1.6)
        g.add(-9,6,-.48,26,6.1)
        g.add(.48,6,9,26,6.1)
        g.add(-6,-4,6,0,2.81)
      }})
    const {s,trace,summary}=line(false)
    const {s:low,trace:miss}=line(true)
    assert.ok(low.moments.some(e=>e.kind==='brace'&&e.surface==='wall'&&e.y<2.81))
    assert.equal(low.wallClamps,1)
    assert.equal(low.hitCount,0)
    assert.equal(low.footKicks,1)
    assert.ok(miss.find(f=>f.z<=0).y>2.81)
    assert.ok(low.p.z< -13&&low.speed>17)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.equal(s.line.counts.thread,1)
    assert.ok(trace.find(q=>q.z<=0).y>3.3)
    // With an unpowered tuck, compare the retained airspeed
    // after the pilot releases and resumes the skim beyond the ledge.
    assert.ok(s.speed>=.9*speed&&summary.error<.0001)
  }
})

test('Tuck holds a line over shoulders. A skim meets them and still passes under a crossing',()=>{
  const street=(fps,low,bridge=false)=>glide({
    start:[0,bridge?.31:3.61,28,0,23],instinct:true,controls:{stoop:low||bridge,tuck:!low&&!bridge},fps,duration:2.5,
    layout(g,city){
      if(bridge)city.bridges.push({span:18,x:0,z:0,rot:0})
      else g.add(-10,-100,10,100,1.6)
      city.nearby=[{id:0,x:0,z:0,y:bridge?3.45:1.6,size:1,width:1,drawA:0,drawX:0,drawZ:0,job:0,
        behavior:.31,flowX:0,flowZ:0,courage:.32,risk:.56,approach:.49,disturbance:0}]
    }
  })
  for(const fps of [30,60,120]){
    const {s,trace}=street(fps,false)
    const level=trace.find(q=>q.z<=0).y
    assert.ok(level>3.49&&level<4.06,'height '+level)
    assert.equal(s.touches+s.wingHits+s.hitCount,0)
    assert.equal(street(fps,true).s.touches,1)
    const under=street(fps,false,true)
    assert.equal(under.s.line.counts.span,1)
    assert.ok(under.trace.find(q=>q.z<=0).y<.55)
  }
})
