import test from 'node:test'
import assert from 'node:assert/strict'
import {pitchAxis,stickAxis,slideTuck,skimAction,brakeAction,tuckAction} from '../src/native/thumb.js'
import {diveInput} from '../src/native/soaring.js'
import {glide} from '../scripts/glide.mjs'

test('a deliberate horizontal slide adds Focus to Tuck and a steady return drops Focus alone',()=>{
  assert.equal(tuckAction(26,-15),'')
  assert.equal(tuckAction(56,5),'KeyZ')
  assert.equal(tuckAction(108,0,'KeyZ'),'KeyZ')
  assert.equal(tuckAction(27,13,'KeyZ'),'KeyZ')
  assert.equal(tuckAction(17,-2,'KeyZ'),'')
  assert.equal(tuckAction(49,88),'')
  assert.equal(tuckAction(89,58),'Space')
  assert.equal(tuckAction(89,58,'KeyZ'),'KeyZ')
  assert.equal(tuckAction(53,15,'Space'),'Space')
  assert.equal(tuckAction(24,14,'Space'),'')
})
test('sliding across the tuck row keeps a turn and a wall push distinct',()=>{
  for(const [x,y,key] of [[112,0,'KeyZ'],[111,73,'Space']])for(const d of [-11,0,11]){
    let held='',count=0
    for(let j=0;j<=58;j++){
      const u=1-Math.abs(j/29-1)
      const a=tuckAction(u*(x+d)+2*Math.sin(2*j),u*(y-d)+2*Math.sin(3*j),held)
      if(a&&a!==held)count++
      if(a)assert.equal(a,key)
      if(j===29)assert.equal(a,key)
      held=a
    }
    assert.equal(held,'')
    assert.equal(count,1)
  }
})

test('Skimming, plunging and power turns tolerate a wandering wrist without giving up full pitch',()=>{
  for(const input of [{stoop:true},{plunge:true},{brake:true,soar:true}]){
    for(const steer of [0,.45,1,-1]){
      for(const sign of [-1,1]){
        let last=0
        for(let i=0;i<=400;i++){
          const v=pitchAxis({...input,steer,vertical:sign*i/400})
          assert.ok(sign*v>=last&&sign*v<=last+.004)
          last=sign*v
          if(i<=35)assert.ok(!v)
        }
        assert.equal(last,1)
      }
    }
  }
  let last=1
  for(let i=0;i<=400;i++){
    const v=diveInput({stoop:true,vertical:i/400},false)
    assert.ok(last-v>=0&&last-v<.013)
    last=v
  }
  assert.equal(last,0)
})

test('A small upward mouse movement preserves the dive. A longer pull levels out and climbs.',()=>{
  const run=px=>glide({start:[0,18,220,0,22],duration:2.5,instinct:true,
    controls:{stoop:true,vertical:px/116}})
  const reference=run(0)
  assert.ok(reference.summary.skim>5)
  for(const px of [-10,-3,1,4,9,10])assert.deepEqual(run(px).trace,reference.trace)
  let y=0
  for(const px of [32,34,36,38,40,42,44,46]){
    const r=run(px)
    assert.ok(r.s.p.y>y&&r.s.p.y-y<4.1)
    if(px===42)assert.ok(Math.abs(r.s.p.y-18)<1)
    assert.ok(r.summary.error<1e-6)
    y=r.s.p.y
  }
  assert.ok(y>22&&run(116).s.p.y>35)
})

test('braking can add a stroke with a diagonal slide and release it independently',()=>{
  for(const [dx,dy] of [[51,70],[55,74],[39,84],[61,56]]){
    let held='',strokes=0
    const move=f=>{
      const next=brakeAction(dx*f,dy*f,held)
      if(!held&&next)strokes++
      held=next
    }
    for(const t of [0,.15,.31,.46,.62,.83,1,.77,.51,.66,.42,.73])move(t)
    assert.equal(strokes,1)
    assert.equal(held,'Space')
    move(.14)
    assert.equal(held,'')
    move(.7)
    assert.equal(strokes,2)
  }
  for(const [x,y] of [[-25,70],[5,45],[50,4],[49,-59],[11,108],[1,32]]){
    assert.equal(brakeAction(x,y),'')
  }
})

test('a sideways grip can hold the skim without cancelling with accidental thumb drift',()=>{
  for(const sign of [-1,1]){
    assert.equal(stickAxis(.06*sign,.04),0)
    assert.equal(stickAxis(.21*sign,1),0)
    assert.equal(stickAxis(.21*sign,-1),0)
    assert.ok(stickAxis(.21*sign,0)*sign>.12)
    assert.ok(stickAxis(.61*sign,-.49)*sign>.5)
    assert.equal(stickAxis(sign*1.6,0),sign)
    assert.equal(stickAxis(sign,1),sign)
  }
})

test('a deliberate diagonal gets a continuous increase through full deflection',()=>{
  for(const cross of [0,.27,.5,.95,1.36]){
    let last=0
    for(let i=1;i<=512;i++){
      const v=stickAxis(i/512,cross)
      assert.ok(v>=last&&v-last<.0031)
      last=v
    }
    assert.equal(last,1)
  }
})

test('sliding from skim to tuck and back has a stable overlap',()=>{
  let tuck=false
  const sequence=[0,12,28,36,42,31,21,20,27,39,61,-22]
  assert.deepEqual(sequence.map(d=>tuck=slideTuck(d,tuck)),[false,false,false,false,true,true,true,false,false,true,true,false])
})

test('one skim thumb can reach the four neighbouring controls without a false stroke',()=>{
  const intended=[['KeyE',-34,70],['KeyE',0,70],['KeyQ',27,72],['KeyZ',87,72],['Space',78,0]]
  for(const [key,x,y] of intended)for(const d of [-7,0,7]){
    let held='',count=0
    for(let j=0;j<=72;j++){
      const u=1-Math.abs(j/36-1)
      const action=skimAction(u*(x+d)+2*Math.sin(2*j),u*(y-d)+2*Math.sin(3*j),held)
      if(action&&action!==held)count++
      if(action)assert.equal(action,key,[key,d,j,x,y].join('/'))
      if(j===36)assert.equal(action,key)
      held=action
    }
    assert.equal(held,'')
    assert.equal(count,1)
  }
})

test('a thumb oscillating on the brake edge can feather a turn and queue just one flap',()=>{
  let held='',beats=0
  const series=[[6,6],[-25,53],[12,59],[32,73],[14,48],[37,39],[49,28],[58,17],[42,21],[27,12],[31,-2],[15,2]]
  const actions=series.map(([x,y])=>{
    const next=skimAction(x,y,held)
    if(next==='Space'&&held!==next)beats++
    return held=next
  })
  assert.deepEqual(actions,['','KeyE','KeyE','KeyQ','KeyQ','KeyQ','KeyQ','Space','Space','Space','Space',''])
  assert.equal(beats,1)
})
