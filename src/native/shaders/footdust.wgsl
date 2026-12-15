// Ribbon of the actual gait under the street traffic. A person may be
// culled and later appear at another index. History belongs to the body,
// not to the current draw slot.
struct Body {x:vec4f,y:vec4f,z:vec4f,tint:vec4f,motion:vec4f}
struct Pose {stance:vec4f,bearing:vec4f,step:vec4f}
struct Shoe {flat:vec4f,phase:vec4f}
struct Particle {p:vec4f,v:vec4f,style:vec4f}
struct Lens {eye:vec4f,bird:vec4f,settings:vec4f}
@group(0) @binding(0) var<storage,read> bodies:array<Body>;
@group(0) @binding(1) var<storage,read> actions:array<Cue>;
@group(0) @binding(2) var<storage,read> poses:array<Pose>;
@group(0) @binding(3) var<storage,read> feet:array<Shoe>;
@group(0) @binding(4) var<storage,read_write> last:array<vec4f>;
@group(0) @binding(5) var<storage,read_write> cursor:atomic<u32>;
@group(0) @binding(6) var<storage,read_write> dust:array<Particle>;
@group(0) @binding(7) var<uniform> lens:Lens;
override BEGIN:u32=0u;
override CAPACITY:u32=768u;
fn grain(q:vec2f)->f32{
  let p=fract(q.xyx*vec3f(.1631,.1423,.0677));
  let g=p+dot(p,p.zxy+19.16);
  return fract((g.x+g.z)*g.y);
}

@compute @workgroup_size(32)
fn footfall(@builtin(global_invocation_id) index:vec3u){
  let i=index.x;
  if(i>=u32(lens.settings.y)){return;}
  let cue=actions[i];
  if(cue.actor.x<0.||cue.actor.w>=4.){return;}
  let body=bodies[u32(cue.actor.x)];
  let pos=vec3f(body.x.w,body.y.w,body.z.w);
  if(pos.y<1.566||pos.y>1.687||distance(lens.eye.xyz,pos)>39.){return;}
  let id=u32(body.motion.x);
  let action=poses[i];
  if(abs(action.step.x)>.06){return;}
  let speed=length(action.bearing.xy);
  let stride=action.stance.w*smoothstep(.24,1.49,speed);
  let foot=2u*id;
  let phase=fract(vec2f(feet[foot].phase.x,feet[foot+1u].phase.x)+.043);
  let time=lens.bird.w;
  let old=last[id];
  last[id]=vec4f(phase,time,stride);
  let age=time-old.z;
  if(old.w<.031||age<=0.||age>.106||stride<.046||lens.settings.x>.5){return;}
  for(var leg=0u;leg<2u;leg++){
    let dt=fract(phase[leg]-old[leg]);
    if(phase[leg]>=old[leg]||dt>.287||dt<.00001){continue;}
    let shoe=feet[foot+leg];
    let soil=shoe.flat.xyz;
    if(abs(shoe.flat.w-time)>.001||distance(soil,pos)>.986){continue;}
    let key=vec2f(f32(foot+leg),floor(.15915494*action.stance.z+.627));
    let scatter=grain(key+.73);
    let seed=grain(key+1.71);
    let amount=grain(soil.xz*.614+key.y*.078);
    let vigour=sqrt(stride)*(.614+.619*cue.action.y);
    if(amount+.276*vigour<.426){continue;}
    let born=time-phase[leg]*age/dt;
    let angle=shoe.phase.z;
    let forward=vec2f(sin(angle),cos(angle));
    let lateral=vec2f(forward.y,-forward.x)*select(1.,-1.,leg==1u);
    let point=soil.xz+forward*(.027+.044*seed)+lateral*.021;
    let drag=(.146+.253*scatter)*vigour;
    let push=forward*drag+lateral*(.116+.217*seed);
    let up=(.216+.351*amount)*vigour;
    let lifetime=.473+.281*scatter+.123*amount;
    let size=.062+.032*seed;
    let strength=(.104+.156*amount)*vigour;
    let slot=BEGIN+atomicAdd(&cursor,1u)%CAPACITY;
    let record=arrayLength(&last)-2u*CAPACITY+2u*(slot-BEGIN);
    let scale=clamp(length(body.y.xyz),.74,1.21);
    let force=clamp(.582*vigour+.269*seed,.326,1.);
    last[record]=vec4f(soil,born);
    last[record+1u]=vec4f(forward,scale,select(force,-force,leg==1u));
    dust[slot]=Particle(vec4f(point.x,soil.y+.026,point.y,born),vec4f(push.x,up,push.y,lifetime),vec4f(size,strength,seed,6.));
  }
}
