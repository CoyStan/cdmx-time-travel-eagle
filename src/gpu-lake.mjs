// Wind and wake fields for the direct WebGPU renderer. SI units, Y up.
// Wind is evaluated in absolute coordinates. Only the disturbance grid scrolls.
const N=256
const MAX_SOURCES=32
const MAX_STEPS=6

function windSeed(period,speed,heading,rms,seed){
  let state=seed>>>0
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)+.5)/4294967296
  const step=2*Math.PI/period
  const data=new Float32Array(N*N*4)
  const length=speed*speed/9.81
  let variance=0
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    if((!x&&!y)||x===128||y===128)continue
    const i=(y*N+x)*4
    const a=(x>127?x-N:x)*step,b=(y>127?y-N:y)*step
    const k2=a*a+b*b,k=Math.sqrt(k2)
    const alignment=(a*Math.cos(heading)+b*Math.sin(heading))/k
    // A finite-depth, directionally spread Phillips spectrum. The mirror pair
    // is reconstructed at each tick to keep the inverse transforms real.
    const spread=.14+.86*alignment*alignment
    const energy=Math.exp(-1/(k2*length*length)-k2*.00065)*spread*(alignment<0?.18:1)/(k2*k2)
    const amp=Math.sqrt(-Math.log(random())*energy),phase=2*Math.PI*random()
    data[i]=amp*Math.cos(phase);data[i+1]=amp*Math.sin(phase)
    data[i+2]=Math.sqrt((9.81*k+.000074*k2*k)*Math.tanh(k*1.6))
    variance+=2*amp*amp
  }
  const norm=rms/Math.sqrt(variance)
  for(let i=0;i<data.length;i+=4){data[i]*=norm;data[i+1]*=norm}
  return data
}

const fft=`
@group(0) @binding(0) var<storage, read> spectrum: array<vec4f>;
@group(0) @binding(1) var<uniform> wind: vec4f;
@group(0) @binding(2) var<storage, read_write> intermediate: array<vec4f>;
@group(0) @binding(3) var windMap: texture_storage_2d<rgba16float,write>;

var<workgroup> scratch: array<vec4f,256>;
fn cis(x: f32) -> vec2f {return vec2f(cos(x),sin(x));}
fn complexMul(a: vec2f,b: vec2f) -> vec2f {
  return a*b.x+a.yx*vec2f(-b.y,b.y);
}
fn evolution(x: u32,y: u32) -> vec4f {
  let c=spectrum[x+y*256u];
  let m=spectrum[((256u-x)&255u)+256u*((256u-y)&255u)];
  let ph=cis(-c.z*wind.x);
  let h=complexMul(c.xy,ph)+complexMul(m.xy,ph)*vec2f(1,-1);
  let k=vec2f(vec2i(vec2u((x+128u)&255u,(y+128u)&255u))-vec2i(128))*wind.y;
  // Two complex FFTs carry h+i*dx and dz+i*(-laplacian h).
  let ih=h.yx*vec2f(-1,1);
  return vec4f(h*(1.-k.x),ih*(k.y+dot(k,k)));
}
fn butterfly(lane:u32) {
  workgroupBarrier();
  for(var stride=1u;stride<256u;stride*=2u){
    let w=lane&(stride-1u);
    let id=2u*(lane-w)+w;
    let a=scratch[id];
    let b=scratch[id+stride];
    let angle=3.14159265359*f32(w)/f32(stride);
    let tw=cis(angle);
    let t=vec4f(complexMul(b.xy,tw),complexMul(b.zw,tw));
    scratch[id]=a+t;
    scratch[id+stride]=a-t;
    workgroupBarrier();
  }
}
@compute @workgroup_size(128)
fn rows(@builtin(local_invocation_index) i:u32,@builtin(workgroup_id) g:vec3u){
  scratch[reverseBits(i)>>24u]=evolution(i,g.x);
  scratch[reverseBits(i+128u)>>24u]=evolution(i+128u,g.x);
  butterfly(i);
  intermediate[g.x*256u+i]=scratch[i];
  intermediate[g.x*256u+i+128u]=scratch[i+128u];
}
@compute @workgroup_size(128)
fn columns(@builtin(local_invocation_index) i:u32,@builtin(workgroup_id) g:vec3u){
  scratch[reverseBits(i)>>24u]=intermediate[i*256u+g.x];
  scratch[reverseBits(i+128u)>>24u]=intermediate[(i+128u)*256u+g.x];
  butterfly(i);
  for(var j=i;j<256u;j+=128u){
    let v=scratch[j];
    textureStore(windMap,vec2u(g.x,j),vec4f(v.yzx,clamp(v.w*.045,-1.,1.)));
  }
}`

