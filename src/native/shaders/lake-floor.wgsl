// The same bed lies beneath the transmitted ray from above, the moving
// camera below, and every internal reflection. The foliage and small stones
// are resolved only at distances where the water is clear enough to see.
struct Bottom {
  @location(0) color:vec4f,
  @location(1) motion:vec4f,
  @builtin(frag_depth) depth:f32
}
fn floorLevel(q:vec2f)->f32{
  // Leave the old shallowest depth available to the pilot. Let the
  // larger channels fall away into the deeper off-shore basin.
  let section=lakeConditions(q);
  let dive=4.733*smoothstep(.109,.982,section.y);
  return -4.162-dive+.635*(noise(.1347*q)-.5)+.324*(noise(.567*q)-.5);
}
fn driftSand(q:vec2f)->f32{
  let mud=noise(q*.381);
  let run=q.x*14.6+q.y*4.395+5.21*mud+2.8*noise(q*1.278);
  let ridge=1.-abs(sin(run));
  return .029*ridge*ridge*smoothstep(.19,.718,mud)+.099*noise(q*1.162)+.036*noise(q*5.97);
}
fn bottomColour(q:vec2f,d:f32)->vec3f{
  let marsh=noise(q*.235);
  let silt=noise(q*.818+.218*marsh);
  let peat=mix(vec3f(.054,.057,.024),vec3f(.237,.169,.083),smoothstep(.191,.854,silt+.31*marsh));
  return mix(peat,vec3f(.089,.097,.038),.763*smoothstep(.316,.857,marsh))*(.741+.586*silt);
}
fn gravel(uv:vec2f,grain:f32)->vec4f{
  var center=vec2f(0.);
  var nearest=2.;
  var shade=.5;
  let tile=floor(uv);
  let st=fract(uv);
  for(var i=-1;i<=1;i++){
    for(var j=-1;j<=1;j++){
      let grid=vec2f(f32(i),f32(j));
      let seed=tile+grid;
      let offset=vec2f(hash(seed+13.),hash(seed.yx-73.));
      let rel=grid+(.036+.928*offset)-st;
      let d=dot(rel,rel);
      if(d<nearest){nearest=d;center=rel;shade=offset.x;}
    }
  }
  let size=.067+.281*shade;
  let a=center.x+.72*(shade-.41)*center.y;
  let b=center.y+.37*a;
  let r=(a*a+b*b*(.28+1.519*shade))/(size*size)*(.73+.49*grain);
  let inside=1.-smoothstep(.61,1.12,r);
  let sun=submergedSun();
  let n=unit(vec3f(-a/size,sqrt(max(.01,1.-r)),-b/size));
  let volume=.317+.814*saturate(dot(n,sun))+.274*n.y;
  let shadow=(1.-smoothstep(.58,1.98,r))*(1.-inside);
  return vec4f(inside,shade,volume,shadow);
}
fn shoal(q:vec2f,dir:vec3f,d:f32,material:vec3f,n:vec3f,visibility:f32)->vec3f{
  let s=submergedSun();
  let z=-floorLevel(q);
  let p=vec3f(q.x,-z,q.y);
  let patchPos=solarPatch(p,s);
  let local=sampleBeam(patchPos,z,visibility*.692);
  let beam=local.x*(.28+.72*visibility);
  let direct=shaftColour(s)*(beam/PI)*downwelling(z,s.y);
  let ambient=vec3f(.132,.197,.158)*(.527+.385*n.y+.236*visibility);
  return material*(ambient+direct*saturate(dot(s,n)));
}
@fragment fn floorOfLake(v:Screen)->Bottom{
  let eye=f.eye.xyz;
  let dir=unit(projectBack(v.uv,.01)-eye);
  if(portDistance(photonField,bilinear,dir)>=.0){discard;}
  shadowPixel=v.h.xy;
  var travel=clamp((floorLevel(eye.xz)-eye.y)/min(-.001,dir.y),.08,21.);
  if(travel<21.){
    for(var j=0;j<3;j++){
      let uv=eye.xz+travel*dir.xz;
      let relief=floorLevel(uv)+driftSand(uv);
      travel=clamp((relief-eye.y)/min(-.001,dir.y),.08,21.);
    }
  }
  // Signed bank distance, in horizontal metres. Intersect the island
  // beneath its real bank instead of placing an infinite screen there.
  var edge=false;
  var along=.091;
  let width=1./max(.099,length(dir.xz));
  var previous=.0;
  for(var j=0;j<16;j++){
    if(along>=travel){break;}
    let p=eye+along*dir;
    let d=bank(p.xz);
    if(d.x<.04){
      edge=true;
      var last=along;
      for(var k=0;k<3;k++){
        let mid=(last+previous)*.5;
        if(bank(eye.xz+mid*dir.xz).x>.04){previous=mid;}else{last=mid;}
      }
      travel=last;
      break;
    }
    previous=along;
    along+=max(.042,.848*d.x*width);
  }
  let p=eye+travel*dir;
  let q=p.xz;
  var n=vec3f(0.,1.,0.);
  var uv=q;
  var base=bottomColour(q,travel);
  if(edge){
    let e=vec2f(.129,0.);
    let dx=bank(q+e).x-bank(q-e).x;
    let dz=bank(q+e.yx).x-bank(q-e.yx).x;
    n=unit(vec3f(dx,.031,dz));
    uv=vec2f(select(p.x,p.z,abs(n.x)>.5),p.y);
    let rough=noise(uv*3.1);
    let tier=uv.y*2.857+.173*rough;
    let seams=abs(fract(vec2f(uv.x*1.623+floor(tier)*.482+.088*rough,tier))-.5);
    let wear=smoothstep(.323,.48,max(seams.x,seams.y));
    let moss=noise(uv*.81+2.83);
    base=mix(vec3f(.163,.133,.082),vec3f(.049,.069,.018),moss)*(.617+.61*rough)*(1.-.746*wear);
    n=unit(n+vec3f(.416*(rough-.5),.472*(moss-.5)+.532*wear,.38*(rough-.5)));
  }else if(travel<12.){
    let u=vec2f(.019,0.);
    let dx=driftSand(q-u)-driftSand(q+u)+floorLevel(q-u)-floorLevel(q+u);
    let dz=driftSand(q-u.yx)-driftSand(q+u.yx)+floorLevel(q-u.yx)-floorLevel(q+u.yx);
    n=unit(vec3f(dx,.038,dz));
  }
  let eddy=noise(.826*uv);
  let coarse=noise(uv*3.214);
  let erosion=noise(uv*11.78);
  let grit=noise(uv*56.77+coarse);
  let grain=mix(grit,.5,smoothstep(6.,14.,travel));
  let silt=.272+.42*erosion+.451*grain+.391*coarse;
  var pigment=base*silt;
  if(travel<11.){
    let fleck=noise(uv*127.13+grain);
    let speckle=smoothstep(.617,.817,fleck)*(1.-smoothstep(1.81,6.,travel));
    pigment*=.83+.338*grain+.811*speckle;
    let stone=gravel(uv*vec2f(5.74,7.61)+vec2f(.431,.741)*coarse,grain);
    let group=smoothstep(.297,.641,coarse*.56+.61*eddy)*(1.-smoothstep(6.,11.,travel));
    let dust=mix(vec3f(.046,.048,.027),vec3f(.242,.188,.114),stone.y);
    let body=dust*stone.z*(.477+.873*grain);
    pigment=mix(pigment*(1.-.637*stone.w*group),body,stone.x*group);
  }
  let s=submergedSun();
  let entry=solarPatch(p,s);
  let beam=shadow(vec3f(entry.x,.014,entry.y),vec3f(0.,1.,0.),false);
  let flux=sampleBeam(entry,max(0.,-p.y),beam*.72);
  let light=shaftColour(s)*downwelling(-p.y,s.y)*(flux.x/PI)*saturate(dot(s,n));
  let sky=skyAccess(vec3f(q.x,.017,q.y),vec3f(0.,1.,0.));
  let fill=vec3f(.116,.179,.164)*(.573+.427*sky.x)*(.631+.369*n.y);
  let edgeShade=smoothstep(.036,1.819,bank(q).x);
  let ground=pigment*(fill+light)*select(.437+.563*edgeShade,.662,edge);
  let skyMix=select(smoothstep(13.,21.,travel),1.,!edge&&dir.y>-.007);
  let colour=mix(ground,deepSky(dir),skyMix);
  let clip=f.clip*vec4f(p,1.);
  let old=f.previous*vec4f(p,1.);
  let c=waterPath(colour,eye,dir,travel);
  return Bottom(vec4f(c,.928),vec4f(ndcToUv(old.xy/max(.001,old.w))-v.uv,old.w,.148),clamp(clip.z/clip.w,.000001,.999999));
}

