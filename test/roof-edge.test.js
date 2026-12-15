import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

// Fly the same block on either hand and at an oblique bearing.
function climb(side,fps,action,hi=9,angle=.612){
  const c=Math.cos(angle),d=Math.sin(angle)
  let at,exit,old,jar=0,tap,take,crest,top=0
  const {s,summary}=glide({instinct:true,fps,duration:1.79,
    start:[6.26*c*side+19*d,3.86,19*c-6.26*d*side,angle-.394*side,26.2],
    layout(g){
      const x=10*c*side,z=-10*d*side
      g.cover.block(x,0,z,2,hi,146,angle)
      if(action==='awning')g.cover.block(x,hi-.77,z,4,.74,146,angle,'roof')
    },
    controls(t,pilot){
      const q=pilot.state,r=q.slide
      if(r){
        top=Math.max(top,q.p.y)
        if(r.roof)crest??=t
        if(old!=null)jar=Math.max(jar,Math.abs(q.vy-old)*fps)
        at??=t
      }else if(at)exit??=t
      old=q.vy
      const pull=t>=.53&&t<1.159
      const turn=['rim','jump','outside','awning'].includes(action)
      const release=action==='bail'&&t>=.53
      const peel=action==='cut'&&t>.7
      const out=action==='outside'&&crest&&t>=crest+.067
      if(!tap&&(action==='jump'||action==='outside'||action==='up')&&t>=1.16){
        tap=t
        pilot.beat()
      }
      if(!take&&q.lastPush)take={up:q.vy,out:-(q.vx*c-q.vz*d)*side,speed:q.speed,roof:q.lastPush.roof}
      const stop=action==='stop'&&t>.7
      return {steer:peel||out?-side:turn&&pull?side:0,tuck:!release&&!stop,brake:stop,
        vertical:action!=='flat'&&(pull||action==='up'&&t>=.53)?1:0,soar:!!tap&&t<tap+.061}
    }})
  assert.ok(at&&summary.error<1e-6)
  assert.ok(Number.isFinite(s.speed))
  assert.equal(s.hitCount,0)
  assert.equal(s.touches+s.wingHits,0)
  return {s,at,exit,crest,take,top,jar}
}
const rates=[30,60,120]
test('E plus pitch carves upward. An inward bank rolls over a clear edge into a horizontal run',()=>{
  for(const fps of rates)for(const hand of [-1,1]){
    const free=climb(hand,fps,'rise'),ridge=climb(hand,fps,'rim')
    assert.ok(free.top>8.5&&free.s.p.y>13&&free.exit&&!free.s.slide)
    assert.equal(free.s.roofTotal,0)
    const {s,crest,jar}=ridge
    assert.ok(crest&&s.roofTotal>20&&s.wallMetres>14&&s.slide.rim.hand===hand)
    assert.ok(Math.abs(s.p.y-9.354)<.02&&s.speed>28&&jar<253)
    assert.equal(s.pushCount,0)
  }
})
test('a rising kick carries height, a neutral kick on the tiles drives forward, a bank cuts across',()=>{
  for(const fps of rates)for(const sign of [-1,1]){
    const up=climb(sign,fps,'up',22),jump=climb(sign,fps,'jump'),cut=climb(sign,fps,'outside')
    for(const {s,take} of [up,jump,cut]){
      assert.equal(s.pushCount,1)
      assert.equal(s.footKicks,1)
      assert.ok(take.speed>29&&take.speed<42)
    }
    assert.ok(up.take.up>14&&!up.take.roof&&up.take.out>6)
    assert.ok(jump.take.roof&&jump.take.up<5&&Math.abs(jump.take.out)<1)
    assert.ok(cut.take.roof&&cut.take.out>15)
  }
})
test('the edge requires a bank and releases on a bail. Under an awning the foot stays on the wall',()=>{
  for(const fps of rates)for(const hand of [-1,1]){
    for(const action of ['flat','bail','cut','stop','awning']){
      const {s,exit,top}=climb(hand,fps,action)
      assert.equal(s.roofTotal+s.pushCount,0)
      if(action==='flat')assert.ok(!exit&&top<4.1)
      else if(action==='awning')assert.ok(!exit&&top>6.1&&top<7.95&&s.speed>25&&s.slide?.side===hand)
      else assert.ok(exit&&exit<1&&top<8.3)
    }
  }
})

// Space on the exact force tick between the wall and its coping.
function kickOnLip(side,delay,inside=true){
  let opened,tap,contact,outside,sy
  const {s,summary}=glide({fps:120,instinct:true,start:[6.26*side,3.86,19,-.394*side,26.2],duration:1.27,
    layout(g){g.cover.block(10*side,0,0,2,9,146)},
    controls(t,pilot){
      const q=pilot.state,r=q.slide
      if(r?.side&&q.p.y>=8.914)opened??=t
      if(opened&&!tap&&t-opened>=delay-.0001){
        tap=t
        contact=r?.side
        pilot.beat()
      }
      if(q.lastPush&&!outside){
        outside=-q.vx*side
        sy=q.vy
      }
      return {tuck:true,vertical:t>.53?1:0,steer:t>.53&&inside?side:0,soar:!!tap&&t-tap<.051}
    }})
  return {opened,tap,contact,outside,sy,push:s.footKicks,h:s.hitCount,w:s.wingHits,roof:s.lastPush?.roof,err:summary.error}
}

