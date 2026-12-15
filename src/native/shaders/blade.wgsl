struct Bone{now:mat3x4f,previous:mat3x4f}
struct Impulse{line:vec4f,force:vec4f}
struct Droplet{start:vec4f,velocity:vec4f,optics:vec4f}
@group(0) @binding(0) var<storage,read> pose:array<Bone>;
@group(0) @binding(1) var<storage,read_write> impulses:array<Impulse>;
@group(0) @binding(2) var<storage,read_write> spray:array<Droplet>;
@group(0) @binding(3) var<storage,read_write> offset:array<atomic<u32>,2>;
struct LakeTime{frame:vec4f,heights:array<vec4f,2>}
@group(0) @binding(4) var<uniform> clock:LakeTime;
fn hash(s:u32)->vec3f{
  var v=s*vec3u(1510270949u,7146273u,18604681u)+vec3u(133115u,99171u,79u);
  v=(v^(v>>vec3u(14u)))*1332043u;
  return vec3f(v^(v>>vec3u(16u)))*2.3283064e-10;
}
// Solve the intersection in the coordinate frame of the actual paddle.
// Clamp at the distal tip on exit so the last drop travels with it.
fn touch(m:mat3x4f)->vec4f{
  let end=vec4f(0.,-2.034,0.,1.)*m;
  let up=vec4f(0.,1.,0.,0.)*m;
  let r=length(end.xz-harbor.xy);
  let depth=workingHeight(end.xz,r)-end.y;
  let w=end+up*clamp(depth/max(.173,up.y),0.,.468);
  let refined=workingHeight(w.xz,r)-end.y;
  let p=end+up*clamp(refined/max(.173,up.y),0.,.468);
  return vec4f(p,refined);
}
// Intersect a swept claw or feather with the coherent water surface.
// The tapered outer primary cuts a broader and much gentler groove than
// the point of the third toe. Locate both ends of the wet part, including
// a touch in mid-frame with both endpoints in the air.
fn skimming(i:u32,epoch:vec4f){
  let path=impulses[i].line;
  let drive=impulses[i].force;
  let wing=abs(drive.w)>2.;
  let side=sign(drive.w);
  let foot=select(0u,1u,side>0.);
  let pair=clock.heights[select(0u,1u,wing)];
  let y=select(pair.xy,pair.zw,foot==1u);
  let dt=max(.002,epoch.z);
  let delta=path.zw-path.xy;
  let span=max(.0001,length(delta));
  let speed=min(56.,span/dt);
  let intervals=clamp(u32(ceil(span/.07)),3u,32u);
  var first=1.;var last=0.;var wet=0.;
  var priorDepth=-1.;
  var maximum=-10.;
  var depth:array<f32,33>;
  for(var j=0u;j<=intervals;j++){
    let s=f32(j)/f32(intervals);
    let q=path.xy+s*delta;
    let h=workingHeight(q,length(q-harbor.xy));
    let d=h-mix(y.x,y.y,s);
    depth[j]=h;
    if(d>0.){
      let ratio=select(.0,clamp(d/(d-priorDepth+.000001),0.,1.),priorDepth<0.&&j>0u);
      first=min(first,s-ratio/f32(intervals));last=s;
      wet+=smoothstep(0.,.021,d);
      maximum=max(maximum,d);
    }else if(priorDepth>0.){
      let step=clamp(-d/(priorDepth-d),.0,1.);
      last=s-step/f32(intervals);
    }
    priorDepth=d;
  }
  // Wetting begins at a crossing, including a very shallow skim.
  // The two toes and the primaries still have independent wet intervals.
  let strength=smoothstep(.0,.011,maximum)*smoothstep(.17,3.74,speed);
  if(strength<.0001){
    impulses[i].force=vec4f(drive.x,0.,0.,0.);
    return;
  }
  let extent=saturate(last-first);
  let rough=clamp(wet/(f32(intervals)*max(.148,extent)),0.,1.);
  let force=drive.y*strength*(.501+.581*rough)*smoothstep(.0,.11,extent);
  let planing=smoothstep(6.,23.,speed);
  // Ejected liquid belongs to the airborne rim. Only a small
  // portion of the passing tip turns the underlying lake white.
  let transport=mix(1.,.784,planing);
  let foam=drive.z*strength*(.289+.569*rough)*transport;
  impulses[i]=Impulse(vec4f(path.xy+first*delta,path.xy+last*delta),
    vec4f(drive.x*(1.-.151*planing),force*(1.-.21*planing),foam,side*select(.671,.519,wing)));
  // A coherent thin sheet leaves the depression before the detached
  // beads. Emit one ribbon section per measured wet interval, never
  // joining dry stretches. Both ends keep the actual crossing time,
  // water height and local immersion. The next stroke can come from
  // a different primary or from a foot on the opposite bank.
  if(extent>.001&&span>.005&&speed>2.){
    let ticket=atomicAdd(&offset[1],intervals);
    for(var j=0u;j<intervals;j++){
      let a=f32(j)/f32(intervals);
      let b=f32(j+1u)/f32(intervals);
      let d0=depth[j]-mix(y.x,y.y,a);
      let d1=depth[j+1u]-mix(y.x,y.y,b);
      if(max(d0,d1)<.00025){continue;}
      let enter=select(.0,clamp(-d0/max(.000001,d1-d0),0.,1.),d0<0.);
      let leave=select(1.,clamp(d0/max(.000001,d0-d1),0.,1.),d1<0.);
      let s=mix(a,b,enter);let t=mix(a,b,leave);
      if((t-s)*span<.001){continue;}
      let u=path.xy+s*delta;let v=path.xy+t*delta;
      let h0=mix(depth[j],depth[j+1u],enter);let h1=mix(depth[j],depth[j+1u],leave);
      let fill=smoothstep(vec2f(0.),vec2f(.03),vec2f(d0,d1));
      let slot=u32(epoch.w)+BLADE_SLOTS+(ticket+j)%SHEET_SLOTS;
      spray[slot]=Droplet(vec4f(u.x,h0,u.y,epoch.y-(1.-s)*dt),vec4f(v.x,h1,v.y,epoch.y-(1.-t)*dt),
        vec4f(side,fill,select(1.,.62,wing)));
    }
  }
  // A fast contact lifts a thin fan. Most of the liquid slides out
  // sideways at low elevation. A much smaller amount is atomised.
  let seed=i*104267u+u32(epoch.y*18791.)*599u+foot*431u;
  let rate=select(383.,177.,wing);
  let count=u32(clamp(rate*extent*span*(.36+.69*rough)*strength+hash(seed).x,0.,228.));
  if(count==0u){return;}
  let dir=delta/span;
  let outward=side*vec2f(-dir.y,dir.x);
  let start=atomicAdd(&offset[0],count);
  let egress=min(1.42,speed/28.);
  let lift=.354+egress*.942;
  let plume=clamp((y.x-y.y)/dt,0.,4.3);
  for(var j=0u;j<count;j++){
    let a=hash(319u*j+seed+291u);let b=hash(seed+731u*j+1921u);
    let c=hash(seed+191u*j+7921u);
    let s=mix(first,last,(f32(j)+a.x)/f32(count));
    let ix=min(intervals-1u,u32(s*f32(intervals)));
    let h=mix(depth[ix],depth[ix+1u],s*f32(intervals)-f32(ix));
    if(mix(y.x,y.y,s)>h+.001){continue;}
    // Small detached beads linger outside the sheet when it
    // shreds. Most spray stays low. Fast edges carry an occasional
    // larger globule, travelling across the surface as well as up.
    let fume=c.y>.933;
    let rim=c.x<.443&&a.z>.25;
    let breakup=select(0.,.43+b.x*1.131,rim);
    let release=.001+.012*c.x;
    let loc=path.xy+s*delta+outward*(a.y-.341)*.031;
    let p=vec3f(loc.x,h+release,loc.y);
    let across=select(-.276,1.,a.z>.158)*(.418+3.226*b.y+breakup)*lift;
    // A band of drops peels off the crests. The outer droplets
    // keep a greater fraction of the tangential speed after tearing.
    let chord=sin(6.37*loc.x+18.27*loc.y)+.62*cos(11.71*loc.x-31.4*loc.y);
    let drip=select(.0,.392+.474*b.z,rim);
    let forward=speed*mix(.148+.391*b.z+.078*c.z,.262+.082*c.z,drip);
    let outer=mix(across,(2.224+.639*chord+.612*b.x)*lift,drip);

    let vy=(.356+2.075*a.y*a.y+.591*b.y+.27*plume+.43*breakup)*lift*select(1.,.69,wing);
    // A thin rim peels into filaments along the foot path. Stagger
    // free drops above this edge while the heavier beads stay low.
    let apex=(1.964+.477*chord+1.553*a.y)*lift;
    let sprayLift=mix(vy,apex,drip)+.146*breakup;
    let v=dir*forward+outward*outer;
    let radius=select(.00111+.00416*b.x*b.x+.00172*breakup+.00052*drip,.0084+.0147*b.x,fume);
    let weight=select(.581+.377*c.x,.062+.11*c.z,fume);
    let slot=u32(epoch.w)+(start+j)%BLADE_SLOTS;
    spray[slot]=Droplet(vec4f(p,epoch.y-dt*(1.-s)),vec4f(v.x,sprayLift,v.y,min(.421,.164*sprayLift+.064)),
      vec4f(radius,weight,b.x,select(-1.,-2.,fume)));
  }
}
@compute @workgroup_size(32)
fn contact(@builtin(local_invocation_index) i:u32){
  let epoch=clock.frame;
  if(i>=u32(epoch.x)){return;}
  let init=impulses[i].force;
  if(init.w<16.){
    if(abs(init.w)>1.){skimming(i,epoch);}
    return;
  }
  let id=u32(init.w)-16u;
  let m=pose[id*32u+19u];
  let hit=touch(m.now);
  let last=touch(m.previous);
  let moving=distance(hit.xyz,last.xyz)<.83&&epoch.z>.00001;
  let was=select(hit,last,moving);
  let dt=max(.002,epoch.z);
  let relative=(hit.xyz-was.xyz)/dt;
  let vertical=(was.w-hit.w)/dt;
  let emerged=max(0.,vertical);
  let speed=clamp(length(relative),0.,5.);
  let activity=smoothstep(-.015,.068,max(was.w,hit.w))*init.y;
  let bright=activity*(.347+.057*speed+.102*min(1.8,abs(vertical)));
  let weight=activity*(.921+.374*min(1.4,speed)+.188*min(2.,abs(vertical)));
  impulses[i]=Impulse(vec4f(was.xz,hit.xz),vec4f(init.x,weight,bright,0.));
  if(!moving){return;}
  // During recovery the blade carries an entrained film above the surface
  // for a few tenths of a second. Split the sheet along its outer edge.
  let carry=(1.-smoothstep(.037,.183,-hit.w))*smoothstep(.11,.81,emerged)*init.y;
  let work=activity*(.4+.191*speed+.178*min(abs(vertical),3.));
  let seed=id*1991u+u32(epoch.y*1377.)*2171u;
  let count=u32(clamp((work*139.+carry*293.)*dt+hash(seed).z,0.,24.));
  if(count==0u){return;}
  let index=atomicAdd(&offset[0],count);
  let sweep=vec4f(1.,0.,0.,0.)*m.now;
  for(var j=0u;j<count;j++){
    let a=hash(seed+17u*j+97u);
    let b=hash(seed+71u*j+13993u);
    let s=(a.x+f32(j))/f32(count);
    let across=a.y*2.-1.;
    let origin=mix(was.xyz,hit.xyz,s)+sweep*(.105*across);
    let side=sweep*across*(.39+1.28*b.z);
    let jet=relative*mix(.266,.813,carry)+side;
    let rise=.591+1.153*b.y*b.y+.634*min(1.6,emerged);
    let v=vec3f(jet.x,jet.y*.48+rise,jet.z);
    let r=.00141+.00451*b.x*b.x;
    let slot=u32(epoch.w)+(index+j)%BLADE_SLOTS;
    spray[slot]=Droplet(vec4f(origin,epoch.y-dt*(1.-s)),vec4f(v,.55),vec4f(r,.36+.452*a.z,b.x,0.));
  }
}
