import {lakeShader} from '../gpu-lake.mjs'
// Near-field inputs used by the boat, blade and wing contact solvers.
// Wind and moving pressure are evaluated at the new time, while the
// response to local contact is from the last completed substep.
export const shippingResponse=`
fn pressureAt(xz:vec2f,range:f32,centre:vec2f)->vec4f{
  let q=xz-centre;
  let fade=(1.-smoothstep(38.,47.6,max(abs(q.x),abs(q.y))))*(1.-smoothstep(59.,89.,range));
  return textureSampleLevel(shipping,lakeSampler,q/96.+.5,0.)*fade;
}
fn fetchAt(distance:f32,amount:f32)->f32{
  return mix(1.,.614+.261*smoothstep(.12,4.31,distance)+.247*smoothstep(7.7,14.,distance),amount);
}`
export const sampling=lakeShader(1,0)+`
@group(1) @binding(4) var shipping:texture_2d<f32>;
@group(1) @binding(5) var estuary:texture_2d<f32>;
@group(1) @binding(6) var<uniform> harbor:vec4f;
`+shippingResponse+`
fn workingHeight(xz:vec2f,r:f32)->f32{
  let wind=lakeSurface(xz,r).z;
  let wake=pressureAt(xz,r,harbor.xy).z;
  let bank=textureSampleLevel(estuary,lakeSampler,xz/1536.+.5,0.).r*15.-1.;
  return (wind+harbor.z*wake)*fetchAt(bank,harbor.w)*(1.-smoothstep(31.,87.,r));
}`
export function waterline(gpu,water,gravity,shore){
  const C=GPUShaderStage.COMPUTE
  const {priorGrid,sampler,windView,wakeView}=water
  const clock=gpu.buffer('Shipping grid',16,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const layout=gpu.layout('Tide and banks',[[C,'uniform'],[C,'float'],[C,'float'],[C,'filtering'],[C,'float'],[C,'float'],[C,'uniform']])
  const binding=gpu.group('Contact surface',layout,[priorGrid,windView,wakeView,sampler,gravity.map,shore,clock])
  const values=new Float32Array(4)
  function update(c,strength,fetch){
    values[0]=Math.round(c.x*8)*.125
    values[1]=Math.round(c.z*8)*.125
    values[2]=strength;values[3]=fetch
    gpu.write(clock,values)
  }
  return {layout,binding,update}
}
