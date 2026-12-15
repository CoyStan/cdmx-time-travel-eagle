import test from 'node:test'
import assert from 'node:assert/strict'
import {downstroke,wingWaves,liftGrains} from '../src/native/downwash.js'
import {sideStride} from '../src/native/feathers.js'
import {cover} from '../src/native/clearance.js'

function bat({tilt=0,height=1.18,obstacles=[],...patch}={}){
  const rig=new Float64Array(2*sideStride)
  for(const j of [18,21]){
    rig[j]=-.75;rig[j+1]=-tilt
    rig[j+sideStride]=.75;rig[j+sideStride+1]=tilt
  }
  const s={p:{x:0,y:height,z:0},elapsed:1,cycle:.549,yaw:0,pressure:3.46,
    strokePower:.952,beats:3,downwash:[],vx:0,vy:2,vz:-23,checkLeft:0,checkRight:0,tuck:0,...patch}
  const push=()=>downstroke(s,rig,obstacles)
  push()
  return {s,push}
}
test('wash comes off the actual chord, reaches the low side first and stays behind in a turn',()=>{
  const {s,push}=bat({tilt:.37})
  const saved=s.downwash
  assert.equal(saved.length,2)
  const [low,high]=saved
  assert.ok(low.side===-1&&low.power>high.power&&low.at<high.at&&low.at>1)
  assert.ok(low.wet&&high.wet&&low.vx<0&&high.vx>0)
  s.p.x=-21;s.yaw=1.7
  push()
  assert.equal(s.downwash,saved)
  s.cycle+=.083;s.elapsed+=.031
  push()
  assert.notEqual(s.downwash,saved)
  assert.equal(saved.length,2)
  assert.ok(s.downwash.at(-1).x< -20&&s.downwash[0].x> -1)
  s.elapsed+=1.63;s.beats++
  push()
  assert.equal(s.downwash.length,2)
})
test('a raised obstacle shields the water. Street dust only flies off the upper face',()=>{
  for(const patch of [{pressure:0},{cycle:.046},{waterRun:{}},{entryPitch:.31},{tuck:.91},{height:3.16}])
    assert.equal(bat(patch).s.downwash.length,0)
  const c=cover()
  for(const material of ['boat','bridge','paddler','cloth','leaves','reed']){
    const obstacle=c.block(0,-1,0,6,1.6,4,0,material)
    assert.equal(bat({obstacles:[obstacle]}).s.downwash.length,0)
  }
  const quay=c.block(-.75,-4,0,1.3,4.62,7)
  const [dry,wet]=bat({obstacles:[quay]}).s.downwash
  assert.ok(!dry.wet&&wet.wet&&Math.abs(dry.y-.62)<1e-5&&Math.abs(wet.y)<1e-5)
  assert.equal(bat({height:.55,obstacles:[quay]}).s.downwash.length,1)
  const drops=new Float32Array(12*40+24)
  for(const e of [dry,wet]){
    const n=liftGrains(drops,24,40,38,e,5)
    assert.ok(n>(e.wet?11:2))
    for(let i=0;i<n;i++){
      const j=24+12*((i+38)%40)
      assert.equal(drops[j+11],e.wet?0:6)
      assert.ok(drops[j+1]>e.y&&drops[j+3]>=5&&drops[j+5]>0)
    }
    assert.ok(drops.slice(0,24).every(x=>!x))
  }
})
test('the wave solver receives the pressure only on arrival, at all display rates',()=>{
  const {s}=bat({tilt:.21})
  const sums=[]
  for(const fps of [24,30,48,60,120,165]){
    let sum=0
    for(let i=0;i<fps;i++){
      s.elapsed=1+i/fps
      const a=[]
      wingWaves(s,a,1/fps)
      if(s.elapsed<=s.downwash[0].at||s.elapsed>1.43)assert.equal(a.length,0)
      for(const e of a){
        assert.equal(e.kind,'downwash')
        assert.ok(e.amplitude<0&&e.foam>0&&e.width>.08)
        assert.ok(Math.hypot(e.x-e.fromX,e.z-e.fromZ)<4/fps)
        sum-=e.amplitude/fps
      }
    }
    sums.push(sum)
  }
  assert.ok(Math.min(...sums)>.044&&Math.max(...sums)/Math.min(...sums)<1.055)
})
