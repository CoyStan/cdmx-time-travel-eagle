import assert from 'node:assert/strict'
import {test} from 'node:test'
import {oar,overRail,gunwale,looseBlade,handle} from '../src/native/stroke.js'

test('A released paddle rests across the near rail and floats outside every moving hull',()=>{
  const b={moving:1,sweep:new Float32Array(12)}
  let motion=0
  for(let kind=0;kind<6;kind++){
    b.kind=kind
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6
      b.stroke=angle
      oar(b)
      const q={side:i%2?-1:1,actor:b,craft:b}
      overRail(q)
      let last
      for(let j=0;j<=294;j++){
        q.age=j/60
        b.stroke=angle+2.193*q.age
        oar(b)
        if(q.age<4.89)looseBlade(b,q)
        const p=b.sweep
        assert.ok(Math.abs(Math.hypot(p[4],p[5],p[6])-1)<.00001)
        const x=p[0]+p[4]*handle,y=p[1]+p[5]*handle+.197,z=p[2]+p[6]*handle-1.611
        if(last)motion=Math.max(motion,60*Math.hypot(x-last[0],y-last[1],z-last[2]))
        last=[x,y,z]
        if(q.age>.77&&q.age<4.17){
          assert.ok(Math.abs(y)<.022&&x>1.23)
          const [w,h]=gunwale(b.kind,p[2]-1.611,1)
          assert.ok(p[0]<w&&p[1]+.197>h)
        }
        // Check the clearance of the shaft at the outer edge, in the
        // hull frame. Its 16–22 mm radius is part of the test.
        const [w]=gunwale(b.kind,-.93,1)
        const cut=(w-p[0])/p[4]
        const [,rim]=gunwale(b.kind,p[2]+cut*p[6]-1.611,1)
        assert.ok(p[1]+.197+cut*p[5]>rim+.017)
      }
    }
  }
  assert.ok(motion<10)
})

test('The seated rider gets the local rail after offset, stature and fall direction',()=>{
  const b={kind:5}
  const p={riding:true,across:.017,along:.819,localSize:.88}
  for(const side of [-1,1]){
    const q={craft:b,actor:p,side}
    overRail(q)
    const [w,h]=gunwale(b.kind,p.along,side)
    assert.ok(Math.abs(q.width*p.localSize+p.across*side-w)<1e-6)
    assert.ok(Math.abs(q.rise*p.localSize+.117-h)<1e-6)
    assert.equal(q.released,undefined)
  }
})

test('Spray darkens only its own crew, then dries without changing the motion class',async()=>{
  const {crewFinish}=await import('../src/native/traffic.js')
  const {clearEncounters,advanceResponses,touch}=await import('../src/native/encounters.js')
  const b={x:0,z:0,a:0,size:1,kind:3,id:15,courage:.44,risk:.52}
  const s={elapsed:0,vx:0,vy:-1,vz:-24}
  clearEncounters(s)
  touch(s,{craft:b,x:0,z:-1.6},.17,1.21,-1.61,0)
  for(let j=1;j<=1200;j++){
    s.elapsed=j/60
    advanceResponses(s,1/60)
    const value=crewFinish(b,s.elapsed)
    assert.ok(value>=11&&value<=11.5)
    if(j<25||j>1121)assert.equal(value,11)
    if(j>36&&j<201)assert.equal(value,11.5)
    assert.equal(crewFinish({},s.elapsed),11)
  }
  clearEncounters(s)
  assert.equal(crewFinish(b,2.5),11)
})
