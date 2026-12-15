@group(0) @binding(0) var underside:texture_depth_2d;
@group(0) @binding(1) var returnField:texture_storage_2d<rgba8unorm,write>;
var<private> lastContactPixel:vec2i;
fn altitude(x:vec2i)->f32{
  let z=textureLoad(underside,clamp(x,vec2i(0),lastContactPixel),0);
  return select(z*3.5-1.11,80.,z>.99999);
}
fn fill(h:f32,r:f32)->f32{
  let y=max(h,.0);
  return r*r/(r*r+y*y);
}
fn colour(c:vec3f)->vec3f{
  let x=saturate(c);
  return select(1.055*pow(x,vec3f(1./2.4))-.055,12.92*x,x<vec3f(.0031308));
}
@compute @workgroup_size(8,8)
fn occlusion(@builtin(global_invocation_id) id:vec3u,@builtin(num_workgroups) groups:vec3u){
  lastContactPixel=vec2i(8u*groups.xy)-1;
  let p=vec2i(id.xy);
  let roof=altitude(p);
  let blocked=1.-smoothstep(-.034,.102,roof);
  var near=.0;
  var shadow=.0;
  var axis=vec2f(0.);
  // Compare actual clearances. A wide deck overhead blocks the sky,
  // but only an object at the interface can bend the meniscus.
  for(var j=0u;j<8u;j++){
    let a=f32(j)*.7853981634;
    let v=vec2f(cos(a),sin(a));
    let lip=altitude(p+vec2i(round(1.08*v)));
    let wall=altitude(p+vec2i(round(2.76*v)));
    let mid=altitude(p+vec2i(round(6.31*v)));
    let hull=altitude(p+vec2i(round(14.81*v)));
    let high=altitude(p+vec2i(round(33.74*v)));
    let wet=1.-smoothstep(-.018,.112,lip);
    let wide=1.-smoothstep(-.018,.129,wall);
    let swell=1.-smoothstep(-.026,.17,mid);
    let core=.616*wet+.267*wide+.117*swell;
    let occult=max(max(fill(lip,.049),.913*fill(wall,.104)),max(.763*fill(mid,.257),max(.53*fill(hull,.533),.286*fill(high,1.17))));
    shadow+=occult;
    near+=core;
    axis+=core*v;
  }
  let dir=axis*min(.421,1./max(.01,length(axis)));
  let contact=.319*blocked+.681*near*.125;
  let shelter=max(.948*shadow*.125,.891*fill(roof,.218));
  textureStore(returnField,id.xy,vec4f(colour(vec3f(contact,shelter,.5+.5*dir.x)),.5+.5*dir.y));
}
