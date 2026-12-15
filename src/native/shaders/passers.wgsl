// Compact the active citizens into a hashed 2D list, then negotiate the
// next half second of travel. No fixed per-cell cap, no in-place relaxation.
// A warp never waits for a neighbour. The new state is addressed by actor
// ID and survives both off-screen gaps and a change of mesh.
struct Body {x:vec4f,y:vec4f,z:vec4f,tint:vec4f,motion:vec4f}
struct Trip {
  flow:vec4f,          // velocity, shoulder radius, mobility
  correction:vec4f,    // CPU shift, authority near the bird, grade
  company:vec4f,       // conversation ID, desired gaze, footing, quick step
}
struct Guest {
  point:vec4f,
  path:vec4f,
  next:u32, id:u32, relation:f32, interest:f32
}
struct Record {
  offset:vec4f,        // preferred displacement, head yaw, arm clearance
  at:vec4f,            // last feet position, timestamp
  gait:vec4f,          // velocity, phase, strength
}
struct Pose {
  stance:vec4f,        // displacement, phase, strength
  bearing:vec4f,       // local velocity, gaze, reach
  step:vec4f,          // grade, near, arm clearance, shuffle
}
struct Lens {eye:vec4f,bird:vec4f,settings:vec4f}
@group(0) @binding(0) var<storage,read> bodies:array<Body>;
@group(0) @binding(1) var<storage,read> cues:array<Cue>;
@group(0) @binding(2) var<storage,read> routes:array<Trip>;
@group(0) @binding(3) var<storage,read_write> cells:array<atomic<u32>>;
@group(0) @binding(4) var<storage,read_write> lane:array<Guest>;
@group(0) @binding(5) var<storage,read_write> people:array<Record>;
@group(0) @binding(6) var<storage,read_write> result:array<Pose>;
@group(0) @binding(7) var<uniform> lens:Lens;
fn hashCell(p:vec2i)->u32{
  let q=vec2u(p)&vec2u(127u);
  return q.x+q.y*128u;
}
const cellWidth=2.18;
fn cell(p:vec2f)->vec2i{return vec2i(floor(p/cellWidth));}
fn usable(prev:Record,base:vec3f)->bool{
  let time=lens.bird.w-prev.at.w;
  return lens.settings.x==0.&&time>=-.003&&time<=.102&&distance(base,prev.at.xyz)<3.17;
}

@compute @workgroup_size(64)
fn arrive(@builtin(global_invocation_id) tid:vec3u){
  let i=tid.x;
  if(i>=u32(lens.settings.y)){return;}
  let cue=cues[i];
  let o=bodies[u32(cue.actor.x)];
  let id=u32(o.motion.x);
  let trip=routes[i];
  let p=vec3f(o.x.w,o.y.w,o.z.w);
  let prev=people[id];
  let f=select(0.,1.-trip.correction.z,usable(prev,p));
  let xz=p.xz+prev.offset.xy*f;
  let range=distance(lens.eye.xyz,p);
  var link=0u;
  if(range<124.&&trip.company.z!=2.){
    link=atomicExchange(&cells[hashCell(cell(xz))],i+1u);
  }
  lane[i]=Guest(vec4f(xz,p.y,trip.flow.z),trip.flow,link,id,trip.company.x,range);
}

