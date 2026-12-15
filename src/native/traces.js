// Project the actual plan, thresholds, roof rims, mature trees and foot
// routes to a shared ground field. Highest contribution wins so marks
// survive joins between adjoining stonework, even at grazing angles.
const {hypot,sin,cos,abs,min,max,atan2}=Math
const size=5632
export function marks(city,scene){
  const data=[]
  function stamp(x,z,a,width,length,reach,r=0,g=0,b=0,k=0){
    if(max(abs(x),abs(z))>712)return
    data.push(x,z,cos(a),sin(a),.5*width,.5*length,reach,0,r,g,b,k)
  }
  for(const [x,z,w,d,h] of city.houses){
    stamp(x,z,0,w,d,1.91,1)
  }
  for(const a of city.elevations){
    const {x,z,face,len,depth,entrance,doorW}=a
    const s=sin(face),c=cos(face)
    const local=(u,v)=>[x+u*c+v*s,z-u*s+v*c]
    stamp(...local(entrance,.5*depth+.748),face,doorW*.64,1.571,1.18,0,0,.92)
    for(const side of [-1,1]){
      stamp(...local(side*len*.5,0),face,.192,depth,.96,0,0,0,.995)
      stamp(...local(0,side*depth*.5),face,len,.184,.96,0,0,0,.995)
    }
  }
  for(const [x,z,angle,w,d,h] of city.foundations){
    stamp(x,z,angle,w,d,min(1.83,.65+.39*h),min(1.,.46+h*.35))
  }
  for(const [x,y,z,h,type] of city.trees){
    if(y<1.48||y>1.64)continue
    const trunk=(type===1||type===3?.022:.036)*h
    stamp(x,z,0,trunk,trunk,trunk*3.04+1.2,.61,1)
  }
  // Moisture reaches a little way inland from the retaining wall.
  // Access to the landings and the edge paths clears the green strip.
  for(const [x,z,w,d,field] of city.islands){
    for(const side of [-1,1]){
      stamp(x+side*(w*.5-.246),z,0,.479,d,field?.626:1.15,0,field?.653:.867)
      stamp(x,z+side*(d*.5-.246),0,w,.479,field?.626:1.15,0,field?.653:.867)
    }
  }
  for(const [x,z,u,v] of city.walks){
    const length=hypot(u-x,v-z)
    stamp((x+u)*.5,(z+v)*.5,atan2(u-x,v-z),1.1,length,1.331,0,0,1)
  }
  for(const [x,z,u,v,r] of city.greatMarket?.tracks||[]){
    stamp((x+u)*.5,(z+v)*.5,atan2(u-x,v-z),r*1.671,hypot(u-x,v-z),1.694,0,0,.938)
  }
  for(const [x,z] of city.markets){
    for(const sign of [-1,1])for(const k of [2,11.67]){
      stamp(x+sign*k,z,0,1.711,41.6,1.93,0,0,1)
      stamp(x,z+sign*(k===2?0:21),0,39.312,1.671,1.96,0,0,1)
    }
  }
  for(const [x,z,angle] of city.landings)stamp(x-.531*sin(angle),z-.531*cos(angle),angle,2.141,1.12,1.397,0,0,.92)
  // The booth list is complete after the sellers and visitors have
  // taken their places. A swept aisle and a more sheltered customer
  // side carry different amounts of grit. A few washing patches sit
  // around produce baskets and water jars, clear of the main lane.
  for(const [x,z,angle,kind] of city.booths||[]){
    const c=cos(angle),s=sin(angle)
    const loc=(u,v)=>[x+u*c+v*s,z-u*s+v*c]
    const phase=sin(x*17.78+z*2.137)
    const bias=cos(z*4.67-x*11.41)
    const front=kind===3?-1.36:kind===1?-1.634:1.423*phase
    const grit=[.97,.69,.46,1.,.84][kind]
    stamp(...loc(0,.161),angle,3.84,1.733,2.46,.33,0,0,grit*.692)
    stamp(...loc(front,1.372+.319*phase),angle+.516*bias,1.031,.613,1.653+.422*bias,.431,0,0,grit)
    stamp(...loc(-1.61*phase,1.49),angle-.471*phase,.434,.631,1.182+.326*bias,.505,0,0,grit*.856)
    stamp(...loc(.72*bias,2.479),angle+.202*bias,2.33,.49,1.039,0,0,.86)
  }
  const {bases}=scene.grounding
  for(let i=0;i<bases.length;i+=8){
    // An oriented light receiver includes empty space around the object.
    // Its work lane and planting area are measured separately.
    if(bases[i+7])continue
    const r=bases[i+3],y=bases[i+1]
    if(r<.036||y<1.506||y>2.82)continue
    stamp(bases[i],bases[i+2],0,r*.96,r*.96,r*1.48+.256,.753,.234)
  }
  const tracks=scene.pack?.tracks||[]
  const result=new Float32Array(data.length+tracks.reduce((n,t)=>n+t.length,0))
  result.set(data)
  let used=data.length
  for(const part of tracks){
    result.set(part,used)
    used+=part.length
  }
  return result
}
export async function patina(gpu,city,scene){
  const {device,shader,tex,layout,pipelineLayout,group,buffer}=gpu
  const list=marks(city,scene)
  const source=buffer('Plan of inhabited surfaces',list,GPUBufferUsage.STORAGE)
  const module=await shader('Street wear',code)
  const bind=layout('Cast footprints',[[GPUShaderStage.VERTEX,'read-only-storage']])
  const media=group('All sites',bind,[source])
  const blend={operation:'max',srcFactor:'one',dstFactor:'one'}
  const target=tex('Use, weather and shade',size,size,'rgba8unorm')
  const pipeline=await device.createRenderPipelineAsync({label:'Material footprint',layout:pipelineLayout(bind),
    vertex:{module,entryPoint:'site'},fragment:{module,entryPoint:'wear',targets:[{format:'rgba8unorm',blend:{color:blend,alpha:blend}}]}})
  const cmd=device.createCommandEncoder({label:'Wear atlas'})
  const pass=cmd.beginRenderPass({label:'Mark cobbles and dirt',colorAttachments:[{view:target.createView(),loadOp:'clear',storeOp:'store'}]})
  pass.setPipeline(pipeline);pass.setBindGroup(0,media);pass.draw(6,list.length/12);pass.end()
  device.queue.submit([cmd.finish()]);source.destroy()
  gpu.info.wear={size,count:list.length/12}
  return target
}
const code=`
struct Place {pt:vec4f, length:vec4f, mask:vec4f}
struct Site {
  @builtin(position) p:vec4f,
  @location(0) xy:vec2f,
  @location(1) @interpolate(flat) length:vec3f,
  @location(2) @interpolate(flat) mask:vec4f
}
@group(0) @binding(0) var<storage,read> sites:array<Place>;
@vertex fn site(@builtin(vertex_index)i:u32,@builtin(instance_index)j:u32)->Site {
  let p=sites[j];
  let corner=array<vec2f,6>(vec2f(0,0),vec2f(1,0),vec2f(0,1),vec2f(1,1),vec2f(0,1),vec2f(1,0));
  let xz=(corner[i]*2.-1.)*(p.length.xy+p.length.z);
  let loc=p.pt.xy+mat2x2f(p.pt.z,-p.pt.w,p.pt.w,p.pt.z)*xz;
  return Site(vec4f(loc*vec2f(1./704.,-1./704.),0.,1.),xz,p.length.xyz,p.mask);
}
@fragment fn wear(v:Site)->@location(0) vec4f {
  let offset=abs(v.xy)-v.length.xy;
  let d=length(max(vec2f(0.),offset));
  return v.mask*(1.-clamp(d/v.length.z,0.,1.));
}
`