import {crossingWGSL} from './cross-waves.mjs'
const solve=`
struct Step {
  grid: vec4f, // first texel centre in world X,Z, cell size, substep duration
  shift: vec4f, // scroll in integer cells, first and last interpolation times
  settings: vec4f, // number of sources, c^2, inverse cell area, damping
}
struct Impact {
  line: vec4f, // start x,z and end x,z
  force: vec4f, // signed radius, strength, foam, outward flow or rail tilt
}
@group(0) @binding(0) var<uniform> params: Step;
@group(0) @binding(1) var<storage,read> wakes: array<Impact>;
@group(0) @binding(2) var old: texture_2d<f32>;
@group(0) @binding(3) var next: texture_storage_2d<rgba16float,write>;
@group(0) @binding(4) var drift:texture_2d<f32>;
@group(0) @binding(5) var transport:texture_storage_2d<rgba16float,write>;
@group(0) @binding(6) var linear:sampler;

fn waveVelocity(p:vec2i,sz:vec2i)->vec2f {
  if(any(p<vec2i(0))||any(p>=sz)){return vec2f(0);}
  return textureLoad(drift,p,0).xy;
}
fn wave(p:vec2i,sz:vec2i)->vec4f {
  if(any(p<vec2i(0))||any(p>=sz)){return vec4f(0);}
  return textureLoad(old,p,0);
}

@compute @workgroup_size(8,8)
fn propagate(@builtin(global_invocation_id) id:vec3u){
  let dst=vec2i(id.xy);
  let size=vec2i(textureDimensions(old));
  if(any(dst>=size)){return;}
  let cell=params.grid.z;
  let dt=params.grid.w;
  let pos=params.grid.xy+vec2f(id.xy)*cell;
  let at=dst+vec2i(params.shift.xy);
  let last=wave(at,size);
  let h=last.x;
  let dx=vec2i(1,0);
  let dz=vec2i(0,1);
  let axis=wave(at+dx,size).x+wave(at-dx,size).x+wave(at+dz,size).x+wave(at-dz,size).x;
  let diagonal=wave(at+dx+dz,size).x+wave(at+dx-dz,size).x+wave(at-dx+dz,size).x+wave(at-dx-dz,size).x;
  let lap=(axis*4.+diagonal-h*20.)*(params.settings.z/6.);
  // Keep the local displacement centred on the open lake datum. A small
  // restoring term removes accumulated volume when the window moves.
  var velocity=(last.y+dt*(params.settings.y*lap-2.25*h))*params.settings.w;
  let flow=waveVelocity(at,size);
  let back=(vec2f(at)+.5-flow*(dt/cell))/vec2f(size);
  let bounded=all(back>=vec2f(.001))&&all(back<=vec2f(.999));
  let tracer=textureSampleLevel(old,linear,back,0.);
  var driftV=select(vec2f(0),textureSampleLevel(drift,linear,back,0.).xy,bounded)*exp(-dt*1.12);
  var foam=select(0.,tracer.z*exp(-dt*2.82),bounded);
  var turbulence=select(0.,tracer.w*exp(-dt*2.48),bounded);
  for(var i=0u;i<u32(params.settings.x);i++){
    let source=wakes[i];
    // Both ends of a rail act at once. A swept blade or a wake instead
    // moves from its previous position to its current one over this dt.
    let rail=source.force.x<0.;
    let a=select(mix(source.line.xy,source.line.zw,params.shift.z),source.line.xy,rail);
    let b=select(mix(source.line.xy,source.line.zw,params.shift.w),source.line.zw,rail);
    let range=abs(source.force.x);
    if(any(abs(pos-.5*(a+b))>vec2f(3.*range)+abs(b-a)*.5)){continue;}
    let direction=b-a;
    let distance2=dot(direction,direction);
    let t=clamp(dot(pos-a,direction)/max(distance2,.000001),0.,1.);
    if(rail){
      // A rotation drives a dipole across the water, strongest as the
      // sheer enters, weak at ninety degrees, reversed under the keel.
      // The second derivative integrates to zero across the line. Use
      // acceleration over the substep, independent of length and rate.
      let axis=direction*inverseSqrt(max(.0001,distance2));
      let normal=vec2f(axis.y,-axis.x);
      let tilt=source.force.w;
      let push=source.force.y*tilt;
      let reach=1.-smoothstep(.244,.51,abs(t-.5));
      let arc=dot(pos-.5*(a+b),axis);
      let beat=dot(pos,vec2f(.77,.58));
      let crest=sin(6.3*arc+1.63*beat+sin(3.73*arc));
      let lip=sin(19.68*arc-5.31*beat+.86*crest);
      let face=.746+.163*crest+.091*lip;
      let taper=reach*(.728+.272*face);
      let x=dot(pos-a,normal)/range+.243*crest+.094*lip;
      let u=1.18*x*x;
      let lobe=exp(-u);
      let pulse=push*(dt*12.1)*taper;
      velocity+=lobe*(2.*u-1.)*pulse;
      let jet=normal*(x*lobe*pulse);
      driftV=clamp(driftV+.715*jet,vec2f(-3.45),vec2f(3.45));
      let shear=.23+.77*smoothstep(.623,.94,face);
      let swept=lobe*(.691+1.38*u);
      let air=source.force.z*abs(tilt)*taper*shear*swept;
      let breaking=1.-exp(-dt*52.);
      foam+=max(0.,air*select(.737,1.186,push>.0)-foam)*breaking;
      turbulence+=max(0.,air-turbulence)*breaking;
      continue;
    }
    let local=(pos-mix(a,b,t))/range;
    let r=dot(local,local);
    let speed=clamp(sqrt(distance2)/max(dt,.0001),0.,58.);
    // A translating pressure patch depresses the wake centre and lifts the
    // shoulders. Integrating over a segment leaves no gaps at diving speed.
    let influence=exp(-1.18*r);
    let pressure=source.force.y*clamp(dt*(2.4+speed/range),0.,1.6);
    velocity+=influence*(1.23*r-1.)*pressure;
    let outflow=local*influence*pressure*1.85;
    let across=vec2f(-direction.y,direction.x)/max(.0001,sqrt(distance2));
    let slip=across*dot(across,local)*exp(-.55*r)*pressure;
    let separation=across*source.force.w*pressure*exp(-.36*r);
    driftV=clamp(driftV+outflow*.32+slip*.59+separation,vec2f(-3.45),vec2f(3.45));
    foam=max(foam,influence*source.force.z);
    turbulence=max(turbulence,influence*source.force.z);
  }
  let edge=min(dst,size-vec2i(1)-dst);
  let attenuation=smoothstep(0.,17.,f32(min(edge.x,edge.y)));
  let damp=mix(exp(-dt*26.),1.,attenuation);
  // A near-vertical crest sheds the outward momentum as it breaks.
  // Keep the returning velocity intact to refill deep impact cavities.
  if(abs(h)>.053&&velocity*h>0.&&foam>.001){
    let breaking=smoothstep(.071,.169,abs(h+.51*dt*velocity))*max(.0,min(1.,foam*2.1));
    let rate=dt*83.*breaking;
    let loss=1.-1./(1.+rate*(1.+.5*rate));
    let bubbles=.306*loss*min(1.,abs(velocity));
    velocity*=1.-loss;
    foam+=bubbles*(1.-foam);
    turbulence+=bubbles*(1.-turbulence);
  }
  let height=clamp(h+dt*velocity,-.19,.19);
  textureStore(transport,dst,vec4f(driftV*damp,0.,0.));
  textureStore(next,dst,vec4f(height,clamp(velocity,-3.,3.),foam,turbulence)*damp);
}

${crossingWGSL}
@compute @workgroup_size(8,8)
fn resolve(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let sz=vec2i(textureDimensions(old));
  if(any(p>=sz)){return;}
  let v=wave(p,sz);
  let slopes=.5/params.grid.z*vec2f(
    wave(p+vec2i(1,0),sz).x-wave(p-vec2i(1,0),sz).x,
    wave(p+vec2i(0,1),sz).x-wave(p-vec2i(0,1),sz).x);
  let breaking=smoothstep(.15,.43,length(slopes))*smoothstep(.15,1.6,abs(v.y));
  // Attenuate the analytic wind only. Preserve measured wake height and slope.
  let crossSea=crossClock.z*crossingWaves(params.grid.xy+vec2f(p)*params.grid.z);
  textureStore(next,p,vec4f(slopes+crossSea.xy,v.x+crossSea.z,clamp(v.z+breaking*.23+.025*v.w,0.,1.)));
}`

