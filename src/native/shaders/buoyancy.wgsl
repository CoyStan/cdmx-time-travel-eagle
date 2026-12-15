// Integrate an critically damped roll, pitch and heave mode for each active
// crew frame. Query the water outside the hull, away from its own
// displacement. A small portion of the shorter chop makes it aboard.
struct Shape{x:vec4f,y:vec4f,z:vec4f,tint:vec4f,motion:vec4f}
struct Drive{grip:vec4f,shaft:vec4f,trim:vec4f,seat:vec4f}
struct HullState{value:vec4f,velocity:vec4f}
struct Lens{eye:vec4f,bird:vec4f,settings:vec4f}
@group(0) @binding(0) var<storage,read> craft:array<Shape>;
@group(0) @binding(1) var<storage,read> crew:array<Cue>;
@group(0) @binding(2) var<storage,read_write> forces:array<Drive>;
@group(0) @binding(3) var<storage,read_write> record:array<HullState>;
@group(0) @binding(4) var<uniform> lens:Lens;
@compute @workgroup_size(64)
fn buoyancy(@builtin(global_invocation_id) i:vec3u){
  if(i.x>=u32(lens.settings.z)){return;}
  let o=craft[u32(crew[i.x].actor.x)];
  let id=u32(o.motion.x);
  let x=vec2f(o.x.x,o.z.x);
  let z=vec2f(o.x.z,o.z.z);
  let centre=vec2f(o.x.w,o.z.w);
  let size=o.y.y;
  let r=length(lens.eye.xyz-vec3f(centre.x,0.,centre.y));
  if(r>88.){return;}
  var port=0.;var starboard=0.;var along=0.;
  // Least squares plane on the two strips alongside the log.
  for(var j=-2;j<=2;j++){
    let a=f32(j)*1.012;
    let q=centre+z*a;
    let l=workingHeight(q-x*.766,r);
    let u=workingHeight(q+x*.766,r);
    port+=l;starboard+=u;along+=(l+u)*a;
  }
  let mean=(port+starboard)*.1;
  let roll=clamp((starboard-port)/(7.66*size),-.044,.044);
  let pitch=clamp(-along/(20.483*size),-.027,.027);
  let equilibrium=vec3f(.766*roll,pitch,mean/size);
  let time=lens.bird.w;
  let old=record[id];
  var value=equilibrium;
  var velocity=vec3f(0.);
  let t=time-old.value.w;
  // Smooth a short wake over the length of the boat. Use the analytic
  // critically damped solution so the decay remains stable at low FPS.
  if(old.velocity.w>0.&&t<.127&&t>=0.&&lens.settings.x<.5){
    let omega=vec3f(13.8,16.1,15.6);
    let keep=exp(-omega*t);
    let d=old.value.xyz-equilibrium;
    let b=old.velocity.xyz+omega*d;
    value+=(d+b*t)*keep;
    velocity=(old.velocity.xyz-omega*b*t)*keep;
  }
  record[id]=HullState(vec4f(value,time),vec4f(velocity,1.));
  let drive=forces[i.x].trim;
  forces[i.x].trim=vec4f(drive.xyz+value,drive.w);
}
