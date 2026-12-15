
// A few centimetres of the water first leave a claw in a coherent
// sheet. The pool holds an irregular sequence of wet edges in space and
// time. Each edge has its own fluid velocity, immersion and lifetime.
struct SprayEdge {
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) prior:vec4f,
  @location(2) source:vec2f,
  @location(3) profile:vec4f,
  @location(4) launch:vec2f
}
fn thrownWater(origin:vec3f,along:vec2f,side:vec2f,speed:f32,crossing:f32,jet:f32,age:f32,arc:f32)->vec3f{
  // The rim of the sheet is fastest, with a shallow sliding film at
  // its foot. Aerodynamic retardation grows as the lip breaks up.
  let base=noise(origin.xz*2.26+.13);
  let flute=noise(origin.zx*5.28+5.9);
  // Momentum along the contact line varies slowly. Rapid changes in
  // the height of the lip used to fold entire quads over one another.
  // Let the thinning film perforate on a much finer scale below.
  let rim=smoothstep(.39,1.,arc);
  let lift=(.818+.408*base+.238*flute)*jet;
  let rise=(.318+1.453*arc+.319*sin(arc*PI))*lift;
  let spread=(.142+1.783*arc+.514*base+.183*flute)*jet;
  let drag=2.39+arc*(1.28+.551*flute);
  let t=(1.-exp(-drag*age))/drag;
  let falling=9.81*(age-t)/drag;
  let slip=along*speed*(.188+.191*arc)*t;
  let out=side*(.016+.012*crossing+spread*t);
  let h=-.026*(1.-arc)+(rise+.183*rim*(flute-.5))*t-falling;
  return origin+vec3f(out.x+slip.x,h,out.y+slip.y);
}
// A moving foot squeezes a ribbon up and out, with the toe of the
// ribbon still rooted near the masonry while the curling edge catches air.
// Mass lost to droplets and drag slow the steepest part of each rib.
fn waterline(origin:vec3f,tangent:vec2f,outward:vec2f,speed:f32,pressure:f32,kick:f32,age:f32,arc:f32)->vec3f{
  let seed=origin.xz;
  let gust=noise(seed*2.837+vec2f(.373,-.21));
  let fringe=noise(seed.yx*7.196+vec2f(6.33,2.11));
  let fold=sin(PI*arc);
  let push=.831+.374*gust+.385*fringe;
  let launch=(.334+pressure*.781)*push;
  let drag=1.871+arc*(1.234+gust*1.764);
  let t=(1.-exp(-drag*age))/drag;
  let gravity=9.81*(age-t)/drag;
  let rim=smoothstep(.52,1.,arc);
  let rise=launch*(7.94+kick*2.869)*(.091+.97*arc+.163*fold);
  let fling=launch*(5.36+kick*3.06)*(.127+.966*arc+.236*fold+.17*fringe);
  let bend=(.041+.087*gust)*fold*pressure*smoothstep(0.,.031,age);
  let slip=speed*t*(.092+.43*arc+.109*fold);
  let peel=(.027+fling*t)+.019*fringe*rim-bend;
  let floor=-.048*(1.-arc);
  let height=floor+rise*t-gravity+.021*rim*(2.*fringe-1.);
  let drift=outward*peel+tangent*slip;
  return origin+vec3f(drift.x,height,drift.y);
}
@vertex fn membrane(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->SprayEdge{
  var v:SprayEdge;
  v.h=vec4f(-2.,-2.,0.,1.);
  let segment=particles[i];
  let older=segment.p;let younger=segment.v;
  let now=f.eye.w;
  if(segment.style.w==0.||younger.w<=older.w||now<older.w||now-younger.w>.304){return v;}
  let corner=array<vec2f,6>(vec2f(0.,0.),vec2f(1.,0.),vec2f(1.,1.),vec2f(0.,0.),vec2f(1.,1.),vec2f(0.,1.))[j%6u];
  let foot=mix(older,younger,corner.x);
  let shore=segment.style.w<0.;
  // Two liquid films part around each claw. Preserve six subdivisions
  // per wall sheet. Suppress the short back lip for feathers.
  let inside=!shore&&j>=18u;
  if(inside&&segment.style.w<.9){return v;}
  v.launch=vec2f(foot.y,select(0.,1.,inside));
  let row=select(j%18u,j,shore);
  let crossFlow=(f32(row/6u)+corner.y)/select(3.,6.,shore);
  let age=max(0.,now-foot.w);
  let delta=younger.xz-older.xz;
  let span=length(delta);
  let tangent=delta/max(.0001,span);
  let outward=segment.style.x*vec2f(-tangent.y,tangent.x);
  let speed=min(53.,span/(younger.w-older.w));
  let immersion=mix(segment.style.y,segment.style.z,corner.x);
  if(shore){
    let kick=-segment.style.w-1.;
    let position=waterline(foot.xyz,tangent,outward,speed,immersion,kick,age,crossFlow);
    let prior=waterline(foot.xyz,tangent,outward,speed,immersion,kick,max(.0,age-f.screen.w),crossFlow);
    v.h=f.clip*vec4f(position,1.);
    v.prior=f.previous*vec4f(prior,1.);
    v.p=position;
    // Preserve both material coordinates. Near a grazing camera the
    // entire height of the ribbon projects onto the same long strip
    // if only the launch point is used to resolve surface breakup.
    v.source=foot.xz+outward*(crossFlow*.897);
    v.profile=vec4f(crossFlow,age,immersion,-12.-immersion);
    return v;
  }
  // A claw parts two narrow fans. Raise the scalloped lip where
  // the relative speed exceeds the shallow contact regime.
  let profile=.417+1.384*smoothstep(1.,27.,speed);
  // Each side has its own supply of entrained air. A short,
  // interrupted inside lip sheds before it can meet the opposite one.
  let volume=noise(foot.xz*5.28+vec2f(.84,3.66)*segment.style.x);
  let jet=profile*(.697+.303*immersion)*segment.style.w*
    select(.841+.284*volume,.273+.347*volume,inside);
  let throwDir=outward*select(1.,-.51,inside);
  let position=thrownWater(foot.xyz,tangent,throwDir,speed,immersion,jet,age,crossFlow);
  let prior=thrownWater(foot.xyz,tangent,throwDir,speed,immersion,jet,max(.0,age-f.screen.w),crossFlow);
  v.h=f.clip*vec4f(position,1.);
  v.prior=f.previous*vec4f(prior,1.);
  v.p=position;
  v.source=foot.xz+throwDir*(crossFlow*.178);
  v.profile=vec4f(crossFlow,age,immersion,jet);
  return v;
}
@fragment fn spindrift(v:SprayEdge)->Mist{
  shadowPixel=v.h.xy;
  let arc=v.profile.x;
  let age=v.profile.y;
  let view=unit(f.eye.xyz-v.p);
  let face=unit(cross(dpdx(v.p),dpdy(v.p)));
  let n=select(-face,face,dot(face,view)>0.);
  // Breakup follows parcels on the curved surface. Carry both scales
  // with the birth coordinates to avoid swimming through the camera.
  let packed=v.source;
  let rail=v.profile.w<-.5;
  let shore=v.profile.w< -11.;
  let amount=select(v.profile.w,-v.profile.w-select(1.,12.,shore),rail);
  let strength=smoothstep(.18,.97,amount)*smoothstep(.018,.748,v.profile.z);
  let release=smoothstep(.006,.096,age);
  let sheetAge=smoothstep(.021,.114,age);
  let wind=noise(packed*5.41+vec2f(.277,-.413)*arc);
  let sweep=arc*(1.+.167*wind)*select(1.,.314,rail);
  let folds=packed*19.219+vec2f(.938,1.744)*sweep;
  let thick=noise(folds);
  let twist=vec2f(.592*thick,.311*wind);
  let lace=noise(packed.yx*34.71+vec2f(-4.326,2.117)*sweep+2.614*twist);
  let p=packed*73.41+vec2f(9.17,-5.21)*sweep+1.24*twist;
  let grain=noise(p);
  let foam=noise(2.231*p+lace);
  let fibre=noise(4.217*p.yx+vec2f(-3.131,6.17)*sweep+thick);
  var perforation=.109*wind+.216*thick+.266*lace+.176*grain+.121*foam+.112*fibre;
  var breaks=.5;
  if(rail){
    let at=vec3f(packed,v.p.y*.478)-age*vec3f(.154,.719,.273);
    let ripples=entrainment(at*22.781+vec3f(wind,thick,lace)*.797);
    let tiny=entrainment(at.yzx*63.43+vec3f(foam,ripples,grain)*1.236);
    breaks=.537*ripples+.463*tiny;
    perforation=mix(perforation,breaks,.667)+.211*(tiny-.5);
  }
  let peel=.83+.18*(thick-.38)-.212*release*(1.-strength*.61)+.123*(lace-.48);
  let tide=select(.0,.114*sheetAge+.096*(1.-wind),rail);
  let limit=peel+.132*(grain-.5)+.172*(foam-.5)+.124*(fibre-.5)+.623*(breaks-.5)-tide;
  let lip=exp(-123.*square(arc-limit+.056));
  let torn=select(.337+.171*arc+.118*release+.195*sheetAge-.079*strength,
    .286+.261*arc+.081*release+.149*sheetAge-.113*strength,rail);
  let web=smoothstep(torn-.078,torn+.11,perforation+.046*lip);
  let freeEdge=select(1.,1.-smoothstep(.716,1.,arc)*(.41+.59*sheetAge),rail);
  let gap=(1.-smoothstep(limit-.132,limit+.068,arc))*freeEdge;
  let coverage=(.053+.688*web+.264*lip*grain)*gap;
  // A three centimetre immersion near the trough still launches
  // water. Fade from the measured source height at both endpoints.
  let lifted=select(v.p.y-v.launch.x,v.p.y,rail);
  let emerged=select(smoothstep(.00026,.0047,age),smoothstep(.002,.015,age),rail);
  let dissolve=emerged*(1.-smoothstep(.064,.186,age));
  let alive=dissolve*smoothstep(-.014,.011,lifted)*smoothstep(.014,.391,v.profile.z);
  var thickness=coverage*alive*(.237+.406*lip+.332*foam)*(.386+.614*strength)
    *select(1.,1.443,rail);
  if(shore){
    let beads=.481*breaks+.269*foam+.25*grain;
    let holes=smoothstep(.342+.145*release,.66,beads+.113*lip-.084*arc);
    let breakup=(.077+1.56*holes)*(.403+.63*(1.-smoothstep(.041,.12,age)));
    thickness*=breakup;
  }
  if(!rail){
    let young=1.-smoothstep(.003,.091,age);
    let shredded=smoothstep(.257,.686,.388*wind+.292*lace+.32*grain);
    let broken=smoothstep(.241,.629,.271*foam+.231*thick+.498*lace);
    let backLip=(.11+.81*shredded)*(.048+.91*young)*broken;
    thickness*=mix(.34+.48*broken+.248*young,backLip,v.launch.y);
  }
  if(thickness<.002){discard;}
  let visibility=shadow(v.p,vec3f(0.,1.,0.),false);
  let sun=sunColor()*visibility;
  let normal=unit(n+vec3f((grain-.5)*.529,(foam-.5)*.671,(lace-.5)*.587));
  let glancing=pow5(1.-saturate(dot(normal,view)));
  let reflection=reflect(-view,normal);
  let highlight=pow(saturate(dot(reflection,f.sun.xyz)),115.);
  let through=pow(saturate(-dot(view,f.sun.xyz)),5.);
  let cloud=vec3f(.127,.188,.211)*(.477+.724*grain+.14*lip);
  let sky=min(vec3f(2.3),skyColor(reflection))*smoothstep(-.31,.64,reflection.y);
  var light=cloud+(.098+.427*glancing)*sky+sun*(.031+.207*through+.066*lip+highlight*1.84);
  if(!rail){
    let folded=smoothstep(.207,.841,.463*thick+.371*foam+.176*fibre+.219*lip);
    let spume=vec3f(.338,.426,.451)*(.723+.437*grain)+sun*(.059+.176*through+.084*lip);
    // Thin film sees the lake behind it. Torn rims, air inclusions
    // and grazing sun carry much more radiance than the clear core.
    let bg=textureSampleLevel(behindSpray,bilinear,v.h.xy/f.screen.xy,0.).rgb;
    let glint=pow(saturate(dot(reflection,f.sun.xyz)),43.);
    light=mix(min(bg,vec3f(3.)),light,.419+.481*glancing);
    light+=spume*folded*(.313+.337*strength)+sun*(.611*glint+.077*lip);
    let newRim=(1.-smoothstep(.013,.061,age))*smoothstep(.078,.831,arc);
    let sparks=smoothstep(.58,.828,foam*.611+fibre*.389);
    light+=sun*(.068+.416*sparks)*newRim+vec3f(.135,.143,.15)*sparks;
    thickness*=.894+.482*folded+.416*newRim;
  }
  if(rail){
    let camera=v.h.xy/f.screen.xy;
    let offset=vec2f(dot(normal,vec3f(f.clip[0].x,f.clip[1].x,f.clip[2].x)),
                     -dot(normal,vec3f(f.clip[0].y,f.clip[1].y,f.clip[2].y)));
    let bend=clamp(camera+offset*vec2f(.0026,.0042)*(.36+.58*grain),vec2f(.0),vec2f(.9999));
    let depth=viewDepth(textureLoad(front,vec2i(bend*f.screen.xy),0));
    let clear=smoothstep(-.031,.127,depth-1./v.h.w);
    var inside=vec3f(.058,.109,.117);
    let available=max(1.-smoothstep(1.46,2.,f.eagle.y),max(f.dive.w,f.dive.x));
    if(available>.0){
      let under=textureSampleLevel(behindSpray,bilinear,mix(camera,bend,clear),0.).rgb;
      inside=mix(inside,under,available);
    }
    let air=smoothstep(.217,.827,perforation+.074*lip-.086*arc+.106*foam);
    let surf=vec3f(.216,.323,.369)+sun*(.059+.079*through+.024*grain);
    let window=mix(min(vec3f(2.1),inside),sky,.081+.866*glancing);
    light=mix(window,surf,air*.824)+sun*(.005+.048*lip+.941*highlight);
    if(shore){
      // Where the collapsing rim entrains air, even a shaded fold
      // reflects skylight from above the canal.
      let fresh=vec3f(.561,.63,.673)+sun*(.121+.183*through);
      let churn=smoothstep(.171,.786,.673*air+.45*foam+.21*breaks+.216*lip);
      light=mix(window,fresh,.685*churn)+sun*(.023+.097*lip+.92*highlight);
    }
  }
  let opacity=saturate(thickness*(.538+.381*glancing+.382*lip+.353*fibre+1.06*highlight));
  let flow=ndcToUv(v.prior.xy/max(.001,v.prior.w))-v.h.xy/f.screen.xy;
  return Mist(vec4f(light,opacity),vec4f(flow,v.prior.w,opacity));
}
