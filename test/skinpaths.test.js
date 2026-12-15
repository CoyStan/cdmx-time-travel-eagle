import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

// Probe the actual fitted chart in the same coordinates used by a
// blinking or talking actor. X is across the face, Y grows down the nose.
const atlas=gunzipSync(readFileSync(new URL('../public/art/skinpaths.bin.gz',import.meta.url)))
function sample(i,x,y) {
  const u=(i%4)*256+Math.floor(128+(y-29)*248/240)
  const v=Math.floor(i/4)*256+Math.floor(128+x*248/240)
  return atlas.subarray((1024*v+u)*4,(1024*v+u+1)*4)
}
function mean(i,x0,y0,x1,y1){
  const out=[0,0,0,0]
  let count=0
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    sample(i,x,y).forEach((n,k)=>out[k]+=n)
    count++
  }
  return out.map(q=>q/count)
}
test('The fitted transport plate carries thirteen separate faces with protected edges',()=>{
  assert.equal(atlas.length,1024*1024*4)
  const sums=new Set()
  for(let i=0;i<13;i++){
    const hash=createHash('sha256')
    for(let v=0;v<256;v++){
      const start=((v+256*(i>>2))*1024+256*(i&3))*4
      const line=atlas.subarray(start,start+1024)
      hash.update(line)
      for(let j=0;j<line.length;j+=4)if(line[j]>line[j+1]){
        assert.fail('short-range cavity cannot exceed long-range cavity')
      }
    }
    sums.add(hash.digest('hex'))
    assert.ok(sample(i,0,-90)[3]>0)
    assert.ok(sample(i,0,148)[3]>0)
  }
  assert.equal(sums.size,13)
  for(let i=13;i<16;i++)assert.deepEqual([...sample(i,0,0)],[0,0,0,0])
})
test('Exposure, thickness and curvature stay aligned to fitted lids and lips',()=>{
  for(let i=0;i<13;i++){
    const cheek=mean(i,26,25,45,50),lip=mean(i,-15,65,15,72)
    const lid=mean(i,-37,-6,-24,6),tip=mean(i,-4,28,4,36)
    assert.ok(lip[0]>cheek[0]+61,'recess at mouth')
    assert.ok(lid[1]>tip[1]+73,'occlusion at lid')
    assert.ok(lid[2]>cheek[2]+72,'escape through the thin lid')
    assert.ok(tip[3]>cheek[3]+21,'convex nose')
  }
})
