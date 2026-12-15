import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera} from 'three'
import {flight,heights} from '../src/flight.js'
import {director,launch} from '../src/tour.js'
import library from '../src/waterfront-data.js'

test('Blender waterfront meshes have finite unit normals and valid triangle indices',()=>{
  assert.ok(library.Span && library.Steps && library.Basalt0)
  for(const [offset,base64] of Object.values(library)){
    const bytes=Buffer.from(base64,'base64')
    assert.equal(offset%10,0)
    assert.equal((bytes.length-offset)%6,0)
    for(let i=6;i<offset;i+=10){
      const len=Math.hypot(bytes.readInt8(i),bytes.readInt8(i+1),bytes.readInt8(i+2))
      assert.ok(Math.abs(len-127)<1)
    }
    for(let i=offset;i<bytes.length;i+=2)assert.ok(bytes.readUInt16LE(i)<offset/10)
  }
})

test('The guided flight skims under the first span, climbs above the shrine and releases control',()=>{
  for(const fps of [30,60,120]){
    const ground=heights()
    ground.add(-8,110,8,133,1.6)
    ground.add(-110,-110,110,110,1.6)
    const city={bridges:[{x:0,z:144.125,rot:false,span:22.9}],boats:[],markets:[]}
    const camera=new PerspectiveCamera(47,1.78,.12,9700)
    const pilot=flight(city,ground,camera,{root:new Group(),update(){}})
    const guide=director(),s=pilot.state
    let passed=false,roof=false,done=false
    const controls={}
    pilot.reset(...launch)
    for(let k=0;k<100*fps;k++){
      if(!guide(s,controls)){done=true;break}
      pilot.update(1/fps,k/fps,controls,true,0)
      if(s.under)passed=true
      if(Math.abs(camera.position.z-144.125)<1.93&&Math.abs(camera.position.x)<7)
        assert.ok(camera.position.y<2.7)
      if(Math.abs(s.p.x)<12&&Math.abs(s.p.z+58)<9&&s.p.y>65)roof=true
    }
    assert.ok(passed&&roof&&done)
    assert.ok(s.bestSkim>30)
    assert.ok(s.elapsed>80 && s.elapsed<98)
    // The pilot inherits a fast climbing line. Bank leads the heading
    // change. A turn at this airspeed has to build over successive steps.
    const yaw=s.yaw,release=s.elapsed,speed=s.speed
    for(let i=0;i<1.6*fps;i++){
      pilot.update(1/fps,release+i/fps,{steer:1,vertical:0},true,0)
      assert.equal(s.manual,true)
      if(i===0)assert.ok(Math.abs(s.speed-speed)<.6&&Math.abs(s.yaw-yaw)<.05)
      if(i+1===.2*fps)assert.ok(s.bank<-.29&&Math.abs(s.yaw-yaw)<.19)
      if(i+1===fps)assert.ok(s.yaw<yaw-.34&&s.bank<-.77)
    }
    assert.ok(s.yaw<yaw-.8)
  }
})
