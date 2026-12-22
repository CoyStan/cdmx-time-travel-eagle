import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {data as asset,expand} from '../native/assets.js'
import {skyline,gates} from './space.js'
import source from './city.wgsl?raw'

export async function metropolis(gpu){
  const {device,buffer,shader}=gpu
  const [manifest,mesh,module]=await Promise.all([
    asset('modern/city.json'),expand('modern/city.bin.gz'),
    shader('Valle de México 2026',source),MeshoptDecoder.ready
  ])
  const {nv,ni,bytes:[v,i],batches,heroes}=JSON.parse(new TextDecoder().decode(manifest))
  const data=new Uint8Array(mesh)
  const vertices=new Uint8Array(nv*12),indices=new Uint8Array(ni*4)
  MeshoptDecoder.decodeVertexBuffer(vertices,nv,12,data.subarray(0,v))
  MeshoptDecoder.decodeIndexBuffer(indices,ni,4,data.subarray(v,v+i))
  const roof=skyline(new Int16Array(data.slice(v+i).buffer))
  const vb=buffer('Atlas geometry',vertices,GPUBufferUsage.VERTEX)
  const ib=buffer('Atlas triangles',indices,GPUBufferUsage.INDEX)
  const uniform=new Float32Array(48+8*gates.length)
  for(const [j,[x,y,z,r,a]] of gates.entries())uniform.set([x,y,z,r,Math.cos(a),Math.sin(a)],48+j*8)
  const block=buffer('Rift frame',uniform,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const depth='depth32float'
  const shade=gpu.tex('Afternoon shadows',4096,4096,depth)
  const sampling=device.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'})
  const atlas=[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:'sint16x4'},{shaderLocation:1,offset:8,format:'unorm8x4'}]}]
  const targets=[{format:'rgba16float'},{format:'rgba16float'}]
  const pipeline=(entryPoint,buffers=[],frag='sunlit')=>device.createRenderPipelineAsync({
    label:entryPoint,layout:'auto',vertex:{module,entryPoint,buffers},
    fragment:frag?{module,entryPoint:frag,targets}:undefined,
    depthStencil:{format:depth,depthWriteEnabled:true,depthCompare:frag?'greater':'less'}
  })
  const [cast,city,land,ring,traffic]=await Promise.all([pipeline('shadowVertex',atlas,null),pipeline('city',atlas),pipeline('land'),pipeline('gate',[],'gold'),pipeline('traffic')])
  const cmd=device.createCommandEncoder()
  const pass=cmd.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:shade.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}})
  pass.setPipeline(cast);pass.setVertexBuffer(0,vb);pass.setIndexBuffer(ib,'uint32');pass.drawIndexed(ni);pass.end()
  device.queue.submit([cmd.finish()])
  const bind=p=>gpu.group('City light',p.getBindGroupLayout(0),p===ring?[block]:[block,shade,sampling])
  const bindings=new Map([city,land,traffic,ring].map(p=>[p,bind(p)]))
  function draw(pass,camera,previous,time,s){
    const {x,y,z}=camera.position
    uniform.set(camera.matrix);uniform.set(previous,16)
    uniform.set([x,y,z,time,s.modern?1:0,s.pulse||0],32)
    gpu.write(block,uniform)
    function use(p){pass.setPipeline(p);pass.setBindGroup(0,bindings.get(p))}
    if(s.modern){
      use(land);pass.draw(6)
      use(city);pass.setVertexBuffer(0,vb);pass.setIndexBuffer(ib,'uint32')
      const dir=camera.getWorldDirection()
      const cos=Math.cos(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.hypot(1,camera.aspect)))
      for(const [a,b,r,k,n] of batches){
        const d=Math.hypot(a-x,b-z,y)
        if(d>1200+r||(a-x)*dir.x+(b-z)*dir.z-y*dir.y<cos*d-r*1.75)continue
        pass.drawIndexed(n,1,k)
      }
      use(traffic);pass.draw(36,135)
    }
    use(ring);pass.draw(6,gates.length)
  }
  return {roof,heroes,draw}
}
