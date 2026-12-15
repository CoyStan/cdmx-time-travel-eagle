// Lime, clay and sawdust follow the tangential velocity of the release.
// The same depth test clips a rolling pocket against the wall, its
// fractured slats, a wing and the people beyond the opening.
struct Grist{
  @builtin(position) h:vec4f,
  @location(0) @interpolate(flat) origin:vec4f,
  @location(1) @interpolate(flat) axis:vec4f,
  @location(2) @interpolate(flat) face:vec4f,
  @location(3) @interpolate(flat) plume:vec4f,
  @location(4) @interpolate(flat) dust:vec4f,
  @location(5) @interpolate(flat) travelled:vec4f
}
@vertex fn releaseDust(@builtin(instance_index) start:u32,@builtin(vertex_index) index:u32)->Grist{
  let record=start+2u*(index/6u);
  let shape=particles[record];
  let center=shape.p.xyz;
  let major=shape.v.w;
  var out:Grist;
  out.h=vec4f(-2.,-2.,0.,1.);
  let h=f.clip*vec4f(center,1.);
  if(h.w+major<=f.optic.y||h.w-major>=38.){return out;}
  let near=max(f.optic.y,h.w-major);
  let far=max(near,h.w+major);
  let radius=major*2.*f.optic.x/f.screen.xy;
  let p=h.xy-radius;
  let q=h.xy+radius;
  let low=max(vec2f(-1.),min(p/near,p/far));
  let high=min(vec2f(1.),max(q/near,q/far));
  if(any(low>=high)){return out;}
  let corner=array<vec2f,6>(vec2f(0.),vec2f(1.,0.),vec2f(1.),vec2f(0.),vec2f(1.),vec2f(0.,1.))[index%6u];
  let depth=f.optic.y*(f.optic.z-near)/(near*(f.optic.z-f.optic.y));
  out.h=vec4f(mix(low,high,corner),saturate(depth),1.);
  out.origin=shape.p;
  out.axis=vec4f(shape.v.xyz,shape.p.w/major-1.);
  out.face=shape.style;
  let ash=particles[record+1u];
  out.plume=ash.p;
  out.dust=ash.v;
  out.travelled=ash.style;
  return out;
}
@fragment fn chalkLight(v:Grist)->@location(0) vec4f{
  let uv=v.h.xy/f.screen.xy;
  shadowPixel=v.h.xy;
  let d=textureLoad(front,vec2i(v.h.xy),0);
  let path=projectBack(uv,d)-f.eye.xyz;
  let scene=length(path);
  let dir=path/max(.00001,scene);
  let a=compressTail(f.eye.xyz-v.origin.xyz,v.axis);
  let b=compressTail(dir,v.axis);
  let inv=1./dot(b,b);
  let center=-dot(a,b)*inv;
  let radius=v.origin.w;
  let edge=(a+center*b)/radius;
  let cut=1.-dot(edge,edge);
  if(cut<=0.){discard;}
  let span=radius*sqrt(cut*inv);
  var first=max(.0,center-span);
  var last=min(scene,center+span);
  // A scored vertical face stops the trail. On a broken screen there
  // is no solid plane, and material can pass through the aperture.
  let eyeGap=dot(f.eye.xyz,v.face.xyz)+v.face.w;
  let slope=dot(dir,v.face.xyz);
  if(abs(slope)>.00001){
    let at=-eyeGap/slope;
    if(slope<0.){last=min(last,at);}
    else{first=max(first,at);}
  }else if(eyeGap<0.){discard;}
  if(first>=last){discard;}
  let integral=massTo((last-center)/span)-massTo((first-center)/span);
  // When the eye crosses the torn screen, one close pocket can cover
  // the whole field of view. Soften only the broad, near portion of
  // that column. Preserve the rim, distant spray and stone impacts.
  let depth=.5*(first+last);
  let opening=select(1.,.082+.918*smoothstep(1.65,11.91,depth/max(radius,.238)),v.dust.w==6.);
  let weight=cut*cut*span/radius*integral*opening;
  if(weight*v.plume.x<.00092){discard;}
  let point=f.eye.xyz+depth*dir;
  let rest=edge+b*((depth-center)/radius);
  let phase=v.plume.y;
  let seed=v.plume.z;
  let age=v.plume.w;
  // A longer trail unwinds more than a recently airborne chip.
  let turn=.541*phase-.417*rest.y+.535*v.travelled.w+.294*v.travelled.y;
  let orbit=vec3f(spin(rest.xz,turn),rest.y);
  let cell=orbit*vec3f(3.9,3.9,3.46)+seed;
  let roll=vortex(cell+vec3f(.37*phase,age*.76,-age*1.29));
  let tongue=vortex(cell.zxy*2.713+roll.zwx*3.214+age);
  let veil=vortex(cell.yzx*6.31+tongue.xyz*2.806+roll.ywx*1.361);
  let clear=.466+roll.z+.724*tongue.w+.375*veil.y;
  let column=weight*v.plume.x*(.21+.763*smoothstep(.036,.51,clear)+1.396*smoothstep(.414,.83,clear));
  let opacity=1.-exp(-column);
  let mu=dot(f.sun.xyz,dir);
  let beam=smokeLight(point);
  let rim=pow(saturate(mu),8.);
  let scatter=.056+.021*mu*mu+.092*rim+.214*rim*rim*rim;
  let keys=sunSpectrum()*f.params.y*beam*scatter;
  // The facing material supplies the dim side. Include the measured
  // angular return where a court hides the disc from the impact point.
  let sky=skyAccess(point,v.face.xyz);
  let escape=.23+.77*sky.x;
  let occlusion=column*(.59+1.53*roll.z+.72*tongue.w);
  let sunlit=keys*(.413+.587*exp(-occlusion));
  let diffuse=mix(vec3f(.088,.107,.156),vec3f(.341,.398,.515),escape);
  let reflection=vec3f(.298,.194,.113)*(.21+sky.y+.25*sky.z);
  let pigment=mix(v.dust.rgb,vec3f(.946,.891,.817),.39*rim);
  let ambient=(diffuse+reflection)*(.796+.204*exp(-column));
  let light=pigment*(sunlit+ambient);
  var energy=throughAir(light,uv,depth);
  if(v.dust.w<=2.) {
    // Recover the plaster or timber under this pocket. Use the
    // original plane, never a nearer bird, window or passing actor.
    let normal=v.face.xyz;
    let foot=v.origin.xyz-normal*(dot(v.origin.xyz,normal)+v.face.w);
    let projected=f.clip*vec4f(foot,1.);
    let st=projected.xy*vec2f(.5,-.5)/max(.001,projected.w)+.5;
    let pix=vec2i(st*f.screen.xy);
    var faceColour=energy*.432;
    if(all(st>vec2f(0.))&&all(st<vec2f(1.))&&projected.w>.04){
      let pos=projectBack(st,textureLoad(front,pix,0));
      let miss=length(pos-foot);
      let seen=1.-smoothstep(.048,.184,miss);
      let chip=textureLoad(behindSpray,pix,0).rgb;
      let grey=dot(chip,vec3f(.23,.701,.069));
      faceColour=mix(faceColour,chip*1.161+grey*vec3f(.633,.531,.459),seen);
    }
    let airborne=smoothstep(.042,.67,v.travelled.w);
    energy=mix(faceColour,energy,.158+.267*airborne+.126*rim);
  }
  return vec4f(energy,opacity*(1.-smoothstep(22.,38.,depth)));
}
