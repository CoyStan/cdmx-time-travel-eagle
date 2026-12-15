import assert from 'node:assert/strict'
import test from 'node:test'
import {glide} from '../scripts/glide.mjs'
import {focusClock} from '../src/native/focus.js'
import {Camera} from '../src/native/math.js'
import {catchStone,slideStep} from '../src/native/slide.js'
import {flight,heights} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'

const rates=[30,60,120]
const {abs,hypot}=Math

// Run the game clock in display time. Holding controls when the
// collision begins is different from choosing them during slow time.
function approach(fps,choice,when=.346){
  const g=heights(),clock=focusClock(),dt=1/fps
  g.cover.block(0,0,-2,120,10,4)
  const city={boats:[],standards:[],bridges:[],markets:[]}
  const pilot=flight(city,g,new Camera(),raptor(),{instinct:true,wind:stillAir})
  pilot.reset(0,5,8,0,24)
  const s=pilot.state
  let lead,slow=0,pressed=false,up=false,down=false,run=0
  for(let i=0;i<fps*2.5;i++){
    const t=i*dt
    if(s.rushFace)lead??=t
    const age=t-lead
    const press=age>=when&&age<when+.135
    if(press&&!pressed&&choice==='kick')pilot.beat()
    const vertical=press?(choice==='rise'?1:choice==='drop'?-1:0):0
    const steer=press&&typeof choice==='number'?choice:0
    const c={vertical,steer,tuck:true,soar:false,stoop:false,brake:false}
    if(press)pressed=true
    const step=clock.step(dt,c,s)
    const {x,y,z}=s.p
    if(step<dt*.39)slow+=dt
    pilot.update(step,t,c,true,0)
    if(s.wallChoice?.up)up=true
    if(s.wallChoice?.down)down=true
    // Even across the exact contact frame, no stop or perch.
    const travel=hypot(s.p.x-x,s.p.y-y,s.p.z-z)
    if(s.wallChoice)run+=travel
    assert.ok(travel>2.3*dt&&s.speed>12&&!s.resting)
    assert.ok(s.p.z>=.38||s.p.y>10)
    if(!pressed)assert.ok(abs(s.p.x)<.001)
  }
  assert.equal(s.hitCount+s.wingHits+s.touches,0)
  assert.equal(s.wallClamps,1)
  assert.ok(lead>=.14&&lead<=.2&&slow>.55&&slow<.97)
  assert.ok(abs(s.elapsed+clock.delay-2.5)<1e-6)
  assert.ok(clock.speed>.995)
  assert.ok(!s.wallChoice)
  return {s,slow,up,down,run}
}

test('a square approach makes a moving choice before impact and carries an unanswered stroke over the lip',()=>{
  for(const fps of rates){
    const {s,slow,up,run}=approach(fps)
    assert.ok(slow>.785&&slow<.915&&up&&run>5)
    assert.equal(s.reversals,0)
    assert.ok(s.pushCount===1&&s.p.y>10&&s.p.z< -31&&abs(s.p.x)<.001)
  }
})

test('either hand, a roof burst, a drop and a push away all work before or just after contact',()=>{
  for(const fps of rates)for(const when of [.346,.669]){
    for(const side of [-1,1]){
      const {s}=approach(fps,side,when)
      assert.ok(s.p.x*side>32&&s.vx*side>22&&s.slide?.side===-side)
      assert.equal(s.pushCount,0)
    }
    const rise=approach(fps,'rise',when)
    const drop=approach(fps,'drop',when)
    const out=approach(fps,'kick',when)
    assert.ok(rise.up&&rise.s.p.z< -21&&rise.s.speed>20)
    assert.equal(rise.s.footKicks,1)
    assert.ok(rise.s.moments.some(e=>e.kind==='push'&&e.climb))
    assert.ok(drop.down&&drop.s.p.y<.67&&abs(drop.s.vx)>22)
    assert.equal(drop.s.pushCount,0)
    assert.ok(out.s.p.z>28&&out.s.vz>19)
    assert.equal(out.s.footKicks,1)
    assert.ok(out.s.moments.some(e=>e.kind==='push'&&e.feet&&!e.climb))
  }
})

