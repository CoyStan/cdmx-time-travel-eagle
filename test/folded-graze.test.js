import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {wallCue} from '../src/native/wall-flight.js'
const {cos,sin,abs}=Math

// Fly a shallow diagonal into (or just short of) one long shop wall.
// Compare positions and lateral velocity before the first real touch.
function shop({side=1,fps=60,angle=0,mode='run',tilt=.107,tuck=true,d=2.09,wall=true,end=1.63}={}){
  const c=cos(angle),s=sin(angle),u=side*(9-d)
  let touched=false,pressed=false,last=false
  const path=[]
  const g=glide({fps,duration:end,instinct:true,
    start:[u*c+23*s,4.26,-u*s+23*c,angle-side*tilt,24.65],
    layout(g){
      g.cover.block(0,0,0,250,1.7,250)
      if(wall)g.cover.block(side*c*10,0,-side*s*10,2,9,170,angle)
    },
    controls(t,pilot){
      const q=pilot.state
      const x=side*(c*q.p.x-s*q.p.z),vx=side*(c*q.vx-s*q.vz)
      path.push({x,vx,t,heading:Math.atan2(q.vx,-q.vz),loaded:!!q.wall?.graze,can:wallCue(q),speed:q.speed,y:q.p.y})
      if(q.wall?.graze)touched=true
      if(touched&&q.wallMetres>4)pressed=true
      const beat=mode==='kick'&&pressed
      if(beat&&!last)pilot.beat()
      last=beat
      return {tuck,steer:pressed&&mode==='out'?-side:0,soar:beat}
    }})
  return {...g,path}
}

test('A held tuck runs the actual wall on a shallow collision, preserving tangent and vertical control',()=>{
  for(const side of [-1,1])for(const fps of [30,60,90,120]){
    const args={angle:side*.627,side,fps}
    const a=shop(args),b=shop({...args,wall:false})
    const first=a.path.findIndex(v=>v.loaded)
    assert.ok(first>fps*.47)
    for(let i=0;i<first;i++){
      const v=a.path[i],q=b.path[i]
      // The inner primary can curl early, changing its lift and drag by
      // a fraction of a millimetre. Heading must be exact to roundoff.
      assert.ok(abs(v.heading-q.heading)<1e-10)
      assert.ok(abs(v.x-q.x)<.00001&&abs(v.y-q.y)<.0004)
      assert.ok(!v.can)
    }
    const {s}=a,ride=a.path.filter(v=>v.loaded)
    assert.equal(s.hitCount+s.touches+s.wingHits+s.pushCount,0)
    assert.equal(s.line.counts.wall,1)
    assert.ok(s.wallMetres>17&&ride.length>fps*.76)
    // The toes now take the load over several substeps. Neither
    // velocity nor heading changes before the catch above.
    assert.ok(ride.every(v=>v.x>8.14&&v.x<8.612&&abs(v.vx)<.03&&v.can))
    assert.ok(ride.filter(v=>v.t>=ride[0].t+.049).every(v=>abs(v.x-8.564)<.006))
    assert.ok(ride.at(-1).speed>ride[0].speed+3)
    const marks=s.moments.filter(v=>v.kind==='scuff')
    assert.ok(marks.length>=6&&marks.every(v=>v.side===side&&abs((v.x*cos(args.angle)-v.z*sin(args.angle))*side-9)<.01))
    assert.ok(a.summary.error<1e-6)
  }
})

test('Peeling off a folded wrist and pressing to kick spend different impulses',()=>{
  for(const side of [-1,1])for(const fps of [30,60,120]){
    const leave=shop({side,fps,mode:'out'}),push=shop({side,fps,mode:'kick'})
    for(const a of [leave,push]){
      assert.equal(a.s.hitCount+a.s.wingHits,0)
      assert.ok(!a.s.wall)
      assert.ok(a.s.wallMetres>=4&&a.s.wallMetres<6)
      assert.ok(a.path.at(-1).x<7.85)
      assert.ok(a.summary.error<1e-6)
    }
    assert.equal(leave.s.pushCount,0)
    assert.equal(push.s.pushCount,1)
    assert.ok(push.s.lastPush.after>push.s.lastPush.before+4.1)
  }
})

test('a folded near miss can reach, a parallel line stays free, a brush cannot spend a kick',()=>{
  for(const side of [-1,1]){
    for(const args of [{tilt:0,d:.493},{tilt:.039,d:2.36},{tuck:false}]){
      const {s,path}=shop({side,...args})
      assert.equal(s.pushCount,0)
      if(args.tilt===0){
        assert.equal(s.wallMetres,0)
        assert.ok(!path.some(v=>v.can))
      }else if(args.tuck===false){
        assert.ok(s.wallMetres>8&&!s.slide&&s.lastSlide.free)
      }else{
        assert.ok(s.wallMetres>0&&s.wallMetres<1&&s.slide?.side===side)
      }
    }
    // Oblique contacts keep their pace. A square one runs up.
    for(const tilt of [.43,.98]){
      const {s}=shop({side,tilt,end:.573})
      assert.ok(s.wallMetres>5&&s.slide?.side===side)
      assert.equal(s.hitCount+s.pushCount,0)
    }
    const {s}=shop({side,tilt:1.47,end:.573})
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(s.moments.some(e=>e.kind==='brace'&&e.closing>19))
    assert.ok(s.wallMetres>4&&s.p.y>9&&s.speed>21&&!s.knock)
    assert.equal(s.pushCount,1)
  }
})
