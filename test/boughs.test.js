import test from 'node:test'
import assert from 'node:assert/strict'
import {nearBranch,treeTemplates,boughs,bendHistory,netReaches,branchEntry,movingEntry} from '../src/native/boughs.js'
import {branchLoad} from '../src/native/contact.js'
import {cover} from '../src/native/clearance.js'
import {branchFreedom,crownWind,windPoint} from '../src/native/foliage.js'
import {settleBrush} from '../src/native/instinct.js'

test('The base is anchored while the outer shoot gives under the same pressure',()=>{
  const heel=branchFreedom(.03,0,.31,0)
  const fork=branchFreedom(.22,.1,.31,0)
  const twig=branchFreedom(.22,.1,.71,0)
  const leaf=branchFreedom(.22,.1,.83,1)
  assert.ok(0<heel&&heel<.02&&heel<fork&&fork<twig&&twig<leaf&&leaf<1)
  const o={grove:{x:0,y:0,z:0,w:2,h:8,d:2,type:3,wind:.94},c:1,s:0}
  const s={p:{x:0,y:6,z:.31},speed:21}
  const events=new Float32Array(24),drive=crownWind(o.grove,2)
  const point=v=>windPoint({},v,o,drive,2,s,events,.977)
  const centre=[.16,.75,0,1]
  const edges=[[-.13,.75,0,1],[.45,.75,0,1]]
  events.set([1,6,0,1.94,0,0,1,.51])
  const pair=point(Object.assign(centre.slice(),{edges}))
  assert.equal(pair.z,.5*(point(edges[0]).z+point(edges[1]).z))
  assert.ok(Math.abs(pair.z-point(centre).z)>.04)
})

test('The tail checks a glance after a delay, cancelling on a fresh command or strike',()=>{
  const hit={braceUntil:1.25,elapsed:1,braceYaw:-.006,speed:21,brake:0,tuck:.52}
  settleBrush(hit,{})
  assert.equal(Math.abs(hit.braceTurn),0)
  hit.elapsed=1.09
  settleBrush(hit,{})
  assert.ok(hit.braceTurn<-.04&&hit.braceTurn>=-.091)
  for(const input of [{steer:.16},{steer:-1},{vertical:.3},{brake:true},{soar:true},{}]){
    const s={...hit}
    if(!Object.keys(input).length)s.lastHit={at:1.07}
    settleBrush(s,input)
    assert.deepEqual([s.braceUntil,s.braceTurn],[0,0])
  }
  hit.elapsed=1.25
  settleBrush(hit,{})
  assert.equal(hit.braceTurn,0)
})

test('A fast sweep hits the middle or the end of a limb, including parallel motion',()=>{
  const q={x:0,y:0,z:0,u:1,v:0,w:0,radius:.04,dd:1}
  const out={}
  const hit=(x,y,z,dx=0,dy=0,dz=0)=>nearBranch(q,x,y,z,dx,dy,dz,.07,out)
  assert.ok(hit(.25,1,.055,0,-3,0))
  assert.ok(Math.abs(out.depth-.5)<1e-6)
  assert.equal(out.x,.25)
  assert.ok(!hit(.52,1,.12,0,-93,0))
  assert.ok(hit(-1,.02,.039,1.17))
  assert.ok(hit(2.35,-.06,0,-4))
  assert.equal(out.x,1)
  assert.ok(hit(0,.09,.024))
  assert.ok(!hit(1.2,0,0,0,0,1))
  assert.ok(hit(1.08,0,0))
  assert.ok(hit(1.05,.2,-1,0,-.4,2))
})

test('A rebounding limb crosses a still feather, and a retreating one creates no hit',()=>{
  const old={x:-.5,y:-.2,z:0,u:1,v:0,w:0}
  const q={...old,y:.2,radius:.033}
  const out={}
  assert.ok(movingEntry(out,q,old,0,0,0,0,0,0,.067,.025))
  assert.ok(Math.abs(out.entry-.25)<1e-6)
  assert.ok(out.depth>.9999&&Math.abs(out.closing-16)<.001)
  assert.ok(!movingEntry(out,q,old,0,0,0,0,.4,0,.067,.025))
})

test('A rotating branch meets a parallel pass even with a fast remote end',()=>{
  const old={x:0,y:0,z:0,u:0,v:.529779586,w:0}
  const q={x:-.027491944,y:.000302905,z:.016432376,u:.054838965,v:.568675646,w:.027368115,radius:.056400495}
  const out={}
  assert.ok(movingEntry(out,q,old,.163444978,.234671819,.12170196,.047317931,.20372092,-.046658023,.147,1/120))
  assert.ok(Math.abs(out.entry-.082204)<.00002)
  assert.ok(Math.abs(out.depth*(q.radius+.147)-.004896)<.00001)
})

test('The first hit depends on the swept flight path, independent of crown storage order',()=>{
  const branch=z=>({wood:true,root:[.87,0,z],tip:[1.17,0,z],radius:.027})
  for(const reverse of [true,false]){
    const grove=cover(),points=[branch(-.36),branch(.27)]
    if(reverse)points.reverse()
    const shape={points,w:1.4,d:.7,lo:0,hi:.5}
    grove.tree(0,2,0,1.047,.35,[0,0,1,1,1,shape,0])
    const list=grove.query([],0,2,0,3)
    const trees=boughs(),s={elapsed:.2,leafTime:-1,branchTime:-1,p:{x:0,y:2,z:.51},speed:41,dx:0,dy:0,dz:-1.04}
    const contacts=[]
    trees.gather(list,s,.025,2.2)
    trees.sweep(s,[-1,0,0,1,0,0],(s,kind,side,x,y,z)=>contacts.push([kind,side,z]))
    assert.deepEqual(contacts,[['branch',1,.27]])
  }
})