test('E and Q turn once per squeeze, whereas Q before contact stays a brake',()=>{
  for(const fps of rates)for(const side of [-1,1])for(const mode of ['early','hold','twice']){
    const {s,summary}=glide({instinct:true,fps,start:[6.2*side,5,8,-.41*side,23],duration:1.63,
      layout(g){g.cover.block(10*side,0,0,2,17,166)},
      controls:t=>({tuck:true,brake:mode==='early'?t>.04&&t<.53:
        t>.63&&(mode==='hold'||t<.79||t>1.08&&t<1.25)})})
    assert.ok(summary.error<1e-6)
    assert.equal(s.reversals,mode==='hold'?1:mode==='twice'?2:0)
    assert.equal(s.footKicks+s.hitCount,0)
    if(mode!=='early'){
      assert.ok(s.slide&&s.speed>22&&abs(s.p.x*side-8.564)<.02)
      assert.ok(mode==='hold'?s.vz>21:s.vz< -21)
    }
  }
})

test('a bank into a round post stores speed, leaves on a tangent and never pulls a neutral pilot',()=>{
  for(const fps of rates)for(const side of [-1,1])for(const action of ['none','release','spring']){
    let at,pressed=false,angle=0,depart=0,nearest=Infinity
    const {s,summary}=glide({instinct:true,fps,start:[0,3.91,10,0,23],duration:.956,
      layout:g=>g.cover.post(.78*side,0,0,.161,11),
      controls(t,pilot){
        const s=pilot.state,r=s.slide
        if(r?.anchor){
          at??=t
          const h=hypot(s.p.x-side*.78,s.p.z)-.161
          nearest=Math.min(nearest,h)
          assert.ok(h>=.389&&h<=.93)
          if(action==='spring'&&t-at>.096&&!pressed){pressed=true;pilot.beat()}
        }else if(at&&!depart){
          angle=Math.atan2(side*s.vx,-s.vz)
          depart=s.speed
        }
        return {tuck:true,steer:action!=='none'&&t>.35&&t<.58?side:0}
      }})
    assert.equal(s.hitCount+s.wallClamps,0)
    assert.equal(s.footKicks,+(action==='spring'))
    assert.ok(summary.error<1e-6)
    if(action==='none')assert.ok(!at&&abs(s.p.x)<.001&&s.p.z< -8)
    else{
      assert.ok(at&&nearest<.47&&depart>18&&s.slideTotal>.24&&s.slideTotal<1.7)
      if(action==='release')assert.ok(angle>.54&&s.moments.some(e=>e.label==='Post turn'))
    }
  }
})

test('the first step on a post can share a tight curb without a second impact',()=>{
  for(const fps of rates)for(const hand of [-1,1]){
    const g=heights(),dt=1/fps
    const post=g.cover.block(.167*hand,1.94,-.2,.4,.24,.4,0,'post')
    const curb=g.cover.block(1.39*hand,1.6,0,2,.34,6)
    const city={boats:[],standards:[],bridges:[],markets:[]}
    const pilot=flight(city,g,new Camera(),raptor(),{instinct:true,wind:stillAir})
    pilot.reset(0,2.115,.39,0,18.3)
    const s=pilot.state
    s.manual=true;s.vz=-s.speed;s.elapsed=2.39
    const input={steer:hand,vertical:0,tuck:false}
    // Both normals are real faces, in the same order as the
    // narrow Quayside corner. No look-ahead or predicted contact.
    assert.ok(catchStone(s,{nx:0,nz:1,ny:0},post,input))
    assert.ok(s.vx*hand>11&&s.wallChoice.level)
    assert.ok(catchStone(s,{nx:-hand,nz:0,ny:0},curb,input))
    assert.equal(s.wallClamps,1)
    assert.equal(s.vx,0)
    assert.ok(s.vy>11&&!s.knock)
    const before=s.p.y
    const neutral={steer:0,vertical:0,tuck:false,brake:false}
    const clock=focusClock()
    for(let i=0;i<fps*.6;i++){
      const step=clock.step(dt,neutral,s)
      pilot.update(step,s.elapsed+step,neutral,true,0)
      assert.ok(!s.knock&&!s.resting&&s.speed>9)
    }
    assert.ok(s.p.y>before+.61&&s.vz< -15&&s.footKicks===1)
    assert.equal(s.hitCount,0)
  }
})

