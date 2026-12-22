import {footprints} from './footprints.js'
import {uploadContacts} from './contact-atlas.js'
import {cueLayout} from './cue.js'
import code from './shaders/grounding.wgsl?raw'
export async function footlights(gpu,globals,frame,cast,scene){
  const {device,shader,layout,pipelineLayout,group}=gpu
  const V=GPUShaderStage.VERTEX,F=GPUShaderStage.FRAGMENT
  const module=await shader('Pedestrian contact',frame+cueLayout+code)
  const data=[V,'read-only-storage']
  const inputs=layout('Animated feet',[data,data,data,data,[F,'depth'],data,data,[F,'float'],
    [F,'float',{viewDimension:'2d-array'}]])
  const blend={operation:'add',srcFactor:'zero',dstFactor:'one-minus-src-alpha'}
  const pipeline=(vertex,fragment)=>device.createRenderPipelineAsync({
    label:'Solid angles at the ground',layout:pipelineLayout(globals,inputs),
    vertex:{module,entryPoint:vertex},
    fragment:{module,entryPoint:fragment,targets:[{format:'rgba16float',
      blend:{color:blend,alpha:{operation:'add',srcFactor:'zero',dstFactor:'one'}},writeMask:7}]}
  })
  const [shoes,vessels,prints]=await Promise.all([pipeline('cover','obscurance'),pipeline('footprint','settling'),
    pipeline('markSole','wornSole')])
  const {packed,submit,count}=footprints(scene.grounding.bases)
  const transfer=uploadContacts(device,scene.pack)
  const floors=gpu.buffer('Fixed contacts',packed,GPUBufferUsage.STORAGE)
  let setup,first=0,countMarks=0
  return {
    resize({depth},walk,streets){
      first=walk.first
      countMarks=walk.count
      setup=group('Feet on the road',inputs,[cast.objects,cast.cues,cast.pivots,cast.bones,depth,floors,walk.phases,streets,transfer])
    },
    draw(cmd,header,image,timers,eye){
      if(!scene.company.count&&!count)return
      const pass=cmd.beginRenderPass({label:'Foot contact',colorAttachments:[
        {view:image.color.createView(),loadOp:'load',storeOp:'store'}],...timers.mark('Footing')})
      pass.setPipeline(shoes)
      pass.setBindGroup(0,header);pass.setBindGroup(1,setup)
      if(scene.company.count)pass.draw(6,scene.company.count)
      pass.setPipeline(vessels);submit(eye,pass)
      if(countMarks&&eye.y>.9&&eye.y<17.){
        pass.setPipeline(prints);pass.draw(6,countMarks,0,first)
      }
      pass.end()
    }
  }
}