test('A mirrored return stroke can cross a twig between two clear poses',()=>{
  for(const sign of [-1,1]){
    const grove=cover(),trees=boughs()
    const shape={points:[{wood:true,root:[sign*.9,0,0],tip:[sign*1.15,0,0],radius:.028}],w:1.3,d:.45,lo:0,hi:1}
    grove.tree(0,3,0,1.047,.35,[0,0,1,1,1,shape,0])
    const s={elapsed:1,leafTime:-1,branchTime:-1,p:{x:0,y:3,z:0},speed:17,dx:0,dy:0,dz:0}
    const pose=y=>new Float32Array([-1,y,0,1,y,0])
    const seen=[]
    const hit=(s,kind,side,x,y,z,depth,species,net,q)=>seen.push({kind,side,closing:q.closing})
    trees.gather(grove.query([],0,3,0,3),s,.025,4)
    trees.sweep(s,pose(.21),hit)
    trees.sweep(s,pose(-.21),hit)
    assert.equal(seen.length,0)
    trees.begin(s,pose(-.21),.025)
    trees.finish(s,pose(.21),hit)
    assert.equal(seen.length,1)
    assert.equal(seen[0].side,sign)
    assert.ok(Math.abs(seen[0].closing-16.8)<.002)
    trees.begin(s,pose(.1),.025)
    trees.finish(s,pose(.21),hit)
    assert.equal(seen.length,1)
  }
})

test('The crossing angle and thickness govern the load on a checked wrist',()=>{
  const q={x:-.6,y:0,z:0,u:1.2,v:0,w:0,dd:1.44,radius:.052}
  function hit(height){
    const out={}
    assert.ok(nearBranch(q,0,height,.25,0,0,-.5,.048,out))
    return branchEntry(out,q,0,height,.25,0,0,-.5,.048,.025)
  }
  const full=hit(0),graze=hit(.0998)
  assert.ok(Math.abs(full.entry-.3)<.002)
  assert.ok(Math.abs(full.closing-20)<.01)
  assert.ok(graze.closing<1.78)
  assert.ok(branchLoad(full,true)>3*branchLoad(graze,true))
  assert.ok(branchLoad({...full,thickness:.021},true)<branchLoad(full,true))
})

test('Crown spray and wood come from the actual left and right wing joints',()=>{
  const grove=cover()
  const shape={points:[
    {root:[-.9,0,0],tip:[-1.2,0,0],wood:false,radius:.063},
    {root:[1.1,0,0],tip:[1.2,0,0],wood:true,radius:.031}
  ],w:1.2,d:.3,lo:0,hi:1}
  grove.tree(0,10,0,1.047,.35,[0,0,1,1,1,shape,0])
  const list=grove.query([],0,10,0,3).filter(o=>o.grove)
  const brushes=boughs()
  const s={elapsed:.042,leafTime:-1,branchTime:-1,p:{x:0,y:10,z:.25},speed:24,dx:0,dy:0,dz:-.46}
  const rig=new Float32Array(48)
  rig[21]=-1
  rig[45]=1.17
  const results=[]
  const report=(s,kind,side)=>results.push([kind,side])
  brushes.gather(list,s,1/45,.05)
  brushes.sweep(s,rig,report)
  assert.deepEqual(results,[['leaves',-1],['branch',1]])
  rig.fill(0)
  brushes.sweep(s,rig,report)
  assert.equal(results.length,2)
  assert.deepEqual(treeTemplates({models:{}},new Uint8Array()),Array(6).fill(null))
})

test('A replay translates contact time to its own clock and clears old impulses',()=>{
  const frame=new Float32Array(29).fill(8)
  const moments=[{at:.01,kind:'branch'},{at:1,kind:'leaves',x:2,y:4,z:3,vx:-21,vy:0,vz:0,depth:.8},{at:1.1,kind:'vault'}]
  bendHistory(frame,4,{elapsed:1.24,moments},4.24)
  assert.deepEqual([...frame.slice(3,11)],[8,2,4,3,4,-1,0,0])
  assert.ok(frame[11]>.24&&frame[11]<.31)
  assert.ok(frame.slice(12,28).every(x=>x===0))
  moments[1].kind='cloth'
  moments[1].net=true
  bendHistory(frame,4,{elapsed:1.24,moments},4.24)
  assert.equal(frame[11],23)
  bendHistory(frame,4,{elapsed:2.1,moments},8)
  assert.ok(frame.slice(4,28).every(x=>x===0))
  assert.equal(frame[28],8)
})
test('An uneven fishing net clears the same wing under the short part of the hem',()=>{
  const net={x:10.5,z:210,s:-1,c:0,edge:new Float32Array(40).fill(2.11)}
  net.edge.fill(3.34,15,21)
  assert.ok(netReaches(net,11.24,2.8,210,.11))
  assert.ok(!netReaches(net,10.68,2.8,210,.11))
  assert.ok(netReaches(net,10.68,3.38,210,.11))
})
