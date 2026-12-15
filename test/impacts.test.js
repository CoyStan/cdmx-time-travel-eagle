import test from 'node:test'
import assert from 'node:assert/strict'
import {cover,intersect} from '../src/native/clearance.js'
import {skinFace,wingLoad,bodyLoad,braceCorner,reboundCue} from '../src/native/impacts.js'
import {scuff} from '../src/native/debris.js'
import {glide} from '../scripts/glide.mjs'
const {abs,sin,cos,hypot,PI}=Math
const close=(a,b,e=1e-6)=>assert.ok(abs(a-b)<e,a+' != '+b)

test('The point on the visible side of the margin follows a turned beam, a turning rail and a post',()=>{
  for(const a of [0,.32,1.56,2.87,4.68,6.28]){
    const space=cover(),o=space.block(7,1,9,4,1.1,2,a)
    o.dx=.26;o.dz=-.1
    const face=skinFace(o,{x:7+.13+2.04*cos(a),y:1.52,z:9-.05-2.04*sin(a)},.5)
    close(face.nx,cos(a));close(face.ny,0);close(face.nz,-sin(a))
    close(face.x,7.13+2*cos(a));close(face.z,8.95-2*sin(a))
    const post=space.post(-2,-1,4,.162,5)
    const w=skinFace(post,{x:-2+.159*sin(a),y:2,z:4+.159*cos(a)})
    close(w.nx,sin(a));close(w.nz,cos(a));close(w.gap,-.003)
    close(hypot(w.x+2,w.z-4),.162)
  }
})

test('Skimming the eave uses the sloped reed face without applying the same shock as masonry',()=>{
  const space=cover(),objects=[]
  space.hip(0,0,0,6,2,5,0,0)
  space.query(objects,0,1,0,2)
  const o=objects[0],hit={at:1}
  assert.ok(intersect(hit,o,0,1,5,0,0,-6,0))
  const face=skinFace(o,{x:0,y:1,z:5-6*hit.at})
  close(hypot(face.nx,face.ny,face.nz),1)
  close(face.ny,hit.ny);close(face.nz,hit.nz);close(face.gap,0)
  assert.ok(face.ny>0&&face.nz>0)
})

test('Crossing the underside of a thatched corner picks one unit normal at the last entering plane',()=>{
  const space=cover(),objects=[]
  space.hip(0,0,0,6,2,5,0,0)
  space.query(objects,0,1,0,2)
  const o=objects[0]
  for(const side of [-1,1]){
    const hit={at:1}
    assert.ok(intersect(hit,o,side*(o.w+5),o.lo,o.d+29.82,-10*side,0,-60,0,.2))
    close(hit.at,.5)
    close(hit.nx,side);close(hit.ny,0);close(hit.nz,0)
  }
})

function wing(station,kind,angle,side=1,drift=0){
  const space=cover(),o=space.block(0,0,-2,5,6,4,0,kind)
  const speed=22
  o.dz=drift/60
  const s={vx:side*speed*sin(angle),vy:0,vz:drift-speed*cos(angle),bankRate:0,checkLeft:0,checkRight:0,impact:0,brakingWork:0}
  const e=wingLoad(s,o,{x:side*station,y:3,z:.032,station},side,1/60)
  close(s.brakingWork,.5*(speed**2-hypot(s.vx,s.vy,s.vz-drift)**2))
  close(e.speed,speed);close(e.closing,speed*cos(angle))
  assert.ok(s.brakingWork>0&&s.bankRate*side>0)
  assert.ok(side===1?s.checkRight>0&&s.checkLeft===0:s.checkLeft>0&&s.checkRight===0)
  return e
}
test('A vane slips along a wall, a wrist catches, and a reed shade gives on both sides',()=>{
  for(const side of [-1,1])for(const drift of [-4,0,6]){
    const glide=wing(1.19,'wall',PI*.49,side,drift)
    const angle=wing(.62,'wall',PI*.32,side,drift)
    const tip=wing(1.19,'wall',.03,side,drift)
    const wrist=wing(.62,'wall',.03,side,drift)
    const shade=wing(.62,'shade',.03,side,drift)
    assert.ok(glide.loss<.006&&glide.loss<angle.loss&&angle.loss<tip.loss)
    assert.ok(shade.loss<wrist.loss&&wrist.loss>tip.loss&&tip.loss>.043)
    assert.ok(wrist.loss<.15)
  }
})

