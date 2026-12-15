import test from 'node:test'
import assert from 'node:assert/strict'
import {footprints} from '../src/native/footprints.js'
import {random} from '../src/native/math.js'
test('Packed patches retain every contact in the range of the fragment lighting',()=>{
  const r=random(21872),area=[]
  for(let i=0;i<9609;i++)area.push(r()*620-310,r()*12,r()*620-310,r()*.51,.3,.5,i,0)
  const {packed,submit,count}=footprints(area)
  const seen=new Uint8Array(count)
  for(let k=0;k<60;k++){
    const eye={x:k<4?k*32-.00001:r()*700-350,y:r()*71,z:k<4?-k*32:r()*700-350}
    seen.fill(0)
    const use=submit(eye,{draw(n,length,start,first){
      assert.equal(n,6);assert.equal(start,0)
      assert.ok(first>=0&&first+length<=count)
      for(let i=first;i<first+length;i++){
        const id=packed[8*i+6]
        assert.equal(seen[id],0);seen[id]=1
        for(let j=0;j<8;j++)assert.equal(packed[i*8+j],Math.fround(area[id*8+j]))
      }
    }})
    assert.ok(use<count*.18)
    for(let j=0;j<count;j++){
      const i=j*8
      if(eye.y>=area[i+1]-.06&&Math.hypot(eye.x-area[i],eye.y-area[i+1],eye.z-area[i+2])<=Math.min(53,19+95*area[i+3])){
        assert.equal(seen[j],1)
      }
    }
  }
})
