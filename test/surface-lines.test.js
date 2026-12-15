import {quayWater} from '../src/native/quay-spray.js'
import {glide} from '../scripts/glide.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const {abs,hypot}=Math
const rates=[30,60,120]

function shop(sign,fps,condition,short=false){
  let caught=null,left=null,tap=false,stroke
  // Spawn with room for the full untucked span before pressing E.
  const run=glide({fps,instinct:true,start:[7.14*sign,4.7,11,-.263*sign,21.2],duration:1.57,
    layout(g){
      g.cover.block(10*sign,0,0,2,12,short?20:120)
    },
    controls(t,pilot){
      const a=pilot.state
      if(a.slide)caught??=t
      if(caught&&!a.slide)left??=t
      if(a.footKicks&&!stroke)stroke={normal:-a.vx*sign/hypot(a.vx,a.vz),speed:a.speed}
      const {jump=false,tuck=true,brake=false,steer=0}=condition(t,caught,left,a)
      if(jump&&!tap)pilot.beat()
      tap=jump
      return {soar:tap,steer,tuck,brake}
    }})
  const {s,summary}=run
  assert.equal(s.hitCount+s.wingHits+s.touches,0)
  assert.ok(summary.error<1e-6,'The flight step must account for all work even at an edge')
  assert.ok(caught&&left)
  return {...run,caught,left,stroke}
}

test('a quick push skips forward, a longer slide can cut further across the street',()=>{
  for(const fps of rates)for(const sign of [-1,1]){
    const press=(delay,stick=0)=>shop(sign,fps,(t,at)=>({
      jump:at!=null&&t>=at+delay,steer:at!=null&&t>=at+delay?stick*sign:0
    }))
    const quick=press(.125),loaded=press(.89)
    const shallow=press(.89,1),cut=press(.89,-1)
    for(const {s} of [quick,loaded,shallow,cut]){
      assert.equal(s.footKicks,1)
      assert.equal(s.pushCount,1)
      assert.equal(s.lastPush.side,sign)
    }
    assert.ok(loaded.stroke.normal>quick.stroke.normal+.075)
    assert.ok(loaded.stroke.speed>quick.stroke.speed+3)
    assert.ok(shallow.stroke.normal+.162<loaded.stroke.normal)
    assert.ok(cut.stroke.normal>loaded.stroke.normal+.162)
  }
})

test('a tap at the heel of a ledge can spend its load once, releasing grip or waiting expires it',()=>{
  for(const fps of rates)for(const sign of [-1,1]){
    for(const [delay,letGo,expected] of [[.051,false,1],[.051,true,0],[.21,false,0]]){
      const {s,left}=shop(sign,fps,(t,at,last)=>({
        jump:last!=null&&t>=last+delay,tuck:!letGo||last==null
      }),true)
      assert.equal(s.pushCount,expected)
      assert.equal(s.footKicks,expected)
      if(expected)assert.ok(s.lastPush.at>left)
      for(const e of s.moments)if(e.kind==='scuff')assert.ok(abs(e.z)<10.07)
    }
  }
})

test('letting go or braking after planting releases the feet without spending a jump',()=>{
  for(const fps of rates)for(const sign of [-1,1])for(const grip of [true,false]){
    const {s,caught,left}=shop(sign,fps,(t,at)=>{
      const stay=at==null||t<at+.425
      return {tuck:stay,brake:!stay&&grip}
    })
    assert.ok(left-caught<.51&&!s.slide&&s.p.x*sign<7.6)
    assert.equal(s.pushCount,0)
  }
})

