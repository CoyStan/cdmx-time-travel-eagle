// Which portions of the overscanned, reflected view can feed a visible
// water pixel? Test actual eye depth, before rendering the mirror. A tile
// containing even one candidate stays active. Each thread checks a small
// rectangle. A wave margin above sea level covers the displaced geometry.
export async function waterMask(gpu,frame,globals,pyramid,targets=[{format:'rgba16float'}]){
  const {device,shader,layout,pipelineLayout,group}=gpu
  const C=GPUShaderStage.COMPUTE
  const module=await shader('Lake tile visibility',frame+source)
  const surfaces=layout('Lake coverage',[[C,'depth'],[C,'storage']])
  const pipeline=await device.createComputePipelineAsync({
    label:'Detect visible water tiles',layout:pipelineLayout(globals,surfaces),compute:{module,entryPoint:'tiles'}})
  // In the mirror, close dry regions before drawing the city. The
  // reverse-Z test rejects fragments there without evaluating lighting.
  const demand=layout('Mirror mask',[[GPUShaderStage.VERTEX,'read-only-storage']])
  const flags=group('Surface footprint',demand,[pyramid])
  const stop=await shader('Mirror aperture',frame+aperture)
  const close=await device.createRenderPipelineAsync({
    label:'Mask dry reflections',layout:pipelineLayout(globals,demand),
    vertex:{module:stop,entryPoint:'cell'},
    fragment:{module:stop,entryPoint:'unlit',targets:targets.map(t=>({...t,writeMask:0}))},
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'always'}})
  let input=null
  return {resize(depth){input=group('Lens depth and reflection tiles',surfaces,[depth,pyramid])},
    limit(pass,header){
      pass.setPipeline(close);pass.setBindGroup(0,header);pass.setBindGroup(1,flags)
      pass.draw(6,40*20)
    },
    generate(cmd,header){
      cmd.clearBuffer(pyramid,43520*4,17*4)
      const pass=cmd.beginComputePass({label:'Visible water'})
      pass.setPipeline(pipeline);pass.setBindGroup(0,header);pass.setBindGroup(1,input)
      pass.dispatchWorkgroups(32,16);pass.end()
    }}
}
const aperture=`
struct Coverage { levels:array<f32,43520>,wet:array<u32,17> }
@group(1) @binding(0) var<storage,read> field:Coverage;
@vertex fn cell(@builtin(vertex_index) k:u32,@builtin(instance_index) i:u32)->@builtin(position) vec4f{
  let tile=vec2i(i32(i%40u)-4,i32(i/40u)-2);
  // Overscan the 32 by 16 grid and leave room for highly sloped wakes,
  // vertical displacement at the surface and the outer radiance taps.
  let blur=mix(1.51,.388,smoothstep(2.,19.,f.focus.y));
  let margin=vec2i(ceil(blur*vec2f(2.528,2.288)+.18));
  let a=vec2u(clamp(tile-margin,vec2i(0),vec2i(31,15)));
  let b=vec2u(clamp(tile+margin,vec2i(0),vec2i(31,15)));
  let columns=(0xffffffffu<<a.x)&(0xffffffffu>>(31u-b.x));
  for(var j=a.y;j<=b.y;j++){
    if((columns&field.wet[j])!=0u){return vec4f(0.,0.,-1.,1.);}
  }
  let corners=array<vec2i,6>(vec2i(0,0),vec2i(0,1),vec2i(1,1),vec2i(0,0),vec2i(1,1),vec2i(1,0));
  let uv=vec2f(tile+corners[k])/vec2f(32.,16.);
  return vec4f((uv-.5)*vec2f(2.,-2.)/1.207,1.,1.);
}
// Depth only. No colour interface, valid for both RGBA16F and the
// split renderer's unsigned integer material attachments.
@fragment fn unlit(){}
`
const source=`
struct Flags { levels:array<f32,43520>,wet:array<atomic<u32>,17>,waterLine:array<f32,512> }
@group(1) @binding(0) var sceneZ:texture_depth_2d;
@group(1) @binding(1) var<storage,read_write> field:Flags;
var<workgroup> steepest:atomic<u32>;
@compute @workgroup_size(8,8)
fn tiles(@builtin(local_invocation_id) id:vec3u,@builtin(workgroup_id) cell:vec3u){
  let div=vec2u(32,16);
  let size=textureDimensions(sceneZ);
  let lo=cell.xy*size/div;
  let hi=(cell.xy+1u)*size/div;
  let slice=(hi-lo+7u)/8u;
  let a=lo+id.xy*slice;
  let b=min(hi,a+slice);
  let axis=vec4f(f.inv[0].y,f.inv[1].y,f.inv[2].y,f.inv[3].y);
  let step=vec2f(2.,-2.)/f.screen.xy;
  let u=(vec2f(a)+.5)*step+vec2f(-1.,1.);
  let height=dot(u,axis.xy)+axis.w;
  var open=false;
  for(var y=a.y;y<b.y;y++){
    let row=height+axis.y*step.y*f32(y-a.y);
    for(var x=a.x;x<b.x;x++){
      let z=textureLoad(sceneZ,vec2i(i32(x),i32(y)),0);
      let h=row+axis.x*step.x*f32(x-a.x)+axis.z*z;
      if(h<.184*(z/f.optic.y+.0001)){
        open=true;break;
      }
    }
    if(open){break;}
  }
  if(open){
    // Homogeneous ray height per metre of view depth. Bound the most
    // downward-facing direction over the whole thread's rectangle,
    // including pixel centres we skipped once we found open water.
    let change=axis.xy*step*vec2f(slice);
    let down=f.inv[3].w*f.eye.y-height-min(0.,change.x)-min(0.,change.y);
    atomicMax(&steepest,bitcast<u32>(max(.000001,down)));
  }
  workgroupBarrier();
  if(id.x==0u&&id.y==0u){
    let flag=1u<<cell.x;
    let slope=bitcast<f32>(atomicLoad(&steepest));
    if(slope>0.){
      field.waterLine[cell.y*32u+cell.x]=max(0.,f.eye.y-.201)/slope;
      atomicOr(&field.wet[cell.y],flag);
      atomicOr(&field.wet[16],flag);
    }
  }
}
`
