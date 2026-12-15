@group(3) @binding(0) var reflection:texture_2d<f32>;
@group(3) @binding(1) var mirrorDepth:texture_depth_2d;
@group(3) @binding(2) var under:texture_2d<f32>;
@group(3) @binding(3) var underwaterDepth:texture_depth_2d;
// This is the same live palette used for the bird. The water pass
// already binds it, including when the camera is below the surface.
@group(1) @binding(2) var<storage,read> waterBones:array<mat4x4f>;
// Short-range displacement before the slower pressure wake arrives.
// The central dome and trough displace equal water volume. For
// s=r^2/R^2, integral((1-s)^3 (1-5s), s=0..1) is zero. Evaluate its
// exact slope for refraction as well as its height for the waterline.
fn pierceLake(q:vec2f,p:vec3f,radius:f32,rise:f32)->vec4f{
  let delta=q-p.xz;
  let rr=1./(radius*radius);
  let s=dot(delta,delta)*rr;
  if(s>=1.||p.y<-.181||p.y>.263){return vec4f(0.);}
  let lift=smoothstep(-.181,.027,p.y)*(1.-smoothstep(.048,.263,p.y));
  let shoulder=square(1.-s);
  let a=lift*rise*shoulder;
  let eta=a*(1.-s)*(1.-5.*s);
  let slope=(2.*rr*a*(20.*s-8.))*delta;
  let white=lift*shoulder*(.369+2.133*s);
  return vec4f(slope,eta,white);
}
fn releaseLake(q:vec2f)->vec4f{
  if(f.chase.w<=.0||f.dive.x<=.29||f.eagle.y>.68){return vec4f(0.);}
  let delta=q-f.eagle.xz;
  if(dot(delta,delta)>2.17){return vec4f(0.);}
  let a=waterBones[57]*vec4f(.0,.083,-.297,1.);
  let b=waterBones[6]*vec4f(-.444,.034,-.141,1.);
  let c=waterBones[31]*vec4f(.444,.034,-.141,1.);
  let pulse=pierceLake(q,a.xyz,.312,.038)+pierceLake(q,b.xyz,.371,.043)+pierceLake(q,c.xyz,.371,.043);
  let gain=smoothstep(.0,.155,f.chase.w)*smoothstep(.29,.872,f.dive.x);
  return gain*pulse;
}
struct WaterVertex{
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) collar:vec4f
}
@vertex fn lakeVertex(@builtin(vertex_index) i:u32)->WaterVertex{
  let a=f32(i%320u)*TAU/320.;
  let ring=f32(i/320u);
  var r=ring*.054+.000267*ring*ring+pow(max(0.,ring-160.)/64.,3.)*142.+pow(max(0.,ring-193.)/31.,4.)*5485.;
  // Conformal map of the unit circle. Denser near the forward ray, uniform
  // in a vertical dive. No choice of azimuth at the poles and no cut at pi.
  let dir=vec2f(cos(a),sin(a));
  let warp=vec2f(f.clip[0].w,f.clip[2].w)*.426;
  let w2=dot(warp,warp);
  let radial=warp+(dir+warp)*((1.-w2)/(1.+2.*dot(dir,warp)+w2));
  if(r<PORT_RADIUS&&abs(f.eye.y)<.36){
    // The inner rings end on the housing instead of leaving a gap at
    // the near clip plane. Only the innermost few rings need solving.
    let z=surfaceSample(f.eye.xz).z;
    let radius=sqrt(max(0.,square(PORT_RADIUS)-square(f.eye.y-z)));
    let height=surfaceSample(f.eye.xz+radial*radius).z;
    r=max(r,sqrt(max(0.,square(PORT_RADIUS)-square(f.eye.y-height))));
  }
  let q=f.eye.xz+r*radial;
  let distanceToEye=length(vec2f(r,f.eye.y));
  let water=waves(q,distanceToEye);
  let fade=1.-smoothstep(31.,87.,distanceToEye);
  let cap=releaseLake(q);
  let p=vec3f(q.x,water.z*windExposure(bank(q).x)*fade+cap.z,q.y);
  return WaterVertex(f.clip*vec4f(p,1.),p,cap);
}
// Air gathers in eddies and coalesces into patches separated by clear
// water. Carry the broad density in the advection grid. Resolve the
// thin borders between neighbouring cells only at close range.
fn whiteWater(q:vec2f,wave:vec4f,dx:vec2f,dy:vec2f,dist:f32)->vec3f{
  let air=1.-square(1.-saturate(wave.w*1.346));
  if(air<.001){return vec3f(.0,1.,.0);}
  let along=(q-lakeGrid.xy)*lakeGrid.z;
  let rim=1.-smoothstep(.41,.496,max(abs(along.x),abs(along.y)));
  let wake=textureSampleLevel(lakeWake,lakeSampler,along+.5,0.)*rim;
  let concentration=mix(air,min(air,1.153*wake.w+.198*air),saturate(5.1*wake.w));
  let close=1.-smoothstep(7.1,29.,dist);
  let broad=concentration*(.406+.513*concentration);
  if(close<.002){return vec3f(broad,.777,.0);}
  let current=q-vec2f(.064,.021)*f.eye.w-.026*wave.xy;
  let swirl=vec2f(noise(6.236*current),noise(7.831*current.yx+7.34));
  // The foam curls around a passing crest. Shear the wet tracers on
  // a longer scale than the cells, avoiding a rigid pair of white tracks.
  let eddy=vec2f(noise(current*2.58+.9),noise(current.yx*3.741-1.16));
  let local=current+.093*swirl+.148*(eddy-.5);
  let fleck=noise(local*43.714);
  let knit=noise(local.yx*107.91+.348*fleck);
  let reach=sqrt(max(dot(dx,dx),dot(dy,dy)));
  let mesh=1.-smoothstep(.00378,.0167,reach);
  let fret=mix(.5,knit,mesh);
  let salt=.19*swirl.x+.167*swirl.y+.303*fleck+.167*fret+.173*eddy.x;
  let threshold=.674-.443*sqrt(concentration);
  let patches=smoothstep(threshold-.167,threshold+.112,salt);
  var lace=.0;
  var normal=.5;
  if(mesh>.003){
    let p=local*57.2+.26*fleck;
    let center=floor(p);
    let point=fract(p);
    var first=2.;
    var second=2.;
    for(var i=-1;i<=1;i++){
      for(var j=-1;j<=1;j++){
        let cell=vec2f(f32(i),f32(j));
        let seed=cell+center;
        let jitter=vec2f(hash(seed),hash(seed.yx+73.743));
        let delta=point-cell-(.047+.906*jitter);
        let d=dot(delta,delta);
        second=min(second,max(first,d));
        first=min(first,d);
      }
    }
    let gap=sqrt(second)-sqrt(first);
    let limit=.073+min(.21,reach*13.);
    lace=1.-smoothstep(.012,limit,gap);
    normal=saturate(2.7*first);
  }
  let bead=(.371+.454*lace+.524*normal)*mesh+.726*(1.-mesh);
  // The air ribbon breaks up in rotating eddies behind the stern.
  // Away from a fresh impact the last bubbles drift in isolated rafts.
  let raft=smoothstep(.127,.689,swirl.x*.761+swirl.y*.239);
  let churn=smoothstep(.224,.667,.41*eddy.x+.24*eddy.y+.19*swirl.x+.16*swirl.y);
  let broken=mix(.069+.554*raft+.558*churn,.771+.223*churn,smoothstep(.621,1.,air));
  let volume=mix(concentration,1.-square(1.-min(.919,.734*concentration)),.37);
  let small=volume*(.139+.953*patches)*bead*broken;
  let coverage=mix(broad,small,close*smoothstep(.002,.117,air));
  return vec3f(saturate(coverage),.761+.467*salt,lace*mesh*close);
}
// Intersect a reflected ray with the depth of the object it reflects.
// A short ray to a nearby pier must deviate less from the planar sample
// than a ray that goes all the way into the clouds.
fn castMirror(uv:vec2f,p:vec4f,dir:vec4f)->vec3f{
  let size=vec2i(textureDimensions(mirrorDepth));
  let pos=clamp(vec2i(uv*vec2f(size)),vec2i(0),size-1);
  let depth=viewDepth(textureLoad(mirrorDepth,pos,0));
  let t=clamp((depth-p.w)/max(.1,dir.w),.07,1752.);
  let hit=p+dir*t;
  return vec3f(ndcToUv(hit.xy/hit.w),t);
}
// Jacobian of a reflected ray on a tilted water facet. Differentiate
// normalisation, the reflection and the perspective divide. The size
// of the ellipse shrinks continuously as the ray reaches a near pier.
fn opticalAxis(n:vec3f,eye:vec3f,stage:vec4f,depth:f32,axis:vec2f)->vec2f{
  let u=vec3f(axis.x,.0,axis.y);
  let dn=n.y*(u-n*dot(n,u));
  let dr=2.*(dn*dot(n,eye)+n*dot(dn,eye));
  let delta=f.mirror*vec4f(dr,0.);
  let s=max(.091,stage.w);
  let a=(delta.xy-stage.xy*(delta.w/s))*(depth/s)*vec2f(.5,-.5);
  // Bound a grazing cone as it crosses the far end of the mirror.
  return a*inverseSqrt(1.+1351.*dot(a,a));
}
// Resolve a projected Gaussian in the mirror's *pixel* metric. The two
// slope directions in the water plane are perpendicular. The corresponding
// image directions generally are not. Diagonalise C = A A^T to recover the
// ellipse actually projected by the camera and the far end of this ray.
fn reflectedCone(loc:vec2f,along:vec2f,across:vec2f,texel:vec2f,skew:vec2f)->vec4f{
  let u=.826*along/texel;
  let v=.826*across/texel;
  let variance=u*u+v*v;
  let twiceXY=2.*(u.x*u.y+v.x*v.y);
  let delta=variance.x-variance.y;
  let scale=variance.x+variance.y;
  let span=length(vec2f(delta,twiceXY));
  let wide=.5*(scale+span);
  let thin=max(.5*(scale-span),.051*wide);
  // At level k the filter contributes (4^k - 1)/4 pixels^2. Bilinear
  // reconstruction adds another 4^k/6 averaged over subpixel phase.
  let level=max(0.,.5*log2(2.4*(thin+.25)));
  let center=loc+.66*(skew.x*along+skew.y*across);
  let base=textureSampleLevel(reflection,bilinear,center,level);
  let tail=wide-max(.166667,thin);
  if(tail<=.015){return base;}
  let direction=select(vec2f(twiceXY,span-delta),vec2f(span+delta,twiceXY),delta>=0.);
  let stepUV=1.0401*direction*texel*sqrt(max(.0,tail)/max(1.e-12,dot(direction,direction)));
  let side=textureSampleLevel(reflection,bilinear,center-stepUV,level)
    +textureSampleLevel(reflection,bilinear,center+stepUV,level);
  let outer=textureSampleLevel(reflection,bilinear,center-2.*stepUV,level)
    +textureSampleLevel(reflection,bilinear,center+2.*stepUV,level);
  return .40262*base+.2442*side+.05449*outer;
}
fn radiance(p:vec3f,n:vec3f,eye:vec3f,dist:f32,h:vec2f,moment:vec2f,wind:vec2f)->vec3f{
  let m=f.mirror*vec4f(p,1.);
  let uv=ndcToUv(m.xy/m.w);
  let r=reflect(-eye,n);
  let along=f.mirror*vec4f(r,0.);
  let first=castMirror(uv,m,along);
  let second=castMirror(first.xy,m,along);
  let pull=smoothstep(.45,.91,second.z/first.z);
  let loc=mix(first.xy,second.xy,.163+.33*pull);
  let edge=smoothstep(.486,.504,max(abs(loc.x-.5),abs(loc.y-.5)));
  let far=smoothstep(14.,145.,dist);
  let path=mix(first.z,second.z,pull);
  let hit=m+along*path;
  let width=sqrt(moment)*mix(.783,.607,far);
  let texel=1./vec2f(textureDimensions(reflection));
  let plane=opticalAxis(n,eye,hit,path,wind*width.x);
  let transverse=opticalAxis(n,eye,hit,path,crossing(wind)*width.y);
  let minRadius=texel*(.523+.903*far);
  let longitudinal=plane+minRadius*plane*inverseSqrt(dot(plane,plane)+1.e-8);
  let normal=transverse+minRadius*transverse*inverseSqrt(dot(transverse,transverse)+1.e-8);
  // Correlate the area visible to the eye with the reflectance of
  // each half of the facet cone. Preserve unit integral on a constant
  // sky. Reflections stretch towards a receding wave slope.
  let facing=saturate(dot(n,eye));
  let grad=(eye.xz-n.xz*facing)*n.y;
  let components=vec2f(dot(grad,wind),dot(grad,crossing(wind)));
  let asymmetry=.174*components*width*(1./(.077+facing)-4.9*(1.-smoothstep(.31,.848,facing)));
  var reflected:vec4f;
  if(textureNumLevels(reflection)>1u){
    reflected=reflectedCone(loc,longitudinal,normal,texel,asymmetry);
  }else{
    reflected=textureSampleLevel(reflection,bilinear,loc,0.)*.156;
    let turn=mat2x2f(.70710678,.70710678,-.70710678,.70710678);
    var axis=vec2f(.973249,.229753);
    for(var i=0u;i<4u;i++){
      let inner=(i&1u)==0u;
      let shift=(longitudinal*axis.x+normal*axis.y)*select(1.653,.783,inner);
      let mass=select(.078,.133,inner);
      let balance=clamp(dot(asymmetry,axis)*select(1.653,.783,inner),-.397,.397);
      reflected+=mass*((1.+balance)*textureSampleLevel(reflection,bilinear,loc+shift,0.)
        +(1.-balance)*textureSampleLevel(reflection,bilinear,loc-shift,0.));
      axis=turn*axis;
    }
  }
  var result=reflected.rgb;
  // The same wave can touch both the frustum boundary and an empty
  // tile. Trace the fallback through the air once for that direction.
  var exterior=vec3f(0.);
  if(reflected.a<.9999||edge>.0){exterior=aboveWater(p,r);}
  if(reflected.a<.9999){
    // A very steep crest can bend a tap into a closed tile. The
    // original undistorted ray always lies in the open footprint.
    let straight=.5+(h/f.screen.xy-.5)/1.207;
    let stable=textureSampleLevel(reflection,bilinear,straight,0.);
    result+=(1.-reflected.a)*mix(exterior,stable.rgb,stable.a);
  }
  if(edge>.0){
    // Extreme spray slopes can see outside the padded frustum. Blend
    // towards the last valid ray first, so no white line outlines the lens.
    let tap=textureSampleLevel(reflection,bilinear,mix(uv,loc,.46),0.);
    let safe=tap.rgb+(1.-tap.a)*result;
    result=mix(result,mix(safe,exterior,.54*smoothstep(.13,.43,r.y)),edge);
  }
  return result;
}
fn waterReflectance(nv:f32)->f32{
  let ior=1.3333;
  let transmitted=sqrt(1.-(1.-nv*nv)/square(ior));
  let perpendicular=(nv-ior*transmitted)/(nv+ior*transmitted);
  let parallel=(transmitted-ior*nv)/(transmitted+ior*nv);
  return .5*(square(perpendicular)+square(parallel));
}
// Visible slopes have a different distribution from all slopes,
// particularly near the horizon. Project the measured covariance onto
// the viewing direction, weight each interval by its projected area and
// evaluate both polarizations at that incidence. Four-point quadrature
// for a standard normal. The second moment limits the reflected cone.
fn visibleSlopes(n:vec3f,eye:vec3f,wind:vec2f,moment:vec2f)->vec4f{
  let opening=dot(n,eye);
  let g=n.y*(eye.xz-n.xz*opening);
  let e=vec2f(dot(g,wind),dot(g,crossing(wind)));
  let covariance=e*moment;
  let variance=max(.0000001,dot(e,covariance));
  let sigma=sqrt(variance);
  let x=vec4f(-2.334414,-.741964,.741964,2.334414);
  let w=vec4f(.04587585,.45412415,.45412415,.04587585);
  // The reflected ray may strike a neighbouring crest before it
  // reaches a high wall. Smoothly mask this part of the hemisphere.
  let incidence=saturate(opening+x*sigma);
  let outY=2.*n.y*incidence-eye.y;
  let horizon=1.771*sigma+.002;
  let passed=smoothstep(vec4f(-horizon),vec4f(horizon),outY);
  let area=incidence*w;
  let support=area*(.167+.833*passed);
  let total=dot(support,vec4f(1.));
  let inv=1./max(.000031,total);
  let cosine=sqrt(1.-(1.-incidence*incidence)*.5625);
  let s=(incidence-1.33333*cosine)/(incidence+1.33333*cosine);
  let p=(cosine-1.33333*incidence)/(cosine+1.33333*incidence);
  let power=.5*(s*s+p*p);
  let a=dot(support,power);
  let center=dot(support*power,x)/max(.000031,a);
  let width=clamp(dot(support*power,x*x)/max(.000031,a)-center*center,.28,1.19);
  let shift=(wind*covariance.x+crossing(wind)*covariance.y)*(center/sigma);
  let peak=max(.0,.019+1.147*sigma-opening);
  let visible=mix(g*peak,shift,smoothstep(.0005,.017,total));
  let ratio=select(waterReflectance(clamp(opening+peak,.02,1.)),a*inv,total>.00031);
  return vec4f(visible,ratio,width);
}
// Follow a transmitted ray through the rendered depth of submerged
// geometry. Reject samples on the air side of the interface and fade
// into the analytic silty bed where the ray leaves the camera.
fn transmittedRay(v:WaterVertex,n:vec3f,eye:vec3f,dist:f32,bed:vec3f)->vec4f{
  let amount=f.shallows.x*(1.-smoothstep(13.,36.,dist));
  if(amount<.001){return vec4f(bed,0.);}
  let uv=v.h.xy/f.screen.xy;
  let depth=viewDepth(textureLoad(underwaterDepth,vec2i(v.h.xy),0));
  let here=1./v.h.w;
  let gap=depth-here;
  let shore=1.-smoothstep(.012,.091,gap);
  let forward=refract(-eye,n,.75);
  let path=f.clip*vec4f(forward,0.);
  let start=vec4f((uv*vec2f(2.,-2.)+vec2f(-1.,1.))*here,0.,here);
  let probes=array<f32,11>(.012,.049,.105,.222,.427,.83,1.13,1.53,2.01,2.63,3.46);
  let limit=select(6u,11u,f.dive.x>.001&&dist<7.);
  var prior=0.;
  for(var j=0u;j<limit;j++){
    var t=probes[j];
    var clip=start+t*path;
    let loc=ndcToUv(clip.xy/clip.w);
    if(any(abs(loc-.5)>vec2f(.499))){break;}
    let d=viewDepth(textureLoad(underwaterDepth,vec2i(loc*f.screen.xy),0));
    if(d>clip.w){prior=t;continue;}
    // Thin features in the foreground can cover the first test point.
    // Only admit hits on the submerged side of the estimated crossing.
    if(d<here-.021){break;}
    for(var k=0u;k<3u;k++){
      let test=.5*(prior+t);
      let b=start+test*path;
      let sample=ndcToUv(b.xy/b.w);
      let hit=viewDepth(textureLoad(underwaterDepth,vec2i(sample*f.screen.xy),0));
      if(hit<b.w){t=test;}else{prior=test;}
    }
    clip=start+t*path;
    let q=ndcToUv(clip.xy/clip.w);
    let depthBelow=textureLoad(underwaterDepth,vec2i(q*f.screen.xy),0);
    let actual=viewDepth(depthBelow);
    let confidence=1.-smoothstep(.014,.157,clip.w-actual);
    let fluid=lakeWater(v.p.xz);
    let loss=fluid.loss*mix(1.81,1.,smoothstep(.017,.523,t));
    let transmission=exp(-loss*t)*confidence*amount;
    let radiance=textureSampleLevel(under,bilinear,q,0.).rgb;
    let ratio=mix(.94,.599,smoothstep(.0,.526,t));
    return vec4f(mix(bed,radiance*ratio,transmission),amount*shore);
  }
  return vec4f(bed,amount*shore);
}
struct WaterFilm { @location(0) color:vec4f, @location(1) motion:vec4f }
@fragment fn lake(v:WaterVertex)->WaterFilm{
  shadowPixel=v.h.xy;
  let q=v.p.xz;
  let dx=dpdx(q);let dy=dpdy(q);
  let eye=unit(f.eye.xyz-v.p);
  let dist=distance(f.eye.xyz,v.p);
  let field=waves(q,dist);
  let water=vec4f(field.xyz+v.collar.xyz,field.w);
  let edge=bank(q);
  let conditions=lakeConditions(q);
  let prev=f.previous*vec4f(v.p,1.);
  let velocity=ndcToUv(prev.xy/max(.001,prev.w))-v.h.xy/f.screen.xy;
  // Transport screen motion into metres on this exact water facet.
  // Remove the subpixel sample jitter first. The time interval remains
  // constant across refresh rates. A camera cut has no integration path.
  let travel=(velocity+f.jitter.xy)*f.screen.xy;
  let dt=select(.0,f.post.z/max(1.,f.screen.w*60.),f.optic.w>.0&&f.screen.w>.001&&prev.w>.0);
  let sweep=(dx*travel.x+dy*travel.y)*(.911*dt);
  let streak=sweep*inverseSqrt(1.+5.76*dot(sweep,sweep));
  let facets=exposedTrain(q,dx,dy,water,conditions,edge.x,streak);
  let obstacle=shoreContact(q);
  let lip=obstacle.x;
  let occlusion=obstacle.y;
  let curl=obstacle.zw;
  let narrow=smoothstep(.02,.338,lip)*(1.-smoothstep(.438,.967,lip));
  let d=-facets.slope+curl*(.218*narrow+.057*lip);
  let dxN=dpdx(d);let dyN=dpdy(d);
  let jitterX=vec2f(dot(dxN,facets.wind),dot(dxN,crossing(facets.wind)));
  let jitterY=vec2f(dot(dyN,facets.wind),dot(dyN,crossing(facets.wind)));
  let moment=facets.lost+min(vec2f(.00213),(jitterX*jitterX+jitterY*jitterY)*.0468);
  let variance=.5*(moment.x+moment.y);
  let normal=unit(vec3f(d.x,1.,d.y));
  // The near side of a reflected wave screens the back of the next
  // crest. Integrate only the facets the camera can actually see.
  let opening=dot(eye,normal);
  let spread=sqrt(variance);
  let ensemble=visibleSlopes(normal,eye,facets.wind,moment);
  let adjusted=unit(normal+vec3f(ensemble.x,.0,ensemble.y)*normal.y);
  let n=unit(adjusted+eye*max(.0,.014+.37*spread-dot(eye,adjusted)));
  var aeration=whiteWater(q,water,dx,dy,dist);
  if(lip>.019){
    let motes=noise(77.31*q-2.67*water.xy);
    let chaos=smoothstep(.053,.317,abs(water.z)+length(water.xy)*.811+.397*water.w);
    let wetting=narrow*(.264+1.04*chaos)*smoothstep(.421,.813,motes);
    aeration.x+=(1.-aeration.x)*wetting;
  }
  if(v.collar.w>.001){
    let fine=noise(133.79*q+.293*water.xy);
    let curl=noise(38.17*q-1.39*water.xy);
    let bubbles=smoothstep(.21,.813,.593*fine+.407*curl);
    aeration.x+=v.collar.w*(.273+.864*bubbles)*(1.-aeration.x);
  }
  let light=shadow(v.p,vec3f(0.,1.,0.),false);
  if(f.eye.y<.36&&portDistance(photonField,bilinear,-eye)<0.){
    return lowerSurface(v,eye,normal,aeration.x,light);
  }
  let projection=vec2f(dot(eye.xz,facets.wind),dot(eye.xz,crossing(facets.wind)));
  let cone=moment*mix(vec2f(1.),vec2f(ensemble.w),projection*projection);
  let mirror=radiance(v.p,n,eye,dist,v.h.xy,cone,facets.wind);
  let far=smoothstep(31.,194.,dist);
  let nv=saturate(dot(eye,n));
  let fresnel=ensemble.z;
  let rim=smoothstep(717.,779.,max(abs(q.x),abs(q.y)));
  let access=mix(skyAccess(v.p,vec3f(0.,1.,0.)),vec3f(1.,.0,.0),rim);
  let canopy=1.-.779*occlusion;
  let bed=travelLake(q,n,eye,dist,edge,light,access,facets)*canopy;
  let glints=glitter(n,eye,facets,moment,aeration.x);
  // Match spectral ratios at the water surface under a low sun.
  // The view path from the surface to the lens is handled by aerial.
  let disk=mix(vec3f(1.123,1.053,1.173),vec3f(1.043,.976,.862),smoothstep(.195,.6,f.sun.y));
  let sheen=sunColor()*(light*glints)*disk;
  let below=transmittedRay(v,n,eye,dist,bed);
  let meniscus=below.a*.441;
  let dark=1.-saturate(.694*lip+.332*occlusion);
  // The reflection is nearly achromatic. A small share scatters
  // once in the surface film, more in narrow, sheltered channels.
  let filmBand=mix(vec3f(.971,.993,.986),vec3f(.941,.973,.987),facets.openness);
  let midday=smoothstep(.35,.62,f.sun.y);
  // More humid sky in the horizontal path to a reflected bank.
  // The reflected light crosses it twice. Keep the zenith cool.
  let sideSun=saturate(dot(eye.xz,-f.sun.xz));
  let lowPath=(1.-smoothstep(.217,.511,f.sun.y))*(1.-smoothstep(.17,.736,nv));
  let dawnBand=lowPath*(.417+.583*sideSun);
  let vessel=mirror*filmBand*f.lake.z*dark*(1.+.134*midday)*mix(vec3f(1.),vec3f(1.174,1.069,.862),dawnBand);
  let result=mix(below.rgb,vessel,fresnel*(1.-.144*far)*(1.-meniscus));
  // Bubbles intercept skylight from the entire upper hemisphere. A
  // breaking wave in shadow still sees the moving sky between buildings.
  let bubbleLight=vec3f(.484,.655,.738)*(.358+.642*access.x)*f.params.z+sunColor()*(.046+.202*saturate(dot(n,f.sun.xyz))+.091*aeration.z)*light;
  let bubbles=vec3f(.776,.914,.956)*bubbleLight*aeration.y;
  var color=mix((result+sheen*dark)*(1.-.356*meniscus),bubbles*(1.-.55*occlusion),aeration.x);
  if(f.dive.x>.004&&dist<8.6){
    // Keep the silhouette just below a disturbed surface. Let it
    // vanish progressively as the feather crosses into deeper water.
    let bird=textureLoad(under,vec2i(v.h.xy),0);
    if(abs(bird.a-.53)<.007){
      let separation=max(0.,viewDepth(textureLoad(underwaterDepth,vec2i(v.h.xy),0))-1./v.h.w);
      let weight=.76*exp(-4.37*separation)*(1.-.68*water.w)*(1.-.29*fresnel);
      color=mix(color,bird.rgb*vec3f(.793,.898,.879)+.135*bubbles*water.w,weight);
    }
  }
  return WaterFilm(vec4f(aerial(color,-eye,dist,f.eye.y*.5),.61),vec4f(velocity,prev.w,.91));
}