test('a late turn plants the outside foot, straight in carries up the face above the step',()=>{
  for(const fps of rates)for(const hand of [0,-1,1]){
    const {s,summary}=glide({instinct:true,fps,start:[0,5,7,0,23],duration:1.58,
      layout(g){
        g.cover.block(0,0,-1,120,11,2)
        g.cover.block(0,0,.23,120,2,.57)
      },controls:t=>({tuck:true,steer:t>.182&&t<.46?hand:0})})
    assert.ok(summary.error<1e-6)
    if(hand){
      assert.equal(s.hitCount+s.wingHits,0)
      assert.equal(s.slide?.side,-hand)
      assert.ok(s.wallMetres>18&&hand*s.p.x>19)
    }else{
      assert.equal(s.hitCount,0)
      assert.equal(s.wingHits,0)
      assert.ok(s.speed>22&&s.p.y>11&&s.p.z< -17)
      assert.ok(s.moments.some(e=>e.kind==='brace'&&e.surface==='wall'))
      assert.equal(s.footKicks,1)
      assert.equal(s.wallClamps,1)
    }
  }
})

test('a glancing contact coasts without climbing or springing across the alley',()=>{
  for(const fps of rates)for(const side of [1,-1]){
    const {s,trace}=glide({instinct:true,fps,start:[0,5,3.17,-side*.911,24],duration:.61,
      layout(g){g.cover.block(0,0,-1,120,11,2)}})
    assert.equal(s.hitCount,0)
    assert.equal(s.pushCount,0)
    assert.ok(s.slideCount===1&&s.wallMetres>8&&s.vx*side>19)
    assert.ok(s.p.z>.382&&s.p.z<.81&&s.p.x*side>9)
    assert.ok(trace.every(v=>v.y<5.35))
  }
})

test('a grip released on the same step as a launch honours the jump once. Braking still cancels it',()=>{
  for(const sign of [-1,1])for(const fps of rates)for(const cancel of [false,true]){
    const {s,stroke}=shop(sign,fps,(t,at)=>{
      const jump=at!=null&&t>=at+.37
      return {jump,tuck:!jump,brake:jump&&cancel}
    })
    assert.equal(s.footKicks,cancel?0:1)
    assert.equal(s.pushCount,cancel?0:1)
    if(!cancel)assert.ok(stroke.normal>.39&&stroke.speed>26)
  }
})

test('a waterline wall, quay and pier carry the same foot, not a second collision',()=>{
  for(const sign of [-1,1])for(const fps of rates){
    let tap=null
    const {s,summary}=glide({fps,instinct:true,start:[7.14*sign,.288,11,-.263*sign,26.3],duration:1.37,
      layout(g){
        for(const [z,kind] of [[7,'wall'],[-3,'quay'],[-13,'pier']])
          g.cover.block(10*sign,-2,z,2,kind==='wall'?10:3.22,10,0,kind)
      },
      controls(t,pilot){
        if(!tap&&pilot.state.slide?.solid.kind==='pier'&&pilot.state.p.z< -10){
          tap=t
          pilot.beat()
        }
        return {tuck:true,soar:!!tap&&t<tap+.07}
      }})
    assert.ok(tap)
    assert.equal(s.footKicks,1)
    assert.equal(s.hitCount+s.wingHits+s.touches,0)
    assert.ok(s.slideTotal>14&&s.speed>27)
    assert.ok(s.moments.some(e=>e.kind==='scuff'&&e.talons&&e.z< -8))
    assert.ok(summary.error<1e-6)
  }
})

test('a square quay plant runs over the lip. No rail can steal a straight entry',()=>{
  for(const kind of ['wall','quay','pier'])for(const fps of rates){
    const {s,summary}=glide({fps,instinct:true,start:[0,.308,8,0,26.3],duration:1.21,
      layout:g=>g.cover.block(0,-1,-1,45,2.48,2,0,kind),
      controls:{tuck:true}})
    assert.equal(s.slideCount,0)
    assert.equal(s.hitCount,0)
    assert.equal(s.wallClamps,1)
    assert.equal(s.wingHits,0)
    assert.equal(s.footKicks,1)
    assert.ok(s.moments.some(e=>e.kind==='brace'&&e.surface===kind))
    assert.ok(s.p.y>2&&s.p.z< -18&&s.vz< -25)
    assert.ok(summary.error<1e-6)
  }
})

