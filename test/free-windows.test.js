import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

// Two furnished-space apertures leave a common straight line at x = 0.
// Moving the far reveal sideways must not apply a steering correction.
function pair({side=1,fps=60,y=3.56,controls={tuck:true},aperture=2.65}={}){
  return glide({instinct:true,start:[0,y,33,0,22.7],duration:2.69,fps,controls,layout(g,city){
    city.flyThroughs=[]
    for(const i of [0,1]){
      const u=i?side*.68:.08*side,z=3-14*i,id='loft'+i
      const opening={u,width:aperture,sill:.53,head:2.8}
      city.flyThroughs.push({id,x:0,y:1.87,z,width:7,depth:12,height:3.44,wall:.32,face:0,front:opening,back:opening})
      const block=(x,b,v,w,h,d)=>g.cover.block(x,1.87+b,z+v,w,h,d).flyThrough=id
      block(0,-1.87,0,7,1.87,12)
      block(0,3.44,0,7,.26,12)
      for(const k of [-1,1]){
        const edge=5.84*k
        block(0,0,edge,7,.53,.32)
        block(0,2.8,edge,7,.64,.32)
        for(const sign of [-1,1]){
          const w=3.5-(sign*u+aperture*.5)
          block(sign*(3.5-w*.5),.53,edge,w,2.27,.32)
        }
        block(k*3.34,0,0,.32,3.44,12)
      }
    }
  }})
}
test('tucking between offset rooms gives no lateral trim on either hand',()=>{
  for(const side of [-1,1])for(const fps of [24,60,120]){
    const {trace,s}=pair({side,fps})
    assert.equal(s.hitCount+s.wingHits,0)
    assert.equal(s.windowCount,2)
    assert.ok(trace.every(q=>Math.abs(q.x)<.002&&Math.abs(q.yaw)<.0001))
  }
})
test('a bad line still meets the second jamb while tucked',()=>{
  for(const side of [-1,1]){
    const {s}=pair({side,aperture:1.685})
    assert.equal(s.windowCount,1)
    assert.ok(s.hitCount+s.wingHits>0)
  }
})
