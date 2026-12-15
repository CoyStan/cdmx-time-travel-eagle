import test from 'node:test'
import assert from 'node:assert/strict'
import {windfall} from '../src/native/windfall.js'
const tree=[0,.2,-1,5.2,1,0]
const brush={kind:'leaves',x:.25,y:4,z:-1,vx:0,vy:-1,vz:-18,at:1,side:-1}
function scene(){
  const view={pack:{models:{windfall1:{}}},parts:[],reserve(){},
    place(...args){view.parts.push(args.map(a=>Array.isArray(a)?a.slice():a))}}
  const field=windfall(view,{trees:[tree]},{at:()=>.12},19)
  return (t,dt,lastBrush=brush)=>{
    view.parts.length=0
    field.update(t,dt,{elapsed:t,lastBrush})
    return {stats:{...field.stats},parts:view.parts.slice()}
  }
}
test('Lift comes from leaf contact, stops in photo mode and clears on reset',()=>{
  const run=scene()
  assert.equal(run(0,0,null).stats.active,0)
  assert.equal(run(.95,.03,{...brush,kind:'cloth'}).stats.active,0)
  const a=run(1,1/60),b=run(1,0)
  assert.equal(a.stats.released,b.stats.active)
  assert.ok(a.parts.length>4)
  assert.ok(a.parts.every(v=>v[0]==='windfall1'))
  assert.deepEqual(a.parts.map(v=>v.slice(0,8)),b.parts.map(v=>v.slice(0,8)))
  assert.ok(b.parts.every(v=>v.at(-1).slice(0,3).every(x=>x===0)))
  assert.equal(run(.1,0,null).stats.released,0)
})
test('Detached leaves follow the same arc at 30, 60 and 120 Hz and expire',()=>{
  const states=[]
  for(const hz of [30,60,120]){
    const run=scene()
    let frame
    for(let j=0;j<hz*3;j++){
      frame=run(1+(j+1)/hz,1/hz)
      if(j+1===hz/2)states.push(frame.parts.map(p=>p.slice(1,4)))
    }
    assert.equal(frame.parts.length,0)
    assert.ok(frame.stats.released>4&&frame.stats.released<13)
  }
  for(let i=1;i<states.length;i++)assert.deepEqual(states[0],states[i])
})
