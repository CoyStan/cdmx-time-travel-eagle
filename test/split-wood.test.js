import test from 'node:test'
import assert from 'node:assert/strict'
import {cleave,sapwood} from '../src/native/split-wood.js'
import {flotsam,releasedItem,piecePose,launchPieces} from '../src/native/flotsam.js'
import {transfer} from '../src/native/hulls.js'
import {cargoPose,clearCargo,jettison} from '../src/native/cargo.js'

test('wet splinters have finite end grain, a longitudinal chart and a torn tip',()=>{
  for(let j=0;j<35;j++){
    const faces=[],replay=[]
    cleave(j,.028,.332,p=>faces.push(p))
    cleave(j,.028,.332,p=>replay.push(p))
    assert.deepEqual(faces,replay)
    assert.ok(faces.length>=18)
    assert.equal(faces.filter(p=>p[0][13]===56).length,2)
    for(const a of faces.flat()){
      assert.equal(a.length,18)
      assert.ok(a.every(Number.isFinite))
      assert.ok(Math.abs(Math.hypot(...a.slice(3,6))-127)<1e-5)
      assert.ok([4,55,56].includes(a[13]))
      assert.ok(a.slice(9,12).every(k=>k>=0&&k<=255))
    }
  }
})
test('only true timber cuts acquire thickness',()=>{
  const seam=[[0,0,1,.1]]
  for(const id of [55,56,75,109,100,4,0,47,48,49,91,23]){
    const faces=[]
    const make=(x,z)=>[x,.1,z,0,127,0,0,0,0,182,137,107,0,id,239,239,239,239]
    const a=make(.4,-.2),b=make(.4,.1),c=make(-.19,.1)
    sapwood([a,b,c],seam,false,p=>faces.push(p))
    if([0,47,48,49,91,23].includes(id))assert.equal(faces.length,0)
    else{
      assert.ok(faces.length>=20)
      assert.ok(faces.flat().some(q=>q[1]<.06))
    }
    const none=[]
    sapwood([a,b,c],[[0,0,1,-.08]],true,p=>none.push(p))
    assert.equal(none.length,0)
  }
})
function fall(kind=1){
  const b={kind,id:8,x:8.3,z:2.1,size:.941,speed:1.311,moving:.81,spin:-.224,a:.11}
  const s={elapsed:4.67}
  clearCargo(s)
  const q=b.hull=transfer(b,8.2,.421,4.8,.43,-2.,-23.6,23.62)
  Object.assign(q,{flip:true,split:true,period:.659,at:s.elapsed,kick:1,roll:1.2,id:7})
  const e={cx:b.x,cz:b.z,at:q.at,craft:b.id,model:'dugout'+kind+'1',seed:441,force:.91,
    heading:b.a,size:b.size,speed:23.62,vx:.43,vz:-23.6,cruise:q.cruise,x:8.2,y:.42,z:4.8,
    length:6.11,width:1.091,deck:.481}
  jettison(s,b,q)
  return {b,s,q,e}
}
test('all nine island cargoes move continuously from heeling deck to their live water trajectories',()=>{
  for(let k=0;k<9;k++){
    const {b,q,e}=fall(k)
    for(const item of b.cargo.items){
      const before=new Float64Array(20),at=new Float64Array(20),after=new Float64Array(20)
      releasedItem(before,0,item,q,null,e,item.start-1e-8)
      cargoPose(at,0,item,item.start)
      assert.ok(before.every((x,i)=>Math.abs(x-at[i])<.00001))
      for(const dt of [.001,.18,item.water,item.water+.17,item.life+.03]){
        const now=item.start+dt
        releasedItem(after,0,item,q,null,e,now)
        cargoPose(at,0,item,now)
        assert.deepEqual(after,at)
      }
    }
  }
})
test('a wreck fills both pose slots. Unavailable cargo falls back to its parent plank',()=>{
  const {b,s,q,e}=fall(2)
  const groups=[{kind:'wood',span:[.5,.2,1.5],centre:[.15,.42,.11]}]
  const tag='broken/'+e.model
  const cargo=[{item:0,parent:0},{item:1,parent:0}]
  const values=new Float32Array(120)
  const pack={brokenFleet:{[e.model]:{groups,cargo,tag}}}
  const render=flotsam({pack,reserve(){},place(){return 21},fragments(h,n){
    assert.equal(h,21);assert.equal(n,6);return {values,start:0}
  }})
  s.wrecks=new Map([[b.id,e]])
  const camera={position:{x:b.x,y:1,z:b.z}}
  render(s,camera)
  s.elapsed+=.03
  render(s,camera)
  const expected=new Float32Array(120)
  const p=launchPieces(e,groups)[0]
  for(let i=0;i<2;i++){
    const now=s.elapsed-.03*i
    piecePose(expected,20*i,p,now-q.at)
    releasedItem(expected,40+20*i,b.cargo.items[0],q,p,e,now)
    releasedItem(expected,80+20*i,b.cargo.items[1],q,p,e,now)
  }
  assert.deepEqual(values,expected)
  s.freight.clear()
  render(s,camera)
  assert.deepEqual(values.slice(40,80),values.slice(0,40))
  assert.deepEqual(values.slice(80,120),values.slice(0,40))
})
