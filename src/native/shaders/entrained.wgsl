@group(1) @binding(4) var behindSpray:texture_2d<f32>;
fn entrainment(p:vec3f)->f32{
  let q=floor(p);
  let a=fract(p);
  let x=a*a*(3.-2.*a);
  let offset=vec2f(37.,71.);
  let cell=q.xy+offset*q.z;
  let a0=mix(hash(cell),hash(cell+vec2f(1.,0.)),x.x);
  let a1=mix(hash(cell+vec2f(0.,1.)),hash(cell+1.),x.x);
  let next=cell+offset;
  let b0=mix(hash(next),hash(next+vec2f(1.,0.)),x.x);
  let b1=mix(hash(next+vec2f(0.,1.)),hash(next+1.),x.x);
  return mix(mix(a0,a1,x.y),mix(b0,b1,x.y),x.z);
}
// Two rippling faces of a thin liquid sheet. Read the lake and the
// body through the folds, with visibility against the opaque pass.
fn drawnWater(v:Air,ray:vec3f,sunPhase:f32,surfaceNormal:vec3f,vis:f32)->vec4f{
  let seed=v.style.y;
  let t=v.style.z;
  let h=v.uv.y;
  let q=vec2f(v.uv.x,h)+seed*31.29;
  let large=noise(q*vec2f(2.47,4.8)+vec2f(0.,-t*7.7));
  let lines=noise(q*vec2f(7.74,7.16)+large*.933);
  let foam=noise(q*vec2f(18.73,26.18)+lines*1.81-t*3.66);
  let swell=.646*large+.354*lines;
  let x=v.uv.x+.446*(swell-.5);
  let r=abs(x)-.726-.348*(swell-.427)-.157*(foam-.518);
  let torn=smoothstep(.033,.174,t);
  let end=1.-smoothstep(.836,.991,h+.14*(1.-swell)-.063*lines);
  // Sample the folds in space, too. Creases seen edge-on still
  // break up at the scale of the rolling aerated water.
  let mm=vec3f(v.uv.x*.137,h*.427,v.p.y*.362)+vec3f(seed*3.53,seed*.09,-t*.913);
  let spray=entrainment(mm*71.83+vec3f(lines,foam,swell)*.834);
  let billow=entrainment(mm*28.884+.719*spray);
  let breakup=.691*spray+.732*billow-.66;
  let body=.185*large+.261*lines+.181*foam+.394*breakup-.217*h-.366*torn;
  let edge=smoothstep(-.036,.06,v.p.y)*(1.-smoothstep(-.231,.137,r))*end;
  let cover=smoothstep(.162,.492,body)*edge;
  if(cover<.003){discard;}
  let dist=textureLoad(front,vec2i(v.h.xy),0);
  let depth=viewDepth(dist);
  let clip=f.clip*vec4f(v.p,1.);
  let st=v.h.xy/f.screen.xy;
  var n=unit(surfaceNormal);
  n=unit(n*select(1.,-1.,dot(n,ray)>.0)+vec3f(large-.5,foam-.5,lines-.5)*1.08);
  let bend=vec2f(dot(n,vec3f(f.clip[0].x,f.clip[1].x,f.clip[2].x)),
                -dot(n,vec3f(f.clip[0].y,f.clip[1].y,f.clip[2].y)));
  let go=clamp(st+bend*vec2f(.00381,.0051)*lines,vec2f(0.),vec2f(.9999));
  let far=viewDepth(textureLoad(front,vec2i(go*f.screen.xy),0));
  let passage=smoothstep(-.018,.086,min(depth,far)-clip.w);
  let beyond=textureSampleLevel(behindSpray,bilinear,mix(st,go,passage),0.).rgb;
  let rfl=reflect(ray,n);
  let rim=pow5(1.-saturate(abs(dot(ray,n))));
  let sky=min(vec3f(1.547),spraySky(rfl))*(.41+.59*vis);
  let water=mix(min(vec3f(3.1),beyond)*vec3f(.91,.969,.973),sky,.071+.84*rim);
  let scatter=sunColor()*vis;
  let beam=.029+.137*pow(sunPhase,8.)+.212*pow(sunPhase,26.);
  let glint=pow(saturate(dot(rfl,f.sun.xyz)),92.);
  let bubbles=vec3f(.251,.329,.381)+scatter*beam;
  let white=smoothstep(.133,.707,.311*lines+.251*foam+.139*swell+.123*torn+.437*breakup);
  let color=mix(water,bubbles,.776*white)+scatter*(.812*glint+.0051);
  return vec4f(color,cover*(.462+.19*rim+.322*white));
}
// The larger spray droplets are moving lenses. Trace refraction at entry
// and exit, rejecting rays that land on foreground silhouettes. Smaller
// drops integrate the sun and sky over their full footprint instead.
fn freeDrop(v:Air,dir:vec3f,solar:vec3f,phase:f32,kind:f32)->vec4f{
  let seed=v.style.y;
  let uv=v.uv;
  let scatter=.016+.061*phase*phase+.383*pow(phase,22.);
  if(kind< -1.5){
    let cloud=noise(uv*3.91+3.4*seed);
    let debris=noise(uv*12.36+seed*61.+.296*cloud);
    let spot=.634*cloud+.53*debris;
    let alpha=square(1.-dot(uv,uv))*smoothstep(.169,.847,spot);
    return vec4f(vec3f(.224,.283,.319)+solar*scatter,alpha);
  }
  let clip=f.clip*vec4f(v.p,1.);
  let h=(v.h.xy-ndcToUv(clip.xy/clip.w)*f.screen.xy)*vec2f(1.,-1.);
  let radius=v.footprint;
  let large=smoothstep(1.12,5.51,radius);
  let age=max(0.,f.eye.w-v.style.z);
  let roll=TAU*seed+age*(32.4+64.8*seed);
  // Stretched drops oscillate about a sphere before they pinch apart.
  // The local y direction follows their actual projected path.
  let rib=sin(roll)*.231;
  let swell=cos(roll*.736)*.197;
  let drop=uv+large*vec2f(uv.x*(.379+rib+swell*uv.y)+.182*uv.y*uv.y*sin(roll),
                       uv.y*(.063-.414*rib)+.147*uv.x*uv.x*cos(roll));
  let r2=dot(drop,drop);
  let edge=1.-smoothstep(.287+.468*large,1.,r2);
  if(edge<.002){discard;}
  let w=sqrt(max(.0,1.-r2));
  let right=unit(vec3f(f.clip[0].x,f.clip[1].x,f.clip[2].x));
  let up=unit(cross(right,dir));
  let axis=unit(cross(dir,up));
  let film=h*(sqrt(r2)/max(.018,length(h)));
  let n=unit(film.x*axis+film.y*up-dir*w);
  let r=reflect(dir,n);
  let inside=refract(dir,n,.75019);
  let exitNormal=n-2.*inside*dot(inside,n);
  let through=refract(inside,-exitNormal,1.333);
  let frontFresnel=.0204+.9796*pow5(1.-w);
  let lens=1.-square(1.-frontFresnel);
  let power=mix(12.7,93.,large);
  let spec=pow(saturate(dot(r,f.sun.xyz)),power);
  let focal=pow(saturate(dot(through,f.sun.xyz)),power*.683);
  let mirror=mix(vec3f(.037,.063,.051),vec3f(.539,.642,.737),smoothstep(-.176,.158,r.y));
  var light=mix(vec3f(.048,.098,.087),vec3f(.386,.546,.639),smoothstep(-.264,.357,through.y));
  let available=max(1.-smoothstep(1.46,2.,f.eagle.y),max(f.dive.w,f.dive.x));
  if(large*available>.006){
    let at=f.clip*vec4f(through,0.);
    let screen=ndcToUv(at.xy/max(.066,at.w));
    let coverage=(1.-smoothstep(.432,.513,max(abs(screen.x-.5),abs(screen.y-.5))))*smoothstep(.077,.237,at.w);
    if(coverage>.001){
      let sample=clamp(screen,vec2f(.0),vec2f(.99989));
      let depth=viewDepth(textureLoad(front,vec2i(sample*f.screen.xy),0));
      let clear=smoothstep(-.028,.16,depth-clip.w);
      let beyond=textureSampleLevel(behindSpray,bilinear,sample,0.).rgb;
      light=mix(light,min(beyond,vec3f(2.94)),coverage*clear*large*available);
    }
  }
  let glints=spec*(.389+1.673*large)+focal*(.091+.73*large);
  // Sunlight focused by a spherical droplet peaks in a small
  // solid angle. Broaden the lobe as the footprint gets smaller.
  let pin=pow(saturate(dot(r,f.sun.xyz)),mix(33.,135.,large));
  let white=solar*(glints+pin*(2.18+2.419*large)+scatter*(.576-.384*large));
  let crown=pow(saturate(.5+.5*r.y),3.);
  let air=mix(light,mirror,lens)*(.882+.174*seed)+crown*vec3f(.109,.148,.179);
  let opacity=edge*mix(.941,clamp(.378+.54*lens+.291*glints+.181*seed,.0,.989),large);
  return vec4f(air+white,opacity);
}

