
// The front rolls up the side of a crushed craft. A different delay on
// each column sends a travelling edge along the hull. All time and source
// coordinates are in the local liquid, independent of camera motion.
fn impactStream(index:u32)->Particle{
  return particles[arrayLength(&particles)-CRUSH_OFFSETu+index];
}
fn waterFlight(source:Particle,age:f32,v:f32)->vec3f{
  let phase=source.style.z;
  let fold=sin(v*PI);
  let curl=sin(1.51*PI*v+.214*phase);
  let horiz=.087+.823*v+.36*fold+.081*phase*curl;
  let lift=.099+.944*v+.125*fold+.058*phase*curl;
  let drag=1.117+v*(.574+.311*phase);
  let t=(1.-exp(-age*drag))/drag;
  let gravity=9.81*(age-t)/drag;
  let roll=vec2f(source.v.z,-source.v.x)*(.087*fold+.079*phase*curl);
  let planar=(horiz*source.v.xz+roll)*t;
  let rise=lift*source.v.y*t-gravity-.111*(1.-v);
  return source.p.xyz+vec3f(planar.x,rise,planar.y);
}
struct WakeFan {
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) prior:vec4f,
  @location(2) parcel:vec4f,
  @location(3) scale:vec4f
}
@vertex fn impactFan(@builtin(instance_index) row:u32,@builtin(vertex_index) id:u32)->WakeFan{
  let col=id/CRUSH_DEPTHu;
  let s=impactStream(row*CRUSH_SIZEu+col);
  let age=f.eye.w-s.p.w;
  let v=f32(id%CRUSH_DEPTHu)/f32(CRUSH_DEPTHu-1u);
  let point=waterFlight(s,max(.0,age),v);
  let prior=waterFlight(s,max(.0,age-f.screen.w),v);
  return WakeFan(f.clip*vec4f(point,1.),point,f.previous*vec4f(prior,1.),
    vec4f(s.style.x,v,s.style.y,s.style.z),vec4f(age,s.v.w,s.style.w,length(s.v.xyz)));
}
@fragment fn impactFilm(v:WakeFan)->Mist{
  shadowPixel=v.h.xy;
  let view=unit(f.eye.xyz-v.p);
  let age=v.scale.x;
  let pulse=v.scale.y;
  let flight=v.parcel.y;
  let finger=v.parcel.w;
  let seed=v.parcel.z;
  let fast=v.scale.z;
  let stage=saturate(age*(1.91+1.78*fast));
  let normal=unit(cross(dpdx(v.p),dpdy(v.p)));
  let n=select(-normal,normal,dot(normal,view)>.0);
  let range=1./v.h.w;
  let uv=v.h.xy/f.screen.xy;
  let gap=viewDepth(textureLoad(front,vec2i(v.h.xy),0))-range;
  let alive=smoothstep(.001,.026,age)*(1.-smoothstep(.136,.458,age))*
    smoothstep(-.047,.071,v.p.y)*smoothstep(.064,.439,range)*smoothstep(.0,.143,pulse);
  // Area increases as a parcel stretches. Entrained air gathers at the
  // rims of holes and opaque ridges. Interior folds remain transparent.
  // Anchor the coarse torn structure to a parcel, then combine with
  // two finer scales in metres. The latter keep a folded web from
  // turning into a long straight transparent polygon at grazing angles.
  let q=v.parcel.xy*vec2f(mix(2.37,1.46,fast),1.23);
  let coarse=vortex(vec3f(q*vec2f(8.08,4.21),seed+age*.97));
  let stream=vec3f(q*vec2f(15.82,5.61),seed+.4*finger)+coarse.xyz*.85;
  let ridge=vortex(stream);
  let wave=vec3f(v.p.xz*.39,v.p.y*.81)+vec3f(q,seed)*.37-vec3f(1.41,.286,3.7)*age;
  let lace3=vortex(wave*32.48+1.68*ridge.xyz);
  let small=vortex(wave*115.7+lace3.wxy+ridge.zxy);
  let speck=vortex(wave*289.4+small.yzw*.461);
  let print=max(length(dpdx(wave)),length(dpdy(wave)));
  let fine=(1.-smoothstep(.0016,.0053,print))*speck.x;
  let lace=.5+lace3.y;
  let mist=.5+small.z;
  let specks=.5+fine;
  let bend=.5+ridge.z;
  let material=.51+.19*coarse.z+.31*ridge.x+.375*lace3.x+.403*small.y+.354*fine;
  let edge=.721+.356*coarse.x+.27*ridge.y+.21*finger+.62*lace3.w+.39*small.z;
  let rim=1.-smoothstep(.018,.217,abs(flight-edge));
  let join=saturate(1.-.718*stage);
  let holes=.337+.137*flight+.213*stage-.08*rim-.073*finger;
  let threshold=.036+min(.131,7.*print);
  let foam=smoothstep(holes-threshold,holes+threshold,material);
  let bubble=1.-smoothstep(.013,.109,abs(material-holes));
  let tearing=1.-smoothstep(edge-.131,edge+.094,flight);
  let root=smoothstep(.0,.122,flight)*(1.-smoothstep(.714,.993,flight));
  let fade=smoothstep(.0,.126,min(v.parcel.x,1.-v.parcel.x));
  let mass=alive*tearing*root*fade*(.461+.539*pulse)*smoothstep(-.016,.092,gap);
  let web=mass*(foam*(.491+.341*join)+.167*bubble+.153*rim);
  if(web<.006){discard;}
  let local=unit(n+vec3f(lace-.5,bend-.5,mist-.5)*(.381+.513*stage));
  let grazing=pow5(1.-saturate(dot(view,local)));
  let r=reflect(-view,local);
  let bright=pow(saturate(dot(r,f.sun.xyz)),151.);
  let phase=pow(saturate(-dot(view,f.sun.xyz)),5.);
  let sun=shadow(v.p,vec3f(0.,1.,0.),false)*sunColor();
  let sky=spraySky(r);
  let fog=vec3f(.313,.423,.471)*(.781+.381*mist);
  let diffuse=fog+sun*(.047+.135*phase+.031*bubble+.021*rim);
  // A thin clear membrane follows the weft of the thicker foam. Its
  // refracted sample may only see geometry behind the sheet.
  let right=unit(vec3f(f.clip[0].x,f.clip[1].x,f.clip[2].x));
  let up=unit(vec3f(f.clip[0].y,f.clip[1].y,f.clip[2].y));
  let refraction=vec2f(dot(right,local),-dot(up,local));
  let size=.012*(.427+mist)*f.optic.x/max(.47,range);
  let bendUV=clamp(uv+refraction*size/f.screen.xy,vec2f(.0),vec2f(.9999));
  let back=viewDepth(textureLoad(front,vec2i(bendUV*f.screen.xy),0))-range;
  let lookup=mix(uv,bendUV,smoothstep(-.011,.061,back));
  let see=1.-smoothstep(1.58,2.,f.eagle.y);
  var scene=vec3f(.094,.173,.168);
  if(see>.0){
    scene=mix(scene,textureSampleLevel(behindSpray,bilinear,lookup,0.).rgb,see);
  }
  let reflection=mix(min(vec3f(5.1),scene),min(vec3f(6.),sky),.066+.846*grazing);
  let air=saturate(.161+.324*lace+.439*bubble+.133*rim+.298*stage+.118*mist);
  let flux=mix(reflection,diffuse,air)+sun*(bright*1.47+.027*rim+.011*specks);
  let density=web*(.424+.201*grazing+.386*bubble+.169*rim+.339*specks+1.187*bright);
  let coverage=min(.976,1.-exp(-1.18*density));
  let flow=ndcToUv(v.prior.xy/max(.004,v.prior.w))-uv;
  return Mist(vec4f(flux,coverage),vec4f(flow,v.prior.w,coverage));
}

