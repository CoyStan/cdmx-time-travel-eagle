import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

const rates=[30,60,90,120]
function run(settings){
  const {s,summary}=glide({instinct:true,...settings})
  assert.ok(summary.error<1e-6)
  assert.equal(s.wingHits+s.touches,0)
  return s
}

function sweep(fps,side,action){
  let sent=false
  const at=action==='kick'?.839:action==='takeover'?1:Infinity
  return run({fps,duration:1.38,start:[side*5,4.71,12,-.33*side,21],
    layout(g){g.cover.block(10*side,0,0,2,12,142)},
    controls(t,pilot){
      if(t>=at&&!sent){pilot.beat();sent=true}
      const steer=action==='neutral'?0:action==='away'||action==='bail'&&t>.725?-side:action==='release'&&t>.79?0:side
      return {steer,tuck:action==='takeover'&&t>.65}
    }})
}

test('one bank without a modifier can ride the full wall, kick, take over with a tuck or bail',()=>{
  for(const fps of rates)for(const side of [-1,1]){
    for(const action of ['hold','kick','takeover','bail','release']){
      const s=sweep(fps,side,action)
      const kick=action==='kick'||action==='takeover'
      assert.equal(s.hitCount,0)
      assert.equal(s.slideCount,1)
      assert.equal(s.footKicks,+kick)
      assert.equal(s.pushCount,+kick)
      assert.equal(!!s.slide,action==='hold')
      if(action==='hold'){
        assert.equal(s.slide.side,side)
        assert.ok(s.slideTotal>24&&s.speed>27)
      }else if(kick)assert.ok(s.speed>29&&side*s.p.x<7)
      else if(action==='bail')assert.ok(side*s.p.x<3)
    }
  }
})

test('a neutral glance coasts on contact, banking away stays clear and neither fires a kick',()=>{
  for(const side of [-1,1]){
    const unsteered=sweep(60,side,'neutral'),away=sweep(60,side,'away')
    assert.equal(unsteered.hitCount+unsteered.wallClamps,0)
    assert.equal(unsteered.slideCount,1)
    assert.ok(!unsteered.slide&&unsteered.slideTotal>9&&unsteered.slideTotal<12)
    assert.ok(Math.abs(unsteered.vx)<.13&&unsteered.vz< -19)
    assert.equal(away.hitCount,0)
    assert.equal(away.slideCount,0)
    assert.equal(away.footKicks+unsteered.footKicks,0)
  }
})

function corner(fps,side,action){
  let sent=false
  return run({fps,duration:1.35,start:[0,5,7,0,23],
    layout(g){
      g.cover.block(0,0,-1,120,11,2)
      g.cover.block(0,0,.23,120,2,.57)
    },
    controls(t,pilot){
      if(action!=='hold'&&t>=.203&&!sent){pilot.beat();sent=true}
      return {tuck:action!=='bare'&&!(action==='release'&&t>.328),
        steer:t>.17&&t<.446?side:0,brake:action==='brake'&&t>.328}
    }})
}

test('a last-second bank takes a buffered stroke on the outside foot and flexes before launch',()=>{
  for(const fps of rates)for(const side of [-1,1]){
    for(const action of ['bare','kick','hold','brake','release']){
      const s=corner(fps,side,action)
      const foot=s.moments.find(e=>e.kind==='plant')
      const push=s.moments.find(e=>e.kind==='push')
      assert.equal(foot?.side,-side)
      assert.equal(s.hitCount,0)
      const jump=action!=='hold'&&action!=='brake'
      assert.equal(s.footKicks,+jump)
      assert.equal(s.pushCount,+jump)
      if(jump){
        assert.ok(push&&push.at>foot.at&&push.side===foot.side)
        if(action!=='release')assert.ok(push.at-foot.at>=.118&&push.at-foot.at<.145)
        assert.ok(s.speed>21)
      }
      if(action==='hold')assert.ok(s.slideTotal>22&&s.speed>27)
    }
  }
})

test('kick across a narrow slot, choose either side on the next wall or run over its lip',()=>{
  for(const fps of [...rates,144])for(const side of [-1,0,1]){
    let sent=false
    const s=run({fps,duration:2.53,start:[0,3.9,2.26,0,22.5],
      layout(g){
        g.cover.block(0,0,-1,90,13,2)
        g.cover.block(0,0,4.36,90,13,2)
        g.cover.block(0,0,1.55,90,.62,4.2)
      },
      controls(t,pilot){
        if(t>=.158&&!sent){sent=true;pilot.beat()}
        return {tuck:true,steer:t>=.318&&t<.683?side:0}
      }})
    assert.equal(s.hitCount,0)
    assert.equal(s.wallClamps,2)
    assert.equal(s.footKicks,side?1:2)
    assert.ok(!s.wallChoice&&s.speed>26)
    if(side)assert.ok(-side*s.p.x>26&&s.wallMetres>20)
    else assert.ok(s.p.y>13&&Math.abs(s.p.x)<.001&&s.vz>25)
  }
})

test('a held bank turns down the return, a second bank beats it to the corner',()=>{
  for(const fps of rates)for(const side of [-1,1])for(const tuck of [true,false]){
    for(const second of [false,true]){
      const s=run({fps,duration:.86,start:[0,5,7,0,25],
        layout(g){
          g.cover.block(0,4.975,-1,120,11,2)
          g.cover.block(side*3.9,0,3,2,11,120)
        },
        controls(t){
          return {steer:t>=.166&&(!second||t<.267||t>=.311)?side:0,tuck}
        }})
      assert.equal(s.hitCount,0)
      assert.equal(s.wallClamps,second?0:1)
      assert.equal(s.pushCount,0)
      assert.ok(s.vz>14&&s.p.z>6)
      assert.ok(!s.knock&&!s.moments.some(e=>e.kind==='strike'))
    }
  }
})
