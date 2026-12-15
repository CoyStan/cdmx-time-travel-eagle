// Optional full-precision visibility buffer for offline inspection with
// a software WebGPU adapter. It trades considerable memory for avoiding
// per-primitive lighting overdraw on a scalar backend. Metal stays on
// the tile-friendly forward render path with no extra resources.
export function visibilityBuffer(gpu,globals,materials,light){
  const {device,tex,group,pipelineLayout}=gpu
  const format='rgba32float',count=8
  const read=device.createBindGroupLayout({label:'Surface records',entries:[{
    binding:0,visibility:GPUShaderStage.FRAGMENT,
    storageTexture:{access:'read-only',format,viewDimension:'2d-array'}
  }]})
  const targets=Array.from({length:count},()=>({format}))
  const config=pipelineLayout(globals,materials,light,read)
  function image(label,depth){
    const {width,height}=depth
    const fields=tex(label+' records',width,height,format,GPUTextureUsage.STORAGE_BINDING,count)
    const outputs=targets.map((_,layer)=>({
      view:fields.createView({dimension:'2d',baseArrayLayer:layer,arrayLayerCount:1}),loadOp:'clear',storeOp:'store'
    }))
    const input=group(label+' data',read,[fields])
    const view=depth.createView()
    return {
      begin(cmd,mark){
        return cmd.beginRenderPass({label:label+' intersections',colorAttachments:outputs,
          depthStencilAttachment:{view,depthLoadOp:'clear',depthClearValue:0,depthStoreOp:'store'},...mark})
      },
      shade(cmd,viewData,lighting,targets,mark,pipeline){
        const pass=cmd.beginRenderPass({label:label+' lighting',colorAttachments:targets,
          depthStencilAttachment:{view,depthLoadOp:'load',depthStoreOp:'store'},...mark})
        pass.setPipeline(pipeline)
        pass.setBindGroup(0,viewData.header);pass.setBindGroup(1,viewData.subset.subset)
        pass.setBindGroup(2,lighting);pass.setBindGroup(3,input);pass.draw(3)
        return pass
      },
      destroy(){fields.destroy()}
    }
  }
  const storage={targets,config,resize(images){
    storage.eye?.destroy()
    storage.mirror?.destroy()
    storage.eye=image('Camera',images.depth)
    storage.mirror=image('Specular lake',images.reflectedDepth)
  }}
  return storage
}
