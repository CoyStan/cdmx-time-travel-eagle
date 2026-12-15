// Loose material along a moving waterline. Positions live in world metres.
// Reuse the same sediment transport, height, shelter and wake as the boat.
struct LeafState {
  home:vec4f,        // cell, generation, previous sample time
  drift:vec4f,       // offset and translational velocity
  past:vec4f         // position and rotation at the last integration step
}
struct FreeLeaf {
  p:vec4f, old:vec4f,
  shape:vec4f,       // half-length, half-width, curl, stable random
  dye:vec4f,         // pigment and profile
  tide:vec4f         // tangent plane, bank attenuation, wake
}
struct FloatDraw { count:u32, visible:atomic<u32>, first:u32, base:i32, start:u32 }
@group(1) @binding(0) var<storage,read_write> leafState:array<LeafState>;
@group(1) @binding(1) var<storage,read_write> raft:array<FreeLeaf>;
@group(1) @binding(3) var<storage,read_write> raftDraw:FloatDraw;
fn driftingTint(seed:vec2f,kind:u32)->vec3f{
  let h=hash(seed+.512);
  let tint=hash(seed.yx+13.721);
  let dry=mix(vec3f(.119,.046,.012),vec3f(.497,.241,.038),h);
  let amber=mix(vec3f(.322,.049,.006),vec3f(.711,.363,.022),h);
  let straw=mix(vec3f(.094,.047,.022),vec3f(.47,.332,.139),h);
  let fresh=mix(vec3f(.038,.094,.009),vec3f(.284,.357,.032),h);
  var base=mix(dry,fresh,smoothstep(.357,.697,tint));
  if(kind==1u){base=mix(fresh,vec3f(.062,.199,.032),.271);}
  if(kind==2u){base=straw;}
  if(kind==3u){base=select(amber,vec3f(.783,.692,.521),tint>.812);}
  if(litterCity==1u){base=mix(base,dry,.316);}
  if(litterCity==2u){base=mix(base,mix(dry,straw,tint),.618)*.77;}
  return base*(.619+.521*hash(seed-.145));
}
@compute @workgroup_size(64)
fn carryLeaves(@builtin(global_invocation_id) id:vec3u){
  let lane=id.x%8u;
  let i=id.x/8u;
  let cell=vec2i(vec2u(i%48u,i/48u))-24+vec2i(floor(f.eye.xz));
  let key=vec2f(cell);
  let slot=vec2u((cell%48+48)%48);
  let index=(slot.x+slot.y*48u)*8u+lane;
  let salt=key+vec2f(.371,17.412);
  let pick=hash(salt);
  let groupSeed=hash(salt.yx-1.61);
  let seed=key+vec2f(29.151,-11.71)*f32(lane);
  // Seed at the street, not at the camera. A few clusters survive in
  // open water. Most collect on sheltered banks and down-current of a pier.
  let centre=key+vec2f(hash(salt.yx+21.61),hash(salt-1.63));
  if(dot(centre-f.eye.xz,centre-f.eye.xz)>484.){return;}
  let shore=bank(centre).x;
  if(shore<-.837){return;}
  let load=estuaryAt(centre);
  let quiet=lakeConditions(centre);
  let neutral=1.-smoothstep(1.84,8.61,shore);
  let verge=1.-smoothstep(.09,2.28,shore);
  let accumulation=saturate(neutral*(.174+.323*load.w+.147*(1.-quiet.x))+.764*verge);
  let scatter=.073+.307*accumulation+.263*verge;
  let several=.012+.187*accumulation+.249*verge;
  if(pick>select(scatter,several,lane!=0u)){return;}
  let weight=hash(seed+81.67);
  let crowded=groupSeed<.476+.314*verge;
  if(lane>1u&&weight>select(.164,.816,crowded)){return;}
  let now=f.eye.w;
  let phase=now/33.+hash(salt+71.3);
  let generation=floor(phase);
  let age=fract(phase);
  let radius=select(.118,.451,groupSeed>.42);
  let offset=vec2f(hash(seed+12.34),hash(seed.yx-71.94))-.5;
  let free=centre+offset*radius;
  let seed2=seed+vec2f(.57,51.75)*generation;
  let reach=hash(seed2+31.32);
  let twist=hash(seed2.yx-19.62)*TAU;
  var kind=select(0u,2u,hash(seed2-.724)<select(.273,.572,litterCity==2u));
  if(lane>1u&&crowded){kind=select(1u,3u,groupSeed>.391&&litterCity!=2u);}
  let drift=load.xy*(.391+.329*groupSeed);
  let wind=vec2f(.391,.216)*(1.-.917*verge);
  let origin=free+(age-.5)*(drift+wind)+.124*vec2f(cos(.367*now+twist),sin(.517*now+twist));
  let memo=leafState[index];
  let step=now-memo.home.w;
  let valid=step>=0.&&step<.131&&all(memo.home.xyz==vec3f(key,generation))&&f.optic.w>.0;
  let dt=select(.0,step,valid);
  let last=select(vec4f(0.),memo.drift,valid);
  let site=origin+last.xy;
  let distanceToEye=length(f.eye.xyz-vec3f(site.x,0.,site.y));
  let obstacle=shoreContact(site);
  let water=waves(site,distanceToEye);
  // Find the closest part of the swept flight segment so a low, fast
  // pass still clears a fan of leaves when the display rate drops.
  let track=f.eagle.xyz-f.oldBird.xyz;
  let start=vec3f(site.x,water.z,site.y)-f.oldBird.xyz;
  let alpha=saturate(dot(start,track)/max(.0001,dot(track,track)));
  let gap=start-track*alpha;
  let windage=(1.-smoothstep(.046,1.693,length(gap*vec3f(1.,2.32,1.))))*saturate(f.params.w*.075);
  let hit=windage*gap.xz/max(.178,length(gap.xz));
  let lift=saturate(length(water.xy)*2.23+water.w*.664);
  let current=11.74*hit+4.36*obstacle.zw-(.827+3.24*lift)*water.xy;
  let velocity=(last.zw+dt*(current-1.36*last.xy))*exp(-2.27*dt);
  let motion=last.xy+dt*velocity;
  let q=origin+motion;
  let margin=bank(q).x;
  let fall=windExposure(margin)*(1.-smoothstep(31.,87.,distanceToEye));
  let surface=waves(q,distanceToEye);
  let bob=surface.z*fall;
  let theta=twist+.263*sin(now*.721+twist)+.549*dot(motion,vec2f(.79,.29))+dot(surface.xy,offset)*.539;
  let point=vec4f(q.x,bob,q.y,theta);
  leafState[index]=LeafState(vec4f(key,generation,now),vec4f(motion,velocity),point);
  if(margin<-.116||obstacle.x>.961||outsideWet(f.clip*vec4f(point.xyz,1.),.289)){return;}
  let life=smoothstep(.0,.081,min(age,1.-age));
  let taper=(1.-smoothstep(14.715,20.33,distanceToEye))*smoothstep(-.113,.345,margin)*life;
  let size=taper*(1.-smoothstep(.441,.941,obstacle.x));
  let span=array<f32,4>(.033,.0091,.043,.0089)[kind]+array<f32,4>(.064,.0131,.105,.024)[kind]*reach;
  if(size*span*f.optic.x<.437*distanceToEye){return;}
  let girth=array<f32,4>(.384,.827,.054,.554)[kind]*mix(.64,1.21,hash(seed2-.33));
  let roll=array<f32,4>(.144,.121,.061,.214)[kind]*(.214+weight);
  let hue=driftingTint(seed2,kind);
  let previous=select(point,memo.past,valid);
  let j=atomicAdd(&raftDraw.visible,1u);
  raft[j]=FreeLeaf(point,previous,vec4f(span*size,span*girth*size,roll,weight),vec4f(hue,f32(kind)),vec4f(surface.xy,fall,lift));
}