// Each ejected bead begins on a parcel of the torn sheet. Fine mist
// stops earlier than drops of the same age. The larger ones retain a
// refracted image of the scene through both water/air interfaces.
fn followDrop(origin:vec3f,launch:vec3f,drag:f32,age:f32)->vec3f{
  let elapsed=(1.-exp(-age*drag))/drag;
  return origin+launch*elapsed-vec3f(.0,9.81*(age-elapsed)/drag,.0);
}
@vertex fn impactDrops(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->Air{
  var out:Air;
  out.h=vec4f(-2.,-2.,0.,1.);
  let column=i/CRUSH_DROPSu;
  let s=impactStream(column);
  let key=vec2f(f32(i)*.339,s.style.y);
  let seed=hash(key);
  let mist=(i%CRUSH_DROPSu)==0u;
  let start=s.p.w+seed*.028;
  let age=f.eye.w-start;
  if(age<=.0||age>1.173||s.v.w<.071){return out;}
  let size=hash(key.yx+1.21);
  let liquid=hash(key-15.7);
  let frame=vec3f(hash(key+37.3),hash(key.yx-7.8),hash(key+91.1))-.5;
  let thrown=s.v.xyz*(.314+1.097*liquid)+frame*(3.321+3.28*seed);
  let drag=select(3.153-2.117*size,4.91+3.37*seed,mist);
  let origin=s.p.xyz+frame*.067;
  let centre=followDrop(origin,thrown,drag,age);
  let prior=followDrop(origin,thrown,drag,max(.0,age-f.screen.w));
  let h=f.clip*vec4f(centre,1.);
  if(centre.y<.006||h.w<.069||any(abs(h.xy)>h.ww+.417)){return out;}
  let visible=smoothstep(.0,.022,age)*smoothstep(.082,.514,h.w)*smoothstep(.006,.089,centre.y);
  let lifetime=select(1.-smoothstep(.713,1.18,age),1.-smoothstep(.081,.461,age),mist);
  let density=visible*lifetime*s.v.w;
  if(density<.002){return out;}
  let radius=select(.00073+.00514*size*size,(.101+.273*size)*smoothstep(.0,.141,age),mist);
  let back=f.previous*vec4f(prior,1.);
  let corner=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[j];
  let track=.5*(h.xy/h.w-back.xy/max(.031,back.w))-vec2f(1.,-1.)*f.jitter.xy;
  let exposure=select(.0,min(.192,f.post.z/max(.392,60.*f.screen.w)),f.optic.w>.0&&f.screen.w>.0);
  let delta=track*f.screen.xy*exposure;
  let span=length(delta);
  let dir=select(vec2f(.0,1.),delta/max(.001,span),span>.01);
  let pixels=radius*f.optic.x/h.w;
  let across=max(.661,pixels);
  let reach=across+min(6.17*across,.391*span);
  let blur=pow(across/reach,.681);
  let shift=(dir*corner.y*reach+vec2f(-dir.y,dir.x)*corner.x*across)*2./f.screen.xy;
  out.h=vec4f(h.xy+shift*h.w,h.zw);
  out.uv=corner;
  out.p=centre;
  out.prior=vec4f(back.xy+shift*back.w,back.zw);
  let alpha=density*blur*min(1.,pixels/across)*select(1.369,.611,mist);
  out.style=vec4f(alpha,seed,start,select(.0,-2.,mist));
  out.footprint=pixels;
  return out;
}

// The solar penumbra of a solid object changes over a distance much
// larger than a droplet. Use the close and middle shadow cascades
// directly. Extra blocker searches on each sample would resolve the
// same shadow thousands of times through one translucent mist plume.
fn sprayShadow(p:vec3f)->f32{
  let q=shadowCoord(2u,p,vec3f(.0,1.,.0),.014);
  let near=coverageWeight(q);
  var light=.0;
  if(near>.0){
    light=textureSampleCompareLevel(closeSun,lightFilter,ndcToUv(q.xy),q.z)*near;
  }
  if(near<1.){
    let m=shadowCoord(1u,p,vec3f(.0,1.,.0),.051);
    light+=(1.-near)*textureSampleCompareLevel(midSun,lightFilter,ndcToUv(m.xy),m.z);
  }
  return sunThroughCloud(p)*light;
}

@fragment fn impactScatter(v:Air)->Mist{
  let r2=dot(v.uv,v.uv);
  if(r2>1.){discard;}
  let dir=unit(v.p-f.eye.xyz);
  let phase=saturate(dot(dir,f.sun.xyz));
  let seed=v.style.y;
  let mist=v.style.w< -1.;
  var flux=vec3f(0.);
  var alpha=v.style.x;
  if(mist){
    let rim=1.-r2;
    let distanceZ=1./max(1.e-5,v.h.w);
    let span=v.footprint*distanceZ/f.optic.x;
    let gap=viewDepth(textureLoad(front,vec2i(v.h.xy),0))-distanceZ;
    let soft=smoothstep(.0,.841*span+.001,gap);
    let tau=alpha*rim*rim*soft;
    if(tau<.0015){discard;}
    let age=f.eye.w-v.style.z;
    let point=vec3f(v.uv,seed*16.47+age*1.36);
    let cloud=vortex(point*7.81);
    let grit=vortex(point*32.16+.82*cloud.xyz);
    let field=.446+.681*cloud.x+.323*grit.z+.317*cloud.w;
    alpha=1.-exp(-1.19*tau*smoothstep(.064,.739,field));
    if(alpha<.001){discard;}
    let scatter=.016+.061*phase*phase+.383*pow(phase,22.);
    flux=vec3f(.224,.283,.319)+sunColor()*sprayShadow(v.p)*scatter;
  }else{
    let solar=sunColor()*sprayShadow(v.p);
    let bead=freeDrop(v,dir,solar,phase,0.);
    flux=bead.rgb;
    alpha*=bead.a;
  }
  if(alpha<.001){discard;}
  let delta=ndcToUv(v.prior.xy/max(.0001,v.prior.w))-v.h.xy/f.screen.xy;
  return Mist(vec4f(flux,alpha),vec4f(delta,v.prior.w,alpha));
}
