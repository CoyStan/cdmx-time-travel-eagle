// Integrate the first nine real spherical harmonics of sky visibility.
// Keep the flux of direct sun hitting the walls separate from the softer
// colour of the second diffuse bounce. This is independent of time of day
// within a flight and remains in world space throughout.
@group(1) @binding(0) var<storage,read> cells:array<u32>;
@group(1) @binding(1) var result:texture_storage_3d<rgba8unorm,write>;
@group(1) @binding(2) var source:texture_3d<f32>;
@group(1) @binding(3) var smoothField:sampler;
@group(1) @binding(4) var<uniform> region:Volume;
override samples:u32=32u;
override iteration:u32=0u;
struct Encounter {light:vec4f,solar:f32}
fn trace(origin:vec3f,d:vec3f)->Encounter{
  let metric=region.inverse*region.grid;
  let ray=d.xzy*metric;
  let fine=region.zone>.5;
  var p=origin;
  var found=0u;
  let budget=select(17u,25u,fine);
  for(var i=0u;i<budget;i++){
    let basic=select(1.35,2.86,i>8u);
    let detail=select(.431,select(.916,1.887,i>17u),i>9u);
    let len=select(basic,detail,fine);
    p+=ray*len;
    if(p.z<.32){return Encounter(vec4f(.012,.044,.061,0.),.0);}
    if(any(p<vec3f(0.))||any(p>=region.grid)){break;}
    let e=cells[index3d(vec3u(p),u32(region.grid.x))];
    if(e!=0u){found=e;break;}
  }
  if(found==0u){
    if(d.y<0.){return Encounter(vec4f(.052,.049,.047,0.),.0);}
    return Encounter(vec4f(0.,0.,0.,1.),.0);
  }
  let obj=vec3f(vec3u(found,found>>5u,found>>10u)&vec3u(31))/31.;
  let n=octDecode(vec2f(vec2u(found>>15u,found>>20u)&vec2u(31))/31.);
  let albedo=obj*obj;
  let nl=f32((found>>25u)&63u)/63.;
  // A ray approaching the rear of a thin fence cannot pick up the light
  // on the opposite face. The sky term supplies secondary diffuse fill.
  let direct=nl*smoothstep(-.19,.17,dot(-d,n))*sunSpectrum()/PI;
  var diffuse=mix(vec3f(.042,.037,.034),vec3f(.273,.338,.446),.5+.5*n.y);
  if(iteration>0u){
    let facing=select(n,-n,dot(n,d)>0.);
    let pos=(p+metric*(facing.xzy*1.93-.36*d.xzy)*min(1.,region.edge*.809))/region.grid;
    let margin=1.5/f32(textureDimensions(source).z);
    let uvw=vec3f(pos.xy,clamp(pos.z,margin,1.-margin)/3.);
    let sky=textureSampleLevel(source,smoothField,uvw,0.);
    let glow=textureSampleLevel(source,smoothField,uvw+vec3f(0.,0.,1./3.),0.).rgb;
    let lobe=textureSampleLevel(source,smoothField,uvw+vec3f(0.,0.,2./3.),0.).rgb*2.-1.;
    let access=saturate(.5*sky.w+dot(sky.xyz-.5,facing)*1.064);
    let secondary=glow*glow*clamp(1.+1.71*dot(lobe,facing),.092,2.5);
    diffuse=.014+skySpectrum(facing)*access+secondary;
  }
  return Encounter(vec4f(albedo*(direct+diffuse),0.),dot(luminance,albedo*direct));
}
@compute @workgroup_size(8,8,1)
fn gather(@builtin(global_invocation_id) local:vec3u){
  // Use absolute cell coordinates for both storage and random phases.
  let i=local+vec3u(0u,0u,u32(region.layer));
  let dim=textureDimensions(result)/vec3u(1u,1u,select(3u,4u,iteration>0u));
  let size=vec3f(dim);
  let uv=(vec3f(i)+.5)/size;
  let pos=uv*region.grid;
  let rotation=.427*ig(vec2f(i.xy))+.24*f32(i.z)+f32(iteration)*1.76;
  var radial=vec2f(cos(rotation),sin(rotation));
  var sky=vec4f(0.);
  var diagonal=vec2f(0.);
  var mixed=vec3f(0.);
  var solar=.0;
  var bounce=vec3f(0.);
  var lobe=vec3f(0.);
  for(var j=0u;j<samples;j++){
    let y=(f32(j)+.5)*2./f32(samples)-1.;
    let q=radial*sqrt(max(0.,1.-y*y));
    let dir=vec3f(q.x,y,q.y);
    let ray=trace(pos,dir);
    let hit=ray.light;
    if(iteration>0u){
      // Q is symmetric and trace-free, so xx, yy, xy, yz and zx suffice.
      diagonal+=hit.a*(dir.xy*dir.xy-vec2f(1./3.));
      mixed+=hit.a*dir*dir.yzx;
      solar+=ray.solar;
    }
    sky+=hit.a*vec4f(dir,1.);
    bounce+=hit.rgb;
    lobe+=dot(hit.rgb,luminance)*dir;
    radial=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689)*radial;
  }
  let k=1./f32(samples);
  sky*=k;bounce*=k;lobe*=k;
  let direction=lobe/max(dot(bounce,luminance),.003);
  let stride=vec3u(0u,0u,dim.z);
  textureStore(result,i,vec4f(sky.xyz*1.88+.5,sky.w*2.));
  let share=k*solar/max(.0003,dot(bounce,luminance));
  textureStore(result,i+stride,vec4f(sqrt(saturate(bounce)),share));
  textureStore(result,i+2u*stride,vec4f(.5+.5*direction,.5+5.25*k*diagonal.x));
  if(iteration>0u){
    textureStore(result,i+3u*stride,.5+5.25*k*vec4f(diagonal.y,mixed));
  }
}