// A real window frame has narrow returns at the edges. A sufficiently
// wide opening leaves the original bearing alone. A few centimetres
// inside the rounded edge load the foot, even with the exit in sight.
function throughJamb(fps,hand,far,skin=.255,controls={tuck:true}){
  return glide({instinct:true,start:[0,3.44,16,0,21.6],duration:1.9,fps,controls,layout(g,city){
    const id='weaver'
    const clear={u:0,width:2.53,sill:.42,head:2.86}
    const narrow={...clear,u:hand*(skin-clear.width/2)}
    city.flyThroughs=[{id,x:0,y:1.72,z:0,depth:10,width:4.6,height:3.82,wall:.39,face:0,
      front:far?clear:narrow,back:far?narrow:clear}]
    for(const end of [-1,1]){
      const door=end===(far?-1:1)?narrow:clear
      const edge=end*4.805
      for(const side of [-1,1]){
        const x=door.u+side*(door.width/2+.2375)
        g.cover.block(x,2.14,edge,.475,2.44,.39,0,'wall').flyThrough=id
      }
      g.cover.block(0,1.72,edge,4.6,.42,.39,0,'wall').flyThrough=id
      g.cover.block(0,4.58,edge,4.6,.96,.39,0,'wall').flyThrough=id
    }
  }})
}
test('a tucked breast can skim a narrow entrance or exit jamb on either hand',()=>{
  for(const fps of [30,60,90,120])for(const hand of [-1,1])for(const far of [false,true]){
    const {s,trace}=throughJamb(fps,hand,far)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(s.slideCount>0&&s.windowCount===1&&!s.knock)
    assert.ok(s.speed>15&&s.vz< -15&&Math.abs(s.vx)<1.3)
    assert.ok(s.p.x*hand<-.06&&s.p.x*hand>-.55)
    assert.ok(trace.filter(p=>p.z>(far?-4:6)).every(p=>Math.abs(p.x)<.002))
    const pass=throughJamb(fps,hand,far,.53)
    assert.equal(pass.s.hitCount+pass.s.slideCount,0)
    assert.ok(pass.trace.every(p=>Math.abs(p.x)<.002))
  }
})

test('a held key can cancel the narrow-jamb step on first contact',()=>{
  for(const hand of [-1,1])for(const change of [{tuck:false},{steer:hand},{brake:true},{vertical:-1}]){
    const g=heights()
    const frame=g.cover.block(hand*.47,2.14,0,.475,2.44,.39,0,'wall')
    frame.flyThrough='real'
    const city={boats:[],standards:[],bridges:[],markets:[]}
    const pilot=flight(city,g,new Camera(),raptor(),{instinct:true,wind:stillAir})
    pilot.reset(0,3.3,.5062,0,21.6)
    const s=pilot.state
    s.manual=true;s.vz=-s.speed;s.elapsed=2
    const hit={nx:-hand*.6,ny:0,nz:.8}
    const keys={steer:0,vertical:0,tuck:true}
    s.windowPass={r:{id:'other'}}
    assert.equal(catchStone(s,hit,frame,keys),false)
    s.windowPass={r:{id:'real'}}
    assert.ok(catchStone(s,hit,frame,keys))
    const foot=s.slide
    assert.ok(foot.rake)
    s.elapsed+=1/120
    slideStep(s,1/120,{...keys,...change},[frame])
    assert.equal(foot.rake,null)
    assert.equal(s.pushCount,0)
  }
})