test('a projecting eave gathers the high wrist without steering the bird, then clears',()=>{
  for(const sign of [-1,1])for(const fps of rates){
    function under(kind,height){
      let peak=0
      const {s,trace}=glide({instinct:true,fps,start:[7.14*sign,4.7,11,-.263*sign,21.2],duration:1.44,
        layout(g){
          g.cover.block(10*sign,0,0,2,9,120)
          if(kind)g.cover.block(9.32*sign,height,-5,.91,.31,12,0,kind)
        },
        controls(t,pilot){
          peak=Math.max(peak,pilot.state.eave)
          return {tuck:true}
        }})
      assert.equal(s.hitCount+s.wingHits+s.touches,0)
      assert.equal(s.slide?.side,sign)
      assert.ok(s.eave<.04)
      return {peak,line:trace.map(a=>[a.x,a.y,a.z,a.speed])}
    }
    const open=under(null,0),high=under('roof',7.64)
    assert.equal(open.peak+high.peak,0)
    for(const kind of ['roof','reed']){
      const low=under(kind,5.31)
      assert.ok(low.peak>.69)
      assert.deepEqual(low.line,open.line)
    }
  }
})

test('a held talon draws from canal water but a low dry curb stays dry',()=>{
  for(const wet of [false,true]){
    let at
    const {s}=glide({fps:60,instinct:true,start:[7.12,wet?.28:.454,12,-.266,26.4],duration:1.22,
      layout(g){
        if(!wet)g.add(-25,-40,25,40,.119)
        g.cover.block(10,-2,0,2,4,92,0,'quay')
      },
      controls(t,pilot){
        if(!at&&t>.626&&pilot.state.slide){
          at=t
          pilot.beat()
        }
        return {tuck:true,soar:!!at&&t<at+.07}
      }})
    const marks=s.moments.filter(e=>e.kind==='scuff'&&e.talons)
    assert.equal(s.footKicks,1)
    assert.ok(marks.length>4)
    assert.ok(marks.every(e=>e.wet===wet&&e.force>0&&e.force<=1))
    assert.deepEqual(marks.filter(e=>e.kick),[marks.at(-1)])
    const wave=[]
    const mark=marks.at(-1)
    quayWater({moments:marks,elapsed:mark.at+.01},wave,.012)
    assert.equal(wave.length>0,wet)
    if(wet)assert.ok(wave.every(e=>e.x<mark.x&&e.amplitude>0&&e.foam>0))
  }
})

test('on a ridge a held edge cuts further than a tap and the neutral launch keeps its line',()=>{
  for(const fps of rates)for(const sign of [-1,1]){
    const lean=(frames,pitch=0)=>{
      let kicked=false,stroke
      const {s,summary}=glide({instinct:true,fps,start:[0,4.42,9,0,19],duration:1,
        layout(g){
          const o=g.cover.block(0,2,-6,9,2,32,0,'roof')
          o.ridge={x:0,y:4,z:10,u:0,w:-1,length:32}
        },
        controls(t,pilot){
          const a=pilot.state
          if(a.footKicks&&!stroke)stroke=[a.vx/hypot(a.vx,a.vz),a.vy,a.lastPush.metres]
          const fire=!kicked&&t>=.64
          if(fire){pilot.beat();kicked=true}
          return {tuck:true,steer:t>=.64-frames/fps&&!stroke?sign:0,vertical:fire?pitch:0,soar:fire}
        }})
      assert.equal(s.hitCount+s.wingHits,0)
      assert.equal(s.footKicks,1)
      assert.ok(stroke[2]>9&&s.lastPush.roof)
      assert.ok(summary.error<1e-6)
      return stroke
    }
    const straight=lean(-1),touch=lean(0),load=lean(fps*.235),low=lean(-1,-1)
    assert.ok(abs(straight[0])<.006)
    assert.ok(touch[0]*sign>.32&&touch[0]*sign<.49)
    assert.ok(load[0]*sign>touch[0]*sign+.27)
    assert.ok(low[1]<straight[1]-2.85)
  }
})
