// @ts-check
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {data as asset,expand} from '../native/assets.js'
import {unpackCity} from './pack.js'
import {skyline,gates} from './space.js'
import {base,scale} from './geo.js'
import {captureCity} from './probes.js'
import frame from '../native/shaders/frame.wgsl?raw'
import geometry from './geometry.wgsl?raw'
import source from './city.wgsl?raw'

function signature(id){
  if(id==='museo_soumaya')return 5
  if(id==='angel_independencia')return 4
  if(id==='palacio_bellas_artes')return 3
  if(id==='torre_reforma')return 6
  if(id==='torre_bbva')return 7
  if(id.startsWith('torre_')||/reforma_222|plaza_carso|bolsa_mexicana/.test(id))return 2
  if(/palacio_nacional|templo_mayor|san_ildefonso/.test(id))return 8
  return 1
}
export async function metropolis(gpu){
  const {device,buffer,shader}=gpu
  const [manifest,mesh,module]=await Promise.all([
    asset('modern/city.json'),expand('modern/city.bin.gz'),
    shader('Valle de México 2026',frame+geometry+source),MeshoptDecoder.ready
  ])
  const pack=JSON.parse(new TextDecoder().decode(manifest))
  const {nv,ni,stride,batches,heroes}=pack
  const mapped=(label,size,usage)=>device.createBuffer({label,size,usage,mappedAtCreation:true})
  const vb=mapped('Atlas geometry',nv*stride,GPUBufferUsage.VERTEX)
  const ib=mapped('Atlas triangles',ni*4,GPUBufferUsage.INDEX)
  const boxes=unpackCity(MeshoptDecoder,pack,new Uint8Array(mesh),
    new Uint8Array(vb.getMappedRange()),new Uint8Array(ib.getMappedRange()))
  vb.unmap();ib.unmap()
  const roof=skyline(boxes)
  const formats=[{arrayStride:stride,attributes:[{shaderLocation:0,offset:0,format:'sint16x4'},
    {shaderLocation:1,offset:8,format:'unorm8x4'},{shaderLocation:2,offset:12,format:'sint16x2'}]}]
  const models=buffer('Landmark transforms and PBR factors',new Float32Array(heroes.flatMap(h=>{
    return h.pages.flatMap(([x,y,z,step,metal,rough])=>[
      x,y,z,h.x,step,step,step,h.z,...h.axes,metal,rough,scale,base,signature(h.id),0,0,0])
  })),GPUBufferUsage.STORAGE)
  const rings=buffer('Time portals',new Float32Array(gates.flatMap(([x,y,z,r,a])=>[x,y,z,r,Math.cos(a),Math.sin(a),0,0])),GPUBufferUsage.UNIFORM)
  function meshPass(pass,light,eye,axis){
    pass.setVertexBuffer(0,vb);pass.setIndexBuffer(ib,'uint32')
    const dx=light&&Math.hypot(light[0],light[4],light[8])
    const dy=light&&Math.hypot(light[1],light[5],light[9])
    for(const [a,b,r,k,n] of batches){
      if(light){
        // Cull in light space so off-camera towers can still cast long shadows.
        const u=light[0]*a+light[4]*18+light[8]*b+light[12]
        const v=light[1]*a+light[5]*18+light[9]*b+light[13]
        if(Math.abs(u)>1+r*dx||Math.abs(v)>1+r*dy)continue
      }else{
        const x=a-eye[0],y=18-eye[1],z=b-eye[2],d=Math.hypot(x,y,z)
        if(d>(axis[4]??740)+r||x*axis[0]+y*axis[1]+z*axis[2]<(axis[3]??.577)*d-r*1.75)continue
      }
      pass.drawIndexed(n,1,k)
    }
  }
  const probes=await captureCity(gpu,models,formats,meshPass)
  let bindings,land,city,traffic,ring
  async function setup(globals,shadows,sampler,sunClip,sun,beam){
    const {VERTEX:V,FRAGMENT:F}=GPUShaderStage
    const local=gpu.layout('District material inputs',[[V,'read-only-storage'],[V,'uniform'],[F,'uniform'],
      [F,'depth'],[F,'depth'],[F,'depth'],[F,'depth'],[F,'comparison'],[F,'float',{viewDimension:'cube-array'}],[F,'filtering']])
    bindings=gpu.group('District light',local,[models,rings,probes.matrix,probes.broad,shadows[1].depth,
      shadows[2].depth,probes.roof,sampler,probes.sky,probes.sampler])
    const layout=gpu.pipelineLayout(globals,local)
    const pipeline=(entryPoint,buffers=[],gate=false)=>device.createRenderPipelineAsync({
      label:entryPoint,layout,vertex:{module,entryPoint,buffers},
      fragment:{module,entryPoint:gate?'gold':'sunlit',targets:(gate?['rgba16float','rgba16float']:
        ['rgba16float','rgba16float','rg32uint','rg32uint']).map(format=>({format}))},
      depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'greater'}
    })
    ;[city,land,traffic,ring]=await Promise.all([pipeline('city',formats),pipeline('land'),pipeline('traffic'),
      pipeline('gate',[],true),probes.bake(sunClip,sun,beam)])
  }
  function draw(pass,header,camera){
    const {x,y,z}=camera.position,dir=camera.getWorldDirection()
    const cos=Math.cos(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.hypot(1,camera.aspect)))
    pass.setPipeline(land);pass.setBindGroup(0,header);pass.setBindGroup(1,bindings);pass.draw(6)
    pass.setPipeline(city)
    meshPass(pass,null,[x,y,z],[dir.x,dir.y,dir.z,cos,1200])
    pass.setPipeline(traffic);pass.draw(36,135)
  }
  function portals(pass,header){
    pass.setPipeline(ring);pass.setBindGroup(0,header);pass.setBindGroup(1,bindings)
    pass.draw(6,gates.length)
  }
  return {roof,heroes,setup,draw,portals,shadow:probes.shadow}
}
