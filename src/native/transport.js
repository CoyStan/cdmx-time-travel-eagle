import voxelCode from './shaders/volume.wgsl?raw'
import splatCode from './shaders/injection.wgsl?raw'
import gatherCode from './shaders/gather.wgsl?raw'

import {zones,volumeClip} from './volumes.js'

const f=v=>Number(v).toFixed(6)
const vec=a=>'vec3f('+a.map(f).join(',')+')'
export const boundaries=zones.map(({name,origin,span,rise})=>
  'const '+name+'Start='+vec(origin)+';\nconst '+name+'Span='+vec([span,span,rise])+';\n').join('')
const cells=({grid:[w,h]})=>w*w*h
export async function transport(gpu,globals,materials,attributes,frame,rig,sceneReady){
  const {device,buffer,tex,shader,layout,pipelineLayout,group,info}=gpu
  const C=GPUShaderStage.COMPUTE,F=GPUShaderStage.FRAGMENT,V=GPUShaderStage.VERTEX
  const field=(label,w,h,layers=3)=>device.createTexture({label,size:[w,w,h*layers],dimension:'3d',format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
  const linear=device.createSampler({minFilter:'linear',magFilter:'linear'})
  const [project,trace]=await Promise.all([
    shader('Material injection',frame+voxelCode+rig+splatCode),
    shader('Voxel sunlight transport',frame+voxelCode+gatherCode)
  ])
  const fill=layout('Surface radiance',[[F,'depth'],[F,'storage'],[F|V,'uniform']])
  const out=[C,'write-only',{format:'rgba8unorm',viewDimension:'3d'}]
  const src=[C,'float',{viewDimension:'3d'}]
  const collect=layout('Indirect light probes',[[C,'read-only-storage'],out,src,[C,'filtering'],[C,'uniform']])
  const raster=pipelineLayout(globals,materials,fill)
  const [seed,gather,...splats]=await Promise.all([
    ...[0,1].map(iteration=>device.createComputePipelineAsync({
      label:'Diffuse bounce '+(iteration+1),layout:pipelineLayout(globals,collect),
      compute:{module:trace,entryPoint:'gather',constants:{iteration,samples:iteration?52:24}}})),
    ...['overhead','east','south'].map(entryPoint=>device.createRenderPipelineAsync({
      label:'Splat '+entryPoint,layout:raster,vertex:{module:project,entryPoint,buffers:attributes},
      fragment:{module:project,entryPoint:'inject',targets:[{format:'r8unorm',writeMask:0}]},
      primitive:{topology:'triangle-list',cullMode:'none'}
    }))
  ])
  // Don't compete for the hundreds of MB used by the mesh and texture uploads.
  await sceneReady
  const scratch=buffer('Static surface cells',Math.max(...zones.map(cells))*4,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const dummy=field('Black environment',1,1)
  const temporary=[dummy,scratch]
  const views=zones.map(({name,origin,grid:[nx,nz],width,slices,span,rise,seed:[w,h]},index)=>{
    const edge=span/nx
    const packet=new Float32Array([...origin,edge,1/span,1/span,1/rise,0,nx,nx,nz,index])
    const region=buffer(name+' volume constants',packet,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    const low=field(name+' first scattering',w,h),final=field(name+' sky, bounce, direction',width,slices,4)
    const seeds=group(name+' first bounce',collect,[scratch,low,dummy,linear,region])
    const probes=group(name+' probe fields',collect,[scratch,final,low,linear,region])
    const rt=tex(name+' voxel coverage scratch',nx*2,nx*2,'r8unorm')
    const sideRT=tex(name+' side scratch',nx*2,nz*3,'r8unorm')
    temporary.push(rt,sideRT,region,low)
    return {name,rt,sideRT,final,seeds,probes,region,bytes:16*width*width*slices}
  })
  async function bake(cmd,height,sun,timers,submit){
    for(const [idx,{name,rt,sideRT,seeds,probes,region}] of views.entries()){
      // The height pass already has the island visible. Reuse its
      // compacted draw list and storage, then narrow to each district.
      if(idx){
        height.subset.crop(cmd,volumeClip(zones[idx]),temporary)
        cmd.clearBuffer(scratch,0,cells(zones[idx])*4)
      }
      const exposed=group('Static surface volume',fill,[sun,scratch,region])
      for(let j=0;j<3;j++){
        const target=j===0?rt:sideRT
        const title=name+' '+['Top','Across','Along'][j]
        const pass=cmd.beginRenderPass({label:'Voxelise '+title,...timers.mark(title),colorAttachments:[
          {view:target.createView(),loadOp:'clear',storeOp:'discard'}]})
        pass.setPipeline(splats[j]);pass.setBindGroup(0,height.header);pass.setBindGroup(2,exposed)
        height.subset.draw(pass);pass.end()
      }
      cmd=await submit(cmd,name+' surfaces')
      const {width,slices,seed:[w,h]}=zones[idx]
      for(const [label,pipeline,bindings,n,m] of [['First bounce',seed,seeds,w,h],['Gather',gather,probes,width,slices]]){
        // Bound an uninterrupted dispatch on a shared GPU. The same
        // probes see the same rays across batch boundaries. The second
        // bounce waits for all slices of the seed volume to be visible.
        const chunk=Math.max(1,Math.floor((pipeline===seed?705000:384000)/(n*n)))
        for(let z=0;z<m;z+=chunk){
          gpu.write(region,new Float32Array([z]),28)
          const pass=cmd.beginComputePass({label:name+' '+label,...timers.mark(name+' '+label)})
          pass.setPipeline(pipeline);pass.setBindGroup(0,height.header);pass.setBindGroup(1,bindings)
          pass.dispatchWorkgroups(n/8,n/8,Math.min(chunk,m-z));pass.end()
          cmd=await submit(cmd,name+' '+label+' '+z)
        }
      }
    }
    info.probes={zones,skyHarmonics:9,solarFraction:true,bytes:views.reduce((n,v)=>n+v.bytes,0),bounces:2}
    return cmd
  }
  function release(){for(const t of temporary)t.destroy()}
  return {bake,release,fields:views.map(v=>v.final)}
}
