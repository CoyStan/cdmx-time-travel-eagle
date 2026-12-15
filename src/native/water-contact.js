import code from './shaders/water-contact.wgsl?raw'

// A view looking up at the solids just above and below the water. Its
// long axis is vertical. Snap to eight texels and keep the tilt fixed
// even while the eye rolls. This measures the real moving hulls.
export async function waterContact(gpu,maps,view){
  const {device,shader,group,layout,pipelineLayout}=gpu
  const C=GPUShaderStage.COMPUTE
  const field=device.createTexture({label:'Contact along the waterline',size:[1024,1024],format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  const io=layout('Under surfaces',[[C,'depth'],[C,'write-only',{format:'rgba8unorm'}]])
  const bindings=group('Under surfaces',io,[view.depth,field])
  const module=await shader('Measured shore occlusion',code)
  const pipeline=await device.createComputePipelineAsync({label:'Waterline aperture',layout:pipelineLayout(io),
    compute:{module,entryPoint:'occlusion'}})
  const clip=new Float32Array([1/16,0,0,0,0,0,1/3.5,0,0,-1/16,0,0,0,0,1.11/3.5,1])
  return (cmd,camera,timers,full=true)=>{
    // The same texel footprint on both settings. High follows just the
    // nearby part of the channel where the camera resolves that footprint.
    const ahead=full?6:4
    const width=full?1024:576
    const radius=width/64
    clip[0]=1/radius
    clip[9]=-1/radius
    const eye=camera.position
    const mat=camera.matrix
    clip[12]=-Math.floor(4*(eye.x+ahead*mat[3])+.5)/(4*radius)
    clip[13]= Math.floor(4*(eye.z+ahead*mat[11])+.5)/(4*radius)
    view.cast(cmd,clip,.751,width)
    const pass=cmd.beginComputePass({label:'Canal contact',...timers.mark('Canal contact')})
    pass.setPipeline(pipeline);pass.setBindGroup(0,bindings)
    pass.dispatchWorkgroups(width/8,width/8);pass.end()
    cmd.copyTextureToTexture({texture:field},{texture:maps.sky,origin:[6848-width/2,3456-width/2]},[width,width])
  }
}
