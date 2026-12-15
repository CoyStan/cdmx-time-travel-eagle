// One layer covers 0.8 seconds of track at one reference speed.
// Positive local X points abeam, Y towards the bow. Mirror X on sampling.
// Use dispersive radial pulses, then sum their gradients AFTER rotating
// them to the local frame. This preserves both transverse and diverging seas.
fn extent(age:f32)->f32{return 3.67+age*1.93;}
@group(0) @binding(0) var<storage,read> pulse:array<vec2f>;
@group(0) @binding(1) var field:texture_storage_2d_array<rgba16float,write>;
// A shoulder of displaced water builds up against the tapered bow, then
// separates at the ends and returns down the sides. The height and both
// slope components must agree at water level, even in reflected light.
fn shoulder(p:vec2f,speed:f32,beam:f32)->vec2f{
  let u=abs(p.y);
  // Follow the waterline section of each log down to the immersed
  // flat. The prow turns sharply upwards before the end of the gunwale.
  let t=min(1.,u/3.);
  let cut=select(.214,.09,beam<.361);
  let width=beam*(1.-t*t*(.116+.069*t*t)-cut*smoothstep(2.17,3.21,u))*(1.-.238*smoothstep(2.39,2.59,u));
  let taper=max(-.38,p.x-width);
  let tip=u-2.523;
  let d=length(max(vec2f(taper,tip),vec2f(0.)))+min(0.,max(taper,tip))-.012;
  let run=1.-smoothstep(.57,1.45,abs(p.y-2.37));
  let tail=smoothstep(1.64,2.6,-p.y);
  let power=.213+.881*run+.387*tail;
  let curve=exp(-39.*(d-.076)*(d-.076));
  let skirt=exp(-18.*(d-.355)*(d-.355));
  let crease=exp(-89.*(d-.035)*(d-.035));
  let heave=(.064*curve-.019*skirt)*power*speed+.009*crease;
  let dip=(1.-smoothstep(-.216,-.053,d))*.126;
  let spray=exp(-24.*(d-.103)*(d-.103))*power;
  let separation=abs(p.x-.864*beam+min(0.,p.y+2.523)*.206);
  let trace=tail*(1.-smoothstep(2.64,5.83,u))*exp(-21.*separation*separation);
  return vec2f(heave-dip,(spray+trace*.614)*speed+.122*crease);
}
// Same metre-scale bow and transverse wave packet as the Cycles lake.
// Blend out before the pressure footprint ends. Never interpolate a
// mirrored derivative across the keel. Axes are abeam and forwards.
fn foldedCrest(q:vec2f)->vec2f{
  let a=sqrt(q.x*q.x+.0036);
  let b=2.382-q.y;
  let tip=clamp(1.72*b+.3,0.,1.);
  let taper=(1.-smoothstep(4.953,6.32,a))*(1.-smoothstep(10.91,14.33,b));
  let w=a-.293*b-.41;
  let u=sin(7.82*w-.41*b+.66)*exp(-.497*w*w);
  let v=.38*sin(14.02*w+.31*b)*exp(-.23*w*w);
  let train=sin(7.47*length(vec2f(b-.65,1.1401754*a)))*exp(-.461*a);
  let fan=tip*taper*exp(-max(0.,b)*.16);
  let h=(u+v+.36*train)*fan;
  let inside=smoothstep(.319,.74,a+.739*max(.0,b-4.32));
  let froth=smoothstep(.492,1.323,h)*inside;
  return vec2f(.0438*h*inside,.197*froth);
}
fn series(q:vec2f,slot:u32)->vec2f{
  if(slot==4u){return foldedCrest(q);}
  let width=select(.46,.34,slot>=2u);
  return shoulder(q,f32(slot&1u),width);
}
fn populate(id:vec3u){
  let uv=(vec2f(id.xy)+.5)/vec2f(textureDimensions(field));
  let q=vec2f(uv.x*6.4,uv.y*16.64-12.);
  let slot=id.z-90u;
  let dx=vec2f(.024,0.);
  let dz=dx.yx;
  let surface=series(q,slot);
  let gx=series(q+dx,slot).x-series(q-dx,slot).x;
  let gz=series(q+dz,slot).x-series(q-dz,slot).x;
  textureStore(field,vec2i(id.xy),i32(id.z),vec4f(vec2f(gx,gz)/.048,surface));
}
@compute @workgroup_size(8,8)
fn integrate(@builtin(global_invocation_id) id:vec3u){
  if(id.z>=90u){populate(id);return;}
  let band=id.z/9u;
  let speed=f32(id.z%9u)*.4;
  let radius=extent(f32(band));
  let dim=vec2f(textureDimensions(field));
  let q=(vec2f(id.xy)+.5)/dim;
  let p=vec2f(q.x,q.y*2.-1.)*radius;
  var h=0.;var gradient=vec2f(0.);
  for(var j=0u;j<16u;j++){
    let t=(f32(j)-7.5)*.05;
    let r=p+vec2f(0.,speed*t);
    let d=max(length(r),1.e-6);
    let u=min(702.,25.*d);
    let index=704u*(16u*band+j)+u32(u);
    let response=mix(pulse[index],pulse[index+1u],fract(u));
    h+=response.x;
    gradient+=r*(response.y/d);
  }
  let envelope=1.-smoothstep(.76,.993,length(p)/radius);
  textureStore(field,vec2i(id.xy),i32(id.z),vec4f(gradient,h,0.)*envelope);
}
