import test from 'node:test'
import assert from 'node:assert/strict'
import {Camera} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {flight,heights} from '../src/flight.js'
import {stillAir} from '../src/native/soaring.js'
function tryStart(distance,height,tuck){
 const city={bridges:[],standards:[],boats:[],markets:[]},ground=heights()
 ground.cover.block(0,0,distance+1,20,height,2)
 const camera=new Camera()
 camera.aspect=16/9
 const pilot=flight(city,ground,camera,raptor(),{wind:stillAir,instinct:true})
 const s=pilot.state
 pilot.reset(0,3.21,0,0,18)
 pilot.update(.016,3,{},false,0)
 const frames=[]
 for(let i=0;i<16;i++){
  pilot.update(1/60,3+(i+1)/60,{tuck},true,0)
  const [x,y,z]=camera.position.array(),[a,b,c]=s.p.array()
  const tilt=Math.atan2(y-b,Math.hypot(x-a,z-c))
  frames.push([tilt,Math.hypot(x-a,y-b,z-c),z,camera.rotation.x,s.arm])
 }
 return frames
}

test('a wall behind the launch lets the chase start lower with a shorter arm',()=>{
  for(const tuck of [true,false])for(const distance of [1.78,1.97])for(const h of [4.74,8.4]){
    const frames=tryStart(distance,h,tuck)
    const [tilt,range,z,view,arm]=frames[0]
    assert.ok(tilt<.54&&view>-.44)
    assert.ok(range>1.73&&arm<.74)
    assert.ok(z<distance-.08)
    assert.ok(frames.at(-1)[4]>arm)
    for(const q of frames)assert.ok(q.every(Number.isFinite))
  }
})

test('a clear approach retains its full view',()=>{
  for(const tuck of [true,false]){
    const clear=tryStart(9,8.4,tuck),far=tryStart(22,4.74,tuck)
    assert.deepEqual(clear,far)
    assert.ok(clear[0][4]>.975)
  }
})

test('a confined launch reserves the open tips across display shapes',()=>{
  for(const aspect of [16/9,4/3,1,9/16])for(const distance of [.47,.59,1.21,1.73,2.27,3.49]){
    const ground=heights(),camera=new Camera()
    camera.aspect=aspect
    ground.add(-10,-20,10,30,1.6)
    ground.add(-6,8+distance,2,19,8.51)
    const pilot=flight({bridges:[],markets:[],boats:[]},ground,camera,raptor(),{wind:stillAir,instinct:true})
    pilot.reset(0,3.85,8,0,21)
    pilot.update(.016,3,{},false,0)
    for(let i=1;i<=14;i++){
      pilot.update(1/60,3+i/60,{stoop:true},true,0)
      camera.update()
      const {p}=pilot.state,m=camera.matrix
      assert.ok(camera.fov<=104)
      for(const side of [-1,1]){
        const x=p.x+side*1.32,y=p.y,z=p.z
        const w=m[3]*x+m[7]*y+m[11]*z+m[15]
        const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13]
        assert.ok(w>.32&&Math.max(Math.abs(u),Math.abs(v))<w)
      }
    }
  }
})
