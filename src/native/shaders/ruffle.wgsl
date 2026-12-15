// Flexure of coverts, contours and flight webs. Metres and seconds in the
// body frame. Each follicle retains angular displacement, rates of bend
// and lateral slip, and the last translational velocity of its tip.
struct Air {
  clock:vec4f,   // time, dt, reset, strength
  wind:vec4f,    // airspeed, incidence, lateral shear, vertical gust
  load:vec4f,    // load, airbrake, tuck, stall
  roll:vec4f,    // bank, turning rate, phase, beat
  touch:vec4f,   // impact, brush, side, skim
  margin:vec4f,  // wing contact, sideslip, height
  water:vec4f,   // retained water, depth, plunge, exit impulse
}
struct Follicle {base:vec4f,axis:vec4f,normal:vec4f,links:vec4f}
struct Spring {angles:vec4f,rate:vec4f}
struct Flexure {now:vec4f,then:vec4f,tilt:vec4f}
@group(0) @binding(0) var<uniform> air:Air;
@group(0) @binding(1) var<storage,read> bones:array<mat4x4f>;
@group(0) @binding(2) var<storage,read> roots:array<Follicle>;
@group(0) @binding(3) var<storage,read_write> poses:array<Spring>;
@group(0) @binding(4) var<storage,read_write> flexed:array<Flexure>;
fn saturate1(a:f32)->f32{return clamp(a,0.,1.);}
fn axis(x:vec3f)->vec3f{return x*inverseSqrt(max(1.e-11,dot(x,x)));}

// Snapshot all previous positions before reading the neighbours.
@compute @workgroup_size(64)
fn contact(@builtin(global_invocation_id) gid:vec3u){
  let i=gid.x;
  if(i>=arrayLength(&roots)){return;}
  flexed[i].then=flexed[i].now;
}
fn speedAt(tip:vec3f,j:u32,dt:f32)->vec3f{
  let last=arrayLength(&bones)/2u;
  let q=vec4f(tip,1.);
  let root=bones[0];
  let prev=bones[last];
  let a=bones[j];
  let p=a*q-root[3];
  let r=bones[j+last]*q-prev[3];
  let speed=(p-r)/max(.002,dt);
  return clamp((speed*a).xyz,vec3f(-22.),vec3f(22.));
}
// Closed-form solution for a damped, undercritical hinge subject to a
// constant load over the simulation interval. This lets short feathers
// recover rapidly through missed frames without ringing out of control.
fn stepHinge(a:vec4f,b:vec2f,omega:f32,zeta:f32,t:f32)->vec4f{
  let k=omega*zeta;
  let d=omega*sqrt(1.-zeta*zeta);
  let f=exp(-k*t);
  let c=cos(d*t);
  let s=sin(d*t)/d;
  let x=a.xy-b;
  return vec4f(b+f*((c+k*s)*x+s*a.zw),f*((c-k*s)*a.zw-omega*omega*s*x));
}