struct FloatingVertex {
  @builtin(position) @invariant h:vec4f,
  @location(0) p:vec3f,
  @location(1) old:vec4f,
  @location(2) dye:vec4f,
  @location(3) detail:vec4f
}
fn flutter(p:vec4f,old:vec4f,shape:vec4f,dye:vec4f,tide:vec4f,i:u32)->FloatingVertex{
  let s=f32(i/5u)*.125;
  let x=2.*s-1.;
  let col=f32(i%5u)-2.;
  let y=clamp(col,-1.,1.);
  let rim=max(.0,abs(col)-1.);
  let kind=u32(dye.w);
  let angle=p.w;
  let heading=vec2f(cos(angle),sin(angle));
  let side=vec2f(-heading.y,heading.x);
  let profile=sqrt(max(.0,1.-x*x));
  let saw=.951+.097*hash(vec2f(s,y)+shape.w);
  let width=array<f32,4>(profile*(1.-.43*x)*saw,profile,.824-.257*x,profile*(.827+.611*x))[kind];
  let curl=shape.z*shape.x;
  let petiole=.177*shape.y*(1.-square(x))*sin(x*2.714+6.873*shape.w);
  let skin=rim*min(.00386,.249*shape.y);
  let rib=shape.y*width*y;
  let offset=vec2f(shape.x*x,petiole+rib+y*skin);
  let shift=heading*offset.x+side*offset.y;
  let q=p.xz+shift;
  let d=distance(f.eye.xyz,p.xyz);
  let h=waves(q,d).z*tide.z;
  let fold=(.53+.31*shape.w)*square(x)*curl+abs(rib)*(.143+.417*shape.w);
  let bend=fold*(1.-rim)+curl*sin(s*6.3+7.4*shape.w)*y*.273;
  let z=mix(h,p.y+dot(tide.xy,shift)*tide.z,.194)+.0028+.0037*tide.w+bend-.0013*rim;
  let world=vec3f(q.x,z,q.y);
  let priorAxis=vec2f(cos(old.w),sin(old.w));
  let priorShift=priorAxis*offset.x+crossing(priorAxis)*offset.y;
  let last=old.xyz+vec3f(priorShift.x,z-p.y,priorShift.y);
  return FloatingVertex(f.clip*vec4f(world,1.),world,f.previous*vec4f(last,1.),dye,vec4f(s,y,rim,shape.w));
}
@vertex fn floatingLeaf(@location(0)p:vec4f,@location(1)old:vec4f,@location(2)shape:vec4f,
                        @location(3)dye:vec4f,@location(4)tide:vec4f,@builtin(vertex_index)i:u32)->FloatingVertex{
  return flutter(p,old,shape,dye,tide,i);
}
@vertex fn invertedLeaf(@location(0)p:vec4f,@location(1)old:vec4f,@location(2)shape:vec4f,
                        @location(3)dye:vec4f,@location(4)tide:vec4f,@builtin(vertex_index)i:u32)->FloatingVertex{
  var v=flutter(p,old,shape,dye,tide,i);
  v.h=f.mirror*vec4f(v.p,1.);
  return v;
}
@fragment fn leafMask(v:FloatingVertex){
  if(v.p.y<-.012){discard;}
}
fn leafColour(v:FloatingVertex,inverted:bool)->vec3f{
  shadowPixel=v.h.xy;
  let origin=f.eye.xyz*select(vec3f(1.),vec3f(1.,-1.,1.),inverted);
  let eye=unit(origin-v.p);
  let outward=unit(cross(dpdx(v.p),dpdy(v.p)));
  let n=select(outward,-outward,dot(outward,eye)<0.);
  let uv=v.detail.xy;
  let kind=u32(v.dye.w+.5);
  let wet=v.detail.z;
  let fibre=uv.x-.129*abs(uv.y);
  let pigment=noise(vec2f(11.74*fibre,5.1*uv.y)+v.detail.w*7.11);
  let width=fwidth(uv.y);
  let midrib=(1.-smoothstep(.013,.113+width,abs(uv.y)))/(1.+width*6.);
  let trace=abs(fract(fibre*8.18+.523)-.5);
  let vein=(1.-smoothstep(.0,.071+width,trace))*(1.-smoothstep(.1,.638,width));
  let sun=shadow(v.p,vec3f(.0,1.,.0),false);
  let access=skyAccess(v.p,vec3f(0.,1.,0.)).x;
  let nl=dot(n,f.sun.xyz);
  let direct=sunColor()*sun;
  let light=vec3f(.219,.268,.319)*access+direct*((.14+.84*abs(nl))/PI);
  let ink=select(.174*vein+.273*midrib,.262*sin(uv.y*8.7+v.detail.w),kind==2u);
  let colour=v.dye.rgb*(.684+.604*pigment+ink)*light;
  let h=unit(eye+f.sun.xyz);
  let spec=pow(saturate(dot(h,n)),134.)*.149;
  let grazing=pow(1.-saturate(dot(eye,n)),4.);
  let sheen=direct*spec+vec3f(.47,.574,.623)*access*(.017+.381*grazing);
  let meniscus=vec3f(.016,.039,.025)*light+sheen*(1.61+.61*pigment);
  var rgb=mix(colour+sheen,meniscus,smoothstep(.09,.96,wet));
  if(inverted){return .387*rgb;}
  if(f.eye.y<.0){rgb=throughWater(rgb*.642,v.p);}
  else{rgb=aerial(rgb,-eye,distance(f.eye.xyz,v.p),.5*f.eye.y);}
  return rgb;
}
@fragment fn leafReflection(v:FloatingVertex)->@location(0)vec4f{
  let rgb=leafColour(v,true);
  if(v.p.y<-.012){discard;}
  return vec4f(rgb,1.);
}
@fragment fn wetLeaf(v:FloatingVertex)->WaterFilm{
  let rgb=leafColour(v,false);
  let motion=ndcToUv(v.old.xy/max(.014,v.old.w))-v.h.xy/f.screen.xy;
  return WaterFilm(vec4f(rgb,.928),vec4f(motion,v.old.w,.183));
}
