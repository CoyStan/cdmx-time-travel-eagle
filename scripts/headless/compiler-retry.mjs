// Exercise the standalone's failure path without requiring a broken
// driver. This is a simulation under the isolated Dawn null adapter.
import {strict as assert} from 'node:assert'
import {open} from './player.mjs'

const calls=[]
const split=process.argv.includes('--split')
const affected=split?['lightWing','mirrorTown']:['Sunlit city','City mirror']
try{
  const page=await open({file:process.env.STANDALONE,observe(){
    location.searchParams.set('materials',split?'split':'full')
    const run=GPUDevice.prototype.createRenderPipelineAsync
    GPUDevice.prototype.createRenderPipelineAsync=function(descriptor){
      const {label,fragment}=descriptor
      if(['opaque','reflected','atlasPaint','lightTown','lightWing','lightHills','mirrorTown','mirrorWing','mirrorHills'].includes(fragment?.entryPoint)){
        const portable=fragment.module.label.includes('Portable')
        calls.push({label,portable})
        if(!portable&&affected.includes(label)){
          const error=new Error('Simulated RenderPipelineMTL compilation interrupted, XPC_ERROR_CONNECTION_INTERRUPTED')
          return Promise.reject(Object.assign(error,{reason:'internal'}))
        }
      }
      return run.call(this,descriptor)
    }
  }})
  const {press,down,up,draw,s,game}=page
  assert.equal(game.info.materials,'portable')
  assert.deepEqual(game.info.surfaceFallback.map(x=>x.pipeline),split?['Wing light','Town reflection']:affected)
  const original=calls.filter(c=>!c.portable).map(c=>c.label)
  assert.ok(original.length>=5)
  const retry=calls.filter(c=>c.portable).map(c=>c.label)
  if(split){
    assert.ok(original.includes('lightWing')&&original.includes('mirrorTown'))
    assert.ok(retry.includes('Visible fibres')&&retry.includes('City mirror'))
    assert.equal(game.info.lighting,'forward')
    assert.ok(!game.info.materialBytes)
  }else assert.deepEqual(retry,original)
  press('Space');down('ShiftLeft')
  for(let i=0;i<180;i++){
    if(i===20)down('KeyD')
    if(i===42){up('KeyD');down('KeyA')}
    if(i===84)up('KeyA')
    draw()
  }
  assert.equal(s.manual,true)
  assert.ok(s.distance>52)
  const report=await page.close()
  console.log(JSON.stringify({simulated:true,calls,distance:s.distance,report},null,2))
  process.exit(0)
}catch(error){
  console.error(error.stack.slice(0,1600))
  process.exit(1)
}
