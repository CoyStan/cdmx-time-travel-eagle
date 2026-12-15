import test from 'node:test'
import assert from 'node:assert/strict'
import {surfaceChoice,launchSurfaces} from '../src/native/surface-launch.js'

test('launch splits the material and lighting passes on Apple with manual overrides for comparisons',()=>{
  assert.equal(surfaceChoice({vendor:'apple'}),'split')
  assert.equal(surfaceChoice({vendor:'unknown',description:'Apple M3 Max'}),'split')
  assert.equal(surfaceChoice({vendor:'Apple',architecture:'metal'},'?materials=full'),'full')
  assert.equal(surfaceChoice({vendor:'apple'},'?materials=portable'),'portable')
  assert.equal(surfaceChoice({vendor:'Other'},'?materials=split'),'split')
  assert.equal(surfaceChoice({vendor:'Other'},'?materials=portable'),'portable')
  assert.equal(surfaceChoice({vendor:'unknown'},'?materials=bogus'),'full')
})

test('a compiler interruption waits for all siblings and restarts the whole material family once',async()=>{
  const info={materials:'full'}
  const sequence=[]
  const result=await launchSurfaces(info,path=>{
    sequence.push(path)
    if(path==='full')return {
      city:Promise.reject(new Error('RenderPipelineMTL compilation interrupted after multiple retries')),
      geometry:new Promise((resolve)=>setImmediate(()=>{sequence.push('drained');resolve(1)})),
      mirror:Promise.reject(Object.assign(new Error('driver compilation'),{reason:'internal'}))
    }
    return {city:Promise.resolve(2),geometry:false,mirror:Promise.resolve(3)}
  })
  assert.deepEqual(result,[2,false,3])
  assert.deepEqual(sequence,['full','drained','portable'])
  assert.equal(info.materials,'portable')
  assert.deepEqual(info.surfaceFallback.map(x=>x.pipeline),['city','mirror'])
})

test('a validation error or an unrelated error never retries a shader',async()=>{
  for(const reason of [new Error('missing layout'),Object.assign(new Error('XPC_ERROR_CONNECTION_INTERRUPTED'),{reason:'validation'})]){
    const info={materials:'full'}
    await assert.rejects(launchSurfaces(info,()=>({
      a:Promise.reject(new Error('XPC_ERROR_CONNECTION_INTERRUPTED')),
      b:Promise.reject(reason)
    })),e=>e===reason)
    assert.equal(info.materials,'full')
    assert.equal(info.surfaceFallback,undefined)
  }
})

test('a second internal failure is propagated instead of retrying indefinitely',async()=>{
  const info={materials:'full'}
  const sequence=[]
  await assert.rejects(launchSurfaces(info,path=>{
    sequence.push(path)
    return {city:Promise.reject(new Error('XPC_ERROR_CONNECTION_INTERRUPTED at '+path))}
  }),/at portable/)
  assert.deepEqual(sequence,['full','portable'])
})