// Reproject the transmitted ray against the real opaque scene. This is
// especially visible as a dock or bridge slides across Snell's window.
// Reject foreground leaks where the ray would have to cross the eagle.
fn airWindow(v:WaterVertex,away:vec3f,sky:vec3f)->vec3f{
  let start=f.clip*vec4f(v.p,1.);
  let step=f.clip*vec4f(away,0.);
  if(step.w<-.053){return sky;}
  var t=clamp(6.7-start.w,.17,5.);
  var amount=0.;
  var result=sky;
  for(var i=0;i<3;i++){
    let at=start+t*step;
    let uv=ndcToUv(at.xy/max(.003,at.w));
    let edge=1.-smoothstep(.436,.499,max(abs(uv.x-.5),abs(uv.y-.5)));
    if(edge<.001||at.w<.02){break;}
    let z=textureLoad(underwaterDepth,vec2i(uv*f.screen.xy),0);
    let gap=viewDepth(z)-start.w;
    if(gap<.003||z<.00001){break;}
    let next=clamp(gap/max(.09,step.w),.019,249.);
    let error=abs(next-t)/(t+.12);
    let confidence=edge*(1.-smoothstep(.071,.763,error));
    if(confidence>amount){
      amount=confidence;
      result=textureSampleLevel(under,bilinear,uv,0.).rgb;
    }
    t=next;
  }
  return mix(sky,result,amount);
}
// The mirror camera switches sides with the moving lens. It sees real
// keels and submerged plumage. Clear samples see the reflected bed.
fn internalReflection(v:WaterVertex,r:vec3f,light:f32)->vec3f{
  let m=f.mirror*vec4f(v.p,1.);
  let uv=ndcToUv(m.xy/m.w);
  let path=f.mirror*vec4f(r,0.);
  let first=castMirror(uv,m,path);
  let second=castMirror(first.xy,m,path);
  let loc=second.xy;
  let border=1.-smoothstep(.473,.5,max(abs(loc.x-.5),abs(loc.y-.5)));
  let value=textureSampleLevel(reflection,bilinear,loc,0.);
  let bed=clamp((floorLevel(v.p.xz)-v.p.y)/min(-.014,r.y),.08,18.);
  let q=v.p.xz+r.xz*bed;
  let ground=shoal(q,r,bed,bottomColour(q,bed),vec3f(0.,1.,0.),light);
  let fit=abs(second.z-first.z)/(first.z+.177);
  let weight=border*value.a*(1.-smoothstep(.184,2.18,fit))*(1.-smoothstep(bed,bed+1.2,second.z))*
      (1.-smoothstep(-.35,-.014,f.focus.y));
  let d=mix(bed,second.z,weight);
  let color=mix(ground,value.rgb,weight);
  return waterPath(color,v.p,r,d);
}
// A crest can cross the housing while the planar camera still sees the
// open air. On the submerged rays recover the internal reflection of
// nearby wings, keels and posts from the actual submerged solids. Trace
// in metres from the interface and keep the full depth of thin feathers.
fn nearReflection(v:WaterVertex,r:vec3f)->vec4f{
  let span=distance(v.p,f.eye.xyz);
  let visible=smoothstep(-.376,-.061,f.focus.y)*(1.-smoothstep(.74,2.28,span));
  if(visible<.001||r.y>.09||f.shallows.x<=.0){return vec4f(0.);}
  let origin=f.clip*vec4f(v.p,1.);
  let line=f.clip*vec4f(r,0.);
  if(line.w<.18){return vec4f(0.);}
  let search=array<f32,8>(.084,.247,.543,1.121,1.933,3.18,5.361,8.748);
  var t0=.015;
  for(var k=0u;k<8u;k++){
    var t=search[k];
    let test=origin+t*line;
    let uv=ndcToUv(test.xy/test.w);
    if(any(abs(uv-.5)>vec2f(.499))){break;}
    let z=viewDepth(textureLoad(underwaterDepth,vec2i(uv*f.screen.xy),0));
    if(z>test.w){t0=t;continue;}
    if(z<origin.w+.009){break;}
    // The first silhouette crossing is only a candidate. Refine the
    // time along the ray to avoid reflecting objects in front of it.
    for(var j=0u;j<5u;j++){
      let mid=.5*(t0+t);
      let p=origin+mid*line;
      let loc=ndcToUv(p.xy/p.w);
      let actual=viewDepth(textureLoad(underwaterDepth,vec2i(loc*f.screen.xy),0));
      if(actual<p.w){t=mid;}else{t0=mid;}
    }
    let hit=origin+t*line;
    let screen=ndcToUv(hit.xy/hit.w);
    let pixel=vec2i(screen*f.screen.xy);
    let raw=textureLoad(underwaterDepth,pixel,0);
    let difference=abs(viewDepth(raw)-hit.w);
    let p=projectBack(screen,raw);
    let below=1.-smoothstep(-.014,.019,p.y-waterLevelAt(p.xz));
    let edgeFade=1.-smoothstep(.471,.499,max(abs(screen.x-.5),abs(screen.y-.5)));
    let fit=1.-smoothstep(.012+.018*t,.067+.041*t,difference);
    let weight=visible*below*edgeFade*fit*(1.-smoothstep(5.4,8.7,t));
    if(weight<=.001){break;}
    // Solid colour already contains its path to the eye. Account for
    // the extra distance in the broken ray, with no second water haze.
    let reflected=textureLoad(under,pixel,0).rgb;
    let extra=clamp(span+t-distance(p,f.eye.xyz),0.,2.);
    let colour=mix(deepSky(r),reflected,exp(-extinction()*extra));
    return vec4f(colour,weight);
  }
  return vec4f(0.);
}
fn lowerSurface(v:WaterVertex,eye:vec3f,normal:vec3f,foam:f32,light:f32)->WaterFilm{
  let direction=-eye;
  // Wide turbulent facets can turn past the eye. Bend the shading normal
  // back into the hemisphere of the incoming ray at a fold.
  let n=unit(normal+direction*max(0.,.024-dot(direction,normal)));
  let r=reflect(direction,n);
  let cosA=saturate(dot(direction,n));
  let index=1.333;
  let cosB2=1.-index*index*(1.-cosA*cosA);
  let reflection=internalReflection(v,r,light);
  var c=reflection;
  var returnLight=1.;
  if(cosB2>0.){
    let b=sqrt(cosB2);
    let transmitted=unit(index*direction+(b-index*cosA)*n);
    let s=(index*cosA-b)/(index*cosA+b);
    let p=(cosA-index*b)/(cosA+index*b);
    let fresnel=.5*(s*s+p*p);
    let sky=skyColor(transmitted)*(.136+.864*skyAccess(v.p,n).x);
    let outside=airWindow(v,transmitted,sky);
    returnLight=1.-(1.-fresnel)*smoothstep(0.,.0097,cosB2);
    c=mix(reflection,outside*1.46,1.-returnLight);
  }
  // Air entrained under the crests and the short forward solar aureole.
  let glint=pow(saturate(dot(direction,submergedSun())),73.);
  c+=glint*shaftColour(submergedSun())*.111*light;
  let scatter=vec3f(.191,.238,.213)+shaftColour(submergedSun())*(.231*light);
  c=mix(c,scatter,saturate(foam*.828));
  let old=f.previous*vec4f(v.p,1.);
  var result=throughWater(c,v.p);
  // A thin aerated fold between the real opaque feather and its
  // internal reflection. Only the part touching the film may catch.
  let release=f.dive.x*smoothstep(.0,.131,f.chase.w);
  var collar=.0;
  if(release>.001&&f.eagle.y<.67){
    let pixel=vec2i(v.h.xy);
    let feather=textureLoad(under,pixel,0);
    if(abs(feather.a-.53)<.007){
      let uv=v.h.xy/f.screen.xy;
      let p=projectBack(uv,textureLoad(underwaterDepth,pixel,0));
      let height=p.y-waterLevelAt(p.xz);
      let h=p.xz+vec2f(.193,-.273)*p.y;
      let rip=noise(43.21*h+.37*noise(13.68*h));
      let bubbles=noise(139.31*h);
      let lip=1.-smoothstep(.001,.023,abs(height-.005-.032*(rip-.5)));
      let contact=smoothstep(.19,.763,.684*bubbles+.316*rip);
      collar=lip*release*(.316+.684*contact);
      let froth=throughWater(scatter*.843,v.p);
      result=mix(result,mix(feather.rgb,froth,.161+.387*contact),collar);
    }
  }
  if(returnLight>.073){
    let image=nearReflection(v,r);
    result=mix(result,image.rgb,image.w*returnLight*(1.-saturate(foam*.828))*(1.-collar));
  }
  return WaterFilm(vec4f(result,.61),vec4f(ndcToUv(old.xy/max(.01,old.w))-v.h.xy/f.screen.xy,old.w,.914));
}
