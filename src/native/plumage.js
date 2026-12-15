export const vanes=22

// Nearest overlapping coverts share a small part of the load. Establish
// the neighbourhood once in rest space, away from the real-time loop.
// Each lookup is a 7 cm cube, partitioned by side and dorsal surface.
function clumps(nodes){
  const groups=new Map(),capture=[]
  const cell=(x,y,z,face)=>x+128*(y+128*(z+128*face))
  const {floor,abs}=Math
  for(const [i,n] of nodes.entries()){
    const [x,y,z]=n.slice(0,3).map((q,k)=>q+.692*n[3]*n[4+k])
    const a=floor(x*14),b=floor(y*14),c=floor(z*14)
    const section=abs(n[7])
    // Couple the leading and trailing margins separately. A secondary
    // passing over the mantle must not drive its contour feathers.
    const face=section>=7?3+2*(section-7)+Number(n[7]>0):section>4?2:+(n[7]>0)
    const k=cell(a,b,c,face)
    const bin=groups.get(k)??[]
    bin.push(i)
    groups.set(k,bin)
    capture.push({x,y,z,a,b,c,face})
  }
  const data=new Float32Array(16*Math.max(nodes.length,1))
  for(const [i,n] of nodes.entries()){
    const {x,y,z,a,b,c,face}=capture[i]
    let closest=i,other=i,first=.073**2,second=first
    for(let l=c-1;l<=c+1;l++)for(let k=b-1;k<=b+1;k++)for(let j=a-1;j<=a+1;j++){
      const bucket=groups.get(cell(j,k,l,face))
      if(!bucket)continue
      for(const id of bucket){
        if(id===i)continue
        const q=capture[id],e=nodes[id]
        if(n[8]*e[8]+n[9]*e[9]+n[10]*e[10]<.516||n[4]*e[4]+n[6]*e[6]<.37)continue
        const dd=(q.x-x)**2+(q.y-y)**2+(q.z-z)**2
        if(dd>=second)continue
        if(dd<first){second=first;other=closest;first=dd;closest=id}
        else{second=dd;other=id}
      }
    }
    // Use a bone near the centre of the vane as the acceleration
    // sensor. The individual vertices still have their full bindings.
    const station=Math.max(0,Math.min(16,Math.round((abs(x)-.058)/.077)))
    const joint=n[12]??(face===2?0:(x<0?1:26)+station)
    data.set(n.slice(0,12),16*i)
    data.set([closest,other,joint,Math.sin(i*63.274+n[3]*871.53)],16*i+12)
  }
  return data
}

export async function plumage(gpu,pack,palette,source){
  const {device,buffer,write,layout,pipelineLayout,group}=gpu
  const S=GPUBufferUsage.STORAGE
  const nodes=pack.models.wings.springs??[]
  const count=nodes.length
  const rest=buffer('Feather follicles',clumps(nodes),S)
  const state=buffer('Feather inertia',Math.max(1,count)*32,S|GPUBufferUsage.COPY_SRC)
  const shape=buffer('Feather deflection',(count+vanes)*48,S|GPUBufferUsage.COPY_SRC)
  const data=new Float32Array(28)
  const flow=buffer('Flow relative to bird',data.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const C=GPUShaderStage.COMPUTE
  const slots=layout('Plumage mechanics',[[C,'uniform'],[C,'read-only-storage'],[C,'read-only-storage'],[C,'storage'],[C,'storage']])
  const bindings=group('Wind and wing load',slots,[flow,palette,rest,state,shape])
  const module=await gpu.shader('Feathers in the boundary layer',source)
  const pipeline=pipelineLayout(slots)
  const stages=await Promise.all(['contact','flex'].map(entryPoint=>device.createComputePipelineAsync({
    label:'Contour '+entryPoint,layout:pipeline,compute:{module,entryPoint}
  })))
  function simulate(cmd,time,dt,s,amount,reset,timers){
    if(!count)return
    data.set([time,dt,+reset,amount,
      s.manual?(s.airspeed??s.speed):s.speed,s.alpha??.052,s.shear??0,s.gust??0,
      s.load??0,s.brake??0,s.tuck??0,s.stall??0,
      s.bank,s.yawRate??0,s.phase??0,s.strokePower??0,
      s.impact??0,s.brush??0,s.brushSide??0,s.skim,
      s.checkLeft??0,s.checkRight??0,s.slip??0,s.altitude,
      s.wet??0,s.depth??0,s.plunge??0,s.breach??0])
    write(flow,data)
    const pass=cmd.beginComputePass({label:'Feather dynamics',...timers.mark('Plumage')})
    pass.setBindGroup(0,bindings)
    for(const stage of stages){
      pass.setPipeline(stage)
      pass.dispatchWorkgroups(Math.ceil(count/64))
    }
    pass.end()
  }
  return {simulate,shape,state,count,palette}
}
