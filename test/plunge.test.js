import {test} from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

const deck=[0,8.8,45,0,24],skim=[0,.247,26,0,23]
function attempt({fps=60,start=skim,release=.77,tap=Infinity,turn=0,duration=3.4,layout,repeat=false,extra}={}){
  let pressed=false
  return glide({fps,start,duration,instinct:true,layout,controls(t,p){
    if(t>=tap-1e-7&&(!pressed||repeat&&p.state.waterRun)){pressed=true;p.beat()}
    return {plunge:t<release-1e-7,steer:turn,soar:t>=tap&&t<tap+.062,...extra?.(t,p)}
  }})
}
function vessel(z){
  return (_,c)=>c.boats.push({id:12,x:0,z,kind:3,a:0,size:1.04,speed:0,risk:.2,courage:.45})
}

test('Only a deliberate plunge crosses the skim stop. A single hold cannot loop',()=>{
  const dry=glide({start:deck,instinct:true,controls:{stoop:true},duration:4})
  assert.ok(dry.trace.every(e=>e.y>=.23599))
  assert.equal(dry.s.deepest,0)
  assert.equal(dry.s.wet,0)
  const {s,trace}=attempt({start:deck,release:9,duration:7})
  assert.equal(s.moments.filter(e=>e.kind==='plunge').length,1)
  assert.equal(s.moments.filter(e=>e.kind==='breach').length,1)
  assert.ok(s.deepest>2.3&&s.deepest<3)
  assert.ok(s.underLength>37)
  assert.ok(trace.every(v=>v.y>0||v.skim===0))
  assert.ok(s.wet>0&&s.wet<1&&s.diveLock)
  assert.equal(s.depth,0)
  assert.equal(s.waterRun,null)
})

test('Finite work in water, at entry and after the power stroke across refresh rates',()=>{
  for(const fps of [24,30,50,60,90,120,165,240]){
    const {s,trace,summary}=attempt({fps,tap:.77})
    assert.ok(summary.error<.00001,'specific energy '+summary.error)
    assert.ok(s.lastBreach.precise&&s.lastBreach.clean)
    assert.ok(s.lastBreach.speed>s.lastPlunge.speed*.96)
    assert.ok(s.lastBreach.at<1.22&&s.lastBreach.at>.98)
    assert.ok(s.lastBreach.metres>18&&s.lastBreach.metres<25)
    assert.ok(trace.filter(e=>e.y<-.8).every(e=>e.arm>.94&&e.y> -2.1))
    assert.equal(s.line.counts.rise,1)
  }
})

test('A well-timed stroke beats an unassisted exit. Repeated input cannot stack work',()=>{
  const a=attempt(),b=attempt({tap:.77}),c=attempt({tap:.77,repeat:true})
  assert.ok(b.s.lastBreach.speed>a.s.lastBreach.speed+1.29)
  assert.ok(b.summary.peak>a.summary.peak+1.62)
  assert.ok(b.s.line.total>a.s.line.total)
  assert.deepEqual(b.s.lastBreach,c.s.lastBreach)
})

test('Both directions carve the same arc while submerged. Releasing the turn stops the yaw',()=>{
  const a=attempt({extra:t=>({steer:t<.19||t>.49?0:1})})
  const b=attempt({extra:t=>({steer:t<.19||t>.49?0:-1})})
  assert.ok(a.s.lastBreach.x>4)
  assert.ok(Math.abs(a.s.lastBreach.x+b.s.lastBreach.x)<.001)
  assert.ok(Math.abs(a.s.lastBreach.speed-b.s.lastBreach.speed)<.001)
  const t=a.trace.filter(q=>q.t>.649&&q.t<.95)
  assert.ok(Math.abs(t.at(-1).yaw-t[0].yaw)<.02)
})

test('A clean dive moves water under the keel and clears the stern without a strike',()=>{
  const {s,summary}=attempt({layout:vessel(6),release:.72,tap:.74})
  assert.ok(s.lastBreach.clean&&s.lastBreach.craft===12)
  assert.ok(s.lastBreach.z<2)
  assert.equal(s.line.counts.keel,1)
  assert.equal(s.washed,1)
  assert.equal(s.rocks+s.capsizes,0)
  assert.equal(s.hitCount+s.wingHits+s.touches,0)
  assert.ok(summary.error<.00001)
})

test('Passing two canoes in one breath counts each hull once, including a crossing bow',()=>{
  function cross(fps,id){
    return attempt({fps,tap:.76,layout(g,c){
      vessel(6)(g,c)
      c.boats.push({...c.boats[0],id,x:0,z:-4.42,a:Math.PI/2})
    }}).s
  }
  for(const fps of [24,30,60,120]){
    const two=cross(fps,13),same=cross(fps,12)
    assert.deepEqual(two.lastBreach.keels,[12,13])
    assert.deepEqual(same.lastBreach.keels,[12])
    assert.equal(two.line.counts.keel,1)
    assert.equal(two.line.total-same.line.total,160)
    assert.ok(two.line.label.includes('2 keels'))
    assert.ok(two.lastBreach.clean&&two.lastBreach.metres>32)
    assert.equal(two.lastBreach.speed,same.lastBreach.speed)
  }
})

test('A closing canoe tips the view from the lake bed up to the keel without steering the dive',()=>{
  for(const fps of [24,30,60,120]){
    const route={fps,duration:1.16,release:1.13}
    const open=attempt(route).trace
    const pass=attempt({...route,layout:vessel(6)}).trace
    let under=0
    for(const [i,frame] of pass.entries()){
      const clear=open[i]
      if(frame.keelETA!==0)continue
      under++
      assert.ok(frame.eyeY<frame.y-.21&&frame.eyeY> -3.72)
      assert.ok(frame.gaze>.1&&clear.gaze<-.16)
      assert.ok(Math.abs(frame.z-clear.z)<.003&&Math.abs(frame.y-clear.y)<.003)
      assert.ok(Math.abs(frame.gaze-pass[i-1].gaze)<.65/fps)
    }
    assert.ok(under/fps>.23)
  }
})

test('A steep stoop retains a pull-out radius and never reaches the bed',()=>{
  for(const start of [[0,41,174,0,26],[0,96,240,0,35],[0,.24,120,0,58],[0,.24,120,0,9]]){
    const {s,summary}=attempt({start,release:11,duration:7})
    assert.ok(s.lastBreach)
    assert.ok(s.deepest>1.1&&s.deepest<3.045,'depth '+s.deepest)
    assert.ok(summary.error<.00001)
  }
})

test('F over land keeps the support surface and lets go without a latent dive',()=>{
  const {s,trace}=attempt({start:[0,5,42,0,24],layout:g=>g.add(-9,-6,9,57,1.6),release:.62,duration:4})
  assert.ok(trace.every(e=>e.z< -6||e.y>1.794))
  assert.equal(s.deepest,0)
  assert.equal(s.lastPlunge,null)
})
