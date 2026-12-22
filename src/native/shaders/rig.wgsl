struct Instance{
  x:vec4f,y:vec4f,z:vec4f,
  tint:vec4f,motion:vec4f,
}
@group(1) @binding(0) var<storage,read> objects:array<Instance>;
@group(1) @binding(1) var<storage,read> visible:array<u32>;
@group(1) @binding(2) var<storage,read> bones:array<mat4x4f>;
struct ActorBone{now:mat3x4f,previous:mat3x4f}
@group(1) @binding(3) var<storage,read> actors:array<ActorBone>;
@group(1) @binding(4) var<storage,read> anatomy:array<vec4f>;
@group(1) @binding(5) var<storage,read> facialKeys:array<vec2u>;
struct ClothNode{now:vec4f,before:vec4f,velocity:vec4f}
struct Drape{owners:array<u32,16384>,knots:array<ClothNode>}
@group(1) @binding(6) var<storage,read> garment:Drape;
struct Flexure {now:vec4f,then:vec4f,tilt:vec4f}
@group(1) @binding(7) var<storage,read> feathers:array<Flexure>;
fn foldNormal(v:vec4f)->vec3f{
  return unpack4x8snorm(bitcast<u32>(v.w)).xyz;
}
struct ClothOffset{shift:vec3f,bend:vec3f,last:vec3f}
fn motionOnPanel(index:u32,chart:u32,st:vec2f)->ClothOffset{
  let closed=chart<=2u;
  let section=select(select(0u,2u,chart==4u),1u,chart==2u||chart==5u);
  let coord=clamp(st,vec2f(0.),vec2f(1.))*vec2f(select(15.,16.,closed),7.);
  let k=vec2u(coord);
  let t=fract(coord);
  let base=(index-1u)*384u+section*128u;
  let i=(k.x%16u);
  let j=select(min(15u,i+1u),(i+1u)%16u,closed);
  let v=k.y*16u+base;
  let u=min(7u,k.y+1u)*16u+base;
  let a=garment.knots[v+i].now;let b=garment.knots[v+j].now;
  let c=garment.knots[u+i].now;let d=garment.knots[u+j].now;
  let p=mix(mix(a.xyz,b.xyz,t.x),mix(c.xyz,d.xyz,t.x),t.y);
  let n=mix(mix(foldNormal(a),foldNormal(b),t.x),mix(foldNormal(c),foldNormal(d),t.x),t.y);
  var old=p;
  if(f.screen.z==1.){
    old=mix(mix(garment.knots[v+i].before.xyz,garment.knots[v+j].before.xyz,t.x),
      mix(garment.knots[u+i].before.xyz,garment.knots[u+j].before.xyz,t.x),t.y);
  }
  return ClothOffset(p,n*1.429,old);
}
// Correct the collapse of linear matrix blending at a deeply bent
// elbow. Preserve radius about the common centre as the tendons turn.
fn fleshed(p:vec3f,center:vec4f,q:vec3f,m:mat3x4f)->vec3f{
  let d=vec4f(p-center.xyz,0.)*m;
  let r=length(p-center.xyz)*center.w;
  let scale=clamp(r*inverseSqrt(max(1.e-9,dot(d,d))),1.,2.83);
  return q+d*(scale-1.)*.91*f.softness.w;
}
struct Mesh{
  @location(0) p:vec3f,
  @location(1) n:vec4f,
  @location(2) uv:vec2f,
  @location(3) pigment:vec4f,
  @location(4) joint:vec4i,
  @location(5) rim:vec4f,
}
struct Pose{p:vec3f,n:vec3f}
fn tilt(a:Pose,pivot:vec2f,radians:f32)->Pose{
  return Pose(vec3f(a.p.x,pivot+spin(a.p.yz-pivot,radians)),vec3f(a.n.x,spin(a.n.yz,radians)));
}
fn twist(a:Pose,angle:f32)->Pose{
  let p=spin(a.p.xz,angle);let n=spin(a.n.xz,angle);
  return Pose(vec3f(p.x,a.p.y,p.y),vec3f(n.x,a.n.y,n.y));
}
fn person(local:Pose,pose:vec4f,joint:vec4i)->Pose{
  var a=local;
  let j=abs(joint.x);let side=sign(f32(joint.x));
  let clock=pose.x;let walk=max(0.,pose.y);let work=max(0.,-pose.y);let alert=abs(pose.z);let glance=pose.w;
  let swing=sin(clock)*side;
  let bob=.022*square(sin(clock))*walk;
  if(j==2){
    let knee=.72*max(0.,cos(clock)*side)*walk;
    if(a.p.y<.469){a=tilt(a,vec2f(.48,.016),knee);}
    a=tilt(a,vec2f(.85,0.),-.427*swing*walk-.48*knee);
    a.p.y+=bob-.075*swing*swing*walk;
    return a;
  }
  if(j==3){
    let flinch=select(0.,alert,side*pose.z<0.);
    let sell=(1.-walk)*(.17+.083*sin(clock*.56+side)+work*(.82+.38*sin(clock*1.41+side)));
    if(a.p.y<1.05){a=tilt(a,vec2f(1.05,-.02),-.26-.63*sell-.94*flinch);}
    a=tilt(a,vec2f(1.31,0.),swing*.346*walk-sell-flinch*1.28);
    let pivot=vec2f(side*.209,1.33);
    let turn=side*(.061+.184*sell+.26*alert);
    a.p=vec3f(pivot+spin(a.p.xy-pivot,turn),a.p.z);
    a.n=vec3f(spin(a.n.xy,turn),a.n.z);
  }
  if(j==4){
    a=tilt(a,vec2f(1.424,0.),-.47*alert+.043*sin(clock*1.42));
    a=twist(a,-glance+.18*sin(clock*.48));
  }
  if(j==5){
    a.p.z+=clamp(a.p.x*12.,-1.,1.)*sin(clock)*walk*max(0.,.91-a.p.y)*.374;
    a.p.y+=.021*cos(clock*2.+a.p.x*21.)*walk*max(0.,.93-a.p.y);
  }
  if(a.p.y>.794||j==3){
    a=tilt(a,vec2f(.81,0.),.064*walk+.122*alert+.019*sin(clock*.615));
    a=twist(a,.112*sin(clock)*walk+.068*cos(clock*.35));
    a.p.x+=.019*cos(clock);
  }
  a.p.y+=bob+.004*sin(clock*.69)-alert*.083*smoothstep(.12,.87,a.p.y);
  return a;
}
fn movePoint(o:Instance,x:vec3f)->vec3f{
  let p=vec4f(x,1.);
  return vec3f(dot(o.x,p),dot(o.y,p),dot(o.z,p));
}
// The grip solver carries all four fingers on the same pair of hinges.
// Ease out the resting curl on the index and let the two outer fingers
// fold first. Fade to the measured pose on a handle or planted palm.
fn looseGrip(palm:mat3x4f,tips:mat3x4f)->f32{
  let a=vec3f(palm[0].x,palm[1].x,palm[2].x);
  let b=vec3f(tips[0].x,tips[1].x,tips[2].x);
  let span=dot(a,b)*inverseSqrt(max(.000001,dot(a,a)*dot(b,b)));
  return smoothstep(.086,.458,span)*(1.-smoothstep(.942,.999,span));
}
fn skin(m:Mesh,offset:u32)->mat4x4f{
  let t=f32(m.joint.z)/16384.;
  return bones[u32(m.joint.x)+offset]*(1.-t)+bones[u32(m.joint.y)+offset]*t;
}
// Keep the raised keratin tube only while its diameter resolves.
// The pigment and slope maps carry the highlight below that limit.
// Every ring shrinks to a single centre before ordinary mesh LOD.
fn rachis(m:Mesh,bind:mat4x4f,lens:vec3f,focal:f32)->vec3f{
  let pivot=vec3f(m.uv,f32(-1-m.joint.w)*(.001/29.)-.32);
  let d=distance(lens,(bind*vec4f(pivot,1.)).xyz);
  let radius=focal*(.0035*m.n.w)/max(.042,d);
  return mix(pivot,m.p,smoothstep(.461,1.476,radius));
}
struct Placed {
  p:vec3f,n:vec3f,uv:vec2f,color:vec3f,material:u32,mode:u32,prior:vec3f
}
fn stallAir(q:vec3f,time:f32,flex:f32,bird:vec4f)->vec3f{
  let k=dot(q,vec3f(.754,.681,-1.027))-1.781*time;
  let rise=.371*sin(dot(q.xz,vec2f(.169,.308))-time*.675);
  let frequency=.643+.293*cos(k*.262+time*.176);
  let gust=sin(k+rise)+.457*sin(k*2.691+q.y+rise)+.232*sin(4.236*k+.36*q.x);
  let delta=q-bird.xyz;
  let wash=exp(-.496*dot(delta,delta))*saturate(bird.w/18.);
  let flow=gust*frequency+.526+rise;
  let wind=vec3f(.098*flow,.083*flow-.019,.128*flow);
  return (wind+delta*wash*.546)*flex;
}
// Rotate a hanging hem around its own horizontal support. Bring the
// folds, fringe, lighting normal and the last frame along on that arc.
fn linenPose(p:vec3f,n:vec3f,origin:vec3f,outward:vec3f,local:vec3f,ends:vec2f,wind:vec3f)->Pose{
  let u=saturate(.5+local.x/1.17);
  let reach=smoothstep(.022,.184,-local.y);
  let angle=mix(ends.x,ends.y,u)*reach;
  let s=sin(angle);
  let c=cos(angle);
  let point=p+wind*(1.-.71*saturate(abs(angle)));
  let delta=point-origin;
  let height=delta.y;
  let back=dot(delta,outward);
  let up=vec3f(0.,1.,0.);
  let tip=point+up*(height*(c-1.)+back*s)+outward*(back*(c-1.)-height*s);
  let along=vec3f(outward.z,0.,-outward.x);
  let slope=reach*(ends.y-ends.x)*.854701;
  let dz=dot(n,outward);
  let rotated=n+up*(n.y*(c-1.)+dz*s)+outward*(dz*(c-1.)-n.y*s);
  return Pose(tip,unit(rotated+along*slope*(height*dz-back*n.y)));
}
// A strike propagates along the nearest sprays, then recoils. The same
// material point is evaluated for shadows, the lake and the last image.
fn springMotion(p:vec3f,n:vec3f,flex:f32,time:f32)->Pose{
  if(f.contacts[1].w<=0.){return Pose(p,n);}
  var offset=vec3f(0.);
  var normal=n;
  for(var i=0u;i<6u;i+=2u){
    let drive=f.contacts[i+1u];
    if(drive.w<=0.){break;}
    let origin=f.contacts[i];
    let q=p-origin.xyz;
    let r2=dot(q,q);
    if(r2>3.43){continue;}
    let age=time-origin.w-.046*sqrt(r2);
    if(age<=0.){continue;}
    let extent=max(0.,1.-.293*r2);
    let energy=select(drive.w,saturate((drive.w-2.)/17.),drive.w>=2.)*exp(-5.69*age)*extent*extent;
    let osc=energy*(sin(age*24.3)*(.71+.48*flex)+.27*flex*sin(age*52.71));
    offset+=osc*(drive.xyz+.54*q);
    normal+=osc*(1.61*q*dot(n,drive.xyz)+vec3f(.21,.27,-.34)*flex);
  }
  return Pose(p+offset,unit(normal));
}
// Keep the wood anchored where it leaves the bole. The thin sprays
// give way farther than the branch underneath them. Use the rest space
// for both poses so the stiffness of a vertex cannot change in motion.
fn branchFreedom(local:vec3f,strength:f32,flex:f32)->f32{
  let reach=saturate((dot(local.xz,local.xz)-.0014)*19.);
  let tip=reach*(2.-reach);
  if(strength<.5){return .013+.342*tip;}
  return mix(.154+.361*tip,.963,flex);
}
fn branchMotion(p:vec3f,n:vec3f,flex:f32,time:f32,give:f32)->Pose{
  let pose=springMotion(p,n,.48+.52*flex,time);
  return Pose(mix(p,pose.p,give),unit(mix(n,pose.n,give)));
}
// The upper rope stays on its ties. A wing drives the free mesh around
// that sloping line. The hem and weights get the same rotation as their
// knots, with a travelling fold and a smaller return under gravity.
fn netPose(p:vec3f,n:vec3f,axis:vec3f,rise:vec3f,drop:f32,bulge:f32,free:f32,time:f32)->Pose{
  if(drop<=0.){return Pose(p+stallAir(p,time,.32*free,select(vec4f(f.eagle.xyz,f.params.w),f.oldBird,time<f.eye.w)),n);}
  // Pressure arrives just ahead of the rising forearm. Sample the
  // tied edge rather than each scallop so both diagonals move together.
  let shoulder=select(f.eagle.xyz,f.oldBird.xyz,time<f.eye.w);
  let offset=p-axis*bulge-shoulder;
  let along=dot(offset,axis);
  let across=abs(dot(offset.xz,vec2f(-axis.z,axis.x)));
  let windSpeed=select(f.params.w,f.oldBird.w,time<f.eye.w);
  let fast=smoothstep(21.,31.,windSpeed);
  let reach=1.-smoothstep(.49,1.36+.48*fast,abs(along));
  let pressure=(.193+.171*fast)*saturate(windSpeed/18.);
  let wave=sign(along)*pressure*smoothstep(0.,.426,abs(along))*reach*
    (1.-smoothstep(.67,2.684,across))*(1.-smoothstep(1.89,2.78,abs(offset.y+drop)));
  if(f.contacts[1].w<=0.&&wave==0.){return Pose(p+stallAir(p,time,.32*free,select(vec4f(f.eagle.xyz,f.params.w),f.oldBird,time<f.eye.w)),n);}
  var tilt=0.;
  var caught=0.;
  for(var i=0u;i<6u;i+=2u){
    let drive=f.contacts[i+1u];
    if(drive.w<=0.){break;}
    if(drive.w<2.){continue;}
    let origin=f.contacts[i];
    // Test the hanging plane as a unit. A cutoff applied to a
    // bulging strand can leave one side of a knot behind.
    let q=p-axis*bulge-origin.xyz;
    if(abs(dot(q,axis))>1.12||abs(q.y+drop)>2.93){continue;}
    let lateral=abs(dot(q.xz,vec2f(-axis.z,axis.x)));
    let age=time-origin.w-.002*lateral;
    if(age<=0.||lateral>3.98){continue;}
    let impact=(drive.w-2.)*dot(drive.xyz,axis);
    let impulse=sign(impact)*saturate(abs(impact)/16.);
    // Hitting closer to the tie drives a shorter lever through a
    // larger angle. The wake should roll over a high shoulder, too.
    let reachArm=dot(offset+vec3f(0.,drop,0.),rise);
    let short=1.-smoothstep(.6,.805,reachArm);
    let speed=clamp(abs(impact),12.,38.);
    let lever=short*(1.-.66*smoothstep(22.,29.,speed));
    let lead=.273+.118*lever;
    let t=max(0.,age-2.335/speed);
    let lift=1.463*sin(1.570796*min(1.,(age*speed*(1.+.421*lever)+lead)/2.64));
    let settle=exp(-1.45*t*t)*cos(2.024*t+3.49*t*t);
    let taper=(1.-.18*smoothstep(.89,2.94,lateral))*(1.-smoothstep(.601,.812,time-origin.w));
    let grip=smoothstep(0.,.005,age);
    tilt+=impulse*lift*settle*taper*grip;
    caught=max(caught,grip);
  }
  let a=clamp(tilt+(1.-caught)*wave,-1.49,1.49)*smoothstep(0.,.04,drop);
  let c=cos(a);let s=sin(a);
  let local=vec2f(bulge,-drop*rise.y);
  let liftOffset=vec2f(c*local.x-s*local.y,s*local.x+c*local.y)-local;
  let u=dot(n,axis);let v=dot(n,rise);
  let normal=n+axis*((c-1.)*u-s*v)+rise*(s*u+(c-1.)*v);
  let moved=p+axis*liftOffset.x+rise*liftOffset.y;
  // When the cord pulls taut there is less slack left for flutter.
  let ripple=.32*free*(1.-.743*abs(s));
  return Pose(moved+stallAir(moved,time,ripple,select(vec4f(f.eagle.xyz,f.params.w),f.oldBird,time<f.eye.w)),normal);
}
// Macroscopic wind is continuous across the whole grove, including the
// join between bole and branch. Each terminal shoot follows a faster
// wave down its own axis. Phase depends on the material point, never
// on distance to the viewer or on which shadow cascade is sampling it.
fn treeBend(p:vec3f,origin:vec3f,motion:vec4f,flex:f32,clock:f32)->Pose{
  let phase=dot(origin.xz,vec2f(.197,.084))-clock*1.187;
  let h=saturate(p.y);
  let drive=.471+.562*sin(phase)+.281*sin(1.73*phase+motion.x);
  let bough=.42*sin(1.83*clock+motion.x+p.y*4.61+p.z)+.175*sin(3.1*clock+dot(p,vec3f(3.,7.,5.)));
  let stem=(.0118*drive+.0071*bough)*h*h;
  let wind=vec3f(stem,-.086*stem,stem*.417);
  let k=flex*motion.y;
  if(k<.0001){return Pose(wind,vec3f(0.));}
  let willow=motion.z==1.||motion.z==3.;
  let ripple=sin(6.46*clock+dot(p,vec3f(12.,19.,8.))+motion.x)
    +.44*cos(10.81*clock+dot(p,vec3f(8.,21.,16.)));
  let stream=k*(.52+.48*flex)*select(1.,1.24,willow);
  let shake=vec3f(.00161*ripple+.0028*bough,.00247*drive+.0035*bough,.0033*bough-.0009*ripple);
  let tilt=vec3f(.143*bough+.063*ripple,.094*ripple,.056*drive-.088*bough);
  return Pose(wind+stream*shake,tilt*stream);
}
// A twig loses its length as the blades lose area. Shrinking only
// the cross section leaves a chain of isolated pixels against the sky.
// Stagger the transition between sprays. Keep the same progression
// for the colour, the motion vectors and the travelling shadow.
fn foldShoot(ratio:f32,age:f32)->f32{
  let d=smoothstep(.457+.131*age,.911+.082*age,ratio);
  return d*d*(2.-d);
}
// Keep the fine axes legible just below one display pixel. Use a
// fixed reference field of view so their shadows have the same shape.
// Limit the correction and let it vanish on the approach.
fn supportTwig(p:vec3f,stem:vec3f,distanceInTrees:f32)->vec3f{
  let delta=p-stem;
  let halfWidth=.000439*distanceInTrees;
  let relative=halfWidth*inverseSqrt(max(dot(delta,delta),1.e-10));
  return p+delta*clamp(.893*(relative-1.),0.,1.44);
}
// Short rotations about the petiole. Orient the flexible blade across
// the prevailing wind and let its reflection follow the same turn.
fn petioleAngle(root:vec3f,age:f32,phase:f32,clock:f32)->f32{
  let speed=14.17+7.6*age;
  let beat=dot(root,vec3f(139.6,81.1,73.9))+phase;
  return .104*sin(clock*speed+beat)+.047*sin(clock*(speed*1.618)-beat);
}
fn flutterLeaf(v:vec3f,w:f32)->vec3f{
  let axis=vec3f(-.385,0.,.923);
  let delta=cross(axis,v);
  return v+w*(delta+.5*w*cross(axis,delta));
}
// Give an individual blade one coverage weight at the petiole. Both
// the blade and its previous position keep the same physical attachment.
// A short photo lens and a branch behind the bird leave it at full size.
fn closeBlade(clip:mat4x4f,p:vec3f,body:vec3f,focal:f32)->f32{
  let a=clip*vec4f(p,1.);
  let b=clip*vec4f(body,1.);
  if(b.w<=.91||b.w>6.4||a.w>b.w*1.03||a.w<-.26){return 0.;}
  let t=a.w/b.w;
  let lateral=length((a.xy-b.xy*t)*f.screen.xy)*(.5/focal);
  let narrow=1.-smoothstep(.142,.842,lateral+.369*abs(t-.541));
  let ahead=1.-smoothstep(.595,1.024,t);
  return .953*narrow*ahead*smoothstep(.912,2.12,b.w);
}
// Air displaced by a passing wing. Use the two actual body transforms
// so flutter contributes motion even on a bank, contact or camera cut.
fn slipstream(p:vec3f,body:vec3f,weight:f32,speed:f32)->vec3f{
  let delta=p-body;
  let r=dot(delta,delta);
  let displaced=max(0.,1.-r*.206);
  let strength=weight*saturate(speed*.058)*displaced*displaced;
  return strength*(delta*vec3f(.181,.137,.181)-vec3f(.0,.068,.0));
}
fn rushBend(pos:vec3f,foot:f32,flex:f32,body:vec3f,clock:f32,speed:f32)->Pose{
  let drift=pos.xz-body.xz;
  let wash=exp(-dot(drift,drift)*.571-abs(body.y-pos.y)*1.28)*saturate(speed/17.);
  let phase=dot(pos.xz,vec2f(.721,-.56))-clock*1.369;
  let rattle=cos(pos.y*7.+pos.x*3.+clock*4.621);
  let wind=.35+.317*sin(phase)+.274*cos(phase*2.17)+.083*rattle;
  let bend=(.31*flex*flex+.661*flex*flex*flex);
  let d=vec2f(.098*wind,.056*wind+.032*cos(phase*1.08))+drift*wash*.462;
  let p=pos+vec3f(d.x,-.36*dot(d,d),d.y)*bend*max(pos.y-foot,.061);
  let n=vec3f(.101*rattle,-d.x*1.073,.042*rattle)*bend;
  return Pose(p,n);
}
fn flutter(v:vec3f,phase:f32)->vec3f{
  let a=spin(v.xy,.863*sin(phase)+.279*sin(phase*1.884));
  return vec3f(a.x,spin(vec2f(a.y,v.z),.63*phase+sin(phase*.723)));
}
// Air reaching loose husks and petals a little behind the wing. Carry
// the same folded sheet through both transforms and all shadow passes.
// Shards and heavy stems have no freedom. Y stays above the ground.
fn eddy(foot:vec3f,delta:vec3f,n:vec3f,body:mat4x4f,seed:f32,flex:f32,t:f32,speed:f32)->Pose{
  let trail=body[2].xz;
  let offset=foot.xz-body[3].xz;
  let side=offset-trail*dot(offset,trail);
  let gap=max(.0,body[3].y-foot.y);
  let distanceBack=dot(offset,trail);
  let radius=dot(side,side)*.216+square((distanceBack-1.729)*.318)+gap*gap*.086;
  let gust=flex*square(max(0.,1.-radius))*smoothstep(4.,21.,speed);
  let ripple=sin(seed+t*17.401-distanceBack*.924);
  let slip=gust*((.481+.23*ripple)*side-.27*trail);
  let lift=gust*(.322+.088*ripple);
  let pt=spin(delta.xy,.973*gust*ripple);
  let direction=vec3f(spin(n.xy,.973*gust*ripple),n.z);
  return Pose(foot+vec3f(pt.x+slip.x,max(.0,pt.y+lift),delta.z+slip.y),direction);
}
// A light petal rolls in the slipstream and then leaves a wider fan on
// either side. Resolve in the ground plane so a steep dive cannot throw
// debris under the walkable surface. The same call supplies both poses.
fn petalWake(foot:vec3f,d:vec3f,n:vec3f,body:mat4x4f,seed:f32,flex:f32,t:f32,speed:f32)->Pose{
  let trail=body[2].xz*inverseSqrt(max(.0001,dot(body[2].xz,body[2].xz)));
  let side=vec2f(-trail.y,trail.x);
  let distance=foot.xz-body[3].xz;
  let behind=dot(distance,trail);
  let lateral=dot(distance,side);
  let gap=max(0.,body[3].y-foot.y);
  let fan=lateral*(.57-.197*saturate((behind+1.63)*.138));
  let radius=fan*fan+square((behind-2.274)*.245)+.153*gap*gap;
  let gust=flex*square(max(.0,1.-radius))*saturate(speed*.044);
  if(gust<.00005){return Pose(foot+d,n);}
  let phase=seed+t*22.31-behind*.846;
  let s=sin(phase);let c=cos(phase);
  let spread=gust*((.55+.272*s)*lateral+.24*c);
  let drift=side*spread-trail*(gust*(.317+.227*c));
  let lift=gust*(.581+.27*s);
  let angle=gust*(2.61*s+.917*c);
  let off=spin(vec2f(dot(d.xz,side),d.y),angle);
  let face=spin(vec2f(dot(n.xz,side),n.y),angle);
  let surface=side*face.x+trail*dot(n.xz,trail);
  let push=drift+side*off.x+trail*dot(d.xz,trail);
  return Pose(foot+vec3f(push.x,max(.0,lift+off.y),push.y),unit(vec3f(surface.x,face.y,surface.y)));
}
// The survey cloth already contains the weft and roll along its rod.
// Tilt the real recorded normal by the displacement gradient. A twitch
// at the binding should produce more billow down at the frayed edge.
fn signalCloth(q:vec3f,n:vec3f,t:f32,seed:f32)->Pose{
  let h=max(0.,-q.y);
  let a=2.23*t-.763*h+seed+.719*q.x;
  let b=1.47*t-3.05*h+3.89*q.x-seed*.593;
  let push=.064*sin(a)+.041*sin(b);
  let strength=h*(.18+.224*h);
  let lateral=.144+.057*sin(t+seed)-.063*cos(b);
  let dz=strength*push;
  let dx=h*(lateral-.142);
  let dy=h*(.016+.086*push);
  let gradU=strength*(.04602*cos(a)+.15949*cos(b));
  let gradV=(.18+.448*h)*push-strength*(.048832*cos(a)+.12505*cos(b));
  return Pose(q+vec3f(dx,dy,dz),unit(n+vec3f(-gradU,gradV,0.)*n.z));
}

