// One workgroup owns a panel. The high resolution weave stays on the
// skinned mesh. These nodes solve displacement from that moving reference.
// Integrate in the world so a suddenly turning shoulder leaves the hem
// behind. Neighbours exchange corrections in local memory only.
struct Node{now:vec4f,before:vec4f,velocity:vec4f}
struct Garments{lookup:array<u32,16384>,nodes:array<Node>}
struct Weave{cut:vec4f,weights:vec4f}
struct Joint{now:mat3x4f,previous:mat3x4f}
struct Watch{eye:vec4f,eagle:vec4f,settings:vec4f}
@group(0) @binding(0) var<storage,read> jobs:array<vec4u>;
@group(0) @binding(1) var<storage,read> fabric:array<Weave>;
@group(0) @binding(2) var<storage,read> body:array<Joint>;
@group(0) @binding(3) var<storage,read_write> garments:Garments;
@group(0) @binding(4) var<uniform> lens:Watch;

@group(0) @binding(5) var<storage,read> pivots:array<vec4f>;
// Endpoints and radii in world space. Each panel tests the current
// pose, including the shin advancing underneath a wrapped skirt.
var<workgroup> links:array<vec4f,6>;
fn touch(point:vec3f,line:vec4f,end:vec4f,normal:vec3f)->vec3f{
  let edge=end.xyz-line.xyz;
  let h=clamp(dot(point-line.xyz,edge)/max(.00001,dot(edge,edge)),0.,1.);
  let delta=(point-line.xyz)-edge*h;
  let radius=mix(line.w,end.w,h);
  let lengthSq=dot(delta,delta);
  let depth=radius-sqrt(lengthSq);
  let outward=delta*inverseSqrt(max(.00001,lengthSq));
  let side=max(0.,.43-dot(normal,outward));
  return (outward+side*normal)*clamp(depth,0.,.043);
}

var<workgroup> goal:array<vec4f,128>;
var<workgroup> shifted:array<vec3f,128>;

fn normalOf(a:vec3f,b:vec3f)->vec3f{
  let v=cross(a,b);
  return v*inverseSqrt(max(1.e-13,dot(v,v)));
}
fn limited(a:vec3f,r:f32)->vec3f{
  return a*min(1.,r*inverseSqrt(max(1.e-13,dot(a,a))));
}
// Distance constraint, including the unequal inverse masses of the
// collar row and free hem. The animated reference supplies the eased
// rest length, leaving the baked micro-pleats in the render geometry.
fn fibre(a:vec4f,offset:vec3f,j:u32)->vec3f{
  let b=goal[j];
  let edge=b.xyz-a.xyz;
  let bent=edge+(shifted[j]-offset);
  let ratio=sqrt(dot(edge,edge)/max(1.e-10,dot(bent,bent)));
  let w=a.w/max(.001,a.w+b.w);
  return bent*(w*clamp(1.-ratio,-.42,.88));
}

