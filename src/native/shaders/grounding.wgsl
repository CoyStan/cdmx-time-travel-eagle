// Analytical near-field sky occlusion by the two feet, calves and torso.
// Placed from the current compute pose. Reconstruct the receiver so these
// lobes do not darken passers-by, the underside of a bridge, or the air.
struct O { x:vec4f,y:vec4f,z:vec4f,tint:vec4f,motion:vec4f }
struct J { now:mat3x4f,previous:mat3x4f }
@group(1) @binding(0) var<storage,read> shape:array<O>;
@group(1) @binding(1) var<storage,read> action:array<Cue>;
@group(1) @binding(2) var<storage,read> pins:array<vec4f>;
@group(1) @binding(3) var<storage,read> rig:array<J>;
@group(1) @binding(4) var sceneDepth:texture_depth_2d;
struct Ground {
  @builtin(position) h:vec4f,
  @location(0) @interpolate(flat) base:vec4f,
  @location(1) @interpolate(flat) heelL:vec3f,
  @location(2) @interpolate(flat) toeL:vec3f,
  @location(3) @interpolate(flat) heelR:vec3f,
  @location(4) @interpolate(flat) toeR:vec3f,
  @location(5) @interpolate(flat) shinL:vec3f,
  @location(6) @interpolate(flat) shinR:vec3f,
  @location(7) @interpolate(flat) climbing:f32,
  @location(8) @interpolate(flat) normal:vec3f
}
fn point(j:u32,p:vec3f)->vec3f{return vec4f(p,1.)*rig[j].now;}
@vertex fn cover(@builtin(instance_index) i:u32,@builtin(vertex_index) k:u32)->Ground{
  let pose=action[i].actor;
  let o=shape[u32(pose.x)];
  var place=vec3f(o.x.w,o.y.w,o.z.w);
  var v:Ground;
  if(distance(place,f.eye.xyz)>69.){
    v.h=vec4f(0.,0.,-1.,1.);
    return v;
  }
  let root=32u*u32(o.motion.x);
  let model=17u*u32(o.motion.y);
  let a=pins[model+7u].xyz;let b=pins[model+13u].xyz;
  v.heelL=point(root+7u,vec3f(a.x,.034,a.z-.021));
  v.toeL=point(root+7u,vec3f(a.x,.026,a.z+.114));
  v.heelR=point(root+13u,vec3f(b.x,.034,b.z-.021));
  v.toeR=point(root+13u,vec3f(b.x,.026,b.z+.114));
  v.shinL=point(root+6u,pins[model+6u].xyz);
  v.shinR=point(root+12u,pins[model+12u].xyz);
  let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(1.,1.));
  var span=o.y.y;
  var area=vec3f(corners[k].x,0.,corners[k].y)*span*1.453;
  v.normal=vec3f(0.,1.,0.);
  if(pose.w==4.||pose.w==8.){
    // Project the occlusion onto the pitching deck. The seated frame
    // follows the individual scale and direction of its passenger.
    let row=pose.w==4.;
    let mount=rig[root+select(19u,20u,row)].now;
    place=vec4f(select(vec3f(0.),vec3f(0.,.197,-1.611),row),1.)*mount;
    let axis=vec4f(0.,1.,0.,0.)*mount;
    span=length(axis);
    v.normal=normalize(axis);
    area=vec4f(corners[k].x*.676,0.,corners[k].y*.921,0.)*mount;
  }
  let p=place+area;
  v.h=f.clip*vec4f(p,1.);
  v.climbing=select(0.,1.,pose.w==7.);
  if(pose.w==7.){
    let center=f.clip*vec4f(place,1.);
    let extent=corners[k]*o.y.y*3.91*f.optic.x/f.screen.xy;
    v.h=center+vec4f(extent,0.,0.);
  }
  v.base=vec4f(place,span);
  return v;
}
fn block(p:vec3f,a:vec3f,b:vec3f,s:f32,r:f32)->f32{
  let axis=b-a;let u=saturate(dot(p-a,axis)/max(dot(axis,axis),.00001));
  let delta=(a+u*axis-p)/s;
  let d2=max(.00001,dot(delta,delta));
  let overlap=saturate((delta.y+.36*r)*inverseSqrt(d2));
  return overlap*min(1.,r*r/d2);
}
@fragment fn obscurance(v:Ground)->@location(0) vec4f{
  let d=textureLoad(sceneDepth,vec2i(v.h.xy),0);
  let p=projectBack(v.h.xy/f.screen.xy,d);
  let local=(p-v.base.xyz)/v.base.w;
  let step=clamp(ceil((-p.z-9.82)*132./36.85),0.,132.);
  let line=4.+step*(40./132.)-.011;
  let slope=dot(p.xz-v.base.xz,v.normal.xz)/max(v.normal.y,.901);
  let floorY=select(v.base.y-slope,line,v.climbing>.5);
  let w=1.-smoothstep(.022,.073,abs(p.y-floorY+.004));
  let weight=w*(1.-smoothstep(37.,68.,distance(p,f.eye.xyz)));
  if(weight<=0.){discard;}
  let s=v.base.w;
  let ground=vec3f(p.x,min(p.y,floorY),p.z);
  let left=block(ground,v.heelL,v.toeL,s,.057);
  let right=block(ground,v.heelR,v.toeR,s,.057);
  let shinL=block(ground,v.heelL,v.shinL,s,.072);
  let shinR=block(ground,v.heelR,v.shinR,s,.072);
  let feet=.859*(left+right)+.366*(shinL+shinR);
  let legs=block(ground,v.shinL,v.shinR,s,.157);
  let body=.163*square(saturate(1.-.784*length(local.xz)))*(1.-smoothstep(.31,.837,local.y));
  let light=exp(-weight*(1.21*feet+1.22*legs+body));
  return vec4f(0.,0.,0.,1.-light);
}

