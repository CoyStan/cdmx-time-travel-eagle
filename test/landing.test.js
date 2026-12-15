import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cover,intersect} from '../src/native/clearance.js'
import {timberLanding,timberFenders} from '../src/native/landing.js'

// Approach the actual horizontal levels from open water. Cast from
// either bank and at an angle, with the unequal scales used on shore.
function fixture(make,angle,w,h,d){
  const space=cover(),x=3.1,y=-.172,z=-.53,s=Math.sin(angle),c=Math.cos(angle)
  make(space,x,y,z,angle,w,h,d)
  const all=space.query([],x,y,z,10)
  return (u,height,to=0,from=3)=>{
    const out={at:1}
    for(const b of all)intersect(out,b,x+u*w*c+from*d*s,y+height*h,z-u*w*s+from*d*c,(to-from)*d*s,0,(to-from)*d*c,0)
    return out.o&&[out.o.kind,Math.round((from+out.at*(to-from))*10000)/10000]
  }
}
test('The market landing stops a skim at the deck and retains all three exposed posts and the stepped profile',()=>{
  for(const a of [0,Math.PI,Math.PI*.5,-.483]){
    const cast=fixture(timberLanding,a,.836,1.116,.938)
    assert.deepEqual(cast(.421,.236),['wall',1.8845])
    assert.deepEqual(cast(.421,.661),['wall',1.2285])
    assert.deepEqual(cast(.421,1.359),['wall',.4575])
    for(const x of [-1.61,0,1.61])assert.deepEqual(cast(x,1.397),['post',2.113])
    assert.equal(cast(-1.61,1.44),undefined)
    assert.equal(cast(1.83,.25),undefined)
    assert.equal(cast(.421,1.69),undefined)
    assert.equal(cast(1.171,.692),undefined)
  }
})
test('Fender uprights and rails stop a direct pass but leave air between and above the rails',()=>{
  for(const a of [0,-Math.PI*.5,1.245]){
    const cast=fixture(timberFenders,a,1.086,.91,1.06)
    assert.deepEqual(cast(1.93,.32),['post',.458])
    assert.deepEqual(cast(-1.93,2.2),['post',.458])
    assert.equal(cast(1.93,2.2),undefined)
    for(const y of [.388,1.295])assert.deepEqual(cast(0,y),['wall',.237])
    for(const y of [.223,.832,1.348])assert.equal(cast(0,y),undefined)
  }
})