function approach(q,side=1,fps=60,controls={stoop:true},duration=1.6){
  return glide({instinct:true,duration,fps,start:[0,4,.39+6*q,-side*Math.acos(q),24],
    layout:g=>g.cover.block(0,0,-2,100,16,4),controls})
}
test('the folded wrist and chest meet one wall in one plant',()=>{
  for(const fps of [24,30,60,120,165])for(const side of [-1,1])for(const q of [.45,.9,1]){
    const {s,trace}=approach(q,side,fps)
    assert.equal(s.hitCount,0)
    assert.equal(s.wallClamps,+(q>.85))
    assert.equal(s.slideCount,+(q<1))
    assert.equal(s.wingHits,0)
    assert.ok(trace.every(p=>p.z>.387||p.y>16))
    if(q>.85)assert.ok(s.moments.some(e=>e.kind==='brace'&&e.speed>20))
    if(q<1)assert.ok(s.speed>19&&s.vx*side>18&&s.wallMetres>8)
    else assert.ok(s.p.y>16&&s.vz< -21&&s.footKicks===1)
  }
})

test('a shallow glance preserves the tangent. A square run rises over the edge without reversing',()=>{
  for(const side of [-1,1])for(const q of [.12,.55,.841,.9,1]){
    const {s,trace,summary}=approach(q,side)
    assert.equal(s.hitCount,0)
    assert.equal(s.pushCount,+(q===1))
    assert.ok(summary.error<1e-6)
    assert.ok(trace.every(f=>f.z>.387||f.y>16))
    if(q>.85){
      assert.ok(s.moments.some(e=>e.kind==='brace'&&e.closing>20))
      assert.ok(trace.every(f=>f.speed>12))
      if(q===1){
        assert.equal(s.slideCount,0)
        // A climb pays for vertical travel, without a sideways grind.
        assert.ok(s.slideTotal>12&&s.slideTotal<14&&abs(s.slideTotal-s.wallMetres)<1e-5)
        assert.ok(abs(s.vx)<.1&&s.p.y>16&&s.vz< -22)
      }else assert.ok(s.vx*side>20&&s.slideCount===1&&s.p.z>.38)
    }else{
      assert.ok(trace.every(f=>f.y<4.1))
      assert.equal(s.slideCount,1)
      assert.ok(s.wallMetres>10&&s.wallMetres<13)
      assert.ok(s.vx*side>21&&abs(s.vz)<.18)
    }
  }
})

test('The impulse separates from a rotated face and spends kinetic energy for every impact angle',()=>{
  for(const kind of ['reed','post','wall'])for(const yaw of [0,.542,2,2.911]){
    for(const pitch of [-1.57,-.21,0,.63,1.21])for(const speed of [2,8,21,39]){
      const n={nx:sin(yaw)*cos(pitch),ny:sin(pitch),nz:cos(yaw)*cos(pitch)}
      for(const q of [.001,.031,.19,.27,.49,.718,.91,1])for(const side of [-1,1]){
        const slide=side*speed*Math.sqrt(1-q*q)
        const x=cos(yaw)*slide-speed*q*n.nx,y=-speed*q*n.ny,z=-sin(yaw)*slide-speed*q*n.nz
        const h=bodyLoad({kind},n,x,y,z,side)
        const release=n.nx*h.vx+n.ny*h.vy+n.nz*h.vz
        assert.ok(release>=0)
        assert.ok(hypot(h.vx,h.vy,h.vz)<speed)
        if(q===1&&pitch===0)assert.ok((cos(yaw)*h.vx-sin(yaw)*h.vz)*side>0)
      }
    }
  }
  const n={nx:0,ny:0,nz:1}
  const wall=bodyLoad({kind:'wall'},n,7,0,-23,-1)
  const straw=bodyLoad({kind:'reed'},n,7,0,-23,-1)
  assert.ok(wall.force>straw.force&&wall.vy>0)
  assert.ok(hypot(wall.vx,wall.vy,wall.vz)<hypot(straw.vx,straw.vy,straw.vz))
  close(bodyLoad({kind:'post'},n,7,0,-23,-1,.27).vy,0)
})

test('a fresh press on stone launches, no automatic kick from a held beat or the impact itself',()=>{
  for(const fps of [24,30,60,120,165]){
    const fly=delay=>{
      let pressed=false
      const result=approach(.841,1,fps,(t,pilot)=>{
        const s=pilot.state,h=s.slide||s.lastSlide
        if(h&&delay>=0&&!pressed&&t-h.at>=delay){
          pressed=true
          const before=s.speed
          pilot.beat()
          assert.equal(s.speed,before)
          assert.equal(s.rebound,0)
        }
        return {stoop:true,soar:delay===-2}
      },1.25)
      assert.ok(result.summary.error<1e-6)
      return result.s
    }
    const auto=fly(-1),held=fly(-2)
    assert.equal(auto.pushCount+held.pushCount,0)
    assert.ok(abs(auto.vz)<.14&&abs(held.vz)<.14)
    for(const delay of [.11,.26,.51]){
      const timed=fly(delay)
      assert.equal(timed.pushCount,1)
      assert.equal(timed.reboundCount,0)
      assert.ok(timed.vz>12&&timed.p.z>6)
      assert.ok(timed.speed>auto.speed+1)
    }
  }
})