// Ground-facing occlusion from the foot ring and the wider upper mass of
// each vessel, planter, bundle and trunk. A pencil line of dirt follows the
// contact area where the camera cannot see below a base.
struct Area {center:vec4f, sizes:vec4f}
@group(1) @binding(5) var<storage,read> bases:array<Area>;
@group(1) @binding(8) var groundReturn:texture_2d_array<f32>;
struct Patch {
  @builtin(position) h:vec4f,
  @location(0) @interpolate(flat) center:vec4f,
  @location(1) @interpolate(flat) sizes:vec4f,
}
@vertex fn footprint(@builtin(instance_index) i:u32,@builtin(vertex_index) k:u32)->Patch{
  let area=bases[i];
  let c=area.center;
  let p=c.xyz;
  var v:Patch;
  v.center=c;v.sizes=area.sizes;
  let range=distance(p,f.eye.xyz);
  if(range>min(53.,19.+c.w*95.)||f.eye.y<p.y-.06){
    v.h=vec4f(0.,0.,-1.,1.);return v;
  }
  let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(1.,1.));
  if(area.sizes.w>.5){
    let h=area.sizes;
    let l=corners[k]*vec2f(c.w,h.x);
    let delta=vec2f(h.y*l.x+h.z*l.y,h.y*l.y-h.z*l.x);
    v.h=f.clip*vec4f(p+vec3f(delta.x,0.,delta.y),1.);
    return v;
  }
  let point=p+vec3f(corners[k].x,0.,corners[k].y)*c.w*3.63;
  v.h=f.clip*vec4f(point,1.);
  return v;
}
@fragment fn settling(q:Patch)->@location(0) vec4f{
  let depth=textureLoad(sceneDepth,vec2i(q.h.xy),0);
  let p=projectBack(q.h.xy/f.screen.xy,depth);
  let c=q.center;
  let r=c.w;let y=p.y-c.y;
  let diff=p.xz-c.xz;
  if(q.sizes.w>.5){
    // Contributions are integrated around two radii. Rotate the first
    // moment into the current daylight, so open sky fills the lit lip.
    let s=q.sizes;
    let t=vec2f(s.y,-s.z); let axis=s.zy;
    let loc=vec2f(dot(diff,t),dot(diff,axis));
    let coord=loc/(2.*vec2f(c.w,s.x))+.5;
    let shoulder=select(.052,.018,y>0.);
    if(abs(y)>=shoulder||any(abs(coord-.5)>vec2f(.5))){discard;}
    let range=distance(f.eye.xyz,p);
    let mip=log2(max(1.,64.*range/(f.optic.x*max(.04,min(c.w,s.x)))));
    let w=textureSampleLevel(groundReturn,envFilter,clamp(coord,vec2f(.002),vec2f(.998)),i32(s.w)-1,mip);
    let openSky=(w.ba-128./255.)/1.75;
    let sky=dot(openSky,vec2f(dot(f.sun.xz,t),dot(f.sun.xz,axis)));
    let horizon=min(53.,19.+r*95.);
    let weight=(1.-smoothstep(.71*horizon,horizon,range))*(1.-smoothstep(.006,shoulder,abs(y)));
    let density=max(.0,.947*w.r+.557*w.g-.51*sky);
    return vec4f(0.,0.,0.,1.-exp(-weight*density));
  }
  let d=dot(diff,diff)/max(.00003,r*r);
  let fall=1.-smoothstep(.018,.067,abs(y));
  if(d>12.9||fall<.001){discard;}
  let range=distance(f.eye.xyz,p);
  let horizon=min(53.,19.+r*95.);
  let weight=fall*(1.-smoothstep(.71*horizon,horizon,range));
  let h=q.sizes.x/r;
  let contact=1.67*exp(-1.43*d);
  let bowl=saturate(h*.74)*.54*exp(-.37*d);
  let base=1.-smoothstep(.12,.982,d);
  let density=q.sizes.y*(contact+bowl+.81*base)*weight;
  return vec4f(0.,0.,0.,1.-exp(-density));
}

