import {waterBeam} from './acalli.js'
import {position} from './traffic.js'
import {impulse} from './gravity.js'
import raw from './shaders/dispersal.wgsl?raw'
import code from './shaders/wakes.wgsl?raw'
import {smooth} from './math.js'
const {min,max,hypot,sin,cos,abs,round}=Math
const records=86
// Store only the delays at intersections. The continuous path is known,
// so its earlier transforms are well defined even on the first frame.
function remember(b,time){
  const log=b.log??=new Float64Array(records*3)
  const last=b.latest??0
  if(b.logged&&abs(log[last]-time)<.096)return
  if(!b.logged||time-log[last]>.229||time<log[last]){
    b.latest=0;b.logged=1
  }else{
    b.latest=(last+3)%log.length
    b.logged=min(records,b.logged+1)
  }
  const slot=b.latest
  log[slot]=time;log[slot+1]=b.delay;log[slot+2]=b.moving*(1-(b.drift||0))
}
const prior={}
function course(b,time,cx,cz,values,base){
  const log=b.log
  let k=b.latest
  let old=time,delta=b.delay,motion=b.moving*(1-(b.drift||0))
  let left=b.logged
  if(max(abs(b.x-cx),abs(b.z-cz))<74){
    let k=base++*8
    values[k++]=b.x-cx;values[k++]=b.z-cz
    values[k++]=sin(b.angle);values[k++]=cos(b.angle)
    values[k++]=b.speed*motion*.49
    values[k++]=b.size
    values[k++]=-1
    values[k]=waterBeam(b.kind)
  }
  if(b.moored)return base
  prior.lane=b.lane;prior.speed=b.speed;prior.phase=b.phase;prior.radius=b.radius
  for(let age=0;age<10;age++){
    const t=time-.8*(age+.5)
    while(left>1&&t<log[k]){
      old=log[k];delta=log[k+1];motion=log[k+2]
      k=k?k-3:log.length-3;left--
    }
    const u=min(1,max(0,(t-log[k])/max(.001,old-log[k])))
    const lag=log[k+1]+(delta-log[k+1])*u
    const speed=log[k+2]+(motion-log[k+2])*u
    position(prior,t-lag)
    const x=prior.x-cx,z=prior.z-cz
    const range=max(abs(x),abs(z)),reach=9+1.93*age
    if(range>48+reach||speed<.03)continue
    const strength=(1-smooth(39+reach,48+reach,range))*b.size*speed
    const angle=prior.a+.012*sin(t*1.32+b.seed)
    const ax=sin(angle),az=cos(angle)
    for(let j=0;j<2;j++){
      const arm=(j?-2.358:2.225)*b.size
      const spin=prior.spin*speed+.01584*cos(t*1.32+b.seed)
      const vx=ax*speed*b.speed+arm*az*spin
      const vz=az*speed*b.speed-arm*ax*spin
      const v=max(.001,hypot(vx,vz))
      let p=base++*8
      values[p++]=x+arm*ax;values[p++]=z+arm*az
      values[p++]=vx/v;values[p++]=vz/v
      values[p++]=v
      values[p++]=strength*(j?.037:.053)*(1-.99*smooth(5.5,9.91,age))
      values[p++]=age
      values[p]=j
    }
  }
  return base
}
export async function gravityWaves(gpu,boats){
  const {device,buffer,tex,layout,group,pipelineLayout,shader}=gpu
  const C=GPUShaderStage.COMPUTE,V=GPUShaderStage.VERTEX,F=GPUShaderStage.FRAGMENT
  const data=buffer('Radial pressure response',impulse(),GPUBufferUsage.STORAGE)
  const atlas=device.createTexture({label:'Wake packets',format:'rgba16float',size:[128,256,95],
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})
  const packets=layout('Integrate pressure',[[C,'read-only-storage'],[C,'write-only',{format:'rgba16float',viewDimension:'2d-array'}]])
  const initial=group('Hydrodynamic lookup',packets,[data,atlas])
  const blend={operation:'add',srcFactor:'one',dstFactor:'one'}
  const wakes=layout('Waves',[[V,'read-only-storage'],[F,'float',{viewDimension:'2d-array'}],[F,'filtering']])
  const [train,solve]=await Promise.all([shader('Hull interaction',code),shader('Dispersive gravity waves',raw)])
  const [draw,init]=await Promise.all([
    device.createRenderPipelineAsync({label:'Bow and stern',layout:pipelineLayout(wakes),
      vertex:{module:train,entryPoint:'corner'},
      fragment:{module:train,entryPoint:'pressure',targets:[{format:'rgba16float',blend:{color:blend,alpha:blend}}]}}),
    device.createComputePipelineAsync({label:'Integrate a translating pressure patch',layout:pipelineLayout(packets),compute:{module:solve,entryPoint:'integrate'}})
  ])
  const values=new Float32Array(boats.length*21*8)
  const traces=buffer('Eight seconds of shipping',values.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const binding=group('Canoe trajectories',wakes,[traces,atlas,device.createSampler({minFilter:'linear',magFilter:'linear'})])
  const map=tex('Gravity wave height and gradients',768,768,'rgba16float',GPUTextureUsage.COPY_SRC)
  const view=map.createView()
  let first=true
  const stats={count:0}
  function step(cmd,c,time,amplitude,timers,fleet=boats){
    const x=round(c.x*8)/8,z=round(c.z*8)/8
    if(first){
      const integrate=cmd.beginComputePass({label:'Response to moving pressure',...timers.mark('Gravity LUT')})
      integrate.setPipeline(init);integrate.setBindGroup(0,initial)
      integrate.dispatchWorkgroups(16,32,95);integrate.end()
      first=false
    }
    let count=0
    if(c.y<93&&amplitude>0){
      for(const b of fleet){
        if(b.wreck)continue
        if(max(abs(b.x-x),abs(b.z-z))>109)continue
        remember(b,time)
        count=course(b,time,x,z,values,count)
      }
    }
    if(count)gpu.write(traces,values.subarray(0,8*count))
    const pass=cmd.beginRenderPass({label:'Gravity waves',colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}],...timers.mark('Wakes')})
    if(count){
      pass.setPipeline(draw);pass.setBindGroup(0,binding);pass.draw(6,count)
    }
    pass.end()
    stats.count=count
  }
  return {map,view,step,stats}
}
