import test from 'node:test'
import assert from 'node:assert/strict'
import {smooth} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {shoulderRoom} from '../src/native/leading.js'

// Cross a walker's path on the downstroke of a wall kick. The breast
// travels the same straight line for both hands and all display rates.
function pass(side,fps,{tuck=1,head=1.62,across=1,offset=.68}={}){
  const bird=raptor(),dt=1/fps
  const free=side>0?0:1,points=[]
  const s={p:{x:0,y:2.14,z:0},vx:0,vy:0,vz:-24}
  const person={actor:true,x:-side*across*offset,z:0,lo:0,hi:head,w:.22,dx:0,dz:0}
  // Unbind a spar joint in the actual moving palette, in metres.
  function height(k,i=17){
    const j=16*((k?26:1)+i),m=bird.palette
    return m[j+1]*(k?1:-1)*(.058+i*.077)-m[j+9]*.092+m[j+13]
  }
  for(let i=-Math.ceil(.28*fps);i<=Math.ceil(.34*fps);i++){
    const time=i*dt,above=[0,0]
    s.p.z=-24*time
    shoulderRoom(above,s,[person],dt)
    const age=.19+time
    const kick=side*smooth(0,.082,age)*smooth(.472,.108,age)
    const bank=side*Math.max(-.78,Math.min(.8,.1+5*time))
    bird.update(dt,{time:1+time,manual:true,speed:24,altitude:2.14,pitch:0,bank,skim:0,
      tuck:.25,heldTuck:tuck,carveKick:kick,strokePower:0,phase:0,above})
    points.push([time,height(free),height(1-free),height(free,11),above[free]])
  }
  return points
}
test('holding tuck rows the free wrist above a passing shoulder during a kick',()=>{
  for(const side of [-1,1])for(const fps of [24,30,60,90,120]){
    const at=options=>pass(side,fps,options).find(q=>q[0]===0)
    const tight=at({}),full=at({tuck:0}),low=at({head:.42}),away=at({across:-1})
    assert.ok(tight[4]>.8)
    assert.ok(tight[1]>full[1]+.31&&tight[1]<.75)
    assert.ok(tight[3]>full[3]+.18&&tight[3]<.53)
    assert.equal(low[2],tight[2])
    assert.equal(low[1],away[1])
    assert.equal(low[4],0)
    assert.equal(away[4],0)
  }
})

test('the shoulder response starts in reach and releases on the far side',()=>{
  for(const side of [-1,1]){
    const all=pass(side,60,{}),empty=pass(side,60,{offset:2.34})
    let peak=0
    for(let i=0;i<all.length;i++){
      const [t,y,b]=all[i]
      const demand=y-empty[i][1]
      if(t<-.192)assert.equal(demand,0)
      if(t>.306)assert.ok(Math.abs(demand)<.12)
      peak=Math.max(peak,demand)
      assert.equal(b,empty[i][2])
    }
    assert.ok(peak>.42)
  }
})
