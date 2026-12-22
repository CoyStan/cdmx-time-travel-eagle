import {abrasion} from './abrasion.js'
import {suspension} from './district-air.js'
import {sensitometry} from './sensitometry.js'
import interfaceCode from './shaders/coating.wgsl?raw'
import nearbyCode from './shaders/nearby.wgsl?raw'
import reuseCode from './shaders/reuse.wgsl?raw'
import contactCode from './shaders/contact.wgsl?raw'
import resolveCode from './shaders/temporal.wgsl?raw'
import filmCode from './shaders/film.wgsl?raw'
import meterCode from './shaders/meter.wgsl?raw'
import scatterCode from './shaders/scatter.wgsl?raw'
import mistCode from './shaders/airlight.wgsl?raw'

// Split off the image passes so all their transient resources are recreated
// together on resize and a camera cut can discard both histories cleanly.
export async function cinema(gpu,globals,frameCode,pipeline,timers,sceneReady){
  const {layout,pipelineLayout,tex,group,shader,device}=gpu
  const F=GPUShaderStage.FRAGMENT,C=GPUShaderStage.COMPUTE
  const bindings=(name,...types)=>layout(name,types.map(t=>[F,t]))
  const optical=bindings('Dielectric surfaces','depth','float','uint','uint','float','float','float','filtering','depth','non-filtering','depth','uniform')
  const point=device.createSampler({label:'Skyline samples'})
  const ao=bindings('Camera horizons','depth')
  const trace=bindings('Incident color','depth','float','uint','depth','uint','uint','uint')
  const edges=layout('Fine horizon',[null,null,null,null,null,[F,'uint']])
  const transfer=shader('Surface to surface transfer',frameCode+nearbyCode)
  const reuse=bindings('Incident history','float','float','float','float','float','filtering')
  const temporal=layout('Reprojection',[[F,'float'],[F,'depth'],[F,'float'],[F,'float'],[F,'float'],[F,'filtering'],
    [F,'float',{viewDimension:'3d'}],[F,'float'],[F,'uint'],[F,'float',{viewDimension:'3d'}],[F,'float']])
  const fog=layout('Air volume',[[C,'depth'],[C,'depth'],[C,'depth'],[C,'comparison'],
    [C,'write-only',{format:'rgba16float',viewDimension:'3d'}],[C,'float'],[C,'filtering'],
    [C,'float'],[C,'float'],[C,'float',{viewDimension:'3d'}],[C,'depth'],[C,'float',{viewDimension:'3d'}],[C,'depth'],[C,'float',{viewDimension:'3d'}]])
  const response=sensitometry(device)
  const post=layout('Display',[[F,'float'],[F,'float'],[F,'filtering'],[F,'read-only-storage'],
    [F,'float'],[F,'float'],[F,'float'],[F,'float'],[F,'float',{viewDimension:'3d'}],[F,'float',{viewDimension:'3d'}]])
  const metering=layout('Metering',[[C,'float'],[C,'storage'],[C,'float']])
  const veiling=layout('Optical scatter',[[C,'float'],[C,'filtering'],[C,'write-only',{format:'rgba16float'}]])
  const meter=gpu.buffer('Lens exposure and solar disc',32,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
  const diffusion=shader('Wide response',scatterCode)
  const airProgram=shader('Airlight',frameCode+mistCode)
  async function calculate(label,layout,source,entryPoint,constants={}){
    const module=await source
    return device.createComputePipelineAsync({label,layout:pipelineLayout(globals,layout),compute:{module,entryPoint,constants}})
  }
  async function effect(name,layout,code,entry,format){
    return pipeline(name,await shader(name,frameCode+code),pipelineLayout(globals,layout),'full',entry,[{format}])
  }
  const [surface,contact,resolve,finish,integrate,enclosed,expose,reduce,spread,nearby,reuseLight,edge8,edge32,brush]=await Promise.all([
    effect('Reflected radiance',optical,interfaceCode,'glaze','rgba16float'),
    effect('Contact visibility',ao,contactCode,'contact','rg16float'),
    effect('Temporal reconstruction',temporal,resolveCode,'resolve','rgba16float'),
    effect('Response',post,filmCode,'finish',gpu.format),
    calculate('Airlight',fog,airProgram,'integrateAir'),
    calculate('Visible air',fog,airProgram,'integrateAir',{hiddenAir:true}),
    calculate('Metering',metering,shader('Metering',frameCode+meterCode),'expose'),
    calculate('Lens reduction',veiling,diffusion,'reduce'),
    calculate('Lens diffusion',veiling,diffusion,'spread'),
    transfer.then(code=>pipeline('Surface to surface transfer',
      code,pipelineLayout(globals,trace),'full','traceNearby',[{format:'rgba16float'},{format:'rgba16float'}])),
    effect('Local diffuse history',reuse,reuseCode,'denoise','rgba16float'),
    transfer.then(code=>pipeline('Near horizons',code,pipelineLayout(globals,ao),'full','edge8',[{format:'rg32uint'}])),
    transfer.then(code=>pipeline('Far horizons',code,pipelineLayout(globals,edges),'full','edge32',[{format:'rg32uint'}])),
    abrasion(gpu,globals,frameCode,pipeline)
  ])
  const {city,maps:{filter}}=await sceneReady
  const suspended=suspension(gpu,city)
  let facets,incident,filtering,localInputs,edgeInputs
  let inputs,caches,displays,n=0,scatter,irises,radii,pyramid
  function setup(image,shadows,sunSampler,shore,readback=0,caustic,openness,streets,condensate,rooflines,ridges,softSky,softProjection,quality){
    // Lake and spray have consumed their refraction background. Reuse
    // its storage as the relit HDR image for the remaining passes.
    const {depth,velocity,underwater:color}=image
    brush.setup(image)
    facets=group('Outer layers',optical,[depth,image.color,image.facets,image.material,shore,openness,streets,filter,rooflines,point,softSky,softProjection])
    const w=color.width,h=color.height
    // Air varies over wider angles than a contour or a surface.
    // Keep all 112 depths and four shadow tests per interval. At High
    // one integrated column covers six output pixels on each axis.
    const tile=quality===0?88:quality===1?48:40
    const width=Math.min(432,Math.ceil(w/tile)*8),height=Math.min(264,Math.ceil(h/tile)*8)
    const medium=image.medium=device.createTexture({label:'Eye-ray integrals',dimension:'3d',format:'rgba16float',
      size:[width,height,112],usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
    scatter=group('Airlight',fog,[...shadows.slice(0,3).map(s=>s.depth),sunSampler,medium,shore,filter,openness,streets,condensate,ridges,suspended,depth,caustic])
    const ambient=image.ambient=tex('Contact visibility',Math.ceil(w/2),Math.ceil(h/2),'rg16float')
    const a=image.t0=tex('History A',w,h,'rgba16float',readback),b=image.t1=tex('History B',w,h,'rgba16float',readback)
    inputs=group('Contacts',ao,[depth])
    const half=name=>tex(name,Math.ceil(w/2),Math.ceil(h/2))
    const sample=image.sample=half('Surface integrals')
    const plane=image.plane=half('Normals and distance')
    const x=image.diffuseA=half('Local light A'),y=image.diffuseB=half('Local light B')
    // One tile of border is enough for every phase of the shifted grid.
    const nx=Math.ceil(w/32)+1,ny=Math.ceil(h/32)+1
    const fine=image.fringeFine=tex('Nearby 8px',nx*4,ny*4,'rg32uint')
    const wide=image.fringeWide=tex('Nearby 32px',nx,ny,'rg32uint')
    edgeInputs=group('Fine horizons',edges,[null,null,null,null,null,fine])
    incident=group('Local tracing',trace,[depth,color,image.material,shadows[2].depth,shadows[2].flux,fine,wide])
    const plume=image.flue=tex('Suspended radiance',w,h,'rgba16float',GPUTextureUsage.COPY_SRC)
    const temporalSet=(t,light)=>group('History input',temporal,[color,depth,velocity,light,t,filter,medium,plane,image.material,caustic,plume])
    caches=[b,a].map(t=>temporalSet(t,ambient))
    localInputs=[temporalSet(b,x),temporalSet(a,y)]
    filtering=[b,a].map((t,i)=>group('Reconstruct incident light',reuse,[sample,plane,velocity,i?x:y,t,filter]))
    radii=[4,8,16,32].map(r=>{
      const target=tex('Lens '+r,Math.ceil(w/r),Math.ceil(h/r),'rgba16float',GPUTextureUsage.STORAGE_BINDING)
      image['spread'+r]=target
      return target
    })
    pyramid=[a,b].map(t=>radii.map((to,i)=>group('Scatter',veiling,[i?radii[i-1]:t,filter,to])))
    irises=[a,b].map(t=>group('Meter',metering,[t,meter,velocity]))
    displays=[a,b].map(t=>group('Display',post,[t,velocity,filter,meter,...radii,caustic,response]))
    n=0
  }
  function integrateLight(cmd,header,image,mode){
    const pass=cmd.beginComputePass({label:'Airlight',...timers.mark('Airlight')})
    pass.setPipeline(mode>=2?enclosed:integrate);pass.setBindGroup(0,header);pass.setBindGroup(1,scatter)
    pass.dispatchWorkgroups(image.medium.width/8,image.medium.height/8);pass.end()
  }
  function draw(cmd,header,image,controls,state,eye){
    function quad(label,pipe,content,target){
      const pass=cmd.beginRenderPass({label,colorAttachments:[{view:target.createView(),loadOp:'clear',storeOp:'store'}],...timers.mark(label)})
      pass.setPipeline(pipe);pass.setBindGroup(0,header);pass.setBindGroup(1,content);pass.draw(3)
      if(pipe===surface)brush.mark(pass,header,state,eye,controls,city)
      pass.end()
    }
    quad('Coating',surface,facets,image.underwater)
    const flip=n++&1
    const local=controls.localLight>0&&controls.quality
    if(local){
      quad('Edges',edge8,inputs,image.fringeFine)
      quad('Slivers',edge32,edgeInputs,image.fringeWide)
      const colorAttachments=[image.sample,image.plane].map(t=>({view:t.createView(),loadOp:'clear',storeOp:'store'}))
      const pass=cmd.beginRenderPass({label:'Nearby illumination',colorAttachments,...timers.mark('Nearby')})
      pass.setPipeline(nearby);pass.setBindGroup(0,header);pass.setBindGroup(1,incident);pass.draw(3);pass.end()
      quad('Reuse',reuseLight,filtering[flip],flip?image.diffuseB:image.diffuseA)
    }else quad('Contact',contact,inputs,image.ambient)
    quad('Accumulate',resolve,local?localInputs[flip]:caches[flip],flip?image.t1:image.t0)
    const pass=cmd.beginComputePass({label:'Lens',...timers.mark('Lens')})
    pass.setBindGroup(0,header);pass.setPipeline(expose);pass.setBindGroup(1,irises[flip]);pass.dispatchWorkgroups(1)
    if(controls.glow>0){
      for(let i=0;i<radii.length;i++){
        pass.setPipeline(i?spread:reduce)
        pass.setBindGroup(0,header);pass.setBindGroup(1,pyramid[flip][i])
        pass.dispatchWorkgroups(Math.ceil(radii[i].width/8),Math.ceil(radii[i].height/8))
      }
    }
    pass.end()
    quad('Display',finish,displays[flip],gpu.context.getCurrentTexture())
    return flip?image.t1:image.t0
  }
  return {setup,draw,integrateLight,meter}
}
