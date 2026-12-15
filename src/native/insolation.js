import kernel from './shaders/insolation.wgsl?raw'
import {sunlight} from './surface-light.js'

// A single condensate field. Trace it once, through the selected sun,
// before the first sky and its reflection are exposed. Discard the
// intermediate sheared columns after the upload command has finished.
export async function weatherLight(gpu,cmd,sky,mass,stationKm){
 const direction=sunlight(globalThis.location?.search)
 if(!(direction[1]>.05&&Math.abs(Math.hypot(...direction)-1)<1e-5))throw Error('Invalid cloud illumination')
 const {device}=gpu,side=384,n=side*side*48
 const packed=mass.byteLength===n
 if(!packed&&mass.byteLength!==n*4+388*388*4)throw Error('Incomplete weather field')
 const src=GPUTextureUsage.TEXTURE_BINDING,write=GPUTextureUsage.STORAGE_BINDING
 const layer=(label,format,usage)=>device.createTexture({label,size:[side,side,48],dimension:'3d',format,usage})
 const fluid=layer('Condensate',packed?'r8unorm':'rgba8unorm',src|GPUTextureUsage.COPY_DST)
 const shear=layer('Solar column integral','rgba8unorm',src|write)
 const weather=layer('Cloud scattering at local solar elevation','rgba8unorm',src|write)
 const image=(label,w,h,format='rgba8unorm',usage=GPUTextureUsage.COPY_SRC)=>device.createTexture({label,size:[w,h],format,usage:write|usage})
 const integral=image('Sunshine and vertical opening',side,side,'rgba16float',src)
 const disc=image('Finite solar disc',388,388)
 const upper=image('Clear sky above the inversion',384,256)
 const linear=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'clamp-to-edge',magFilter:'linear',minFilter:'linear'})
 device.queue.writeTexture({texture:fluid},mass,{bytesPerRow:(packed?1:4)*side,rowsPerImage:side},[side,side,48])
 const source=kernel.replace('SOLAR_DIRECTION',Array.from(direction,x=>x.toFixed(9)).join(',')).replace('STATION_HEIGHT',stationKm.toFixed(4))
 const module=await gpu.shader('Morning and afternoon atmosphere',source)
 const stage=async (label,entryPoint,bindings,groups)=>{
   const pipe=await device.createComputePipelineAsync({label,layout:'auto',compute:{module,entryPoint}})
   const entries=bindings.map(([binding,res])=>({binding,resource:res===linear?res:res.createView()}))
   const group=device.createBindGroup({label,layout:pipe.getBindGroupLayout(0),entries})
   return ()=>{
     const pass=cmd.beginComputePass({label})
     pass.setPipeline(pipe)
     pass.setBindGroup(0,group)
     pass.dispatchWorkgroups(...groups)
     pass.end()
   }
 }
 const work=await Promise.all([
   stage('Inclined solar path','solarColumns',[[0,fluid],[1,linear],[2,shear],[3,integral]],[48,48]),
   stage('Light on the moving deck','cloudIrradiance',[[1,linear],[4,shear],[5,weather]],[48,48,48]),
   stage('Solar footprint','sunCone',[[1,linear],[6,integral],[7,disc]],[49,49]),
   stage('Upper atmosphere','airColumn',[[8,upper]],[48,32])
 ])
 for(const encode of work)encode()
 cmd.copyTextureToTexture({texture:disc},{texture:sky,origin:[2048,2560]},[388,388])
 cmd.copyTextureToTexture({texture:upper},{texture:sky,origin:[0,2704]},[384,256])
 gpu.info.weather={sun:Array.from(direction),densityBytes:mass.byteLength,columns:side*side}
 return {weather,release(){for(const t of [fluid,shear,integral,disc,upper])t.destroy()}}
}