// A covered market stall with a solid back and an open side below
// the lower rail. Lifting through the joists used to trap the bird.
function stall(g){
  const c=g.cover
  g.add(-40,-40,40,40,1.82)
  c.block(2,1.82,0,1,4.3,20)
  c.block(.55,5.86,0,3.65,.36,20)
  c.block(-1.1,5.23,0,.18,.72,20)
  for(let j=-3;j<=3;j++)c.block(.5,5.62,1.52+3.21*j,3.6,.32,.186)
}
test('a glancing grip carries the pilot under the rafters and leaves room to climb at the far end',()=>{
  for(const fps of [24,30,60,120])for(const climb of [false,true])for(const steer of [0,1]){
    const run=glide({fps,start:[0,4.73,0,-.92,16.87],duration:1.23,instinct:true,
      layout:stall,controls:t=>({stoop:!climb,vertical:+climb,steer:t<.52?steer:0})})
    const {s,summary,trace}=run
    assert.equal(s.hitCount+s.wallClamps+s.pushCount,0)
    assert.ok(s.wallMetres>2&&s.moments.some(e=>e.kind==='scuff'))
    assert.equal(s.wingHits,0)
    assert.ok(trace.every(f=>f.z< -10.39||f.x< -1.55||f.y<5.4))
    assert.ok(s.p.z< -14.7&&s.speed>14)
    assert.ok(climb?s.p.y>5.27:s.p.y<4.56)
    assert.ok(summary.error<1e-6)
  }
})

test('An intervening splash, low roof contact or person takes priority over recovery',()=>{
  const s={elapsed:1.17,lastHit:{at:1,reserve:22,id:7}}
  assert.equal(reboundCue(s),true)
  for(const change of [{lastTouch:{at:1.1}},{resting:true},{entryPitch:-1},{waterRun:{}},{lastHit:{at:1,id:1,reserve:0}}]){
    assert.equal(reboundCue({...s,...change}),false)
  }
})

test('Only the blocked side of a hard departure redirects, without adding any speed',()=>{
  for(const side of [-1,1]){
    const space=cover()
    const face=space.block(0,0,-2,10,5,4)
    const wall=space.block(2*side,0,1,2,5,6)
    const cloth=space.block(2*side,0,1,2,5,6,0,'cloth')
    const hit={nx:0,ny:0,nz:1},p={x:0,y:2,z:.39}
    const pass=bodyLoad(face,hit,0,0,-19,side)
    const initial={...pass}
    assert.ok(side*pass.vx>0)
    braceCorner(pass,hit,face,p,[face,cloth],side)
    assert.deepEqual(pass,initial)
    braceCorner(pass,hit,face,p,[face,wall],side)
    assert.ok(pass.vz>0&&side*pass.vx<3)
    assert.ok(hypot(pass.vx,pass.vz)<=hypot(initial.vx,initial.vz))
    const dt=3.38/hypot(pass.vx,pass.vz)
    assert.equal(intersect({at:1},wall,p.x,p.y,p.z,pass.vx*dt,pass.vy*dt,pass.vz*dt,.389,.219),false)
  }
})

test('Reed, lime and timber shed different debris from the face with the same trajectories after a seek',()=>{
  const count=24,start=17
  const base={id:61,kind:'strike',fixed:true,x:0,y:4,z:1,vx:3,vy:1,vz:-21,force:.93,nx:0,ny:0,nz:1,closing:21}
  const plume=e=>{
    const b=new Float32Array(start+count*12).fill(-90)
    const n=scuff(b,start,count,count-1,e,10.3)
    const rows=[]
    assert.ok(n<count)
    assert.ok(b.subarray(0,start).every(x=>x===-90))
    for(let i=0;i<n;i++){
      const j=start+((i+count-1)%count)*12
      const q=b.slice(j,j+12)
      assert.ok(q.every(Number.isFinite)&&q[2]>1&&q[6]>0&&q[7]>0)
      rows.push(q)
    }
    return rows
  }
  for(const [surface,chip] of [['reed',8],['wall',9],['post',5]]){
    const hit={...base,surface}
    const a=plume(hit),b=plume(hit)
    assert.deepEqual(a,b)
    assert.deepEqual(new Set(a.map(q=>q[11])),new Set([6,chip]))
    assert.ok(plume({...hit,kind:'wing',force:.12}).length<a.length)
    assert.equal(plume({...hit,y:-1}).length,0)
  }
  assert.equal(plume({...base,surface:'crowd'}).length,0)
  const face=skinFace(cover().block(0,0,0,2,2,2),{x:1.29,y:2.07,z:1.23})
  close(face.x,1);close(face.y,2);close(face.z,1)
})
