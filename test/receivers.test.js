import assert from 'node:assert/strict'
import test from 'node:test'
import {mat4,vec3} from 'gl-matrix'
import {receiverHull,receiverLimit} from '../src/native/receivers.js'
import {random,Camera} from '../src/native/math.js'

test('Every sunward sweep of an on-screen receiver fits the fine caster planes',()=>{
  const rng=random(755816),make=receiverHull()
  const planes=new Float32Array(4*receiverLimit)
  const c=new Camera(),ray=vec3.create(),inverse=mat4.create()
  let max=0
  for(let i=0;i<1400;i++){
    c.position.set(1280*rng()-640,rng()*117,1280*rng()-640)
    c.rotation.set(rng()*3.08-1.54,rng()*6.28,rng()*2.74-1.37)
    c.aspect=.41+3*rng()
    c.fov=20+83*rng()
    c.update(.001*rng(),-.001*rng())
    mat4.invert(inverse,c.matrix)
    const sun=vec3.normalize(vec3.create(),[rng()*2-1,rng(),rng()*2-1])
    const count=make(planes,c.matrix,c.position,sun)
    max=Math.max(count,max)
    for(let j=0;j<32;j++){
      const x=j<4?(j&1?1:-1):2*rng()-1
      const y=j<4?(j&2?1:-1):2*rng()-1
      vec3.transformMat4(ray,[x,y,.999],inverse)
      vec3.subtract(ray,ray,c.position.array())
      vec3.normalize(ray,ray)
      vec3.scaleAndAdd(ray,c.position.array(),ray,j<4?8:rng()*8)
      vec3.scaleAndAdd(ray,ray,sun,159*rng())
      const pad=.046
      for(let k=0;k<4*count;k+=4){
        const gap=planes[k]*ray[0]+planes[k+1]*ray[1]+planes[k+2]*ray[2]+planes[k+3]
        assert.ok(gap>pad,'Shadow filter can reach culled point at '+gap+' m')
      }
    }
  }
  assert.ok(max<=receiverLimit&&max>=7)
})
