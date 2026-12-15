// Inhabited shallows. Root and grain positions come from integer cells
// in the canal, so a camera move never drags a bed of grass after it.
struct Rush {
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) old:vec4f,
  @location(2) tone:vec4f,
  @location(3) uv:vec2f,
}
fn outsideWet(h:vec4f,r:f32)->bool{
  return h.w< -r||any(abs(h.xy)>h.ww+vec2f(2.57*r));
}
fn bendRush(q:vec2f,root:f32,head:vec2f,stem:f32,stretch:f32,height:f32,
            salt:f32,t:f32,bird:vec3f)->vec3f{
  let phase=q.x*2.36-q.y*1.31+salt*.71;
  let lateral=vec2f(-head.y,head.x);
  let k=sin(t*1.513+phase-stem*1.283);
  let flutter=sin(t*2.4+phase*2.5-5.53*stem)*.051;
  let current=vec2f(.43,.237)+vec2f(.172*k,.107*flutter);
  let tip=stem*stem;
  let direction=head*stretch*(.33+.731*stem);
  let water=tip*current+lateral*(k*.093+flutter);
  // The passing breast pushes aside the upper blades. Apply the same
  // function at the previous bird position when computing velocity.
  let delta=vec3f(q.x,root+height,q.y)-bird;
  let influence=1.-smoothstep(.19,1.54,length(delta));
  let surge=tip*influence*delta.xz/(.28+length(delta.xz));
  let v=stem*height*(1.-tip*(.313*stretch+.103*k+.284*influence));
  let xz=q+height*(direction*stem+water*stem+surge*.627);
  return vec3f(xz.x,root+v,xz.y);
}
@vertex fn macrophyte(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->Rush{
  var out:Rush;
  out.h=vec4f(-2.,-2.,0.,1.);
  let cell=floor(f.focus.xz/.771)+vec2f(f32(i%27u),f32(i/27u))-13.;
  let seed=hash(cell+143.17);
  let shift=vec2f(hash(cell.yx+16.),hash(cell-23.89));
  let site=(cell+shift)*.771;
  let distanceXZ=length(site-f.eye.xz);
  if(distanceXZ>9.94||outsideWet(f.clip*vec4f(site.x,-3.89,site.y,1.),1.594)){return out;}
  let margin=bank(site).x;
  let verge=1.-smoothstep(.43,4.39,margin);
  let coverage=noise(site*.637)+verge*.41;
  if(margin<.116||coverage+.51*seed<.948){return out;}
  let id=f32(j/16u);
  let detail=hash(cell+vec2f(id,41.18));
  let local=hash(cell.yx+vec2f(-56.134,id));
  if(id>4.+8.*saturate(.72*coverage+.29*local)){return out;}
  let stem=f32((j%16u)/2u)/7.;
  let across=f32(j%2u)*2.-1.;
  let rotation=id*2.398+14.28*seed+2.101*detail;
  let blade=vec2f(sin(rotation),cos(rotation));
  let dry=smoothstep(.61,.877,hash(cell-4.71)+.264*detail);
  let patchRadius=mix(.064,.39,shift.x)*(.373+.627*local);
  let origin=site+blade*patchRadius;
  let ground=floorLevel(origin)+driftSand(origin)-.043;
  let vigor=hash(cell.yx-461.728);
  let lengthBase=.194+.426*verge+.319*vigor;
  let reach=lengthBase*(.582+.623*detail)*(1.-.376*dry)*(1.-smoothstep(8.3,9.94,distanceXZ));
  let stretch=.238+.53*local+.296*dry;
  let salt=local+.29*id;
  let centre=bendRush(origin,ground,blade,stem,stretch,reach,salt,f.eye.w,f.eagle.xyz);
  let prior=bendRush(origin,ground,blade,stem,stretch,reach,salt,f.eye.w-f.screen.w,f.oldBird.xyz);
  let curl=rotation+.43+stem*(1.46+1.11*sin(salt*3.))+stem*stem*1.17;
  let side=vec3f(cos(curl),-.062+.121*local,-sin(curl));
  let taper=(.713+.389*sin(3.43*stem))*(1.-.98*smoothstep(.64,1.,stem));
  let width=(.0041+.0111*local)*(.68+.89*shift.y)*taper;
  let p=centre+width*across*side;
  out.h=f.clip*vec4f(p,1.);
  out.p=p;
  out.old=f.previous*vec4f(prior+width*across*side,1.);
  let green=mix(vec3f(.036,.057,.009),vec3f(.243,.327,.048),detail*.396+vigor*.604);
  let straw=mix(vec3f(.083,.049,.012),vec3f(.227,.169,.033),local);
  let hue=mix(green,straw,dry)*(.41+.747*sqrt(stem));
  out.tone=vec4f(hue,salt);
  out.uv=vec2f(across,stem);
  return out;
}
struct LakeLife { @location(0) color:vec4f,@location(1) motion:vec4f }
@fragment fn stipule(v:Rush)->LakeLife{
  let view=unit(f.eye.xyz-v.p);
  let axis=unit(cross(dpdx(v.p),dpdy(v.p)));
  let n=select(axis,-axis,dot(axis,view)<0.);
  let s=submergedSun();
  let flux=sampleBeam(solarPatch(v.p,s),-v.p.y,.437).x;
  let lines=.377*noise(v.uv*vec2f(6.7,4.16)+v.tone.w);
  let rib=.183*(1.-smoothstep(.06,.17,abs(v.uv.x)));
  let hue=v.tone.xyz*(.746+lines+rib);
  let facing=dot(s,n);
  let fill=vec3f(.127,.211,.139)*(.759+.237*n.y);
  let light=shaftColour(s)*downwelling(-v.p.y,s.y)*(flux/PI);
  let trans=.184+.721*abs(facing)+.267*pow(saturate(-dot(view,s)),4.);
  let color=throughWater(hue*(fill+light*trans),v.p);
  let drift=ndcToUv(v.old.xy/max(.014,v.old.w))-v.h.xy/f.screen.xy;
  return LakeLife(vec4f(color,.928),vec4f(drift,v.old.w,.178));
}

// Suspended flecks move with slow circulation and catch only the shafts
// they actually cross. Depth test at their centres and soften the closest
// ones as they leave the camera's depth of field.
struct Fleck {
  @builtin(position) h:vec4f,
  @location(0) uv:vec2f,
  @location(1) prior:vec4f,
  @location(2) tone:vec4f,
  @location(3) p:vec3f
}
fn suspended(position:vec3f,t:f32,seed:f32)->vec3f{
  let phase=position.z*.861+position.x+17.371*seed;
  let q=vec3f(.139*sin(.946*t+phase),.071*cos(t*.979+3.14*seed),.174*sin(.527*t-phase));
  return position+q;
}
@vertex fn marineSnow(@builtin(instance_index)i:u32,@builtin(vertex_index)j:u32)->Fleck{
  var out:Fleck;
  out.h=vec4f(-2.,-2.,0.,1.);
  let step=.303;
  let cell=floor(f.eye.xz/step)+vec2f(f32(i%35u),f32((i/35u)%35u))-17.;
  let level=f32(i/1225u);
  let salt=cell+vec2f(-57.671,18.63)*level;
  let seed=hash(salt+431.276);
  let xz=(cell+vec2f(hash(salt+.86),hash(salt+202.81)))*step;
  let origin=vec3f(xz.x,-step*(level+seed),xz.y);
  let p=suspended(origin,f.eye.w,seed);
  let h=f.clip*vec4f(p,1.);
  if(h.w<.116||h.w>5.47||p.y>-.047||outsideWet(h,.04)){return out;}
  let grain=hash(salt-36.12);
  let dust=pow(grain,4.);
  let radius=.000419+.00279*dust;
  let prior=suspended(origin,f.eye.w-f.screen.w,seed);
  let old=f.previous*vec4f(prior,1.);
  let uv=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[j];
  let speed=.089*f.screen.xy*(h.xy/h.w-old.xy/max(.032,old.w));
  let heading=unit(vec3f(speed,.001)).xy;
  let defocus=1.+2.43*(1.-smoothstep(.18,1.07,h.w));
  let pixel=radius*f.optic.x/h.w;
  let size=max(.786,pixel*defocus);
  let spread=uv*size+heading*dot(uv,heading)*min(size*1.71,length(speed)*.548);
  let offset=2.*spread/f.screen.xy;
  out.h=vec4f(h.xy+offset*h.w,h.zw);
  out.prior=vec4f(old.xy+offset*old.w,old.zw);
  out.uv=uv;
  let dist=length(p-f.eye.xyz);
  let visibility=smoothstep(.117,.356,dist)*(1.-smoothstep(2.65,5.18,dist));
  let opacity=visibility*min(1.,pixel/size)*(.46+.393*dust)/defocus;
  let reflectance=mix(vec3f(.041,.038,.023),vec3f(.638,.596,.386),smoothstep(.12,.73,seed));
  out.p=p;
  out.tone=vec4f(reflectance,opacity);
  return out;
}
@fragment fn fleck(v:Fleck)->LakeLife{
  let r2=dot(v.uv,v.uv);
  let alpha=(1.-smoothstep(.014,1.,r2))*v.tone.w;
  let s=submergedSun();
  let beam=sampleBeam(solarPatch(v.p,s),-v.p.y,.29).y;
  let color=v.tone.xyz*(vec3f(.153,.194,.171)+.344*beam*shaftColour(s)*downwelling(-v.p.y,s.y));
  let shift=ndcToUv(v.prior.xy/max(.014,v.prior.w))-v.h.xy/f.screen.xy;
  return LakeLife(vec4f(color,alpha),vec4f(shift,v.prior.w,alpha));
}