// This is the shader interface for both vertex displacement and fragment shading.
export function lakeShader(group=2,first=0){
  return `
@group(${group}) @binding(${first}) var<uniform> lakeGrid: vec4f;
@group(${group}) @binding(${first+1}) var lakeWind: texture_2d<f32>;
@group(${group}) @binding(${first+2}) var lakeWake: texture_2d<f32>;
@group(${group}) @binding(${first+3}) var lakeSampler: sampler;
fn lakeSurface(xz:vec2f,distanceToEye:f32)->vec4f {
  let uv=(xz-lakeGrid.xy)*lakeGrid.z+.5;
  let dToEdge=max(abs(uv.x-.5),abs(uv.y-.5));
  let fade=1.-smoothstep(.41,.496,dToEdge);
  let wake=textureSampleLevel(lakeWake,lakeSampler,uv,0.)*fade;
  let st=xz*lakeGrid.w;
  let angle=mat2x2f(.81915,.57357,-.57357,.81915);
  let broad=textureSampleLevel(lakeWind,lakeSampler,st*.291-.31,0.);
  let mid=textureSampleLevel(lakeWind,lakeSampler,angle*st+.235,0.);
  let fine=textureSampleLevel(lakeWind,lakeSampler,angle*angle*st*3.94+.56,0.);
  let sharp=1.-smoothstep(9.,42.,distanceToEye);
  let swell=1.-smoothstep(38.,174.,distanceToEye);
  let ripple=transpose(angle)*mid.xy*.75*swell;
  let small=transpose(angle*angle)*fine.xy*(.55+.37*wake.w)*sharp;
  var surface=broad.xy*.76+ripple+small+wake.xy;
  var froth=0.;
  if(wake.w>.002&&distanceToEye<55.){
    // Multiple scales of travelling curvature produce lace at the edge of
    // advected foam. The same pattern roughens reflected light on white water.
    let bits=textureSampleLevel(lakeWind,lakeSampler,st*20.7+mid.xy*.069,0.);
    let flecks=textureSampleLevel(lakeWind,lakeSampler,angle*st*5.4+bits.xy*.027,0.);
    let jitter=(bits.xy*.59+flecks.xy*1.49+mid.xy*1.06)*min(1.,wake.w*11.);
    let sheet=textureSampleLevel(lakeWake,lakeSampler,uv+jitter*lakeGrid.z,0.).w*fade;
    let grain=clamp(.69+bits.a*13.5+flecks.a*16.+fine.a*11.,0.,1.72);
    froth=clamp((sheet*.85+wake.w*.15)*1.42*grain-.064,0.,1.);
    surface+=wake.w*(bits.xy*7.3+flecks.xy*5.1);
  }
  let height=broad.z*2.23+mid.z*.75*swell+fine.z*.084*sharp+wake.z;
  return vec4f(surface,height,froth);
}`
}

