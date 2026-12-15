// Linear HDR radiance before water optics. An oblique wave projects a long,
// rotated ellipse on the mirror. Resolving its minor axis here makes the
// result continuous when the major axis runs over thin bridge railings.
const code=`
@group(0) @binding(0) var source:texture_2d<f32>;
@group(0) @binding(1) var scaleSampler:sampler;
struct Vertex{
  @builtin(position) h:vec4f,
  @location(0) uv:vec2f
}
@vertex fn triangle(@builtin(vertex_index) i:u32)->Vertex{
  let uv=vec2f(f32(i&1u),f32(i>>1u))*2.;
  return Vertex(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
}
@fragment fn average(p:Vertex)->@location(0) vec4f{
  let h=vec2f(.75,-.75)/vec2f(textureDimensions(source));
  // Exact 1:3:3:1 binomial on even sizes. Centred at the same continuous
  // UV for odd sizes. Preserve fractional coverage of empty mirror tiles.
  let a=textureSampleLevel(source,scaleSampler,p.uv-h,0.)+textureSampleLevel(source,scaleSampler,p.uv+h,0.);
  let b=textureSampleLevel(source,scaleSampler,p.uv-h*vec2f(1.,-1.),0.)+textureSampleLevel(source,scaleSampler,p.uv+h*vec2f(1.,-1.),0.);
  return .25*(a+b);
}
`

export async function lakeReflection({device,shader,layout,pipelineLayout,group,tex},sampler){
  const enabled=new URLSearchParams(location.search).get('waterfilter')!=='off'
  const sample=GPUShaderStage.FRAGMENT
  const bindings=layout('Specular radiance',[[sample,'float'],[sample,'filtering']])
  const module=await shader('Lake radiance filter',code)
  const format='rgba16float'
  const pipe=await device.createRenderPipelineAsync({
    label:'Filter reflected scene',layout:pipelineLayout(bindings),
    vertex:{module,entryPoint:'triangle'},fragment:{module,entryPoint:'average',targets:[{format}]}
  })
  const chain=[]
  function allocate(w,h){
    const count=enabled?Math.min(7,1+Math.floor(Math.log2(Math.max(1,Math.min(w,h))))):1
    const image=tex('Specular lake',w,h,format,0,1,count)
    chain.length=0
    const view=baseMipLevel=>image.createView({baseMipLevel,mipLevelCount:1})
    let above=view(0)
    for(let level=1;level<count;level++){
      const here=view(level)
      const label='Lake radiance '+level
      chain.push({label,set:group(label,bindings,[above,sampler]),
        colorAttachments:[{view:here,loadOp:'clear',storeOp:'store'}]})
      above=here
    }
    return image
  }
  function resolve(cmd,timers){
    for(const {label,set,colorAttachments} of chain){
      const pass=cmd.beginRenderPass({label,colorAttachments,...timers.mark(label)})
      pass.setPipeline(pipe)
      pass.setBindGroup(0,set)
      pass.draw(3)
      pass.end()
    }
  }
  return {allocate,resolve}
}