// The tail of the gait history retains the planted point for each
// recent dust puff. The stamp has a world-space heading, separate heel
// and pad and an unloaded inside arch. It cannot follow a departing leg.
@group(1) @binding(6) var<storage,read> footfalls:array<vec4f>;
@group(1) @binding(7) var streetUse:texture_2d<f32>;
@vertex fn markSole(@builtin(instance_index) i:u32,@builtin(vertex_index) k:u32)->Patch{
  let a=footfalls[i*2u];
  let b=footfalls[i*2u+1u];
  let age=f.eye.w-a.w;
  let range=distance(a.xyz,f.eye.xyz);
  var v:Patch;
  v.center=a;
  v.sizes=b;
  if(abs(b.w)<.001||age<.0||age>5.38||range>15.||f.eye.y<a.y-.032){
    v.h=vec4f(.0,.0,-1.,1.);return v;
  }
  let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(1.,1.));
  let side=vec2f(b.y,-b.x);
  let ground=a.xz+b.z*(side*corners[k].x*.132+b.xy*(.072+.217*corners[k].y));
  v.h=f.clip*vec4f(ground.x,a.y,ground.y,1.);
  return v;
}
fn pressurePad(p:vec2f,s:vec2f,width:vec2f,blur:f32)->f32{
  let a=(p-s)/width;
  let extent=dot(a,a);
  return 1.-smoothstep(.11,1.173+blur,extent);
}
@fragment fn wornSole(v:Patch)->@location(0) vec4f{
  let d=textureLoad(sceneDepth,vec2i(v.h.xy),0);
  let p=projectBack(v.h.xy/f.screen.xy,d);
  let record=v.sizes;
  let age=f.eye.w-v.center.w;
  let delta=p-v.center.xyz;
  let dy=1.-smoothstep(.008,.039,abs(delta.y));
  if(dy<=.0||dot(delta,delta)>.114){discard;}
  let range=distance(f.eye.xyz,p);
  let street=textureLoad(streetUse,vec2i((p.xz/1408.+.5)*vec2f(textureDimensions(streetUse))),0);
  let bearing=record.xy;
  let lateral=vec2f(bearing.y,-bearing.x)*sign(record.w);
  let q=vec2f(dot(delta.xz,lateral),dot(delta.xz,bearing))/record.z;
  let clarity=1.-smoothstep(4.61,12.37,range);
  let k=p.xz*89.;
  let dust=(noise(k)-.5)*clarity;
  let chip=noise(.371*k)-.5;
  let mark=q+vec2f(dust,chip)*.009;
  let blur=1.62*(1.-clarity);
  let heel=pressurePad(mark,vec2f(.002,-.014),vec2f(.038,.057),blur);
  let toe=pressurePad(mark,vec2f(.0,.104),vec2f(.056,.044),blur);
  let blade=pressurePad(mark,vec2f(.026,.054),vec2f(.02,.078),blur);
  let thumb=pressurePad(mark,vec2f(-.033,.16),vec2f(.016,.026),blur);
  let pad=pressurePad(mark,vec2f(.009,.15),vec2f(.038,.021),blur);
  let scuff=pressurePad(mark,vec2f(.001,.142),vec2f(.064,.089),blur);
  let load=.87*heel+.591*blade+.91*toe+.723*thumb+.68*pad+.17*scuff;
  // Dry stone retains only a faint broken edge. Damp grit beside the
  // stalls holds pressure longer. The atmosphere's existing puff rises
  // from the same heel strike as this darkening of compacted grains.
  let grit=saturate(.491*street.x+.543*street.w+.267*street.y-.147*street.z+.17*chip);
  let time=smoothstep(.0,.064,age)*(1.-smoothstep(.37+grit,.941+4.39*grit,age));
  let fade=time*(1.-smoothstep(7.83,14.467,range))*dy;
  let imprint=(.077+.307*grit)*abs(record.w);
  let broken=clamp(.87+.71*dust+.52*chip,.17,1.29);
  return vec4f(0.,0.,0.,min(.42,load*broken*fade*imprint));
}