// A moving pocket of air inside the water. The annulus outside the
// critical angle acts as a curved mirror, with a much more transparent
// centre. Large entrained pockets flatten, wobble and pinch apart.
fn airPocket(local:vec2f,size:f32,seed:f32,light:vec3f,direction:vec3f,axis:vec3f,up:vec3f)->vec4f{
  let large=smoothstep(.0027,.016,size);
  let phase=seed*61.83+f.eye.w*(13.18+seed*17.64);
  let tilt=sin(phase)*.249+sin(seed*781.7)*.287;
  let q=spin(local,tilt)*vec2f(1.07,1.087+large*(.493+.263*sin(phase*.73)));
  let s=cos(phase*1.311);
  let t=sin(phase*.89);
  let k=large*vec2f(.264*s*q.y+.108*t*(q.y*q.y-.52),.31*s*q.x*q.x+.113*t*q.x);
  let uv=q+k;
  let r=dot(uv,uv);
  if(r>1.11){return vec4f(0.);}
  let w=sqrt(max(.0,1.-r));
  let a=spin(uv+vec2f(.41*large*s*uv.x*uv.y,.143*t*large*uv.y),-tilt);
  let normal=unit(axis*a.x+up*a.y-direction*w);
  let ray=reflect(direction,normal);
  let d=dot(ray,submergedSun());
  let critical=smoothstep(.463,.589,r);
  let overhead=smoothstep(.411,.717,ray.y);
  let lightBand=exp(-87.*square(ray.y-.652));
  let sky=mix(vec3f(.011,.031,.034),vec3f(.224,.411,.471),overhead);
  let horizon=vec3f(.067,.125,.137)*lightBand;
  let cloud=vec3f(.051,.143,.149)*smoothstep(-.65,.147,ray.y);
  // Integrate the sky band and the specular flash over small pockets.
  // On a sub-pixel sphere the critical ring otherwise vanishes as soon
  // as its last sample misses the half-width annulus.
  let small=1.-smoothstep(.0017,.009,size);
  let spot=pow(saturate(d),38.-small*21.)+.74*pow(saturate(-d),122.-small*54.);
  let reflection=(sky+horizon+cloud)*(.593+.472*light.g)+light*(spot*1.43+.033);
  let edge=1.-smoothstep(.827,1.074,r);
  let ring=exp(-48.*square(r-.456));
  let opacity=saturate(critical*.806+spot+.056+.206*ring+small*.292);
  let average=vec3f(.123,.239,.262)+light*.125;
  return vec4f(mix(reflection,average,.417*small),edge*opacity);
}
fn bubbleImage(v:Air,dir:vec3f)->vec4f{
  let seed=v.style.y;
  let radius=v.style.z;
  let at=f.clip*vec4f(v.p,1.);
  let h=(v.h.xy-ndcToUv(at.xy/at.w)*f.screen.xy)*vec2f(1.,-1.);
  let uv=h*(length(v.uv)/max(.0001,length(h)));
  if(dot(uv,uv)>1.61){discard;}
  let right=unit(vec3f(f.clip[0].x,f.clip[1].x,f.clip[2].x));
  let up=unit(cross(right,dir));
  let axis=unit(cross(dir,up));
  let sun=submergedSun();
  let d=max(.0,-v.p.y);
  let q=v.p.xz+d*sun.xz/sun.y-prismCentre(sun);
  let xyz=vec3f((q*16.+vec2f(128.,192.))/320.,clamp((d-.096)/.409+.5,.5,11.5)/12.);
  let flux=textureSampleLevel(photonField,bilinear,xyz,0.).g;
  let beam=sunColor()*(f.sun.y/sun.y)*exp(-vec3f(.373,.196,.237)*d)*(.076+4.612*flux*flux);
  let clustered=smoothstep(.009,.027,radius);
  var body=airPocket(uv*(1.027+clustered*1.448),radius,seed,beam,dir,axis,up);
  if(clustered>.026){
    let count=u32(3.+seed*6.);
    for(var j=0u;j<count;j++){
      let r=fract(seed*137.527+f32(j)*.61803399);
      let size=.069+.197*r*r;
      let theta=f32(j)*2.458+seed*13.791+f.eye.w*(.827+.638*seed);
      let offset=vec2f(cos(theta),sin(theta))*(.347+.419*fract(r*13.7));
      let bead=airPocket((uv-offset)/size,radius*size,r,beam,dir,axis,up);
      let a=bead.w*clustered;
      body=vec4f(mix(body.rgb,bead.rgb,saturate(a/(.001+a+body.w*(1.-a)))),a+body.w*(1.-a));
    }
  }
  let dist=distance(v.p,f.eye.xyz);
  let fade=exp(-vec3f(.33,.164,.226)*dist);
  let col=mix(vec3f(.026,.089,.103),body.rgb,fade);
  return vec4f(col,body.a*(.964+.871*clustered));
}
