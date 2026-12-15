// Reconstruct the last eight seconds of motion from short pressure
// records. Pack the actual wave slope and elevation in one world atlas.
struct Segment{
  mid:vec2f,dir:vec2f,
  speed:f32,amplitude:f32,age:f32,trail:f32
}
@group(0) @binding(0) var<storage,read> course:array<Segment>;
@group(0) @binding(1) var atlas:texture_2d_array<f32>;
@group(0) @binding(2) var waterFilter:sampler;
struct Hull{
  @builtin(position) p:vec4f,
  @location(0) uv:vec2f,
  @location(1) @interpolate(flat) dir:vec2f,
  @location(2) @interpolate(flat) level:vec4f
}
@vertex fn corner(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32)->Hull{
  let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.))[i];
  let m=course[j];
  let right=vec2f(m.dir.y,-m.dir.x);
  let world=m.mid+(m.dir*q.y+right*q.x)*(3.67+m.age*1.93);
  if(m.age<0.){
    let p=q*vec2f(6.4,8.32)-vec2f(0.,3.68);
    let local=m.mid+(m.dir*p.y+right*p.x)*m.amplitude;
    return Hull(vec4f(local*vec2f(1.,-1.)/48.,0.,1.),p,m.dir,vec4f(m.amplitude,m.speed,m.trail,2.));
  }
  let k=clamp(m.speed*2.5,.0,7.999);
  return Hull(vec4f(world*vec2f(1.,-1.)/48.,0.,1.),q,m.dir,vec4f(9.*m.age+floor(k),fract(k),m.amplitude,m.trail));
}
// The immersed profile is affine in forward speed. Translate abeam
// according to the exact breadth at this station, including each end.
fn hull(v:Hull)->vec4f{
  let size=v.level.x;
  let beam=v.level.z;
  let speed=clamp(v.level.y,0.,1.668);
  let q=vec2f(abs(v.uv.x),v.uv.y);
  let rise=smoothstep(.018,.913,speed)*min(1.24,speed*1.048);
  let uv=vec2f(q.x/6.4,(q.y+12.)/16.64);
  let field=textureSampleLevel(atlas,waterFilter,uv,94,0.);
  var state=field*rise;
  // Beyond the fixed waterline only the long train survives.
  if(q.x<beam+2.14&&abs(q.y+.854)<5.146){
    let small=beam<.361;
    let layer=select(90,92,small);
    let breadth=select(.46,.34,small);
    let delta=beam-breadth;
    let h=abs(q.y);
    let t=min(1.,h/3.);
    let cut=select(.214,.09,small);
    let factor=(1.-t*t*(.116+.069*t*t)-cut*smoothstep(2.17,3.21,h))*(1.-.238*smoothstep(2.39,2.59,h));
    let shift=delta*mix(factor,.864,smoothstep(2.55,3.48,-q.y));
    let st=uv-vec2f(shift/6.4,0.);
    let still=textureSampleLevel(atlas,waterFilter,st,layer,0.);
    let under=textureSampleLevel(atlas,waterFilter,st,layer+1,0.);
    let shoulder=mix(still,under,speed);
    state+=shoulder;
  }
  let right=vec2f(v.dir.y,-v.dir.x);
  let slope=right*sign(v.uv.x)*state.x+v.dir*state.y;
  return vec4f(slope*min(1.,.566/max(.01,length(slope))),size*state.z,.925*state.w);
}
@fragment fn pressure(v:Hull)->@location(0) vec4f{
  if(v.level.w>1.5){return hull(v);}
  let st=vec2f(abs(v.uv.x),v.uv.y*.5+.5);
  let layer=i32(v.level.x);
  let a=textureSampleLevel(atlas,waterFilter,st,layer,0.);
  let b=textureSampleLevel(atlas,waterFilter,st,layer+1,0.);
  let s=mix(a,b,v.level.y)*v.level.z;
  let side=vec2f(v.dir.y,-v.dir.x);
  let gradient=side*sign(v.uv.x)*s.x+v.dir*s.y;
  // The centres of the stored pressure segments are also historical
  // stern positions. Accumulate two streaks of air along this actual
  // track. Their width expands as the vortices lose energy. Integrate a
  // full segment in the travel direction so faster boats leave no gaps.
  var air=.0;
  if(v.level.w>.5){
    let age=floor(v.level.x*(1./9.));
    let t=age+.5;
    let speed=.4*(v.level.x-9.*age+v.level.y);
    let local=vec2f(abs(v.uv.x),v.uv.y)*(3.67+age*1.93);
    let arm=.281+.131*t;
    let width=.124+.056*t;
    let u=(local.x-arm)/width;
    let halfRun=.4*speed;
    let w=local.y/(.104+1.07*halfRun);
    let spread=exp(-.51*u*u-.71*w*w);
    let amount=.714*speed/(.229+speed);
    air=amount*v.level.z*28.37*exp(-.293*t)*spread;
  }
  return vec4f(gradient,s.z,air);
}