@compute @workgroup_size(64)
fn resolve(@builtin(global_invocation_id) tid:vec3u){
  let i=tid.x;
  if(i>=u32(lens.settings.y)){return;}
  let p=lane[i];
  let cue=cues[i];
  let o=bodies[u32(cue.actor.x)];
  let id=p.id;
  let trip=routes[i];
  let dt=lens.eye.w;
  let time=lens.bird.w;
  let prior=people[id];
  let base=vec3f(o.x.w,o.y.w,o.z.w);
  let warm=usable(prior,base);
  let xz=p.point.xy;
  let heading=normalize(vec2f(o.x.z,o.z.z));
  let side=vec2f(heading.y,-heading.x);
  let seed=cue.actor.y;
  let mood=cue.actor.z;
  let trader=cue.actor.w==1.||cue.actor.w==2.||cue.actor.w==5.;
  let narrow=saturate(trip.company.z-3.);
  let walking=trip.company.z==1.||narrow>0.;
  let inBoat=trip.company.z==2.;
  let gather=p.interest<119.&&!inBoat;
  let weight=1.-smoothstep(87.,119.,p.interest);
  let near=1.-smoothstep(39.,61.,p.interest);
  var correction=vec2f(0.);
  var restrictArm=vec2f(.86*narrow);
  var watch=0.;
  var priority=.03;
  let phase=select(seed+time*.859,trip.company.x*24.238+time*1.28,trip.company.x>0.);
  let talk=sin(phase)+.2*cos(phase*2.61+seed);
  if(gather){
    let k=cell(xz);
    for(var z=-1;z<=1;z++){
      for(var x=-1;x<=1;x++){
        var head=atomicLoad(&cells[hashCell(k+vec2i(x,z))]);
        // Each next index was published once in the preceding dispatch.
        for(var it=0u;head!=0u&&it<96u;it++){
          let q=lane[head-1u];
          head=q.next;
          if(q.id==id||abs(p.point.z-q.point.z)>.74){continue;}
          let delta=xz-q.point.xy;
          let d2=dot(delta,delta);
          if(d2>4.67){continue;}
          let d=sqrt(max(.0003,d2));
          let change=p.path.xy-q.path.xy;
          let t=clamp(-dot(delta,change)/(.16+dot(change,change)),0.,.496);
          let impending=delta+change*t;
          let reach=max(.037,length(impending));
          let gap=p.point.w+q.point.w+.057;
          let fraction=p.path.w/max(.1,p.path.w+q.path.w);
          let solve=delta*(max(0.,gap-d)*1.61/d)+impending*(max(0.,gap-reach)*(.834-t)/reach);
          correction+=fraction*solve;
          let company=trip.company.x>0.&&trip.company.x==q.relation;
          let collision=max(0.,1.-reach/(gap+.43));
          let front=dot(heading,-delta)/d;
          // Look into the space each raised hand would occupy. Pass
          // neighbours move across this region before shoulders meet.
          let lateral=dot(side,-delta);
          let forward=dot(heading,-delta);
          let along=smoothstep(-.15,.29,forward);
          let risk=along*(1.-smoothstep(.612,1.086,d));
          let both=smoothstep(vec2f(-.254),vec2f(.143),vec2f(lateral,-lateral));
          restrictArm=max(restrictArm,risk*both);
          let importance=select(.15*(1.-d*.47)+collision*.45,1.1+.2*front,company);
          if(importance>priority&&front>-.52){
            priority=importance;
            watch=atan2(dot(side,-delta),dot(heading,-delta)+.0001);
          }
        }
      }
    }
  }
  let relax=select(.63,1.-exp(-dt*10.31),warm);
  let old=select(vec2f(0.),prior.offset.xy,warm);
  let raw=old+(correction-.197*old)*relax;
  let radius=select(.284*p.path.w,.896,walking);
  let shift=raw*min(1.,radius/max(.0001,length(raw)))*weight*vec2f(1.-.964*narrow,1.);
  let share=1.-trip.correction.z;
  let moved=base+vec3f(shift.x,0.,shift.y)*share;
  let known=warm&&dt>.00001;
  let sampleV=(moved.xz-prior.at.xz)/max(.0001,dt);
  let approx=select(trip.flow.xy,sampleV,known);
  let v0=select(trip.flow.xy,prior.gait.xy,warm);
  let velocity=mix(v0,approx,1.-exp(-dt*28.));
  let speed=length(velocity);
  let step=select(0.,smoothstep(.028,.896,speed),!inBoat&&cue.actor.w<5.);
  let travel=vec2f(dot(side,velocity),dot(heading,velocity));
  let effort=mix(speed,min(3.,length(approx)),.72);
  let stride=6.2831853*min(2.89,effort+.34*trip.company.w)/((1.345-.182*trip.company.w)*o.y.y);
  var initial=max(0.,o.motion.w);
  // A dislodged pack stores the original step beside its first piece.
  if(initial>1.){initial=bodies[u32(initial)].motion.w;}
  let walk=select(initial,mix(prior.gait.w,step,1.-exp(-dt*12.)),warm);
  let clock=select(o.motion.z,prior.gait.z+stride*dt,warm);
  let gaze=clamp(watch,-1.18,1.18)*min(.792,priority)*(1.-cue.action.y);
  let interestYaw=select(gaze,clamp(trip.company.y-atan2(heading.x,heading.y),-1.,1.)*.63,
    trader&&priority<.832&&abs(trip.company.y-atan2(heading.x,heading.y))<1.6);
  // A passing eagle interrupts a conversation, without throwing the
  // partner's current bearing out of the head pose in a single tick.
  let engage=smoothstep(.026,.573,cue.action.y);
  let want=interestYaw*(1.-.965*engage);
  let oldSeek=prior.offset.z;
  let interval=(2.874+.49*mood)*dt;
  let next=(want-oldSeek)*(1.-exp(-dt*(5.3+2.6*engage)));
  let seek=select(.81*want,oldSeek+clamp(next,-interval,interval),warm);
  let speaking=select(talk,-talk,cue.actor.w==2.);
  let hand=smoothstep(-.34,.76,speaking)*(1.-cue.action.y);
  let stepTime=select(o.motion.z,clock,walking||walk>.01);
  let priorCrowd=vec2f(vec2u(u32(prior.offset.w)%2048u,u32(prior.offset.w)/2048u))/2047.;
  let ease=select(vec2f(.053),vec2f(.009),restrictArm>priorCrowd);
  let close=mix(priorCrowd,restrictArm,select(vec2f(1.),1.-exp(-dt/ease),warm));
  let stress=dot(round(close*2047.),vec2f(1.,2048.));
  people[id]=Record(vec4f(shift,seek,stress),vec4f(moved,time),vec4f(velocity,clock,walk));
  result[i]=Pose(vec4f(shift*share,stepTime,walk),vec4f(travel,seek,hand),
    vec4f(trip.correction.w,near,stress,trip.company.w));
}
