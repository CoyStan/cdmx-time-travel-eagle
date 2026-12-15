import {create,globals} from 'webgpu'
Object.assign(globalThis,globals)
for(const backend of ['metal','null']){
 const gpu=create(['backend='+backend])
 const adapter=await gpu.requestAdapter()
 console.log(backend,adapter?.info?.architecture,adapter?.info?.description,adapter?.limits.maxSampledTexturesPerShaderStage,adapter?[...adapter.features]:null)
 if(!adapter)continue
 const device=await adapter.requestDevice()
 const module=device.createShaderModule({code:'@compute @workgroup_size(1) fn check() {}'})
 console.log('wgsl',(await module.getCompilationInfo()).messages)
 device.destroy()
}
