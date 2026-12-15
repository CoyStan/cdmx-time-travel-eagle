import test from 'node:test'
import assert from 'node:assert/strict'
import {casting} from '../src/native/company.js'
import {cueStride,cueLayout} from '../src/native/cue.js'

test('Pose IDs and prop handoffs survive compaction, grouping and a missing partner',()=>{
  const floats=4*cueLayout.match(/vec4f/g).length
  assert.equal(cueStride,floats)
  const c=casting(35,1)
  const actor=i=>({flowX:i,flowZ:1,halo:.5,freedom:1,grade:0,clan:0,a:i*.5,deal:true,sweep:new Float32Array(16)})
  const actors=Array.from({length:35},(_,i)=>actor(i))
  const issue=i=>c.cue(24+7*i,i,2,i===10?4:0,.125,0,3.5,0,actors[i])
  for(let i=0;i<35;i++)issue(i)
  c.match(actors[21],actors[32],5,.375)
  assert.equal(c.boatCount,1)
  assert.equal(c.count,35)
  assert.equal(c.cues.length,64*floats)
  for(let i=0;i<35;i++){
    const j=i*floats
    assert.deepEqual([...c.cues.subarray(j,j+4)],[24+i*7,i,2,i===10?4:0])
    assert.equal(c.routes[i*12],i)
    assert.equal(c.cues[j+8],i===21?33:i===32?22:0)
  }
  c.reset()
  issue(21)
  c.match(actors[21],actors[32],1,.625)
  assert.equal(c.cues[8],0)
  assert.equal(c.boatCount,0)
  actors[32].response={type:3,age:.25,side:1,force:.875}
  issue(32)
  c.match(actors[21],actors[32],1,.75)
  assert.deepEqual([...c.cues.slice(floats+8,2*floats)],[1,-1,.75,2,3,.25,1,.875])
})
