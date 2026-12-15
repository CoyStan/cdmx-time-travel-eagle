// The regular opaque path combines geometry, all material models and
// several light solvers in the same fragment. Keep the surface evaluation
// on the original triangle, and apply the same light solvers only after
// visibility is known. The reflection can then use precisely the same
// material record as the camera. There are no CPU readbacks.
export function splitLight(gpu,frameSlots,globals,materials,light,skyLight){
  const {tex,layout,group,pipelineLayout}=gpu
  const fragment=GPUShaderStage.FRAGMENT
  const format='rgba32uint'
  const targets=[{format},{format}]
  // Town and plumage retain only the incident chart and sky samplers.
  // The hills need the whole atlas but only the small sunlight group.
  // Both fit the 16 sampled texture minimum, including depth and coats.
  const reduced=slots=>slots.map((item,i)=>i===0||i===2||i===4||i===5||i===12?item:null)
  const small=layout('Resolve camera',reduced(frameSlots))
  const data=layout('Shading inputs',[[fragment,'uint',{viewDimension:'2d-array'}],[fragment,'depth']])
  const config=pipelineLayout(small,materials,light,data)
  const highland=pipelineLayout(globals,materials,skyLight,data)
  function header(frameData){return group('Resolve camera',small,reduced(frameData))}
  function image(label,depth){
    const {width,height}=depth
    const record=tex(label+' coatings',width,height,format,0,targets.length)
    const outputs=targets.map((_,layer)=>({
      view:record.createView({dimension:'2d',baseArrayLayer:layer,arrayLayerCount:1}),
      loadOp:'clear',storeOp:'store'
    }))
    const view=depth.createView()
    const input=group(label+' visible materials',data,[record,view])
    return {
      begin(cmd,mark){
        return cmd.beginRenderPass({label:label+' material',colorAttachments:outputs,
          depthStencilAttachment:{view,depthLoadOp:'clear',depthClearValue:0,depthStoreOp:'store'},...mark})
      },
      shade(cmd,camera,lighting,targets,mark,pipelines,sky){
        const pass=cmd.beginRenderPass({label:label+' radiance',colorAttachments:targets,
          depthStencilAttachment:{view,depthReadOnly:true},...mark})
        const bind=(frame,lights)=>{
          pass.setBindGroup(0,frame);pass.setBindGroup(1,camera.subset.subset)
          pass.setBindGroup(2,lights);pass.setBindGroup(3,input)
        }
        pass.setPipeline(pipelines[0]);bind(camera.lightingHeader,lighting);pass.draw(3)
        pass.setPipeline(pipelines[1]);pass.draw(3)
        pass.setPipeline(pipelines[2]);bind(camera.header,sky);pass.draw(3)
        return pass
      },
      destroy(){record.destroy()}
    }
  }
  const storage={targets,config,highland,header,resize(images){
    storage.eye?.destroy();storage.mirror?.destroy()
    storage.eye=image('View',images.depth)
    storage.mirror=image('Mirror',images.reflectedDepth)
    const extent=t=>t.width*t.height
    gpu.info.materialBytes=32*(extent(images.depth)+extent(images.reflectedDepth))
  }}
  return storage
}
