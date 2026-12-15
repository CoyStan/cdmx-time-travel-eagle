import test from 'node:test'
import assert from 'node:assert/strict'
import {cast,triangle} from '../src/native/swept-mesh.js'
import {random} from '../src/native/math.js'
const {hypot,abs,cos,sin}=Math
const close=(a,b,d=1e-7)=>assert.ok(abs(a-b)<d,a+' vs '+b)
test('A two-sided sweep sees the rim, the open cup wall and the corner without inflating the face',()=>{
  const run=(x,y,z,d,r=.1)=>{
    const ray=cast({},0,0,d,r)
    triangle(ray,x,y,z,x+1,y,z,x,y+1,z)
    return ray
  }
  for(const sign of [-1,1]){
    const front=run(-.25,-.25,sign,sign*4)
    close(front.t,.225)
    close(front.nz,-sign)
    close(front.hz,sign)
    close(front.approach,4)
    const edge=run(.06,-.4,sign,sign*4)
    close(edge.t,.23)
    close(edge.nx,-.6);close(edge.nz,-.8*sign)
    const end=run(.036,.048,sign,sign*4)
    close(end.t,.23);close(end.nx,-.36);close(end.ny,-.48)
    assert.equal(run(.071,.071,sign,sign*4).approach,0)
    assert.equal(run(-.21,-.28,sign,sign*.8).approach,0)
    assert.equal(run(-.21,-.28,sign,-sign*4).approach,0)
    assert.equal(run(-.25,-.25,.03*sign,sign).t,0)
  }
})

test('Random swept contacts stay on the actual triangle and cannot tunnel across a thin surface',()=>{
  const rng=random(912)
  let hits=0
  for(let j=0;j<5000;j++){
    const a=rng()*6.28,b=rng()*6.28,c=cos(a),s=sin(a),u=sin(b),v=cos(b)
    const X=(rng()-.5)*1.6,Y=(rng()-.5)*1.6,Z=.21+rng()
    const d=Z+.5,r=.018+rng()*.15
    const local=(x,y,z)=>[x*c-y*s*v+z*s*u,x*s+y*c*v-z*c*u,y*u+z*v]
    const ray=cast({},...local(0,0,d),r)
    triangle(ray,...local(-X,-Y,Z),...local(1-X,-Y,Z),...local(-X,1-Y,Z))
    const px=Math.max(0,X),py=Math.max(0,Y),spill=Math.max(0,px+py-1)*.5
    const gap=hypot(px-spill-X,py-spill-Y)
    if(gap>=r){assert.equal(ray.approach,0);continue}
    hits++
    const t=(Z-Math.sqrt(r*r-gap*gap))/d
    close(ray.t,t)
    const [x,y,z]=local(px-spill-X,py-spill-Y,Z)
    close(ray.hx,x);close(ray.hy,y);close(ray.hz,z)
    close(hypot(ray.nx,ray.ny,ray.nz),1)
  }
  assert.ok(hits>900)
})
