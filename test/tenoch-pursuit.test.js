import test from 'node:test'
import assert from 'node:assert/strict'
import {resetLine} from '../src/native/lines.js'
import {overtake,breakAway} from '../src/native/pursuit.js'
import {formation,pathAt} from '../src/native/waders.js'
import {calling,approach,disperse} from '../src/native/flush.js'

function pilot(){
  const s={manual:true,p:{x:0,y:.27,z:48},elapsed:0,vx:22.5,vy:0,vz:0,speed:22.5,moments:[],sequence:0}
  resetLine(s)
  return s
}
test('catch a wader from behind, once per formation, without changing direction',()=>{
  const birds=formation(),flock=birds.filter(b=>b.group===birds.at(-1).group)
  for(const fps of [24,30,60,120]){
    const s=pilot()
    for(let i=0;i<6*fps;i++){
      s.elapsed=i/fps
      const t=3+s.elapsed
      s.p.x=-753.35+s.elapsed*s.vx
      for(const q of flock){
        pathAt(q,t)
        const e=calling(s,q.group)||approach(s,q,t)
        if(!e)continue
        disperse(q,e,s.elapsed)
        overtake(s,q,e)
      }
    }
    assert.equal(s.line.counts.pursuit,1)
    const e=s.moments.find(e=>e.kind==='pursuit'),a=s.moments[0]
    assert.ok(e.gap<2.44&&e.lead>2.38&&e.run>.19&&e.at>a.at)
    assert.deepEqual([s.vx,s.vz],[22.5,0])
    const q=flock[e.order]
    for(const lag of [.38,1.59,-.12,.38]){
      const now=s.elapsed=e.at+lag
      pathAt(q,3+now);disperse(q,a,now)
      const y=q.y
      breakAway(q,s,a)
      assert.ok(lag===.38?q.y>y+.8:q.y===y)
    }
  }
})

test('cross traffic, a distant pass, a replay and spawning alongside cannot score',()=>{
  for(const args of [{yaw:Math.PI/2},{yaw:0},{z:43},{replay:{}},{start:1.9}]){
    const s=pilot(),alarm={at:0,id:1}
    for(let i=0;i<45;i++){
      s.elapsed=i/60
      s.replay=args.replay
      const q={motion:[0,0,0,10],size:1,group:0,order:0,yaw:args.yaw??-Math.PI/2,
        x:(args.start??5)-s.elapsed*10,y:1,z:args.z??48}
      overtake(s,q,alarm)
    }
    assert.equal(s.line.total,0)
  }
})
