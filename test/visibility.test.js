import test from 'node:test'
import assert from 'node:assert/strict'
import {visibilityRanges} from '../src/native/levels.js'

test('Family can collapse into any GPU level without overlapping the next draw',()=>{
  const batches=[
    ['city',631],['actor110',31],['actor114',0],['actor34',3],
    ['actor111',19],['actor112',23],['actor113',14],['plate',993]
  ]
  const models=batches.map(([name,capacity],id)=>({name,id,ne:9*id,capacity,v:id*762,e:id*32}))
  const {count,list,slots,live}=visibilityRanges(models)
  const ids=[1,2,4,5,6]
  let cursor=0
  for(const m of models){
    const offset=5*m.id
    assert.deepEqual([...slots.slice(offset,offset+5)],[m.ne,0,m.e,m.v,cursor])
    assert.equal(live.has(m.id),ids.includes(m.id))
    if(live.has(m.id)){
      assert.deepEqual([...list.slice(8*m.id,8*m.id+6)],[1,...ids])
      cursor+=31+19+23+14
    }else{
      assert.equal(list[8*m.id],0)
      cursor+=m.capacity
    }
  }
  assert.equal(count,cursor)
})

test('Mixed actor draws retain every triangle and share one instance stream',async()=>{
  const {groupSurfaces}=await import('../src/native/levels.js')
  const models=[{name:'unused',id:0,behavior:0,nv:1,v:0,ne:3,e:0,capacity:7},
    {name:'silk',id:1,behavior:11,v:1,nv:9,e:3,ne:9,capacity:41},
    {name:'other',id:2,behavior:0,v:10,nv:1,e:12,ne:3,capacity:29}]
  const vertex=new Uint8Array(11*40),index=new Uint32Array([0,0,0,0,1,2,3,4,5,6,7,8,0,0,0])
  for(let i=1;i<=3;i++)vertex[40*i+27]=21
  vertex[40*9+27]=52
  groupSurfaces(models,vertex,index)
  assert.deepEqual([...index],[0,0,0,3,4,5,0,1,2,6,7,8,0,0,0])
  const {count,list,slots}=visibilityRanges(models)
  assert.equal(count,77)
  assert.equal(models[1].separate,3)
  assert.equal(list[14],3)
  assert.deepEqual([...slots.slice(15)],[3,0,3,1,7,6,0,6,1,7])
  assert.deepEqual([...slots.slice(5,15)],[9,0,3,1,7,3,0,12,10,48])
})
