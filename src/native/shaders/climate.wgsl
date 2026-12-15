// Resolve irradiance and water retention from one weather clock.
// All quadrature is in world coordinates, including after a replay seek.
@group(1) @binding(0) var reflectionLobes:texture_storage_2d<rgba8unorm,write>;
@group(1) @binding(1) var pastLight:texture_storage_2d<rgba8unorm,write>;
fn compact(x:vec3f)->vec3f{
  let v=saturate(x);
  return select(1.055*pow(v,vec3f(1./2.4))-.055,v*12.92,v<vec3f(.0031308));
}
// Integrate the direct and overhead transmittance of this *same* cloud
// field over the previous few minutes. Recently sheltered locations cool
// down. Under the open sun the surface film disappears more quickly
// than the moisture trapped in pores. Precompute once per sun direction
// because the air mass is advected as a continuous map.
@compute @workgroup_size(8,8)
fn moisture(@builtin(global_invocation_id) id:vec3u){
  let location=(vec2f(id.xy)-3.5)/384.;
  let sun=STORM_BASE*f.sun.xz/(f.sun.y*STORM_SPAN);
  let vel=stormFlow(1.)/STORM_SPAN;
  let dim=vec2f(textureDimensions(panorama));
  var evaporation=.0;
  var cool=.0;
  var overcast=.0;
  var last=.0;
  var weight=.0;
  for(var i=0u;i<96u;i++){
    let age=(f32(i)+.5)*2.75;
    let x=location+vel*age;
    let lower=(vec2f(2050.,2562.)+fract(x)*384.)/dim;
    let upper=(vec2f(2050.,2562.)+fract(x+sun)*384.)/dim;
    let sky=textureSampleLevel(panorama,envFilter,lower,0.);
    let clear=textureSampleLevel(panorama,envFilter,upper,0.);
    let direct=select(clear.y,clear.x,f.sun.y>.6);
    let delay=exp(-age*.0317);
    let shade=1.-sky.b;
    evaporation+=direct*(1.-.133*shade);
    cool+=shade*delay;
    overcast+=shade;
    last+=direct*delay;
    weight+=delay;
  }
  let values=vec3f(evaporation/96.,cool/weight,overcast/96.);
  textureStore(pastLight,id.xy,vec4f(compact(values),last/weight));
}
// Tabulate the colour arriving inside the actual sky openings. Directions
// occupy an octahedral hemisphere. Six layers integrate from a slit to a
// full projected hemisphere. Sample the projected solid angle directly
// with a low-discrepancy spiral. Keep the disc in the shadow solve.
@compute @workgroup_size(8,8)
fn integrateDome(@builtin(global_invocation_id) id:vec3u){
  let uv=2.*vec2f(id.xy)/39.-1.;
  let q=.5*vec2f(uv.x+uv.y,uv.x-uv.y);
  let n=unit(vec3f(q.x,1.-max(abs(uv.x),abs(uv.y)),q.y));
  // Continuous frame around the zenith. The normal never goes below
  // the horizon, so the denominator stays above one.
  let k=1./(1.+n.y);
  let t=vec3f(1.-k*n.x*n.x,-n.x,-k*n.x*n.z);
  let b=cross(n,t);
  let width=mix(.056,1.,f32(id.z)*.2);
  let turn=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689);
  var disc=vec2f(.985585,.169182);
  var power=vec3f(.0);
  var visible=.0;
  for(var i=0u;i<64u;i++){
    let r=(f32(i)+.5)*(width/64.);
    let ray=n*sqrt(1.-r)+sqrt(r)*(t*disc.x+b*disc.y);
    disc=turn*disc;
    if(ray.y<=.0){continue;}
    let mu=saturate(dot(ray,f.sun.xyz));
    let high=f.sun.y>.6;
    var light=vec3f(0.);
    if(high){
      light=lowerSky(ray,clearDome(ray),mu)*1.105;
    }else{
      let peak=.093*pow(mu,78.)+.46*pow(mu,9.);
      light=min(skyColor(ray),vec3f(4.))+peak*vec3f(1.,.638,.26);
    }
    power+=light;
    visible+=1.;
  }
  let window=power/max(1.,visible);
  let at=id.xy+vec2u(40u*id.z,72u);
  textureStore(reflectionLobes,at,vec4f(compact(window/4.),visible*(1./64.)));
}
// The GGX half vector distribution projected into reflected directions.
// Clip at the real horizon before normalization. The sky is radiance
// without the solar disc, which the material integrates separately.
@compute @workgroup_size(8,8)
fn filterSky(@builtin(global_invocation_id) id:vec3u){
  let polar=vec2f((vec2f(id.xy)-3.5)/vec2f(192.,64.));
  let phi=TAU*(polar.x-.5);
  let h=clamp(polar.y,.0,1.)*PI*.5;
  let up=sin(h);
  let r=vec3f(sin(phi)*cos(h),up,cos(phi)*cos(h));
  let tangent=vec3f(cos(phi),.0,-sin(phi));
  let bitangent=cross(r,tangent);
  let width=array<f32,4>(.032,.083,.215,.558)[id.z];
  var disk=vec2f(.9916648,.1288445);
  let turn=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689);
  var sum=vec3f(0.);
  var mass=.0;
  var visible=.0;
  for(var i=0u;i<20u;i++){
    let q=(f32(i)+.311)/20.;
    let slope=width*sqrt(q/(1.-q));
    let cosine=(1.-slope*slope)/(1.+slope*slope);
    let sine=2.*slope/(1.+slope*slope);
    let lateral=tangent*disk.x+bitangent*disk.y;
    let ray=r*cosine+lateral*sine;
    disk=turn*disk;
    let k=max(.0,cosine);
    mass+=k;
    if(ray.y<.0||k<.001){continue;}
    let mu=saturate(dot(ray,f.sun.xyz));
    let value=lowerSky(ray,clearDome(ray),mu);
    sum+=value*k;
    visible+=k;
  }
  let at=id.xy+vec2u(200u*id.z,0u);
  textureStore(reflectionLobes,at,vec4f(compact(sum/(max(.001,visible)*6.)),visible/mass));
}