fn swayingBlade(q:vec3f,seed:f32,t:f32)->vec3f{
  let k=seed+q.y*2.15;
  let wind=sin(t*1.67+k)+.21*sin(t*4.72+k*2.31+q.z*12.);
  return q+vec3f(.019*wind*max(q.y,0.),0.,.012*sin(k+t*1.24)*q.y);
}
// The tensioned head of a large hanging textile is tied along a rigid
// beam. Its lower hem gathers a travelling gust. Evaluate the derivatives
// analytically so a fold carries a moving glint even in the coarse mesh.
fn standard(q:vec3f,t:f32,v:vec4f)->Pose{
  let h=max(0.,-q.y);
  let phase=t*2.18-.971*h+.48*q.x+v.x;
  let arc=t*1.32-2.799*h+3.974*q.x-.714*v.x;
  let k=sin(phase);
  let c=cos(phase);
  let a=sin(arc);
  let b=cos(arc);
  let push=.064+.062*k+.031*a;
  let flex=h*(.175+.232*h);
  let plait=9.783*q.x-.547*h+.387*k;
  let w=.019+.01*h;
  let depth=flex*push+w*sin(plait);
  let slope=flex*(.02976*c+.12319*b)+w*(9.783+.18576*c)*cos(plait);
  let lift=(.175+.464*h)*push-flex*(.060202*c+.08677*b)+.01*sin(plait)-w*cos(plait)*(.547+.37578*c);
  let dx=h*(.043+.043*cos(.491*t+v.x)-.036*a);
  let dy=h*(.005+.072*push+.022*push*h)+.0074*flex*b;
  return Pose(q+vec3f(dx,dy,depth),unit(vec3f(-slope,lift+v.z,1.)));
}
fn banner(q:vec3f,t:f32,v:vec4f)->Pose{
  if(v.y>.5){return standard(q,t,v);}
  let id=v.x;
  let fall=-q.y;
  let phase=t*3.2-fall*4.+id+q.x*1.4;
  let dz=fall*(.26+.22*sin(phase)+.094*sin(2.2*phase)+.061*cos(q.x*24.+fall*4.+id));
  let dy=fall*fall*(.08+.073*cos(phase+.74));
  let dx=fall*(.49+.29*cos(phase*.7));
  return Pose(q+vec3f(dx,dy,dz),unit(vec3f(-fall*(.5*cos(phase)+.29*cos(2.2*phase)),.23+.12*fall*cos(phase),1.)));
}
// The long wrap covers the entire upper leg, including the cut end
// of the calf mesh. As the knee bends beyond a walking stride, carry
// the lower bands on the shins and bridge the two thighs across the lap.
// Reuse the original UV chart, pleats and motion history in every pass.
fn drapeHeight(at:mat3x4f,pelvis:vec4f,floorY:f32)->f32{
  let height=(dot(pelvis,at[1])-floorY)/max(.1,length(at[1].xyz));
  return 1.-smoothstep(.486,.786,height);
}
fn foldedPanel(hip:mat3x4f,ra:mat3x4f,la:mat3x4f,rb:mat3x4f,lb:mat3x4f,cut:vec3f)->mat3x4f{
  let upper=(la*(1.-cut.x)+ra*cut.x);
  let lower=(lb*(1.-cut.x)+rb*cut.x);
  let leg=lower*(1.-cut.y)+upper*cut.y;
  return leg*(1.-cut.z)+hip*cut.z;
}
fn tradeFrame(o:Instance,p:vec3f)->Instance{
  if(o.tint.x<1.5){return o;}
  let along=select(p.y,p.x,o.tint.x>2.5);
  let u=clamp((along-o.tint.z)*o.tint.w,0.,8.);
  let k=min(u32(u),7u);
  let index=u32(o.tint.y)+2u*k;
  let a=objects[index];
  let b=objects[index+2u];
  let t=u-f32(k);
  return Instance(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t),a.tint,a.motion);
}
// A beam has a single direction of grain. The board atlas remains on
// fences, decking and boats. An integral offset of 64 marks a solid cut
// without changing the local derivatives or the existing material ID.
fn splitTimber(p:vec3f,span:vec3f,face:u32,seed:vec2f)->vec2f{
  let metric=select(select(p.xy,p.zy,face==0u),p.xz,face==1u);
  let dim=select(select(span.xy,span.zy,face==0u),span.xz,face==1u);
  let along=select(metric,metric.yx,dim.x>dim.y);
  return vec2f(64.,.0)+seed+along*vec2f(.9765625,-.432151);
}
fn place(m:Mesh,i:u32)->Placed{
  let o=objects[visible[i]];
  let mode=u32(o.tint.w);let time=f.eye.w;
  var local=Pose(m.p,m.n.xyz);
  var mat=u32(round(m.pigment.w*255.));
  var color=m.pigment.rgb*m.pigment.rgb*4.;
  var uv=m.uv;
  if(mat==47u){
    // The stable owner is the whole pot, not a shard or a world-space
    // point. The loose and intact branches below share these attributes.
    var vessel=0;
    var batch=0.;
    if(mode==13u||mode==16u){
      vessel=m.joint.w>>9u;
      batch=floor(abs(o.x.w*9.653+o.z.w*17.366));
    }else if(mode==11u||mode==17u){
      batch=o.motion.x;
    }else if(mode==3u){
      batch=o.motion.z;
    }
    let coords=4.*(1.-m.uv.y);
    let style=floor(coords);
    let h=fract(coords);
    let kiln=traits(7081.+31.*batch+f32(vessel)*97.+style*179.);
    var row=floor(1.99999*(1.+kiln.x));
    if((mode==13u||mode==16u)&&vessel<=6){
      // Keep the four neighbouring pots distinct. One nested stack
      // occupies a single position between the mat and the trestle.
      let line=(vessel-select(0,1,vessel>=3))&3;
      let order=select(line,((line&1)<<1u)|(line>>1u),(i32(batch)&8)!=0);
      row=f32(order^((3+i32(batch))&3));
    }else if(style==0.&&kiln.w<.38){row=0.;}
    let turn=select(1.,-1.,kiln.z<0.);
    let bow=.354*kiln.y*h*(1.-h);
    uv=vec2f(m.uv.x*turn+.5*kiln.w,1.-.25*(row+clamp(h+bow,.023,.976)));
    let iron=.5+.5*kiln.z;
    let oxide=mix(vec3f(1.079,1.168,1.361),vec3f(.921,.648,.512),iron);
    let wash=1.+.163*kiln.w;
    let reduction=smoothstep(.218,.981,kiln.y)*(1.-smoothstep(.045,.658,h));
    color*=wash*oxide*(1.-reduction*vec3f(.478,.383,.318));
  }else if(mode==16u&&(mat==4u||mat==48u||mat==51u||(mat==0u&&m.p.y>2.04&&o.tint.z>.5088&&o.tint.z<.5089))){
    // The support frame and all four detail levels share the same
    // origin. Apply the owner's finish before any cloth can break away.
    let plot=abs(o.x.w*27.13+o.z.w*87.51);
    let age=traits(1311.+floor(plot));
    let p=m.p;
    if(mat==51u){
      let band=4.*(1.-m.uv.y);
      let shade=floor(band);
      let bolt=traits(5773.+floor(plot)+13.*shade);
      let pigment=select(vec3f(.716,.438,.301),vec3f(.336,.662,.801),age.y>.711);
      let hue=mix(vec3f(1.041,1.036,1.071),pigment,smoothstep(.21,.937,age.x)*.832);
      let dye=mix(vec3f(1.04,.988,.919),vec3f(.837,.934,1.16),.5+.5*bolt.z);
      let corner=smoothstep(1.579,2.24,abs(p.x)+.111*p.z);
      let leached=.886+.124*bolt.w+.091*corner+.116*age.w;
      color*=hue*dye*leached;
      // Shift the entire width together, including the hanging return.
      uv.x+=.41*age.z;
    }else{
      let smoke=.5+.5*age.z;
      let wax=mix(vec3f(.826,.761,.678),vec3f(1.187,1.103,.969),.5+.5*age.w);
      let damp=1.-smoothstep(.012,.496,p.y);
      let bleach=smoothstep(1.696,2.926,p.y);
      color*=wax*mix(vec3f(1.),vec3f(.698,.751,.863),smoke);
      color*=mix(vec3f(1.),vec3f(.571,.482,.427),damp);
      color*=1.+bleach*(.113+.176*age.y);
      if(mat==4u){uv=uv+age.xy*.461;}
      // The rush supports have the undyed cane tint from the market plan.
      if(p.y>2.04&&o.motion.x<12.&&o.motion.w==0.&&all(abs(o.tint.xyz-vec3f(.87962,.75294,.50888))<vec3f(.0001))){
        // Settle the reed mat between battens. All strips, their
        // backing, cross ties and rail fittings use the same field.
        let t=saturate((vec3f(p.y,abs(p.x),abs(p.z))-vec3f(2.04,1.94,1.683))/vec3f(.28,.38,.392));
        let weight=t*t*(3.-2.*t);
        let grad=6.*t*(1.-t)*vec3f(1.,sign(p.x),sign(p.z))/vec3f(.28,.38,.392);
        let pitch=weight.x;
        let wave=vec2f(4.36+1.97*age.z,.771);
        let angle=dot(wave,p.xz)+age.w*4.42;
        let crease=sin(angle);
        let load=.011+.006*age.x;
        let amount=load*pitch*(1.-weight.y);
        let end=26.53*p.x+age.y*1.97;
        let fray=.032*sin(end);
        local.p.y+=amount*(crease-.43);
        local.p.z+=fray*pitch*weight.z;
        // Transport the geometric normal through the local shear.
        let bow=amount*cos(angle)*wave;
        let sy=vec3f(bow.x,1.,bow.y)+load*(crease-.43)*vec3f(-pitch*grad.y,grad.x*(1.-weight.y),0.);
        let sz=vec3f(.84896*cos(end)*pitch*weight.z,fray*weight.z*grad.x,1.+fray*pitch*grad.z);
        let normal=local.n;
        let ny=sz.z*normal.y-sz.y*normal.z;
        let nz=sy.y*normal.z-sy.z*normal.y;
        let nx=(sz.z*sy.y-sy.z*sz.y)*normal.x-sy.x*ny-sz.x*nz;
        local.n=unit(vec3f(nx,ny,nz));
        // Spare lengths from different beds replace a damaged bundle.
        // A change of colour follows a lashing across multiple stems.
        let row=p.x+age.w*.26+age.x*.14+.132*crease;
        let infill=smoothstep(.498,.824,cos((3.57+age.y*1.23)*row+age.x*2.06+.091*p.z));
        let side=.5+.5*age.x;
        let yellow=vec3f(.81,.646,.421)+age.y*vec3f(.221,.229,.134);
        let dry=vec3f(.931,1.056,1.282)+age.x*vec3f(.111,.143,.27);
        let fresh=vec3f(.53,.881,.599)+.136*age.w;
        let repair=mix(mix(yellow,dry,side),fresh,smoothstep(.29,.841,age.z));
        let eave=smoothstep(1.179,1.99,abs(p.z)+.091*crease);
        let warm=mix(vec3f(.756,.913,1.361),vec3f(1.096,.934,.794),.5+.5*age.w);
        let bed=mix(vec3f(1.089,1.027,.947),vec3f(.604,.784,.681),smoothstep(.357,.91,age.y));
        let old=vec3f(.75,.693,.573)+.15*age.z;
        color*=mix(vec3f(1.),warm*mix(bed,repair,infill)*mix(vec3f(1.),old,eave*.84),pitch);
      }
    }
  }
  if((mode==13u||mode==16u)&&m.joint.w>0&&o.motion.y>0.){
    let code=u32(m.joint.w);
    if((u32(o.motion.y)&(1u<<(code>>9u)))!=0u){
      let index=u32(o.motion.z)+2u*((code&511u)-1u);
      if(o.motion.z==0.||objects[index].tint.x<0.){
        let point=vec3f(o.x.w,-6.,o.z.w);
        return Placed(point,m.n.xyz,uv,color,mat,mode,point);
      }
      let piece=tradeFrame(objects[index],m.p);
      if(piece.tint.x>0.){
        let old=tradeFrame(objects[index+1u],m.p);
        let now=movePoint(piece,m.p);
        let prior=select(movePoint(o,m.p),movePoint(old,m.p),old.tint.x>0.);
        let lengths=vec3f(piece.x.xyz*piece.x.xyz+piece.y.xyz*piece.y.xyz+piece.z.xyz*piece.z.xyz);
        let n=m.n.xyz/max(vec3f(.000001),lengths);
        let normal=unit(vec3f(dot(piece.x.xyz,n),dot(piece.y.xyz,n),dot(piece.z.xyz,n)));
        let tone=mix(vec3f(1.),o.tint.xyz,select(f32(m.joint.y),1.,mode==13u));
        if(objects[index].tint.x==2.){
          // Keep the original ripples and downwash on a moving panel.
          // Evaluate the airflow on the rest sheet in both exposures so
          // the first and last contact samples agree with the idle cloth.
          let rest=movePoint(o,m.p);
          let gust=stallAir(rest,time,saturate(m.n.w),vec4f(f.eagle.xyz,f.params.w));
          let prev=stallAir(rest,time-f.screen.w,saturate(m.n.w),f.oldBird);
          let k=dot(rest,vec3f(.754,.681,-1.027))-1.781*time;
          let nn=unit(normal+saturate(m.n.w)*(.11*cos(k)+.223*cos(2.691*k))*vec3f(.591,.31,.418));
          return Placed(now+gust,nn,uv,color*tone,mat,mode,prior+prev);
        }
        return Placed(now,normal,uv,color*tone,mat,mode,select(now,prior,distance(now,prior)<.77));
      }
    }
  }
  if(mode==1u){
    let bind=skin(m,0u);
    var rest=m.p;
    var oldRest=m.p;
    var direction=local.n;
    // Covert groups share the same GPU simulation for reflections,
    // self-shadow and both motion samples. The major flight surfaces
    // stay attached to the collision and water contact palette.
    if(mat==64u){
      rest=rachis(m,bind,f.focus.xyz,f.optic.x);
      oldRest=rest;
      if(f.screen.z==1.&&f.lens.w>.5){
        oldRest=rachis(m,skin(m,arrayLength(&bones)/2u),f.oldEye.xyz,f.oldEye.w);
      }
      uv=vec2f(.938,.876);
      mat=9u;
    }else if(m.joint.w>0){
      let node=feathers[u32(m.joint.w)-1u];
      let bend=square(m.n.w);
      rest+=bend*node.now.xyz;
      direction+=m.n.w*node.tilt.xyz;
      oldRest+=bend*node.then.xyz;
    }
    var p=(bind*vec4f(rest,1.)).xyz;
    // A folded forearm slides feathers across their neighbours. Its
    // cross section is sheared, so rotate normals by the cofactor.
    let a=bind[0].xyz;let b=bind[1].xyz;let c=bind[2].xyz;
    let n=mat3x3f(cross(b,c),cross(c,a),cross(a,b))*direction;
    var prior=p;
    if(f.screen.z==1.){
      prior=(skin(m,arrayLength(&bones)/2u)*vec4f(oldRest,1.)).xyz;
    }
    return Placed(p,n,uv,color,mat,mode,prior);
  }
  if(mode==3u){
    // One rigid frame for the boat, and a second for the paddle. Evaluated
    // once in the actor dispatch for this instant, including buoyancy.
    let part=select(20u,19u,m.joint.x==7);
    let limb=actors[32u*u32(o.motion.z)+part];
    var rest=m.p;
    var prior=m.p;
    if((mat==49u||mat==0u)&&m.joint.y>0&&m.uv.x< -5.5){
      // One tint per picking and a separate phase for each stem.
      // Part frames act on this rest-space pose on either side of a
      // release. The grip, the label and the trajectory are unchanged.
      let seed=vec2f(o.motion.z,f32(m.joint.y));
      let head=m.uv.x< -21.5;
      let lot=floor((-m.uv.x-5.66)*.25)-select(0.,4.,head);
      let stem=hash(seed);
      let batch=hash(vec2f(seed.x,lot+51.));
      let grouping=fract(lot*.618034+hash(vec2f(3.,seed.x)));
      let lean=vec2f(batch-.5,stem-.5);
      let shoot=clamp(m.p.y-.317,0.,.792);
      let bend=shoot*shoot;
      let angle=TAU*batch+2.84*stem;
      let free=select(1.,.473,o.motion.w!=0.);
      let beat=.061*free*vec2f(cos(angle),sin(angle));
      let freq=3.931+2.38*stem;
      let push=beat*sin(angle+freq*time);
      let prev=beat*sin(angle+freq*(time-f.screen.w));
      let drift=lean*vec2f(.281,.377);
      let stretch=(batch-.57)*.231+(stem-.49)*.198;
      let offset=vec3f(bend*drift.x,shoot*stretch,bend*drift.y);
      rest+=offset+vec3f(push.x,0.,push.y)*bend;
      prior+=offset+vec3f(prev.x,0.,prev.y)*bend;
      let slope=2.*shoot*dot(local.n.xz,drift+push);
      local.n=unit(vec3f(local.n.x,(local.n.y-slope)/(1.+stretch),local.n.z));
      if(head){
        // Pigment blends from blood-orange through ochre to maize.
        // Keep the variation of the original folds and petal bases.
        let gold=clamp((grouping-.19)*1.63+.526*(stem-.5),0.,1.);
        let yellow=mix(vec3f(.889,.064,.009),vec3f(1.139,.648,.031),gold);
        let age=smoothstep(.51,.98,stem)*smoothstep(.14,.78,batch);
        let honey=mix(yellow,vec3f(1.063,.805,.314),.626*age);
        color=mix(color,color.r*honey,.814)*(.857+.374*stem);
        let bud=sin(37.7*m.uv.x+stem*TAU+17.1*m.uv.y);
        let edge=smoothstep(.0,.064,min(fract(m.uv.x),1.-fract(m.uv.x)));
        let fold=m.n.xyz*bud*(.0067*edge);
        rest+=fold;prior+=fold;
      }else{
        color*=vec3f(.864+.35*stem,1.162+.218*batch,.876+.407*batch);
      }
    }
    let p=vec4f(rest,1.)*limb.now;
    let n=vec4f(local.n,0.)*limb.now;
    let old=vec4f(prior,1.)*limb.previous;
    if(m.joint.y>0&&o.motion.w!=0.){
      // The cull list still has one boat. Every triangle of a given
      // item shares a rigid current and prior frame in the pose tail.
      let index=u32(max(0.,o.motion.w))+2u*u32(m.joint.y-1);
      if(o.motion.w<0.||objects[index].tint.x<0.){
        let empty=vec3f(o.x.w,-6.,o.z.w);
        return Placed(empty,n,uv,color,mat,mode,empty);
      }
      let piece=objects[index];
      if(piece.tint.x>0.){
        let before=objects[index+1u];
        let now=movePoint(piece,rest);
        let was=select(old,movePoint(before,prior),before.tint.x>0.);
        let normal=vec3f(dot(piece.x.xyz,local.n),dot(piece.y.xyz,local.n),dot(piece.z.xyz,local.n));
        return Placed(now,unit(normal),uv,color,mat,mode,select(now,was,distance(now,was)<.86));
      }
    }
    // The hull rises with the water. Its two painters stay fixed to the
    // wood posts at the far end, with slack distributed down the rope.
    if(o.motion.x==o.motion.z&&m.n.w>0.){
      let fixed=movePoint(o,m.p);
      let now=mix(p,fixed,m.n.w);
      let last=mix(old,fixed,m.n.w);
      return Placed(now,n,uv,color,mat,mode,select(now,last,distance(last,now)<.81));
    }
    return Placed(p,n,uv,color,mat,mode,select(p,old,distance(old,p)<.81));
  }
  if(mode==17u){
    let grip=actors[32u*u32(o.motion.x)+20u];
    let p=vec4f(m.p,1.)*grip.now;
    let n=vec4f(local.n,0.)*grip.now;
    let old=vec4f(m.p,1.)*grip.previous;
    return Placed(p,n,uv,color,mat,mode,select(p,old,distance(old,p)<.81));
  }
  if(mode==11u){
    let base=32u*u32(o.motion.x);
    var encoded=vec4u(m.joint);
    var rest=m.p;
    var oldRest=m.p;
    var normal=local.n;
    if(mat==51u&&m.n.w>=0.){
      rest=tailor(o.motion.x,m.p,uv);
      oldRest=rest;
    }
    if(m.p.y>1.396&&abs(m.p.x)<.17){
      let anchor=anatomy[u32(o.motion.y)*17u+4u].xyz;
      if(mat==22u&&all(uv<vec2f(.5))){
        let j=2u*u32(o.motion.y)+select(0u,1u,m.p.x<0.);
        let centre=anatomy[arrayLength(&anatomy)/19u*17u+j].xyz;
        normal=cornea(m.p-anchor,centre,normal);
      }
      let shape=individual(m.p-anchor,normal,o.motion.x);
      var head=shape;
      if(head.p.y>.108){
        // Move cap, knot and both bindings as a unit. A short ease at
        // the crown keeps the tangent continuous at the root.
        let style=traits(o.motion.x+443.);
        let height=head.p.y-.108;
        let bend=vec3f(.199*style.x,.178*style.y+.019,.239*style.z);
        let t=saturate(height/.037);
        let slope=t*bend;
        head.p+=bend*(height-.0185*t)*t;
        head.n.y=(head.n.y-slope.x*head.n.x-slope.z*head.n.z)/(1.+slope.y);
      }
      rest=head.p+anchor;
      oldRest=rest;
      normal=head.n;
    }
    if(m.joint.w<0){
      // Only the facial vertices carry a local index in the other two
      // slots. Jaw, lids and expressions precede the skeletal transform.
      let faceId=u32(m.joint.z+(-1-m.joint.w)*32768);
      encoded=vec4u(encoded.xy,0u,0u);
      let shape=actors[base+27u];
      for(var k=0u;k<6u;k++){
        let row=facialKeys[6u*faceId+k];
        let amp=row.y>>24u;
        if(amp==0u){break;}
        let key=row.x>>24u;
        let level=shape.now[key/4u][key%4u];
        let dp=unpack4x8snorm(row.x).xyz*(.00025*f32(amp));
        rest+=level*dp;
        oldRest+=shape.previous[key/4u][key%4u]*dp;
        normal+=level*1.49*unpack4x8snorm(row.y).xyz;
      }
    }
    let id=encoded.x>>10u;
    if(id>=21u&&id<=24u){
      let right=(id+1u)&1u;
      let side=1.-2.*f32(right);
      let hand=10u+6u*right;
      let wrist=anatomy[u32(o.motion.y)*17u+hand].xyz;
      let rel=m.p-wrist;
      let knuckle=-rel.y-.091;
      if(knuckle>0.){
        let palm=actors[base+hand];
        let tips=actors[base+23u+right];
        let spread=looseGrip(palm.now,tips.now);
        // Keep the width of each fingertip. Place the changes of
        // direction between the rings of vertices on the four digits.
        let arc=smoothstep(.0,.069,knuckle);
        let digit=smoothstep(-.017,-.005,rel.z)+smoothstep(.009,.023,rel.z)
          +smoothstep(.038,.052,rel.z);
        let curl=(.196-.112*digit)*side;
        let bring=.0071-.0039*digit-.0067*smoothstep(2.,3.,digit);
        let delta=arc*vec3f(-knuckle*curl,
          curl*(-rel.x-.019*side+knuckle*curl*.5),bring);
        rest+=delta*spread;
        oldRest+=delta*looseGrip(palm.previous,tips.previous);
        normal+=arc*spread*curl*vec3f(normal.y,-normal.x,0.);
      }
    }
    let ids=base+(encoded>>vec4u(10));
    let weights=vec4f(encoded&vec4u(1023))/1023.;
    let a=actors[ids.x];let b=actors[ids.y];
    let c=actors[ids.z];let d=actors[ids.w];
    let bind=a.now*weights.x+b.now*weights.y+c.now*weights.z+d.now*weights.w;
    var p=vec4f(rest,1.)*bind;
    var n=vec4f(normal,0.)*bind;
    let joints=ids-vec4u(base);
    let larger=max(joints.x,joints.y);
    let inner=min(joints.x,joints.y);
    let wrist=(inner==10u&&larger==28u)||(inner==16u&&larger==29u);
    let hinge=weights.y>.003&&(wrist||(larger==inner+1u&&
      (larger==9u||larger==15u||larger==6u||larger==12u)));
    var centre=vec4f(0.);
    if(hinge){
      centre=vec4f(anatomy[u32(o.motion.y)*17u+select(larger,inner,wrist)].xyz,o.y.y);
      let v=1.-smoothstep(.058,.118,length(m.p-centre.xyz));
      centre.w*=v;
      p=fleshed(m.p,centre,p,bind);
    }
    var prior=p;
    if(f.screen.z==1.){
      let last=a.previous*weights.x+b.previous*weights.y+c.previous*weights.z+d.previous*weights.w;
      var old=vec4f(oldRest,1.)*last;
      if(hinge){old=fleshed(m.p,centre,old,last);}
      prior=select(p,old,distance(old,p)<.8);
    }
    if(m.n.w<-.09&&o.motion.y==7.){
      // Six parcels keep a coordinated palette. The carrier identity is
      // stable across all draw bins, so the print survives LOD changes.
      let key=round(-m.n.w*9.);
      let seed=fract(o.motion.x*.377157+.4963);
      let choice=fract(seed*11.106+key*.619);
      let panel=floor(fract(seed*4.509+key*.416)*4.);
      if(mat==51u){uv.y=.25*(panel+.004+.991*uv.y);}
      let unbleached=vec3f(.973,.737,.512);
      let dark=select(vec3f(.193,.107,.063),vec3f(.048,.14,.149),seed>.52);
      let light=select(vec3f(.206,.331,.291),vec3f(.911,.481,.142),seed>.429);
      let red=select(vec3f(.413,.094,.058),vec3f(.591,.211,.077),seed>.661);
      let dye=select(select(dark,light,choice>.214),select(red,unbleached,choice>.649),choice>.45);
      color*=mix(dye,mix(unbleached,o.tint.xyz,.781),.184);
    }else if(mat==51u){
      let chart=u32(floor(m.uv.x/16.));
      let normalUV=uv.x-16.*f32(chart);
      uv.x=normalUV;
      var folded=.0;
      var earlier=.0;
      if(chart==1u&&o.motion.y<11.){
        let body=u32(o.motion.y)*17u;
        let hip=actors[base];
        let centre=anatomy[body];
        folded=drapeHeight(hip.now,centre,o.y.w);
        earlier=folded;
        if(f.screen.z==1.){earlier=drapeHeight(hip.previous,centre,o.y.w);}
        if(folded+earlier>.0){
          let knee=anatomy[body+6u].y;
          let x=smoothstep(-.14,.14,m.p.x);
          let y=smoothstep(knee-.123,knee+.127,m.p.y);
          let z=smoothstep(centre.y-.163,centre.y+.071,m.p.y);
          let cut=vec3f(x,y,z);
          // Take up slack at the knee and let the front of the hem
          // settle a little further down the shin under its own weight.
          let hem=(.053+.026*smoothstep(.025,.21,m.p.z))*(1.-y);
          let wrap=mix(.011+.776*(m.p.z-.045),m.p.z,z);
          let v=vec4f(m.p.x,m.p.y-hem,wrap,1.);
          let right=actors[base+5u];let left=actors[base+11u];
          let shin=actors[base+6u];let calf=actors[base+12u];
          let skirt=foldedPanel(hip.now,right.now,left.now,shin.now,calf.now,cut);
          p=mix(p,v*skirt,folded);
          n=mix(n,vec4f(normal,0.)*skirt,folded);
          if(f.screen.z==1.){
            let last=foldedPanel(hip.previous,right.previous,left.previous,shin.previous,calf.previous,cut);
            prior=mix(prior,v*last,earlier);
          }
        }
      }
      let index=garment.owners[u32(o.motion.x)];
      if(chart!=0u&&index!=0u){
        let fade=1.-smoothstep(10.,18.,distance(f.focus.xyz,p));
        var chartID=chart;
        var coords=vec2f(normalUV,1.-uv.y);
        var weight=1.;
        if(chart==6u||chart==7u){
          // Continue the shoulder's motion into each sleeve. Chart 2
          // has the same ten by ten opening as the cut in the weave.
          let borderUV=vec2f(fract(normalUV+.25),normalUV);
          let cell=clamp(abs(borderUV-.5)*vec2f(8.,-8.)+vec2f(-2.,2.),vec2f(-1.),vec2f(1.));
          let start=vec2f(select(20.,60.,chart==7u),26.);
          coords=(start+5.*cell)/vec2f(80.,35.);
          chartID=2u;
          weight=1.-smoothstep(.0,.591,uv.y);
        }
        let drape=motionOnPanel(index,chartID,coords);
        let gain=fade*f.aperture.z*weight;
        p+=gain*(1.-.758*folded)*drape.shift;
        let oldGain=1.-smoothstep(10.,18.,distance(f.oldEye.xyz,prior));
        prior+=oldGain*f.aperture.z*weight*(1.-.758*earlier)*drape.last;
        n+=gain*(1.-.758*folded)*drape.bend;
      }
      let ornament=chart==3u||chart==4u;
      let skirt=chart==1u||(chart==0u&&m.uv.x>5.);
      if((skirt||ornament||chart==2u)&&o.y.w>.36){
        // The weave slides out under a seated hip. Use the instance's
        // street height after free cloth motion, including in shadows
        // and the preceding image. Floating decks have their own datum.
        let baseY=o.y.w+.004*o.y.y;
        let fold=max(vec2f(baseY)-vec2f(p.y,prior.y),vec2f(0.));
        let out=vec3f(o.x.x*m.p.x+o.x.z*m.p.z,0.,o.z.x*m.p.x+o.z.z*m.p.z);
        let slip=vec3f(0.,1.,0.)+out*1.57;
        p+=slip*fold.x;
        prior+=slip*fold.y;
      }
      let bolt=dress(o.motion.x,m.uv,m.n.w,o.tint.xyz);
      uv=bolt.uv;
      color*=bolt.dye;
    }else if(mat==23u){
      color=binding(o.motion.x,m.p,m.n.w,o.tint.xyz,color);
    }else{
      color*=mix(vec3f(1.),o.tint.xyz,m.n.w);
    }
    if(mat==53u){
      let lot=traits(o.motion.x+2165.);
      let red=color.r>color.g*1.14;
      let tone=select(vec3f(1.+.197*lot.y,.931+.227*lot.z,.993+.291*lot.y),
        vec3f(.967+.071*lot.z,.973+.174*lot.x,.87+.253*lot.w),red);
      color*=tone*(1.+lot.x*.297);
    }
    if((o.motion.y==1.||o.motion.y==11.)&&m.p.z<-.093&&m.p.y<1.549&&
      (mat==52u||mat==21u||(mat==23u&&m.n.w==0.))){
      // The lower binding and the three plaited locks share a field
      // from the nape down. Keep the warm gust weaker on a short plait.
      let span=saturate((1.549-m.p.y)*3.56);
      let tip=span*span*smoothstep(.093,.147,-m.p.z);
      let bias=.035*tip*traits(o.motion.x+701.).w;
      let offset=vec3f(o.x.x,0.,o.x.z)*bias;
      p+=offset+stallAir(p,f.eye.w,.157*tip,vec4f(f.eagle.xyz,f.params.w));
      prior+=offset+stallAir(prior,f.eye.w-f.screen.w,.157*tip,f.oldBird);
    }
    if(mat==52u||mat==21u){
      // Separate the pale and dark strands inside one lock. Preserve
      // the same tone in the reflection and the cast shadow.
      let tint=traits(o.motion.x+1625.);
      let wear=smoothstep(1.46,1.753,m.p.y);
      color*=vec3f(.981+.033*tint.y,1.,1.031-.056*tint.y)*(1.+.258*tint.x+.117*wear*tint.w);
      if(mat==52u&&m.uv.x< -1.49){
        let end=saturate(m.uv.x+3.1);
        let flex=.017*end*end;
        p+=stallAir(p,f.eye.w,flex,vec4f(f.eagle.xyz,f.params.w));
        prior+=stallAir(prior,f.eye.w-f.screen.w,flex,f.oldBird);
      }
    }
    if(mat>=17u&&mat<=20u){
      let localAge=fract(o.motion.x*.217);
      color*=complexion(o.motion.x);
      let x=abs(m.p.x);
      let y=m.p.y;
      let front=smoothstep(.039,.124,m.p.z);
      let ankle=1.-smoothstep(.02,.197,y);
      let brow=smoothstep(1.394,1.569,y);
      let shoulder=smoothstep(.073,.22,x)*smoothstep(1.137,1.357,y)*(1.-brow);
      let sternum=(1.-smoothstep(.017,.128,x))*front*smoothstep(1.02,1.243,y)*(1.-brow);
      let wrist=smoothstep(.161,.211,x)*(1.-smoothstep(.761,1.03,y));
      let sun=(.91*shoulder+.61*sternum)*(.51+.49*localAge)+.932*ankle+.57*wrist;
      let melanin=.748+.31*localAge;
      let vascular=smoothstep(.356,.427,y)*(1.-smoothstep(.503,.561,y))+.357*shoulder;
      color*=melanin*(1.-vec3f(.253,.323,.336)*sun)*(1.-vec3f(.045,.164,.139)*vascular);
    }
    // Packed goods ride joint 2 at full weight. The spare zero-weight
    // index follows each item through material sorting, seams and LOD.
    if(o.motion.w>1.&&m.joint.x==3071&&m.joint.y==0&&m.joint.z>=1024&&(m.joint.z&1023)==0&&m.joint.w==0){
      let id=u32(m.joint.z)>>10u;
      let record=u32(o.motion.w)+2u*(id-1u);
      let piece=objects[record];
      let before=objects[record+1u];
      if(piece.tint.x<0.){
        let hidden=vec3f(o.x.w,-6.,o.z.w);
        p=hidden;prior=hidden;
      }else if(piece.tint.x==2.){
        // Draw the bindings down over what remains on the rack.
        let slack=smoothstep(.0,.316,m.p.y-piece.tint.y)*.326;
        p-=vec4f(0.,piece.tint.z*slack,0.,0.)*a.now;
        if(before.tint.x==2.){prior-=vec4f(0.,before.tint.z*slack,0.,0.)*a.previous;}
      }else if(piece.tint.x==1.){
        p=mix(p,movePoint(piece,m.p),piece.tint.y);
        if(before.tint.x==1.){prior=mix(prior,movePoint(before,m.p),before.tint.y);}
        let lifted=vec3f(dot(piece.x.xyz,m.n.xyz),dot(piece.y.xyz,m.n.xyz),dot(piece.z.xyz,m.n.xyz));
        n=unit(mix(n,lifted,piece.tint.y));
        if(distance(p,prior)>.79){prior=p;}
      }
    }
    return Placed(p,n,uv,color,mat,mode,prior);
  }
  let R=mat3x3f(o.x.xyz,o.y.xyz,o.z.xyz);
  let axis=transpose(R);
  let squares=vec3f(dot(axis[0],axis[0]),dot(axis[1],axis[1]),dot(axis[2],axis[2]));
  if(mode>=128u||mode==25u){
    let cap=mode==25u;
    if(!cap){mat=mode-128u;}
    let span=sqrt(squares);
    let shrink=vec3f(f32(m.joint.x)/8192.,m.n.w,f32(m.joint.y)/8192.);
    let limit=min(span.x,min(span.y,span.z));
    let ease=min(limit*.232,mix(.043,.089,saturate(limit-.51)));
    if(m.uv.y < -2.9){
      let fold=smoothstep(21.,35.6,distance(f.focus.xyz,vec3f(o.x.w,o.y.w+span.y*.5,o.z.w)));
      let wall=vec3f(local.p.x,-m.uv.y-3.,select(.15*.5,.5*sign(local.p.z),abs(local.p.z)>.269));
      local.p=mix(local.p,wall,fold);
    }
    let p=local.p*span+select(shrink*ease,vec3f(shrink.x,0.,shrink.z),cap);
    let face=u32(round(m.uv.x));
    let st=select(select(p.xy,p.zy,face==0u),p.xz,face==1u);
    uv=st*vec2f(1.,-1.)/o.motion.x+o.motion.yz;
    if(mat==4u){
      if(cap){uv=st*vec2f(.47,-1.82)+o.motion.yz;}
      else{uv=splitTimber(p,span,face,o.motion.yz);}
    }
    let n=unit(axis*(local.n/span));
    let point=movePoint(o,p/span);
    // The shallow drift of the clay is continuous across adjoining pieces,
    // including the shadow and probe passes. Keep horizontal floors level.
    let a=dot(point,vec3f(1.347,1.965,1.081));
    let ripple=sin(a)*.008+sin(dot(point,vec3f(-.823,.627,.924)))*.014;
    let rise=.016*cos(dot(point.xz,vec2f(.91,1.037)))+.008*sin(a*1.89);
    let q=point+vec3f(ripple,rise,ripple*.56);
    let dye=select(o.tint.xyz,mix(vec3f(1.),o.tint.xyz,m.n.w),cap);
    color*=dye*mix(o.motion.w,1.,saturate(local.p.y+abs(m.n.y)));
    return Placed(q,n,uv,color,mat,mode,q);
  }else if(mode>=64u){
    mat=mode-64u;
    let scale=sqrt(squares);
    let size=select(select(scale.xy,scale.zy,abs(local.n.x)>.71),scale.xz,abs(local.n.y)>.71);
    uv=m.uv*size/o.motion.x+o.motion.yz;
    if(mat==4u){
      // The coordinates of a stake run around its circumference.
      // They remain continuous as its normal rotates past a quadrant.
      let plank=m.uv*size;
      let stripAxis=select(plank,plank.yx,size.x>size.y);
      uv=vec2f(64.,.0)+o.motion.yz+stripAxis*vec2f(.9765625,-.432151);
    }
    if(mat==6u&&m.uv.x< -7.){
      // Each planting bed shares one low relief with a different
      // winding contour, packed centre and colour from its own seed.
      let seed=o.motion.y*4.813+o.motion.z*1.297;
      let here=m.p.xz;
      let runnel=sin(31.*here.x+12.*here.y+seed);
      let ring=cos(11.*here.x-19.*here.y+seed*.511);
      local.p+=vec3f(runnel*.009,.051*runnel+.067*ring,ring*.036);
      uv=(here+vec2f(runnel*.007,ring*.011))*scale.xz*.847+o.motion.yz;
      color*=vec3f(1.46,1.42,1.379)*(.96+.11*runnel+.085*ring);
    }
    color*=o.tint.xyz*mix(o.motion.w,1.,saturate(m.p.y+abs(m.n.y)));
  }else if(mode==20u){
    let span=sqrt(squares);
    let inside=m.p.xy*o.motion.xy+vec2f(0.,o.motion.z);
    let size=vec3f(o.motion.xy,1.);
    let depth=min(.586,.773*span.z);
    var p=vec3f(inside,.5*span.z+max(-depth,m.p.z));
    let l=unit(m.n.xyz/size);
    var n=unit(axis*(l/span));
    if(m.joint.x>0){
      let anchored=m.joint.x==1;
      let offset=vec2f(m.uv.x,1.-m.uv.y);
      let coord=select(inside,m.p.xy*span.xy,anchored);
      let cut=f32(m.joint.y)/8192.;
      let dy=select(min(depth,cut),cut,anchored);
      p=vec3f(coord+offset,m.p.z*span.z-dy);
      let face=abs(m.n.xyz);
      let st=select(select(p.xy,p.zy,face.x>.747),p.xz,face.y>.747);
      uv=st*vec2f(1.,-1.)*.241+vec2f(o.motion.w,.794*o.motion.w);
      n=unit(axis*(m.n.xyz/span));
      let wash=mix(.57,1.,saturate(p.y/span.y+face.y*.78));
      color*=o.tint.xyz*wash;
    }
    let q=movePoint(o,p/span);
    // Use the same low-frequency swell as the neighbouring walls.
    let a=dot(q,vec3f(1.347,1.965,1.081));
    let ripple=sin(a)*.008+sin(dot(q,vec3f(-.823,.627,.924)))*.014;
    let rise=.016*cos(dot(q.xz,vec2f(.91,1.037)))+.008*sin(a*1.89);
    let point=q+vec3f(ripple,rise,ripple*.56);
    return Placed(point,n,uv,color,mat,mode,point);
  }else if(mode==19u){
    let plane=unit(vec3f(0.,36.85,40.));
    let blend=smoothstep(43.,98.,distance(movePoint(o,local.p),f.focus.xyz));
    local.p-=plane*dot(local.p,plane)*blend;
    local.n=unit(mix(local.n,plane,blend));
    color=mix(color,vec3f(1.04,.954,.841)*m.n.w/.698,blend*.939)*o.tint.xyz;
  }else if(mode==18u){
    let two=mix(vec3f(.071,.217,.238),vec3f(.51,.203,.066),smoothstep(-.035,.017,m.p.x));
    let tint=select(o.tint.xyz,two,o.motion.x>.5);
    color*=mix(vec3f(1.),tint,m.n.w);
  }else if(mode==13u||mode==26u){
    let shoot=mat==25u&&m.joint.w==4224;
    if(((mat>=71u&&mat<=88u)||shoot)&&m.n.w>0.){
      var p=movePoint(o,m.p);
      if(shoot){
        // The survey gives the average leaf colour. Restore the range
        // of the live atlas and lift the lean outer sprays as they recede.
        let range=distance(p,f.eagle.xyz);
        let spread=.319*smoothstep(17.,63.,range)+.298*smoothstep(71.,183.,range);
        p+=axis*vec3f(m.joint.xyz)*(spread/15000.);
        color*=vec3f(3.412,3.721,3.126);
      }
      if(mat==81u&&m.joint.w==4123){
        // The shoulder vector is zero at the shoot and at the point.
        // Widen a blade as the lens falls below a pixel per half-width.
        // Use the eagle in every pass to keep the silhouette in the
        // lake and its cast shadow at the same physical width.
        let d=distance(p,f.eagle.xyz);
        let compensate=.216*smoothstep(5.,17.,d)+.784*smoothstep(15.,52.,d);
        p+=axis*vec3f(m.joint.xyz)*(compensate*2.e-6);
      }
      let flex=saturate(m.n.w);
      let n=unit(axis*(local.n/max(squares,vec3f(.000001))));
      let air=stallAir(p,time,flex,vec4f(f.eagle.xyz,f.params.w));
      let last=stallAir(p,time-f.screen.w,flex,f.oldBird);
      return Placed(p+air,n,uv,color*o.tint.xyz,mat,mode,p+last);
    }
    color*=o.tint.xyz;
  }else if(mode==0u){
    color*=o.tint.xyz;
    if(mat==30u){color=m.pigment.rgb;}
    if(mat==32u){
      let t=smoothstep(69.,181.,distance(m.p,f.focus.xyz));
      local.p+=t*(f32(m.joint.z)/16384.)*vec3f(0.,-.151515,-.13958);
      local.n=mix(local.n,vec3f(0.,.67755,.73548),t);
      color=mix(color,vec3f(.69,.61,.55)*(.91+.072*cos((m.p.y-4.)*5.18)),t*.79);
    }
  }else if(mode==2u||mode==4u||mode==6u){
    if(m.joint.y!=0){color*=o.tint.xyz;}
    if(mode==2u){local=person(local,o.motion,m.joint);}
    if(mode==4u){
      let k=o.motion.x+m.p.x*3.5+m.p.z*1.4+time*2.43;
      if(m.joint.x==8){local.p.y+=.049*sin(k)*max(0.,1.-m.p.x*m.p.x*.192);}
      if(m.joint.x==9){local.p.z+=.066*(1.+cos(k))*max(0.,2.4-m.p.y);}
    }
    if(mode==6u){
      let extent=f32(m.joint.z)/16384.;
      local.p.z+=extent*.093*(.4+sin(time*2.9+m.p.x*4.+o.z.w*.31));
    }
  }else if(mode==21u){
    // Fold the outer handfuls and their lashing over a short return
    // where two homes share a boundary. Preserve the slope higher up.
    let endX=select(1u,2u,local.p.x>=0.);
    let endZ=select(1u,2u,local.p.z>=0.);
    if((u32(o.motion.z)&endX)!=0u&&abs(local.p.x)>4.875){
      local.p.x=sign(local.p.x)*(4.875+.142*(1.-exp((4.875-abs(local.p.x))/.142)));
    }
    if((u32(o.motion.w)&endZ)!=0u&&abs(local.p.z)>2.614){
      local.p.z=sign(local.p.z)*(2.614+.094*(1.-exp((2.614-abs(local.p.z))/.094)));
    }
    let pos=movePoint(o,local.p);
    let normal=unit(axis*(local.n/max(squares,vec3f(.000001))));
    let seed=o.x.w*.819+o.z.w*.411;
    if(mat==5u){
      // Let the reed diameter reflect the width of the house. Offsets
      // stay fixed during flight even as the detailed tips are revealed.
      let dims=sqrt(squares);
      let repeats=clamp(vec2f(sqrt(dims.x*dims.z),.4*dims.y+.326*dims.z+.274*dims.x),vec2f(.79),vec2f(1.36));
      uv=m.uv*mix(vec2f(1.),repeats,.67)+vec2f(.87,.273)*fract(seed);
      let ash=.5+.5*cos(seed*11.717);
      let sunBleach=.114+.196*cos(seed*42.);
      let dry=mix(o.tint.xyz,vec3f(.548,.411,.267),sunBleach);
      let roofAge=mix(vec3f(1.116,1.06,.947),vec3f(.798,.824,.917),ash);
      color*=mix(dry,vec3f(dot(dry,vec3f(.29,.58,.13))),ash*.211)*roofAge;
    }
    if(mat==61u){
      color*=mix(o.tint.xyz,vec3f(.548,.411,.267),.271);
    }
    let h=dot(pos,vec3f(.727,-.172,1.037));
    let soft=.041*cos(dot(pos.xz,vec2f(.73,1.21))+2.51*seed)+.028*sin(.957*h+seed*.663);
    let fixed=pos+vec3f(.008*sin(3.17*h),.027*cos(1.8*h+seed)+.014*sin(3.4*h)+soft,.012*cos(h*1.89));
    let flex=saturate(m.n.w);
    if(flex<=.001){return Placed(fixed,normal,uv,color,mat,mode,fixed);}
    let now=stallAir(fixed,time,flex*.086,vec4f(f.eagle.xyz,f.params.w));
    let then=stallAir(fixed,time-f.screen.w,flex*.086,f.oldBird);
    return Placed(fixed+now,normal,uv,color,mat,mode,fixed+then);
  }else if(mode==16u||mode==24u){
    color*=mix(vec3f(1.),o.tint.xyz,f32(m.joint.y));
    let pos=movePoint(o,local.p);
    let normal=unit(axis*(local.n/max(squares,vec3f(.000001))));
    if(mode==16u&&o.motion.x>14.&&o.motion.x<18.){
      let origin=vec3f(o.x.w,o.y.w,o.z.w);
      let outward=unit(vec3f(o.x.z,0.,o.z.z));
      let flex=saturate(m.n.w);
      let wind=stallAir(pos,time,flex,vec4f(f.eagle.xyz,f.params.w));
      let now=linenPose(pos,normal,origin,outward,m.p,o.motion.xy-vec2f(16.,0.),wind);
      var prior=now.p;
      if(f.screen.z==1.){
        let last=stallAir(pos,time-f.screen.w,flex,f.oldBird);
        prior=linenPose(pos,normal,origin,outward,m.p,o.motion.zw,last).p;
      }
      return Placed(now.p,now.n,uv,color,mat,mode,prior);
    }
    // The net has separate strands, rope ties and wooden weights. Their
    // motion falls to zero at the beam, keeping each knot together.
    if(mode==16u&&m.p.x*o.motion.w>2.46&&(mat==0u||mat==4u)){
      let free=smoothstep(.01,1.08,4.46-.208*m.p.z-m.p.y);
      let then=time-clamp(f.screen.w,0.,.068);
      let shortSide=o.motion.w<0.;
      let u=saturate((m.p.z+select(1.13,1.071,shortSide))/select(3.21,2.681,shortSide));
      let drop=max(0.,4.498-.663*u-.093*sin(3.141593*u)-m.p.y);
      let bulge=m.p.x-2.565*o.motion.w;
      let across=unit(vec3f(o.x.x,0.,o.z.x));
      // Use an orthonormal plane perpendicular to the sloping rope.
      // A vertical arc would stretch the diagonals as the mesh rises.
      let slope=.663/select(3.21,2.681,shortSide);
      let rise=unit(vec3f(-across.z*slope,1.,across.x*slope));
      let now=netPose(pos,normal,across,rise,drop,bulge,free,time);
      var before=now.p;
      if(f.screen.z==1.){before=netPose(pos,normal,across,rise,drop,bulge,free,then).p;}
      return Placed(now.p,now.n,uv,color,mat,mode,before);
    }
    let flex=saturate(m.n.w)*select(1.,.649,mode==24u);
    if(flex<=.0001){return Placed(pos,normal,uv,color,mat,mode,pos);}
    let flow=stallAir(pos,time,flex,vec4f(f.eagle.xyz,f.params.w));
    let prior=stallAir(pos,time-f.screen.w,flex,f.oldBird);
    let k=dot(pos,vec3f(.754,.681,-1.027))-1.781*time;
    let n=unit(normal+flex*(.11*cos(k)+.223*cos(2.691*k))*vec3f(.591,.31,.418));
    return Placed(pos+flow,n,uv,color,mat,mode,pos+prior);
  }else if(mode==14u||mode==15u){
    color*=o.tint.xyz;
    let pos=movePoint(o,local.p);
    var normal=unit(axis*(local.n/max(squares,vec3f(.000001))));
    let delta=pos.xz-f.eagle.xz;
    let radius2=dot(delta,delta);
    let wash=exp(-radius2*.571-abs(f.eagle.y-pos.y)*1.28)*saturate(f.params.w/17.);
    if(mode==15u){
      let sway=.014*vec2f(sin(time*1.433+pos.x*.41+pos.z*.14),cos(pos.z*.71+time*.982));
      let surfaceXZ=pos.xz+wash*delta*.124+sway;
      let wave=surfaceSample(surfaceXZ);
      let rise=wave.z*(1.-smoothstep(.09,.38,-local.p.y));
      let p=vec3f(surfaceXZ.x,pos.y+rise,surfaceXZ.y);
      let n=unit(normal-vec3f(wave.x,0.,wave.y)*normal.y);
      var last=p;
      if(f.screen.z==1.&&f.screen.w>0.&&f.lens.w>.5){
        let gap=pos.xz-f.oldBird.xz;
        let wake=exp(-dot(gap,gap)*.571-abs(f.oldBird.y-pos.y)*1.28)*saturate(f.oldBird.w/17.);
        let oldT=time-f.screen.w;
        let oldSway=.014*vec2f(sin(oldT*1.433+pos.x*.41+pos.z*.14),cos(pos.z*.71+oldT*.982));
        let old=pos.xz+wake*gap*.124+oldSway;
        last=vec3f(old.x,p.y,old.y);
      }
      return Placed(p,n,uv,color,mat,mode,last);
    }
    let flex=saturate(m.n.w);
    let now=rushBend(pos,o.y.w,flex,bones[0][3].xyz,time,f.params.w);
    let n=unit(normal+now.n);
    var prior=now.p;
    if(f.screen.z==1.&&f.screen.w>0.&&f.lens.w>.5&&distance(pos,f.eye.xyz)<35.){
      prior=rushBend(pos,o.y.w,flex,bones[arrayLength(&bones)/2u][3].xyz,time-f.screen.w,f.oldBird.w).p;
    }
    return Placed(now.p,n,uv,color,mat,mode,prior);
  }else if(mode==5u){
    color*=o.tint.xyz;
    let seed=o.x.w*.37+o.z.w*.12;
    var blade=m.p;
    var direction=m.n.xyz;
    if(mat==0u&&uv.x>=7.99){
      // The spiral opens at a different rate in each rosette. A single
      // chart follows a whole fleshy blade, its lip and marginal teeth.
      let leaf=floor((uv.x-7.99)*.5);
      let soil=vec2f(o.x.w,o.z.w);
      let sap=hash(soil);
      let gift=hash(soil+vec2f(leaf,leaf*.413));
      let turn=(gift-.5)*.256;
      let radius=.776+.219*sap+.126*gift;
      let height=.823+.261*gift;
      let xy=spin(m.p.xz,turn)*radius;
      let normal=spin(m.n.xz,turn)/radius;
      blade=vec3f(xy.x,m.p.y*height,xy.y);
      direction=vec3f(normal.x,m.n.y/height,normal.y);
      color*=mix(vec3f(1.27,1.071,.721),vec3f(.796,.971,1.219),sap)*(.756+.458*gift);
    }
    let p=movePoint(o,swayingBlade(blade,seed,time));
    let n=unit(axis*(direction/max(squares,vec3f(.000001))));
    var last=p;
    if(f.screen.z==1.){last=movePoint(o,swayingBlade(blade,seed,time-f.screen.w));}
    return Placed(p,n,uv,color,mat,mode,last);
  }else if(mode==10u){
    color*=o.tint.xyz;
    let origin=vec3f(o.x.w,o.y.w,o.z.w);
    var flex=saturate(m.n.w);
    // Fold each secondary spray into its own centreline and the
    // terminal shoots into the nearest bud. Apply wind to the
    // resulting positions, including the preceding optical sample.
    var point=m.p;
    var was=m.p;
    var leafNormal=m.n.xyz;
    var stiffness=flex;
    if(m.joint.w>0){
      let rooted=vec3f(m.joint.xyz)*(1./16384.);
      let middle=origin+vec3f(0.,o.y.y*.5,0.);
      let bias=select(select(1.,1.1,f.screen.z==8.),1.32,f.screen.z==2.);
      let fan=mat==25u;
      let range=select(o.motion.w,149.*min(1.37,.514+.0551*o.y.y),fan);
      let start=select(.514,.737,fan);
      let ratio=distance(f.focus.xyz,middle)*bias/range;
      let shoot=!fan&&m.rim.w>.001;
      let age=m.rim.w;
      let at=select(rooted,m.rim.xyz*1.6-vec3f(.8,.25,.8),shoot);
      let station=select(f32(m.joint.w-1)*(1./16384.),.337,shoot);
      let fade=select(smoothstep(start,.992,ratio),foldShoot(ratio,age),shoot);
      let detail=mat==16u&&shoot;
      let twig=mat==24u&&shoot;
      let field=range/max(.31,o.y.y);
      if(twig){point=supportTwig(point,rooted,field*ratio);}
      let phase=o.motion.x+13.17*age;
      if(detail){
        let a=petioleAngle(rooted,age,phase,time);
        point=rooted+flutterLeaf(point-rooted,a);
        leafNormal=flutterLeaf(leafNormal,a);
      }
      point=mix(point,at,fade);
      flex=mix(flex,station,fade);
      was=point;
      stiffness=flex;
      if(f.screen.z==1.&&f.lens.w>.5&&(detail||ratio>start-.311)){
        let priorRatio=distance(middle,f.oldEye.xyz)/range;
        let oldFade=select(smoothstep(start,.992,priorRatio),foldShoot(priorRatio,age),shoot);
        var last=m.p;
        if(twig){last=supportTwig(last,rooted,field*priorRatio);}
        if(detail){last=rooted+flutterLeaf(last-rooted,petioleAngle(rooted,age,phase,time-f.screen.w));}
        was=mix(last,at,oldFade);
        stiffness=mix(saturate(m.n.w),station,oldFade);
      }
      if(mat==16u&&f.screen.z==1.&&distance(middle,f.eye.xyz)<12.){
        let joint=movePoint(o,rooted);
        let now=closeBlade(f.clip,joint,bones[0][3].xyz,f.optic.x);
        point=mix(point,rooted,now);
        flex=mix(flex,station,now);
        if(f.lens.w>.5){
          let then=closeBlade(f.previous,joint,bones[arrayLength(&bones)/2u][3].xyz,f.oldEye.w);
          was=mix(was,rooted,then);
          stiffness=mix(stiffness,station,then);
        }
      }
    }
    let bend=treeBend(point,origin,o.motion,flex,time);
    let normal=unit(axis*((leafNormal+bend.n)/max(squares,vec3f(.000001))));
    let range=distance(origin,f.focus.xyz);
    if(mat==25u||mat==16u||mat==70u){
      // Vary pigment by the tree and along coherent growth fronts.
      // Choose the same material point for shadows, mirror and eye.
      let season=hash(origin.xz);
      let phase=o.motion.x+dot(m.p,vec3f(7.3,5.9,4.8));
      let dry=smoothstep(.441,1.16,.83*season+.364*sin(phase)+.13*cos(2.746*phase));
      let exposed=smoothstep(.45,.96,m.p.y);
      let green=vec3f(1.108,1.036,1.261);
      let honey=vec3f(1.917,1.19,.79);
      color*=mix(green,honey,dry)*(1.181+.165*exposed+.176*season);
    }
    if(mat==25u){
      let dense=smoothstep(118.,194.,range)*select(1.,0.,o.motion.w<200.);
      color*=1.-.143*dense;
    }
    var p=movePoint(o,point+bend.p);
    var prior=p;
    if(range<48.||(mat==25u&&m.joint.w>0&&f.screen.z==1.)){
      let center=movePoint(o,point);
      let freedom=flex*flex*o.motion.y;
      if(freedom>.001){p+=slipstream(center,bones[0][3].xyz,freedom,f.params.w);}
      prior=p;
      if(f.screen.z==1.&&f.screen.w>0.&&f.lens.w>.5){
        let old=treeBend(was,origin,o.motion,stiffness,time-f.screen.w);
        prior=movePoint(o,was+old.p);
        let wasFree=stiffness*stiffness*o.motion.y;
        if(wasFree>.001){
          prior+=slipstream(movePoint(o,was),bones[arrayLength(&bones)/2u][3].xyz,wasFree,f.oldBird.w);
        }
      }
    }
    // Resolve wind and slipstream before the player's local impulse.
    // Apply it to the corresponding material point in both images.
    if(range<48.&&f.contacts[1].w>0.){
      let give=branchFreedom(point,o.motion.y,flex);
      let response=branchMotion(p,normal,flex,time,give);
      prior=branchMotion(prior,normal,stiffness,time-f.screen.w,branchFreedom(was,o.motion.y,stiffness)).p;
      return Placed(response.p,response.n,uv,color,mat,mode,prior);
    }
    return Placed(p,normal,uv,color,mat,mode,prior);
  }else if(mode==23u){
    let pivot=vec3f(m.uv.x,0.,m.uv.y);
    let foot=movePoint(o,pivot);
    let fade=1.-smoothstep(13.,25.8,distance(foot,f.focus.xyz));
    let delta=axis*((m.p-pivot)*fade);
    let n=unit(axis*(m.n.xyz/squares));
    let seed=f32(m.joint.y)*.0182;
    let freedom=f32(m.joint.x)/127.;
    if(mat==82u&&m.joint.w<0){
      let now=petalWake(foot,delta,n,bones[0],seed,freedom,time,f.params.w);
      var old=now.p;
      if(f.screen.z==1.&&f.lens.w>.5){
        old=petalWake(foot,delta,n,bones[arrayLength(&bones)/2u],seed,freedom,time-f.screen.w,f.oldBird.w).p;
      }
      return Placed(now.p,now.n,uv,color*o.tint.xyz,mat,mode,old);
    }
    let now=eddy(foot,delta,n,bones[0],seed,freedom,time,f.params.w);
    var old=now.p;
    if(f.screen.z==1.&&f.lens.w>.5){
      old=eddy(foot,delta,n,bones[arrayLength(&bones)/2u],seed,freedom,time-f.screen.w,f.oldBird.w).p;
    }
    return Placed(now.p,now.n,uv,color*o.tint.xyz,mat,mode,old);
  }else if(mode==22u){
    let angle=o.motion.w;
    let p=movePoint(o,flutter(m.p,angle));
    let prior=movePoint(o,flutter(m.p,angle-f.screen.w*10.17))+o.motion.xyz;
    let n=unit(axis*flutter(m.n.xyz,angle));
    return Placed(p,n,uv,color*o.tint.xyz,mat,mode,prior);
  }else if(mode==7u){
    let range=distance(vec3f(o.x.w,o.y.w,o.z.w),f.focus.xyz);
    let cotton=o.motion.w< -1.5;
    var now:Pose;
    if(cotton){now=signalCloth(m.p,m.n.xyz,time,o.motion.w);}
    else{now=banner(m.p,time,o.motion);}
    let normal=unit(axis*(now.n/max(squares,vec3f(.000001))));
    let world=movePoint(o,now.p);
    let flex=saturate(-m.p.y);
    let flow=springMotion(world,normal,flex,time);
    var prior=flow.p;
    if(f.screen.z==1.&&range<83.&&f.screen.w>0.){
      let then=time-min(.068,f.screen.w);
      var preceding:Pose;
      if(cotton){preceding=signalCloth(m.p,m.n.xyz,then,o.motion.w);}
      else{preceding=banner(m.p,then,o.motion);}
      let old=movePoint(o,preceding.p);
      prior=springMotion(old,normal,flex,then).p;
    }
    return Placed(flow.p,flow.n,uv,color,mat,mode,prior);
  }else if(mode==8u && o.motion.w>1.){
    // The formation integrates the shoulder, wrist and bank once
    // per bird. Fold the fingers at a hinge carried by the forearm.
    let side=sign(m.p.x)*m.n.w;
    let joint=vec2f(sign(m.p.x)*.339,.052);
    let tip=smoothstep(.264,.447,abs(m.p.x));
    let fold=o.motion.y*tip*side;
    let lift=o.motion.x*side;
    let elbow=joint+spin(m.p.xy-joint,fold);
    let pivot=vec2f(sign(m.p.x)*.039,.026);
    let wing=pivot+spin(elbow-pivot,lift);
    let bank=o.motion.z;
    let xy=spin(wing,bank);
    let localN=vec3f(spin(m.n.xy,fold+lift+bank),m.n.z);
    let world=movePoint(o,vec3f(xy,m.p.z));
    let old=world+axis*vec3f(.0,abs(m.p.x)*o.tint.x,-o.motion.w)*(-f.screen.w);
    return Placed(world,unit(axis*localN),uv,color*o.tint.y,mat,mode,old);
  }else if(mode==8u && m.joint.x!=0){
    let t=o.motion.x;let side=f32(m.joint.x);
    let lag=o.motion.y-abs(m.p.x)*1.32;let turn=side*t*(.073+sin(lag)*.925);
    let q=vec2f(side*.059,.046);
    let tip=vec3f(spin(m.p.xy-q,turn)+q,m.p.z+abs(m.p.x)*(.084*cos(lag)+.065*(1.-t)));
    local.p=mix(vec3f(side*(.051+.1*m.p.z),.049+.017*abs(m.p.x),abs(m.p.x)*.49-.042),tip,t);
    local.n=vec3f(spin(local.n.xy,turn),local.n.z);
  }
  let world=movePoint(o,local.p);
  let normal=unit(axis*(local.n/max(squares,vec3f(.000001))));
  if(mode==12u){
    let index=u32(m.joint.x);
    let pair=u32(o.motion[index>>1u]);
    let low=(pair>>(12u*(index&1u)))&4095u;
    let p=world+vec3f(0.,(f32(low)-2048.)/16.,0.);
    if(mat==40u&&uv.x>7.5){
      // Spread a fixed section at right angles to the radius from
      // the centre of the basin. Translation of the eye, moves in a
      // replay and the reflection pass cannot change this bearing.
      let inward=unit(vec3f(-p.x,0.,-p.z));
      let side=vec3f(inward.z,0.,-inward.x);
      let tip=p+side*f32(m.joint.y)*.001*sqrt((squares.x+squares.z)*.5);
      return Placed(tip,inward,uv,color*o.tint.xyz,mat,mode,tip);
    }
    return Placed(p,normal,uv,color*o.tint.xyz,mat,mode,p);
  }
  return Placed(world,normal,uv,color,mat,mode,world);
}
struct VS {
  @builtin(position) @invariant h:vec4f,
  @location(0) p:vec3f,
  @location(1) n:vec3f,
  @location(2) uv:vec2f,
  @location(3) color:vec3f,
  @location(4) @interpolate(flat) flags:vec2u,
  @location(5) prior:vec4f,
  @location(6) rim:vec4f,
}
fn projectedSurface(m:Mesh,i:u32)->VS{
  var v=place(m,i);
  if(f.rift.x>.5&&v.material==30u){
    v.p.y-=104.*(1.-smoothstep(2230.,3020.,length(v.p.xz)));
    v.prior=v.p;
  }
  let clip=f.clip*vec4f(v.p,1.);
  var section=select(m.rim,vec4f(m.p,1.),v.material==46u);
  if(v.material>=71u&&v.material<=88u){
    // Keep self shadow in the baked sun direction only. A thrown item
    // leaves its cast shadow behind and moves into the current light.
    let o=objects[visible[i]];
    let rest=movePoint(o,m.p);
    var moved=smoothstep(.025,.16,distance(rest,v.p));
    if(v.mode==3u){
      // The moving hull is the bake frame of the tied freight. Leave
      // the old shadow behind only when it really separates in a strike.
      let hull=actors[32u*u32(o.motion.z)+20u].now;
      moved=smoothstep(.025,.26,distance(vec4f(m.p,1.)*hull,v.p));
    }
    let orientation=saturate(-o.x.z/max(.01,length(o.x.xyz)));
    let drift=dot(f.sun.xyz,vec3f(-.37077,.613416,-.697317));
    var same=smoothstep(.967,.9999,drift)*orientation*(1.-moved);
    if(v.mode==3u){
      let xz=vec2f(m.joint.zw)/32767.;
      let src=vec3f(xz.x,sqrt(max(.001,1.-dot(xz,xz))),xz.y);
      let hull=actors[32u*u32(o.motion.z)+20u].now;
      let beam=unit(vec4f(src,0.)*hull);
      same=(1.-moved)*smoothstep(.871,.9993,dot(beam,f.sun.xyz));
    }
    if(v.mode==26u||v.mode==15u){
      // The rotated solar direction is measured in the object's original
      // tangent frame. Retain storm motion in shadow and in the mirror.
      same=smoothstep(.932,.9998,dot(f.sun.xyz,o.motion.xyz))*(1.-moved*.572);
    }
    section.w=mix(1.,m.rim.w,same);
    section=vec4f(mix(section.xyz,vec3f(.429,.447,.469),.711*moved),section.w);
  }
  if(v.mode==10u&&m.joint.w>0&&(v.material==16u||v.material==24u)){
    // Fine shoots use rim for their bend and bud during place().
    // Return the two light integrals after displacement.
    let pair=u32(m.joint.w-1);
    section=vec2f(vec2u(pair&127u,(pair>>7u)&127u)).xyxy/127.;
  }
  if(v.material==55u){
    section=vec4f(hullEdge(v),1.,1.,.0);
    if(v.mode==3u&&m.joint.x!=7&&m.joint.y<=0){
      // Height before immersion and up in log coordinates. The keel
      // carries water with it while the far rail is still submerged.
      let id=u32(objects[visible[i]].motion.z);
      let up=unit(actors[32u*id+20u].now[1].xyz);
      section=vec4f(section.x,m.p.y,up.y,up.x);
    }
  }
  if(v.mode==21u&&v.material==61u){
    let o=objects[visible[i]];
    let anchor=vec3f(o.x.w,o.y.w+o.motion.y,o.z.w);
    let bias=select(1.,1.32,f.screen.z==2.);
    let ratio=distance(anchor,f.focus.xyz)*bias/max(.1,o.motion.x);
    section.x=1.-smoothstep(.731,.996,ratio);
  }
  if(v.mode==20u&&m.joint.x>0){
    let o=objects[visible[i]];
    let dims=vec2f(length(vec2f(o.x.x,o.z.x)),o.y.y);
    let point=select(m.p.xy*o.motion.xy+vec2f(0.,o.motion.z),m.p.xy*dims,m.joint.x==1);
    let edge=point+vec2f(.5*dims.x,0.);
    section=vec4f(edge.x,dims.x-edge.x,edge.y,dims.y-edge.y);
  }
  if(v.mode==19u){
    let up=v.p.y-4.;
    let along=-(v.p.z+9.82);
    let t=(up*40.+along*36.85)*(132./(40.*40.+36.85*36.85));
    section=vec4f(t,f32(m.joint.y)/16384.,smoothstep(38.,101.,distance(v.p,f.focus.xyz)),1.);
  }
  if(v.mode>=128u||v.mode==25u){
    let o=objects[visible[i]];
    let dims=vec3f(length(vec2f(o.x.x,o.z.x)),o.y.y,length(vec2f(o.x.z,o.z.z)));
    let face=u32(round(m.uv.x));
    var st=m.p+vec3f(.5,0.,.5);
    if(m.uv.y < -2.9){st.y=clamp(-m.uv.y-3.,0.,1.);}
    let xy=select(select(st.xy,st.zy,face==0u),st.xz,face==1u);
    let size=select(select(dims.xy,dims.zy,face==0u),dims.xz,face==1u);
    section=vec4f(xy.x,1.-xy.x,xy.y,1.-xy.y)*size.xxyy;
  }
  if((v.mode==126u||v.mode==127u)&&abs(m.n.y)>.7){
    let o=objects[visible[i]];
    let dims=vec2f(length(vec2f(o.x.x,o.z.x)),length(vec2f(o.x.z,o.z.z)));
    let edge=(m.p.xz+.5)*dims;
    section=vec4f(edge.x,dims.x-edge.x,edge.y,dims.y-edge.y);
  }
  // Velocity reprojection uses only prior.xy and prior.w. Carry the
  // local wetness on z without allocating a new varying to every object.
  var previous=f.previous*vec4f(v.prior,1.);
  previous.z=0.;
  if(v.mode==11u){
    let actor=objects[visible[i]].motion.xy;
    previous.z=actor.x;
    if(v.material==22u&&all(v.uv<vec2f(.5))){
      section=lidClearance(v.p,m.p.x,actor,m.rim);
    }
  }
  if(v.mode==1u&&v.material==9u){
    let j=m.joint.y;
    if((j>=15&&j<=25)||(j>=40&&j<=50)){
      let index=u32(j-select(15,29,j>=40));
      let film=feathers[arrayLength(&feathers)-22u+index];
      let along=fract(4.*v.uv.y);
      previous.z=film.now.w*smoothstep(.738-.381*film.tilt.x,.974,along);
    }
  }
  // Flat flags have enough room for a wetness byte. Keep both the
  // two-sided illumination and the previous surface coordinates intact.
  var mode=v.mode;
  if(mode==11u){
    let wet=fract(objects[visible[i]].tint.w)*2.;
    mode|=u32(round(saturate(wet)*255.))<<16u;
    // Fitted head index travels in the unoccupied upper byte of the
    // flat mode. No interpolation across poses or changes to velocity.
    mode|=u32(objects[visible[i]].motion.y)<<24u;
    // Boat crews share the hull's water-plane origin. The actor compute
    // pass carries them above the water. Land actors start at foot level.
    // Bit 31 rides beside the head variant and the wetness fraction.
    if(objects[visible[i]].y.w==0.){mode|=0x80000000u;}
  }
  return VS(clip,v.p,v.n,v.uv,v.color,vec2u(v.material,mode),previous,section);
}
// Head-local upper and lower palpebral arcs in millimetres. The spare
// components hold the common offset and half width. Fitted at seven
// stations on each neutral aperture by scripts/review/sightlines.mjs.
struct Lids {upper:vec4f,lower:vec4f}
const apertures=array<Lids,13>(
  Lids(vec4f(2.475,0.290,-3.128,1.450),vec4f(-4.082,1.042,1.425,10.950)),
  Lids(vec4f(4.335,0.095,-3.370,0.525),vec4f(-4.831,-0.021,2.691,11.525)),
  Lids(vec4f(2.201,-0.361,-2.884,1.950),vec4f(-4.367,1.179,2.574,10.800)),
  Lids(vec4f(3.291,-0.504,-3.308,1.075),vec4f(-4.612,-0.138,2.239,10.675)),
  Lids(vec4f(2.215,0.579,-2.998,1.550),vec4f(-4.033,1.357,1.227,10.850)),
  Lids(vec4f(3.679,-0.517,-3.144,0.475),vec4f(-4.650,-0.184,2.447,11.225)),
  Lids(vec4f(2.935,-0.149,-3.223,1.250),vec4f(-4.337,0.315,1.848,10.900)),
  Lids(vec4f(2.693,-0.328,-3.055,1.425),vec4f(-4.443,0.416,2.104,10.675)),
  Lids(vec4f(3.760,0.181,-3.297,0.475),vec4f(-4.526,0.348,2.209,11.375)),
  Lids(vec4f(2.372,0.493,-2.856,1.350),vec4f(-4.037,0.962,1.131,10.850)),
  Lids(vec4f(1.880,0.273,-2.771,2.000),vec4f(-4.196,1.774,2.002,10.750)),
  Lids(vec4f(2.022,-0.206,-2.709,1.850),vec4f(-4.319,1.146,2.121,10.800)),
  Lids(vec4f(3.348,0.275,-3.161,0.500),vec4f(-4.537,0.490,1.995,11.400))
);
fn lidClearance(p:vec3f,localX:f32,actor:vec2f,rim:vec4f)->vec4f{
  let idx=32u*u32(actor.x);let model=u32(actor.y);
  let side=select(-1.,1.,localX>0.);
  let origin=anatomy[17u*model+4u].xyz;
  let chart=arrayLength(&anatomy)/19u*17u+model*2u+select(1u,0u,localX>0.);
  let centre=anatomy[chart].xyz;
  let fit=individual(centre,vec3f(0.,0.,1.),actor.x);
  let head=actors[idx+4u].now;
  let delta=p-vec4f(origin+fit.p,1.)*head;
  let rows=mat3x3f(head[0].xyz,head[1].xyz,head[2].xyz);
  let local=1000.*(rows*delta)/max(.01,dot(rows[0],rows[0]));
  let lids=apertures[min(model,12u)];
  let u=(local.x*centre.x/fit.p.x*side-lids.upper.w)/lids.lower.w;
  let q=vec3f(1.,u,u*u);
  let open=dot(q,lids.upper.xyz);
  let base=dot(q,lids.lower.xyz);
  let tracks=actors[idx+27u].now[0];
  let height=max(0.,open-base);
  let upper=open-(1.072*tracks.x+.389*tracks.y)*height;
  let lower=base+.317*tracks.y*height;
  return vec4f(upper-local.y,local.y-lower,u,mix(rim.x,rim.z,.316));
}
@vertex fn vertex(m:Mesh,@builtin(instance_index)i:u32)->VS{
  return projectedSurface(m,i);
}
@vertex fn depthOnly(m:Mesh,@builtin(instance_index)i:u32)->@builtin(position) vec4f{
  return f.clip*vec4f(place(m,i).p,1.);
}
struct SDepth{
  @builtin(position) h:vec4f,
  @location(0) uv:vec2f,
  @location(1) @interpolate(flat) id:u32,
}
@vertex fn shadowVertex(m:Mesh,@builtin(instance_index)i:u32)->SDepth{
  let v=place(m,i);
  return SDepth(f.clip*vec4f(v.p,1.),v.uv,v.material);
}
// Fibre coverage shared by the dynamic shadow maps and the eye. The
// integer part of x identifies the bunch, the fraction spans its width.
// Each culm has its own diameter, length, exposure and lateral offset.
fn straw(q:vec2f,du:f32)->vec4f{
  let seed=floor(q.x);
  let x=fract(q.x);
  let v=q.y;
  let count=14.+floor(10.99*fract(seed*.7311));
  let shift=.461*sin(3.69*v+.17*seed)+.332*sin(v*6.73+seed*.561)+.278*sin(12.67*x+.38*seed+v*6.);
  let u=x*count+shift+v*.481;
  let k=vec2f(seed,floor(u));
  let salt=hash(k);
  let limit=.571+.461*hash(k+52.381)-.127*abs(2.*x-1.);
  let width=.493-.216*v+.103*salt-.176*smoothstep(.71,1.,v/max(.12,limit));
  let scatter=abs(fract(u)-.5);
  let edge=mix(step(scatter,width),min(1.,width*2.),smoothstep(.21,1.09,du*count));
  let mass=edge*saturate(1.43+(limit-v)*14.)*smoothstep(.0,.092,min(x,1.-x));
  let blend=1.-smoothstep(.154,1.36,du*count);
  return vec4f(mass,(salt-.5)*blend,(.5-fract(u))*blend,limit);
}
// Constrain the final footprints to a single tree in the atlas.
// The linear-light mip stores coverage times slope and accessibility.
fn grovePlate(uv:vec2f,dx:vec2f,dy:vec2f)->vec4f{
  let extent=max(dot(dx,dx),dot(dy,dy));
  let radius=min(1.,.024*inverseSqrt(max(.000001,extent)));
  return textureSampleGrad(atlas,repeatTex,uv-vec2f(8.,0.),49,dx*radius,dy*radius);
}
fn groveDirection(n:vec3f,s:vec2f)->vec3f{
  let face=vec3f(n.x,0.,n.z);
  let side=vec3f(n.z,0.,-n.x);
  return unit(face*.386+side*((s.x-.5)*2.43)+vec3f(0.,(s.y-.5)*2.6+.267,0.));
}
fn shadowCoverage(v:SDepth)->vec4f{
  let dx=dpdx(v.uv);let dy=dpdy(v.uv);
  if(v.id==40u&&v.uv.x>7.5){
    let q=grovePlate(v.uv,dx,dy);
    if(q.a<.244){discard;}
    return q;
  }
  if(v.id==61u&&straw(v.uv,max(abs(dx.x),abs(dy.x))).x<.469){discard;}
  if(v.id==52u&&v.uv.x>1.67&&v.uv.x<2.053){discard;}
  if(v.id==9u||(v.id>=13u&&v.id<=16u)||v.id==21u||v.id==22u||canopyMaterial(v.id)||v.id==26u){
    let sample=textureSampleGrad(atlas,repeatTex,v.uv,i32(surfaceLayer(v.id)),dx,dy);
    if(sample.a<select(.43,.241,canopyMaterial(v.id))){discard;}
    return sample;
  }
  return vec4f(1.);
}
@fragment fn shadowDepth(v:SDepth){
  _=shadowCoverage(v);
}
