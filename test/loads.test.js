import {test} from 'node:test'
import assert from 'node:assert/strict'
import {burden} from '../src/native/loads.js'
import {traffic,intersect,stature} from '../src/native/clearance.js'
import {glide} from '../scripts/glide.mjs'

// Local dimensions from a GPU pose immediately before the maize contact.
const walker={
  walker:true,lane:true,kind:0,stop:0,size:1.024,width:.994,flinch:-.863,
  drawX:-35.506,drawZ:226.449,x:-35.506,z:226.449,y:1.614,drawA:.843,
  disturbance:.930,behavior:.998,flowX:0,flowZ:1.245,motion:[391,0,4.211+3.342*5.54]
}
test('The maize can reach above a ducking shoulder and still leave the high line open',()=>{
  const cap=burden(walker)
  assert.ok(Math.abs(cap.high-3.092)<.035)
  assert.ok(cap.high-walker.y-stature(walker)>.265)
  const list=[]
  traffic(list,{x:-35.65,y:3.16,z:227},{nearby:[walker]},1/60)
  assert.equal(list.length,2)
  const main=list.find(o=>!o.load),bag=list.find(o=>o.load)
  assert.equal(bag.actor,main.actor)
  function testAt(o,y){
    return intersect({at:1},o,-35.65,y,227.25,0,-.04,-.67,.256,.219,.5)
  }
  assert.ok(!testAt(main,3.17))
  assert.ok(testAt(bag,3.17))
  assert.ok(!testAt(bag,3.59))
})

test('Only loaded moving porters have a second shape, and both yield together',()=>{
  for(const kind of [0,6,7]){
    const a={...walker,kind}
    const b=burden(a),turn=burden({...a,drawA:a.drawA+Math.PI})
    assert.ok(Math.abs(b.x+turn.x-2*a.x)<.00001)
    assert.ok(Math.abs(b.z+turn.z-2*a.z)<.00001)
    a.response={type:2,glancing:false}
    assert.equal(burden(a),undefined)
  }
  assert.equal(burden({...walker,kind:8}),undefined)
  assert.equal(burden({...walker,lane:null}),undefined)
})

test('a low stoop holds its altitude into a carrier and the pilot can climb clear of the load',()=>{
  for(const fps of [30,60,120])for(const kind of [8,0,6,7]){
    function pass(climb){
      const a={...walker,id:52,kind,x:.074,z:0,drawX:.074,drawZ:0,flowZ:0}
      const run=glide({start:[0,2.48,27,0,22],duration:2.4,instinct:true,fps,
        layout(g,city){
          city.nearby=[a]
          g.add(-8,-30,8,40,a.y)
        },controls:t=>({stoop:!climb,vertical:+(climb&&t>.45&&t<1.09)})})
      assert.ok(run.summary.error<1e-5)
      const crossing=run.trace.filter(p=>Math.abs(p.z)<.6)
      assert.ok(crossing.length)
      if(climb){
        assert.equal(run.s.hitCount+run.s.wingHits+run.s.touches,0)
        assert.ok(Math.min(...crossing.map(p=>p.y))>(burden(a)?.high??a.y+stature(a))+.235)
      }else{
        assert.equal(run.s.touches,1)
        assert.ok(run.s.moments.some(e=>e.kind==='stumble'))
        const clear=glide({start:[0,2.48,27,0,22],duration:2.4,instinct:true,fps,
          layout:g=>g.add(-8,-30,8,40,a.y),controls:{stoop:true}})
        const before=({z})=>z>5
        assert.deepEqual(run.trace.filter(before).map(p=>p.y),clear.trace.filter(before).map(p=>p.y))
        assert.ok(Math.max(...run.trace.filter(p=>p.z>1&&p.z<4).map(p=>p.y))<2.53)
      }
    }
    pass(false)
    pass(true)
  }
})
