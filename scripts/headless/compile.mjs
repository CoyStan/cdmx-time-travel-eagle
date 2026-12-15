// Validate every visible surface variant locally before packaging the art.
// This creates no canvas or media context. Full draws are checked separately.
import {registerHooks} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
import {create,globals,backend} from './dawn.mjs'
import {cueLayout} from '../../src/native/cue.js'
import {millCode} from '../../src/native/ranges.js'
registerHooks({load(url,context,next){
  if(!url.endsWith('.wgsl?raw'))return next(url,context)
  const raw=readFileSync(new URL(url),'utf8')
  return {format:'module',shortCircuit:true,source:'export default '+JSON.stringify(raw)}
}})
const raw=file=>readFileSync('src/native/shaders/'+file+'.wgsl','utf8')
const {canalWGSL}=await import('../../src/native/canal.js')
const {boundaries}=await import('../../src/native/transport.js')
const {surfacePrograms}=await import('../../src/native/engine.js')
const {atmosphereCode}=await import('../../src/native/weather.js')
const {refocusCode}=await import('../../src/native/refocus.js')
const {dustCode}=await import('../../src/native/footdust.js')
const {wetCode}=await import('../../src/native/dew.js')
const {bladeCode}=await import('../../src/native/blade.js')
const {computeCode}=await import('./walkers.mjs')
const {birdSource}=await import('./bird-stage.mjs')
Object.assign(globalThis,globals)
const gpu=create(['backend='+backend])
const adapter=await gpu.requestAdapter()
const requiredFeatures=['clip-distances'].filter(f=>adapter.features.has(f))
const device=await adapter.requestDevice({requiredFeatures})
const frame=raw('frame')+raw('skydome')
const programs=[
  ['walker probes',computeCode()],['wing probes',birdSource()],
  ['crowd',cueLayout+['oar','likeness','actors','recovery','trade'].map(raw).join('')+millCode+raw('cooking')],
  ['passers',cueLayout+raw('passers')],['visibility',raw('cull')],['dust',dustCode],
  ['vanes',wetCode(6144)],['water contact',bladeCode(6144,768)],
  ['sky',frame+raw('skylight')],['air',frame+boundaries+raw('surface-light')+raw('compass')+raw('light')+atmosphereCode],
  ['indirect light',frame+raw('volume')+raw('gather')],
  ['submerged light',frame+refocusCode],['Water contact field',raw('water-contact')],
  ...['temporal','film','reuse','nearby','contact','airlight','convection','climate','coating','sun-return','lee','lake-spectrum'].map(name=>[name,frame+raw(name)])
]
for(const compact of [false,true]){
  for(const clip of [false,requiredFeatures.length>0]){
    const {modules,rig}=surfacePrograms(compact,clip)
    const type=(compact?'compact ':'full ')+(clip?'clip ':'')
    programs.push(...modules.map(([name,code])=>[type+name,code]))
    programs.push([type+'offline visibility',surfacePrograms(compact,clip,true).modules[1][1]])
    programs.push(...surfacePrograms(compact,clip,false,'portable').modules.slice(0,2).map(([name,code])=>[type+name,code]))
    programs.push([type+'portable visibility',surfacePrograms(compact,clip,true,'portable').modules[1][1]])
    programs.push(...surfacePrograms(compact,clip,false,'split').modules.slice(0,2).map(([name,code])=>[type+name,code]))
    programs.push([type+'bake',frame+canalWGSL+raw('volume')+rig+raw('injection')])
  }
}
const results=[]
for(const [label,code] of programs){
  device.pushErrorScope('validation')
  const module=device.createShaderModule({label,code})
  const info=await module.getCompilationInfo()
  const error=await device.popErrorScope()
  const lines=code.split('\n')
  const messages=info.messages.map(m=>[m.type,m.lineNum,m.linePos,m.message,lines[m.lineNum-1]])
  results.push({label,lines:lines.length,messages,error:error?.message})
  if(error||messages.some(m=>m[0]==='error'))console.error(label,messages.slice(0,3))
}
const errors=results.filter(r=>r.error||r.messages.some(m=>m[0]==='error'))
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({backend,requiredFeatures,results},null,2))
console.log(backend,results.length,'shader programs,',errors.length,'failed')
device.destroy()
process.exit(errors.length?1:0)