test('the claw can spend one press while changing planes, even on the last vertical sample',()=>{
  for(const hand of [-1,1]){
    const wall=kickOnLip(hand,0,false)
    assert.ok(wall.contact===hand&&wall.push===1&&!wall.roof&&wall.outside>5)
    assert.ok(wall.err<1e-6&&!wall.h&&!wall.w)
    for(const step of [0,1,2,3,5,8,10]){
      const a=kickOnLip(hand,step/120)
      assert.equal(a.contact,step?0:hand)
      assert.ok(a.err<1e-6&&!a.h&&!a.w)
      assert.ok(a.roof&&a.push===1&&a.sy>7&&a.outside< -10)
    }
  }
})

// The raised slab is a solid storey over a walkable hall elsewhere
// on the map. Its flush joint with this wall is not a terrace.
function turnover(side,fps,action,length=.245){
  const angle=.612,c=Math.cos(angle),d=Math.sin(angle)
  let crest,under,low=Infinity,top=0,tap,take,off
  const {s,summary}=glide({instinct:true,fps,duration:2.04,
    start:[6.26*c*side+19*d,3.86,19*c-6.26*d*side,angle-.394*side,26.2],
    layout(g){
      const x=10*c*side,z=-10*d*side
      g.cover.block(x,0,z,2,7,146,angle)
      g.cover.block(x,7,z,2,2,146,angle,'beam')
    },
    controls(t,pilot){
      const q=pilot.state,r=q.slide
      if(r){
        top=Math.max(top,q.p.y)
        if(r.roof){
          crest??=t
          assert.ok(r.rim&&r.rim.hand===side&&Math.abs(r.plane-9)<.001)
        }
        if(r.side&&crest){
          under??=t
          low=Math.min(low,q.p.y)
        }
      }else if(crest)off??=t
      const pull=t>=.53&&t<1.159
      const again=action==='return'&&t>=1.54
      const bail=action==='release'&&t>=1.36
      if(!tap&&(action==='kick'||action==='dive'||action==='edge')&&
         t>=(action==='edge'?1.23+length-.01667:1.62)){
        pilot.beat()
        tap=t
      }
      if(q.lastPush&&!take)take={up:q.vy,out:-(q.vx*c-q.vz*d)*side,speed:q.speed}
      const stop=action==='stop'&&t>=1.44
      return {steer:pull||again?side:0,tuck:!bail&&!stop,brake:stop,
        vertical:pull||again?1:t>=1.23&&t<1.23+length?-1:0,soar:!!tap&&t<tap+.061}
    }})
  assert.ok(summary.error<1e-6&&crest&&top>9.32&&top<9.4)
  assert.equal(s.hitCount+s.wingHits+s.touches,0)
  return {s,under,low,take,off}
}
test('pitch over the edge, cancel, or return across a flush joint on either hand',()=>{
  for(const fps of rates)for(const side of [-1,1]){
    const level=turnover(side,fps,'run'),cancel=turnover(side,fps,'cancel',.053)
    const climb=turnover(side,fps,'return',.31)
    assert.ok(level.under&&level.low<7&&level.s.slide.side===side&&level.s.speed>30)
    assert.ok(!cancel.under&&cancel.s.roofTotal>25&&cancel.s.slide.rim)
    assert.ok(climb.under&&climb.low<6&&climb.s.slide.rim&&!climb.off)
    assert.equal(level.s.pushCount+cancel.s.pushCount+climb.s.pushCount,0)
  }
})
test('the kick can cut level, keep the dive, or leave the wall immediately on release',()=>{
  for(const side of [-1,1])for(const fps of rates){
    const cut=turnover(side,fps,'kick',.3),dive=turnover(side,fps,'dive',.45)
    assert.ok(cut.take.up>0&&dive.take.up< -15)
    for(const q of [cut,dive]){
      assert.ok(q.take.out>14&&q.take.speed>33)
      assert.equal(q.s.footKicks,1)
    }
    const release=turnover(side,fps,'release',.26),brake=turnover(side,fps,'stop',.26)
    // Inputs are sampled before each update. The very next sample
    // must already see free flight, including a 30 Hz display.
    assert.equal(Math.round(release.off*fps),Math.ceil(1.36*fps)+1)
    assert.equal(Math.round(brake.off*fps),Math.ceil(1.44*fps)+1)
    assert.equal(release.s.pushCount+brake.s.pushCount,0)
  }
})
test('a diving beat on the apex clears the coping in either part of the roll',()=>{
  for(const length of [.05,.075,.092,.1,.108,.124,.143]){
    const q=turnover(1,120,'edge',length)
    assert.ok(q.take.out>7&&q.take.up<0)
    assert.equal(q.s.footKicks,1)
  }
})