@compute @workgroup_size(64)
fn flex(@builtin(global_invocation_id) gid:vec3u){
  let i=gid.x;
  if(i>=arrayLength(&roots)){return;}
  let q=roots[i];
  let reset=air.clock.z>.5;
  let dt=clamp(air.clock.y,0.,.077);
  if(!reset&&dt==0.){return;}
  let time=air.clock.x;
  let span=q.base.w;
  let ray=q.axis.xyz;
  let n=axis(q.normal.xyz);
  let across=axis(cross(n,ray));
  let tip=q.base.xyz+ray*span;
  let side=sign(tip.x);
  let along=abs(tip.x);
  let section=abs(q.axis.w);
  let thumb=section==2.;
  let small=section>=4.&&section<7.;
  let hackle=section==6.;
  let web=section>=7.;
  let tail=section==8.;
  let upper=q.axis.w>0.;
  let seed=q.links.w;
  let previous=poses[i];
  // Velocity relative to the shoulder includes bank, upstroke, wrist
  // reversal and the rapid recoil after brushing the vegetation.
  let rate=select(speedAt(tip,u32(q.links.z),dt),vec3f(0.),reset);
  let du=(rate-previous.rate.xyz)/max(.008,dt);
  let accel=select(clamp(du,vec3f(-183.),vec3f(183.)),vec3f(0.),reset);
  let speed=clamp(air.wind.x,0.,59.);
  let pressure=clamp((speed*speed)/265.,.146,2.3);
  let gust=air.wind.w;
  let crossFlow=air.wind.z+air.margin.z+air.roll.y*.067;
  let slip=crossFlow*.45*speed+air.roll.x*.31;
  let inflow=vec3f(slip,air.wind.y*speed+gust*.737,speed)-rate;
  let normalSpeed=dot(n,inflow);
  let attack=clamp(normalSpeed/max(speed,7.),-.471,.648);
  let rotation=dot(inflow,across)/max(speed,8.);
  let flexibility=q.normal.w*select(1.,1.21,small);
  let frequency=1.74*time+tip.z*1.43;
  let breath=sin(frequency*3.2-2.86*tip.x)+.46*sin(frequency*5.71+tip.z*8.4+tip.x*3.71);
  let ruffle=sin(23.2*time-11.*tip.z+6.1*tip.x)+.58*sin(41.3*time-18.*tip.z+13.28*tip.x+1.41*seed);
  let tremor=sin(time*(37.2+6.7*seed)+seed*4.051-17.2*tip.z);
  let shock=air.touch.y*select(.098,1.,side==air.touch.z);
  let recoil=air.touch.x*.677+shock;
  let clearance=select(air.margin.y,air.margin.x,side<0.);
  let stall=air.load.w;
  let press=max(0.,air.load.x);
  let braking=air.load.y;
  let power=air.roll.w;
  let backwash=press*.089+stall*.197+braking*.084+.027*power;
  let loft=max(0.,attack+.104)*(.056+.031*flexibility);
  let wobble=.0066*breath+.00374*ruffle+.0028*tremor;
  let buffet=.214*backwash+.021*power+.124*recoil;
  let hammer=clamp(-.000294*dot(accel,n),-.062,.066);
  var lift=(.004+loft*pressure+wobble+.611*backwash+hammer
      +buffet*(.47*ruffle+.25*tremor+.281))*flexibility;
  var twist=(clamp(rotation,-.736,.736)*.037-.000142*dot(accel,across)
      +.171*buffet*tremor+(.007*breath+.011*ruffle))*flexibility;
  if(!upper){lift*=.52;}
  if(hackle){lift+=.057*(.74+.58*breath+.367*ruffle);twist*=1.79;}
  if(thumb){
    let deploy=smoothstep(.083,.319,air.wind.y+.098*braking+.047*press);
    lift+=.263*deploy;
    twist-=.078*side*deploy;
  }
  // Long flight feathers have two compliant half-webs. Their axes
  // point from the shaft to each margin. Incidence cups both, shear
  // raises the trailing edge, and a wave travels out behind the wrist.
  // Wet barbs cohere and vibrate less until their water drains away.
  // Water stays longest in the soft short tracts. Group nearby
  // tips in the same runnel. The net restoring force still acts
  // on each feather, including those on the underside of the arm.
  let runnel=sin(116.*tip.x+25.*tip.z+9.1*tip.y)+.58*sin(86.1*tip.y-52.*tip.x+1.3);
  let hung=saturate1(.903*air.water.x+air.water.y-.23+.121*runnel+.037*seed);
  let bound=smoothstep(.0,.089,air.water.y);
  let soaked=max(bound,hung)*select(.851,1.,small);
  let release=air.water.w;
  var damp=soaked;
  if(web){
    let joint=u32(q.links.z);
    if(!reset&&((joint>=15u&&joint<=25u)||(joint>=40u&&joint<=50u))){
      let rank=joint-select(15u,29u,joint>=40u);
      damp=max(damp,flexed[arrayLength(&flexed)-22u+rank].now.w);
    }
    let torsion=clamp(dot(inflow,ray)/max(speed,8.),-1.,1.);
    let aft=smoothstep(-.091,.807,torsion);
    let run=time-2.23*tip.z/max(9.,speed);
    let transport=sin(run*43.3-7.13*along+.439*seed)+.53*sin(67.1*run+14.13*along+seed);
    let wake=transport*(.447+.553*aft)+.49*ruffle+.23*tremor;
    let kick=clamp(-.000428*dot(accel,n),-.087,.087);
    let bow=pressure*(.11*attack+.037*torsion+.019*braking+.013*press);
    let buffetWeb=wake*(.013*pressure+.038*power+.117*backwash+.076*recoil);
    lift=(bow+kick+buffetWeb*(1.-.84*damp)-.033*damp)*flexibility;
    twist=(.063*kick+.44*buffetWeb*(1.-damp)+.006*clamp(rotation,-1.,1.))*flexibility;
  }else if(damp>.0&&!thumb){
    // Collapse under drag in the water. On emergence a short wave
    // of inertial lag crosses the upper arm, then the mantle. The
    // normal spring gradually raises the webs as they drain.
    let lap=clamp(1.-release-.196*along-.278*tip.z,-.24,1.4);
    let surge=sin(12.43*lap)*release*release*(1.-bound);
    let slipstream=air.water.z*(1.-release);
    let trail=.064*surge-.029*bound-.012*slipstream;
    let mass=-.023*n.y+.0081*runnel-.00017*dot(n,accel);
    let lag=clamp(trail+mass,-.086,.109);
    lift=lift*(1.-damp*(.694+.199*bound))+damp*flexibility*lag;
    twist=twist*(1.-.529*damp)+damp*flexibility*(.016*runnel-.031*side*surge);
  }
  // Neighbouring contours share pressure. Consume only previous
  // displacements to keep integration independent of dispatch order.
  let p=flexed[u32(q.links.x)].then.w;
  let r=flexed[u32(q.links.y)].then.w;
  if(!reset&&!thumb){lift=mix(lift,.5*(p+r),.193+.146*damp);}
  let squish=(1.-.889*air.load.z)*(1.-.942*clearance);
  let strength=squish*air.clock.w;
  let cap=select(select(select(.026,.037,upper),.061,thumb),select(.0107,.0079,tail),web);
  let limit=min(select(.53,.226,web),cap/max(.002,span));
  let back=select(.024,limit,web);
  let targetAngle=clamp(vec2f(lift,twist)*strength,vec2f(-back,-.36*limit),vec2f(limit,.36*limit));
  let k=(33.2+37.14*(1.-smoothstep(.061,.326,span)))*(1.039+.174*seed)*(1.-.239*damp);
  let zeta=clamp(.562+.121*seed+.178*air.load.z+.21*damp+select(.0,.087,web),.31,.991);
  var result=stepHinge(previous.angles,targetAngle,k,zeta,dt);
  if(reset){result=vec4f(targetAngle,0.,0.);}
  result.x=clamp(result.x,-select(.042,limit,web),limit);
  poses[i]=Spring(result,vec4f(rate,0.));
  let force=n*result.x+across*result.y;
  let arc=axis(ray+force)-ray;
  // Bend is integrated along the shaft. Apply twice the slope at the
  // tip, roll the web about the shaft and retain the original root.
  let displacement=span*arc;
  let normal=-1.867*result.x*ray+.69*result.y*across;
  let updated=vec4f(displacement,result.x);
  flexed[i].now=updated;
  flexed[i].tilt=vec4f(normal,result.y);
}
