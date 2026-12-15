import {test} from 'node:test'
import assert from 'node:assert/strict'
import {favours} from '../src/native/favours.js'
import {sprig} from '../src/native/sprigs.js'
import {burden} from '../src/native/loads.js'

function bench(city) {
  const calls=[],budget={}
  const names=['flowers','reed','sash','petal']
  const models=Object.fromEntries(names.map(k=>['courts_plucked_'+k,{passMask:0}]))
  const render=favours({pack:{models},reserve(k,n){budget[k]=n},place(...v){calls.push(v)}},city,{})
  return {budget,draw(s={}){
    calls.length=0
    render({elapsed:.34,...s},{position:{x:0,y:2,z:0}})
    for(const k in models)assert.ok(calls.filter(a=>a[0]===k).length<=budget[k])
    return calls.slice()
  }}
}
const person=(kind,more)=>({walker:true,lane:true,kind,id:1,size:1.023,width:1,drawA:.688,
  drawX:-2.31,drawZ:4.26,y:1.44,motion:[6,0,4.347],stop:0,flinch:.83,behavior:.41,disturbance:.82,...more})
test('The tied stem overlaps the reed socket as the shoulders turn and duck',()=>{
  for(const kind of [0,6,7])for(const size of [.87,1.14])for(const flinch of [-.89,0,.97]){
    const p=person(kind,{size,flinch})
    const {draw}=bench({nearby:[p]})
    const grip=sprig(p,false)
    const [rod,flowers]=draw()
    assert.equal(rod[0],'courts_plucked_reed')
    assert.equal(flowers[0],'courts_plucked_flowers')
    assert.deepEqual(flowers.slice(1,5),[grip.x,grip.y,grip.z,grip.a])
    for(const k of [1,3,4,9,10])assert.equal(rod[k],flowers[k])
    assert.ok(rod[2]>flowers[2]-.127*size)
    assert.ok(rod[2]-rod[6]<burden(p).high-.25*size)
    assert.deepEqual(draw({taken:new Set([1])}),[])
    assert.deepEqual(draw({parcels:new Map([[1,{}]])}),[])
  }
})
test('Boat and carrier mounts share the same fixed instance budget',()=>{
  const nearby=Array.from({length:202},(_,j)=>person(j%2?0:6,{id:j+1}))
  const boats=Array.from({length:98},(_,j)=>({id:j+401,x:j*.11,z:2,angle:.72,deck:.4,length:5,width:1.1}))
  const {draw}=bench({boats,sighted:nearby})
  const calls=draw()
  assert.equal(calls.filter(a=>a[0]==='courts_plucked_reed').length,162)
  assert.equal(calls.filter(a=>a[0]==='courts_plucked_flowers').length,162)
  const taken=new Set(boats.map(b=>b.id))
  const left=draw({taken})
  assert.equal(left.filter(a=>a[0]==='courts_plucked_reed').length,162)
  assert.equal(left.filter(a=>a[0]==='courts_plucked_flowers').length,68)
})