@compute @workgroup_size(128)
fn drape(@builtin(workgroup_id) wi:vec3u,@builtin(local_invocation_index) k:u32){
  let batch=jobs[wi.x];
  let datum=fabric[batch.z+k];
  let encoded=vec4u(datum.weights);
  let weights=vec4f(encoded&vec4u(1023))/1023.;
  let ids=(batch.x*32u)+(encoded>>vec4u(10));
  let a=body[ids.x];let b=body[ids.y];let c=body[ids.z];let d=body[ids.w];
  let M=a.now*weights.x+b.now*weights.y+c.now*weights.z+d.now*weights.w;
  let P=a.previous*weights.x+b.previous*weights.y+c.previous*weights.z+d.previous*weights.w;
  let q=vec4f(datum.cut.xyz,1.);
  let aim=q*M;
  let earlier=q*P;
  let chart=u32(datum.cut.w);
  let closed=chart<=2u;
  let torso=chart==2u;
  let style=batch.z/384u;
  let blouse=torso&&(style==1u||style==5u||style==8u||style==12u);
  if(k<6u){
    let bone=select(5u,8u,torso)+6u*(k/3u)+k%3u;
    let pose=body[batch.x*32u+bone].now;
    let root=pivots[(batch.z/384u)*17u+bone];
    let width=select(vec3f(.119,.083,.068),vec3f(.079,.059,.048),torso)[k%3u];
    let scale=length(pose[1].xyz);
    links[k]=vec4f(vec4f(root.xyz,1.)*pose,width*scale);
  }
  let x=k%16u;let y=k/16u;
  let lo=select(k-1u,select(k,k+15u,closed),x==0u);
  let hi=select(k+1u,select(k,k-15u,closed),x==15u);
  let up=select(k+16u,k,y==7u);let down=select(k-16u,k,y==0u);
  let t=f32(y)/7.;
  // Mantles are carried by the shoulders and neck as well as the
  // collar row. Limit slipping over that support without pinning the tail.
  let mantle=torso&&!blouse;
  let supported=select(0.,smoothstep(1.238,1.408,q.y),mantle);
  let freedom=(1.-.823*supported)*(1.-smoothstep(.26,.908,t))*select(1.,.77,chart==1u);
  let old=garments.nodes[batch.y+k];
  let reset=batch.w!=0u||distance(aim,earlier)>.43;
  let dt=clamp(lens.eye.w,.002,.04);
  let time=lens.eagle.w;
  let hold=lens.eye.w<.0001;
  let previous=select(old.now,vec4f(0.),reset);
  let carry=select(limited((aim-earlier)/max(.002,lens.eye.w),5.4),vec3f(0.),reset);
  let speed=select(old.velocity.xyz,carry,reset);
  goal[k]=vec4f(aim,freedom);
  workgroupBarrier();
  let tang=goal[hi].xyz-goal[lo].xyz;
  let warp=goal[up].xyz-goal[down].xyz;
  let n=normalOf(tang,warp);
  // Local changes of pressure travels over the weave. The bird drives a
  // downward jet, spreading to the side as it reaches the street.
  let phase=1.54*time-dot(aim,vec3f(.53,-.32,.39));
  let eddy=sin(phase)+.48*sin(phase*2.27+.55)+.19*sin(phase*5.56+3.1*aim.y);
  let gust=vec3f(1.37+.92*eddy,.17*sin(1.77*phase),.51+.63*sin(phase+.46));
  let r=aim-lens.eagle.xyz;
  let wash=(1.-smoothstep(.28,2.86,length(r*vec3f(.8,.66,.8))))*smoothstep(-.67,.02,-r.y);
  let breeze=gust+wash*vec3f(r.x*3.75,-2.37,r.z*3.75)-speed;
  let incidence=clamp(dot(breeze,n),-4.8,5.5);
  let pressure=incidence*(1.048+.913*abs(incidence));
  let load=n*pressure+breeze*.96-vec3f(0.,3.41,0.);
  let damp=exp(-dt*(12.+10.*t));
  let stiffness=mix(571.,78.,freedom);
  let inertial=limited(speed-carry,1.54)*damp;
  let trial=(previous.xyz+dt*(inertial+dt*load))/(1.+dt*dt*stiffness);
  var displacement=select(trial,vec3f(0.),reset||freedom<.0001);
  shifted[k]=displacement;
  let compliance=dt*dt/(dt*dt+.000067);
  let radius=select(select(.132,.089,closed),.042,blouse)*freedom;
  let facing=select(select(n,-n,blouse),vec4f(0.,0.,select(-1.,1.,chart==3u),0.)*M,!closed);
  let contact=freedom*select(1.,select(.781,.972,mantle)*(1.-smoothstep(.16,.66,t)),torso);
  // Jacobi projected constraints. Both diagonals resist shear. A weak
  // bend term discourages checkerboard motion without ironing the cloth.
  for(var iteration=0u;iteration<5u;iteration++){
    workgroupBarrier();
    let local=goal[k];
    let weft=fibre(local,displacement,lo)+fibre(local,displacement,hi);
    let vertical=fibre(local,displacement,up)+fibre(local,displacement,down);
    let bias=fibre(local,displacement,lo+up-k)+fibre(local,displacement,hi+down-k)
      +fibre(local,displacement,lo+down-k)+fibre(local,displacement,hi+up-k);
    let bending=(shifted[lo]+shifted[hi]+shifted[up]+shifted[down])*.25-displacement;
    let change=.382*vertical+.302*weft+.119*bias+.104*bending*freedom;
    var correction=displacement+change*compliance;
    // The fitted inner garment is a moving unilateral contact surface.
    // Thin underlap allows a fold to become shallow, never to turn inside out.
    let gap=select(select(.019,.011,closed),select(.043,.008,mantle),torso)*freedom;
    correction+=n*max(-gap-dot(correction,n),0.);
    let at=aim+correction;
    let upper=touch(at,links[0],links[1],facing)+touch(at,links[3],links[4],facing);
    let lower=touch(at,links[1],links[2],facing)+touch(at,links[4],links[5],facing);
    correction+=limited(upper+lower,.032)*(.693*contact*compliance);
    displacement=limited(correction,radius);
    workgroupBarrier();
    shifted[k]=displacement;
  }
  workgroupBarrier();
  // Rate limit relative slip only. Motion inherited from the skeleton
  // is unrestricted. Avoid injecting a velocity on a cold start.
  let slip=limited(displacement-previous.xyz,(1.17+.19*freedom)*dt);
  displacement=select(previous.xyz+slip,vec3f(0.),reset);
  workgroupBarrier();
  shifted[k]=displacement;
  workgroupBarrier();
  let displaced=normalOf(tang+shifted[hi]-shifted[lo],warp+shifted[up]-shifted[down]);
  let bend=limited(displaced-n,1.32);
  let packed=bitcast<f32>(pack4x8snorm(vec4f(.70*bend,.49)));
  let delta=vec4f(displacement,packed);
  let velocity=limited(carry+(displacement-previous.xyz)/dt,5.87);
  var result=Node(delta,previous,vec4f(velocity,time));
  if(hold&&!reset){result=Node(previous,previous,old.velocity);}
  garments.nodes[batch.y+k]=result;
}
