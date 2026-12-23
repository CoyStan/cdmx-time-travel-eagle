import {mat4} from 'gl-matrix'
import capture from './capture.wgsl?raw'
import geometry from './geometry.wgsl?raw'

// Capture points on the open streets, in the same coordinate system as the rail.
const locations=[[26,17,201],[359,29,1008],[-24,14,1827]]
const faces=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const size=256,levels=6
const target='rgba16float'
const attachment=view=>({view,loadOp:'clear',storeOp:'store'})
const depthAttachment=texture=>({view:texture.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'})
const layer=(texture,z,mip)=>texture.createView({dimension:'2d',baseArrayLayer:z,arrayLayerCount:1,baseMipLevel:mip,mipLevelCount:1})

export async function captureCity(gpu,models,buffers,draw){
  const {device,tex,group,buffer}=gpu
  const module=await gpu.shader('Modern sun and skyline capture',geometry+capture)
  const pipeline=(entryPoint,fragment)=>device.createRenderPipelineAsync({
    label:entryPoint,layout:'auto',vertex:{module,entryPoint,buffers:entryPoint==='screen'?[]:buffers},
    fragment:fragment&&{module,entryPoint:fragment,targets:[{format:target}]},
    depthStencil:entryPoint==='screen'?undefined:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less'}
  })
  const [depth,cube,mip]=await Promise.all([pipeline('depth'),pipeline('capture','indirect'),pipeline('screen','convolve')])
  const sky=tex('City radiance',size,size,target,0,18,levels)
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})
  const depthView=(name,n)=>tex(name,n,n,'depth32float')
  const broad=depthView('Modern valley shadow',4096),roof=depthView('Sky access',4096)
  const matrix=buffer('Far light and roof transform',128,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const bind=(pipeline,uniform)=>group('Capture inputs',pipeline.getBindGroupLayout(0),[models,uniform])
  const stamp=()=>{const data=buffer('Shadow camera',112,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    return {data,inputs:bind(depth,data)}}
  const cameras=Array.from({length:4},stamp)
  function shadow(cmd,slot,map,clip){
    const {data,inputs}=cameras[slot]
    gpu.write(data,clip)
    const pass=cmd.beginRenderPass({label:'Modern depth '+slot,colorAttachments:[],depthStencilAttachment:depthAttachment(map)})
    pass.setPipeline(depth);pass.setBindGroup(0,inputs)
    draw(pass,clip)
    pass.end()
  }
  async function bake(sunClip,sun,beam,nextFrame,progress){
    const far=sunClip([-160,20,580],1820,4000,4096)
    const top=mat4.create()
    top[0]=1/1550;top[5]=0;top[9]=-1/1550;top[6]=-1/128;top[10]=0
    top[12]=170/1550;top[13]=610/1550;top[14]=1
    gpu.write(matrix,new Float32Array([...far,...top]))
    const encode=()=>device.createCommandEncoder({label:'Precompute modern light'})
    async function submit(cmd){
      device.queue.submit([cmd.finish()])
      await device.queue.onSubmittedWorkDone()
      await nextFrame()
    }
    for(const [slot,map,clip] of [[0,broad,far],[1,roof,top]]){
      const cmd=encode()
      shadow(cmd,slot,map,clip)
      await submit(cmd)
    }
    const z=depthView('Probe depth',size),temporary=[]
    const projection=mat4.perspectiveZO(mat4.create(),Math.PI/2,1,.15,740)
    // Cube coordinates use +X looking toward -Z on the right.
    projection[0]*=-1
    for(const [k,eye] of locations.entries())for(const [j,d] of faces.entries()){
      const slice=k*6+j,cmd=encode()
      const view=mat4.lookAt(mat4.create(),eye,eye.map((v,i)=>v+d[i]),d[1]?[0,0,-d[1]]:[0,1,0])
      const clip=mat4.multiply(mat4.create(),projection,view)
      const data=buffer('Reflection view',new Float32Array([...clip,...sun,0,...eye,0,...beam,0]),GPUBufferUsage.UNIFORM)
      temporary.push(data)
      const pass=cmd.beginRenderPass({label:'District reflection',colorAttachments:[attachment(layer(sky,slice,0))],depthStencilAttachment:depthAttachment(z)})
      pass.setPipeline(cube);pass.setBindGroup(0,bind(cube,data))
      draw(pass,clip,{x:eye[0],y:eye[1],z:eye[2]})
      pass.end()
      for(let l=1;l<levels;l++){
        const down=cmd.beginRenderPass({label:'Filtered reflection',colorAttachments:[attachment(layer(sky,slice,l))]})
        down.setPipeline(mip)
        down.setBindGroup(0,group('Previous mip',mip.getBindGroupLayout(0),[null,null,layer(sky,slice,l-1),sampler]))
        down.draw(3);down.end()
      }
      await submit(cmd)
      progress(91+Math.floor(slice/2))
    }
    z.destroy()
    for(const item of temporary)item.destroy()
  }
  return {shadow,bake,broad,roof,matrix,sampler,sky:sky.createView({dimension:'cube-array'})}
}
