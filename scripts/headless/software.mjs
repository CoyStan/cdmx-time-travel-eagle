import {create,globals,software} from './dawn.mjs'
if(!software)throw Error('Use the isolated SwiftShader environment with EAGLE_SOFTWARE=1')
Object.assign(globalThis,globals)
const gpu=create(['backend=vulkan'])
for(const fallback of [false,true]){
 try{
 const adapter=await gpu.requestAdapter({forceFallbackAdapter:fallback})
 if(!adapter){console.log('no vulkan adapter', {fallback});continue}
 console.log('Vulkan',adapter.info.vendor,adapter.info.architecture,adapter.info.description,adapter.limits.maxSampledTexturesPerShaderStage,[...adapter.features])
 const device=await adapter.requestDevice()
 const module=device.createShaderModule({code:'@compute @workgroup_size(1) fn check() {}'})
 console.log('wgsl',(await module.getCompilationInfo()).messages)
 device.destroy()
 } catch(e){console.log(e.message)}
}
