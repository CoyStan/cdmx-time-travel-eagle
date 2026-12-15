import test from 'node:test'
import assert from 'node:assert/strict'
import {surfaceChoice,launchSurfaces,pipelineCompiler,rendererPreparation,portableURL,recoveryURL} from '../src/native/surface-launch.js'

test('Apple starts with compact shaders even when the adapter name is hidden',()=>{
  assert.equal(surfaceChoice({vendor:'apple'}),'portable')
  assert.equal(surfaceChoice({vendor:'unknown',description:'Apple M3 Max'}),'portable')
  assert.equal(surfaceChoice({vendor:'unknown',platform:'MacIntel'}),'portable')
  assert.equal(surfaceChoice({architecture:'metal-3'}),'portable')
  assert.equal(surfaceChoice({platform:'macOS'}),'portable')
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
  for(const reason of [new Error('missing layout'),Object.assign(new Error('invalid texture binding'),{reason:'validation'})]){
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

const xpc=()=>Object.assign(new Error('ShaderModuleMTL: Unable to create library object: Compilation failed due to an interrupted connection: XPC_ERROR_CONNECTION_INTERRUPTED'),{reason:'validation'})

test('the driver can wrap an interrupted compiler in a validation error',async()=>{
  const info={materials:'split'}
  const result=await launchSurfaces(info,path=>path==='split'
    ?{wing:Promise.reject(xpc())}:{compact:Promise.resolve('ok')})
  assert.deepEqual(result,['ok'])
  assert.equal(info.materials,'portable')
})

test('compact graphics compile one pipeline at a time and retry only the interrupted one',async()=>{
  const calls=[],info={materials:'portable'}
  const device={async createRenderPipelineAsync({label}){
    calls.push(label)
    await new Promise(resolve=>setImmediate(resolve))
    if(calls.length===1)throw xpc()
    calls.push('done')
    return label
  }}
  const compile=pipelineCompiler(device,info,async ms=>calls.push(ms))
  const result=await Promise.all([compile({label:'Lake'}),compile({label:'Sky'})])
  assert.deepEqual(result,['Lake','Sky'])
  assert.deepEqual(calls,['Lake',350,'Lake','done','Sky','done'])
  assert.equal(info.compilerRetries[0].label,'Lake')
})

test('persistent and unrelated errors propagate without indefinite pipeline retries',async()=>{
  for(const [error,expected] of [[xpc(),2],[new Error('Invalid binding'),1]]){
    let attempts=0
    const device={async createRenderPipelineAsync(){attempts++;throw error}}
    const compile=pipelineCompiler(device,{materials:'portable'},async()=>{})
    await assert.rejects(compile({label:'Lake'}),e=>e===error)
    assert.equal(attempts,expected)
  }
})

test('a dead Metal device gets one fresh portable page with the route preserved',()=>{
  const page='https://example.org/cdmx-eagle/?sun=low&materials=split#game'
  const next='https://example.org/cdmx-eagle/?sun=low&materials=portable&graphicsRetry=1#game'
  assert.equal(portableURL(page),next)
  for(const error of [xpc(),'GPU device lost. Unknown','A valid external Instance reference no longer exists.',
    'Cannot access a hardware WebGPU adapter.','GPU process exited unexpectedly']){
    assert.equal(recoveryURL(page,error),next)
    assert.equal(recoveryURL(next,error),null)
  }
  assert.equal(recoveryURL(page,new Error('Invalid binding')),null)
  assert.equal(recoveryURL('file:///index.html',xpc()),null)
  assert.equal(recoveryURL('https://example.org/?review',xpc()),null)
})

test('prepared graphics build during loading and consume each scene exactly once',async()=>{
  const calls=[]
  const renders=rendererPreparation(async(gpu,ready)=>{
    calls.push(gpu.name)
    return (await ready).city
  })
  const gpu={name:'one'},other={name:'two'}
  renders.prepare(gpu)
  renders.prepare(gpu)
  renders.prepare(other)
  assert.deepEqual(calls,['one','two'])
  assert.equal(await renders.start(other,{city:12}),12)
  assert.equal(await renders.start(gpu,{city:13}),13)
  assert.deepEqual(calls,['one','two'])
  // An offline capture may start without explicitly preparing.
  assert.equal(await renders.start(gpu,{city:14}),14)
  assert.deepEqual(calls,['one','two','one'])
})

test('an early driver failure is held until game startup can recover it',async()=>{
  const failure=xpc(),gpu={}
  const renders=rendererPreparation(async()=>{throw failure})
  renders.prepare(gpu)
  await new Promise(resolve=>setImmediate(resolve))
  await assert.rejects(renders.start(gpu,{}),error=>error===failure)
})

test('compact compiler drains other jobs before serial Metal recovery',async()=>{
  let active=0,maximum=0
  const calls=[],info={materials:'portable',preparation:{pipelines:[]}}
  const device={async createRenderPipelineAsync({label}){
    const first=!calls.length
    calls.push(label)
    maximum=Math.max(maximum,++active)
    // Keep all three requests in flight before interrupting the first.
    await new Promise(resolve=>setImmediate(resolve))
    active--
    if(first)throw xpc()
    return label
  }}
  const compile=pipelineCompiler(device,info,async ms=>{
    assert.equal(ms,350)
    assert.equal(active,0)
  },3)
  const labels=['A','B','C','D','E','F']
  assert.deepEqual(await Promise.all(labels.map(label=>compile({label}))),labels)
  assert.equal(maximum,3)
  assert.deepEqual(calls,['A','B','C','A','D','E','F'])
  assert.deepEqual(info.compilerRetries.map(row=>row.label),['A'])
})

test('parallel compact jobs fill the next slot as soon as one finishes',async()=>{
  let resume
  const first=new Promise(resolve=>{resume=resolve})
  const info={materials:'portable'}
  const calls=[]
  const device={async createRenderPipelineAsync({label}){
    calls.push(label)
    if(label==='A')await first
    return label
  }}
  const compile=pipelineCompiler(device,info,undefined,2)
  const a=compile({label:'A'}),b=compile({label:'B'}),c=compile({label:'C'})
  assert.deepEqual(calls,['A','B'])
  assert.equal(await c,'C')
  assert.deepEqual(calls,['A','B','C'])
  resume()
  assert.deepEqual(await Promise.all([a,b]),['A','B'])
})