const profiles={
  talon:[.077,1.69,.64,.94],
  canoe:[.53,1.42,.33,0],
  paddle:[.24,1.33,.73,0]
}
const bufferEntry=(binding,buffer)=>({binding,resource:{buffer}})
const resourceEntry=(binding,resource)=>({binding,resource})

export async function createLake(device,{
  resolution=512, span=32, period=14, windSpeed=2.95, heading=.43,
  waveRms=.0155, windScale=1, waveSpeed=3.28, seed=4393
}={}){
  if(!Number.isInteger(resolution)||resolution<64||resolution>1536||
     ![span,period,windSpeed,waveSpeed].every(n=>Number.isFinite(n)&&n>0)||
     !Number.isFinite(waveRms)||!Number.isFinite(windScale)||windScale<0||windScale>2||!Number.isFinite(heading))throw Error('Invalid lake parameters')
  const resources=[]
  function buffer(label,size,binding){
    const b=device.createBuffer({label,size,usage:binding|GPUBufferUsage.COPY_DST})
    resources.push(b);return b
  }
  function texture(label,width){
    const t=device.createTexture({label,format:'rgba16float',size:[width,width],
      usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})
    resources.push(t);return t
  }
  const U=GPUBufferUsage.UNIFORM,B=GPUBufferUsage.STORAGE
  const spectrum=buffer('Wind spectrum',N*N*16,B)
  const frame=buffer('Lake time and frequency scale',16,U)
  const grid=buffer('Lake sampling transform',16,U)
  const temp=buffer('Fourier row transform',N*N*16,B)
  // The boat solver samples the last finished lake while the new impact
  // segments are still being prepared. Keep its old world transform too.
  const priorGrid=buffer('Previous lake sampling transform',16,U)
  const impulses=buffer('Water contact segments',32*MAX_SOURCES,B|GPUBufferUsage.COPY_SRC)
  const windMap=texture('Wind waves',N),wakeMap=texture('Wake normals',resolution)
  const windView=windMap.createView(),wakeView=wakeMap.createView()
  const sampler=device.createSampler({label:'Lake period',addressModeU:'repeat',addressModeV:'repeat',
    minFilter:'linear',magFilter:'linear'})
  const states=[0,1].map(i=>texture('Ripple state '+i,resolution).createView())
  const flows=[0,1].map(i=>texture('Foam flow '+i,resolution).createView())
  const steps=Array.from({length:MAX_STEPS},(_,i)=>buffer('Wave substep '+i,48,U))
  device.queue.writeBuffer(spectrum,0,windSeed(period,windSpeed,heading,waveRms,seed))
  const module=(code,label)=>device.createShaderModule({label,code})
  const spect=module(fft,'Parallel inverse Fourier transform')
  const local=module(solve,'Shallow-water waves')
  const pipeline=(m,entryPoint)=>device.createComputePipelineAsync({
    label:entryPoint,layout:'auto',compute:{module:m,entryPoint}})
  const [rows,columns,propagate,resolve]=await Promise.all([
    pipeline(spect,'rows'),pipeline(spect,'columns'),pipeline(local,'propagate'),pipeline(local,'resolve')])
  const group=(pipe,entries)=>device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries})
  const rowGroup=group(rows,[bufferEntry(0,spectrum),bufferEntry(1,frame),bufferEntry(2,temp)])
  const colGroup=group(columns,[bufferEntry(2,temp),resourceEntry(3,windView)])
  const simulation=steps.map(u=>states.map((s,i)=>group(propagate,[
    bufferEntry(0,u),bufferEntry(1,impulses),resourceEntry(2,s),resourceEntry(3,states[1-i]),
    resourceEntry(4,flows[i]),resourceEntry(5,flows[1-i]),resourceEntry(6,sampler)
  ])))
  const normals=states.map(s=>group(resolve,[
    bufferEntry(0,steps[0]),resourceEntry(2,s),resourceEntry(3,wakeView),bufferEntry(7,frame)]))
  const frameData=new Float32Array([0,Math.PI*2/period,windScale,0])
  const parameters=new Float32Array(12)
  const transform=new Float32Array([0,0,1/span,1/period])
  const contacts=new Float32Array(8*MAX_SOURCES)
  const groups=Math.ceil(resolution/8)
  const cell=span/resolution
  const maxDt=Math.min(.0125,.6*cell/waveSpeed)
  let slot=0,originX=0,originZ=0,prepared=null,rewind=false
  // Integrators may prepare wind first to fit a moving hull, then advance
  // local water once the paddle and foot trajectories are known.
  function wind(pass,time){
    frameData[0]=time
    device.queue.writeBuffer(frame,0,frameData)
    pass.setPipeline(rows);pass.setBindGroup(0,rowGroup);pass.dispatchWorkgroups(N)
    pass.setPipeline(columns);pass.setBindGroup(0,colGroup);pass.dispatchWorkgroups(N)
  }
  function prepare(encoder,time,reset=false,timestampWrites){
    const pass=encoder.beginComputePass({label:'Wind over the lake',timestampWrites})
    wind(pass,time)
    pass.end()
    prepared=encoder
    rewind=reset
  }
  function update(encoder,dt,time,x,z,sources=[],timestampWrites,applyContacts){
    dt=Math.max(0,Math.min(dt,maxDt*MAX_STEPS))
    const count=Math.max(1,Math.ceil(dt/maxDt))
    const delta=dt/count
    const cx=Math.round(x/cell),cz=Math.round(z/cell)
    if(rewind){
      // Suppress the old wake on a time cut. A full grid shift makes
      // the first integration step read the zero boundary everywhere.
      originX=cx+resolution+3
      transform[0]=originX*cell
    }
    device.queue.writeBuffer(priorGrid,0,transform)
    transform[0]=cx*cell;transform[1]=cz*cell
    device.queue.writeBuffer(grid,0,transform)
    let active=0
    for(const src of sources){
      if(active>=MAX_SOURCES)break
      if(Math.max(Math.abs(src.x-x),Math.abs(src.z-z))>span*.56)continue
      const off=active*8,profile=profiles[src.kind]??profiles.talon
      const endX=src.x,endZ=src.z
      const prevX=src.fromX??endX,prevZ=src.fromZ??endZ
      if(![prevX,prevZ,endX,endZ].every(Number.isFinite))continue
      const jumped=(endX-prevX)**2+(endZ-prevZ)**2>100
      contacts[off]=jumped?endX:prevX;contacts[off+1]=jumped?endZ:prevZ
      contacts[off+2]=endX;contacts[off+3]=endZ
      const rail=src.kind==='rail'
      contacts[off+4]=(rail?-1:1)*Math.max(cell*1.2,src.width??profile[0])
      contacts[off+5]=src.amplitude??profile[1]
      contacts[off+6]=src.foam??profile[2]
      contacts[off+7]=rail?Math.cos(src.roll??0):src.side??(active%2?1:-1)*profile[3]
      active++
    }
    if(active)device.queue.writeBuffer(impulses,0,contacts,0,active*8)
    // Optional GPU producers may refine segments from moving geometry.
    // Writes here become visible to all substeps after the compute pass.
    if(active&&applyContacts)applyContacts(encoder,active,time,dt)
    const pass=encoder.beginComputePass({label:'Canal waves, boat wakes and talon spray',timestampWrites})
    if(prepared!==encoder)wind(pass,time)
    prepared=null;rewind=false
    pass.setPipeline(propagate)
    parameters[0]=cx*cell-span*.5+cell*.5;parameters[1]=cz*cell-span*.5+cell*.5
    parameters[2]=cell;parameters[3]=delta
    parameters[8]=active;parameters[9]=waveSpeed**2;parameters[10]=1/(cell*cell);parameters[11]=Math.exp(-1.32*delta)
    for(let j=0;j<count;j++){
      parameters[4]=j?0:cx-originX;parameters[5]=j?0:cz-originZ
      parameters[6]=j/count;parameters[7]=(j+1)/count
      device.queue.writeBuffer(steps[j],0,parameters)
      pass.setBindGroup(0,simulation[j][slot]);pass.dispatchWorkgroups(groups,groups)
      slot=1-slot
    }
    originX=cx;originZ=cz
    pass.setPipeline(resolve);pass.setBindGroup(0,normals[slot]);pass.dispatchWorkgroups(groups,groups)
    pass.end()
    return transform
  }
  function entries(first=0){
    return [bufferEntry(first,grid),resourceEntry(first+1,windView),
      resourceEntry(first+2,wakeView),resourceEntry(first+3,sampler)]
  }
  function bindGroup(index,renderPipeline){
    return device.createBindGroup({layout:renderPipeline.getBindGroupLayout(index),entries:entries()})
  }
  return {update,prepare,bindGroup,entries,grid,priorGrid,impulses,windMap,wakeMap,sampler,windView,wakeView,
    destroy(){for(const r of resources)r.destroy()}}
}
