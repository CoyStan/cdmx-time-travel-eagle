// Ballistic droplets and soft, optically thin copal smoke. Signed extent
// separates the bright drop from the broad halo of atomised spray.
struct Particle{
  p:vec4f,   // spawn position, birth
  v:vec4f,   // initial velocity, lifetime
  style:vec4f // cross section, intensity, seed, plume
}
@group(1) @binding(0) var<storage,read> particles:array<Particle>;
@group(1) @binding(1) var front:texture_depth_2d;
struct Air{
  @builtin(position) h:vec4f,
  @location(0) uv:vec2f,
  @location(1) p:vec3f,
  @location(2) prior:vec4f,
  @location(3) style:vec4f,
  @location(4) @interpolate(flat) footprint:f32,
}
fn flightPoint(p:Particle,t:f32)->vec3f{
  let drag=select(1.21+1.92*p.style.z,2.23+2.817*(1.-p.style.z),p.style.w<0.);
  let advance=(1.-exp(-drag*t))/drag;
  let gravity=9.81*(t-advance)/drag;
  return p.p.xyz+p.v.xyz*advance-vec3f(0.,gravity,0.);
}
fn bubblePoint(p:Particle,t:f32)->vec3f{
  let drag=5.41+3.41*p.style.z;
  let fwd=(1.-exp(-drag*t))/drag;
  let lift=(t-fwd)*(.473+1.317*p.style.z);
  let curl=vec2f(sin(17.*t+TAU*p.style.z),cos(23.*t-14.*p.style.z))*.105*t;
  return p.p.xyz+p.v.xyz*fwd+vec3f(curl.x,lift,curl.y);
}
fn shed(p:Particle,uv:vec2f,t:f32)->vec4f{
  let wood=p.style.w>4.5&&p.style.w<9.5;
  let seed=p.style.z;
  let phase=TAU*seed+t*(6.12+9.12*seed);
  let heading=vec2f(sin(phase),cos(phase));
  let roll=phase*1.54+1.42*cos(.69*phase);
  let wide=vec3f(heading.y,0.,-heading.x);
  let tall=vec3f(heading.x*sin(roll),cos(roll),heading.y*sin(roll));
  let area=dot(cross(tall,wide),f.sun.xyz);
  let width=select(.366+.195*seed,select(.049,.313+.581*fract(seed*11.71),p.style.w==9.),wood);
  let offset=(wide*uv.x*width+tall*uv.y)*p.style.x;
  let drag=select(3.296+1.96*seed,select(1.213,2.97,p.style.w==8.),wood);
  let advance=(1.-exp(-drag*t))/drag;
  let settle=(t-advance)/drag;
  let flutter=select(saturate(t*6.)*.074,0.,wood);
  let drift=wide*flutter+vec3f(.78*settle*drag,flutter*cos(roll)-9.81*settle,.32*settle*drag);
  return vec4f(p.p.xyz+p.v.xyz*advance+drift+offset,area);
}
fn plume(origin:vec3f,t:f32,r:f32,seed:f32)->vec3f{
  let wind=t*t*(11.2+5.4*sin(.61*seed));
  let whirl=.186*t+1.67*t*t;
  let rise=t*(12.86-4.39*t);
  let dx=whirl*(.41*cos(seed*5.+t*9.)+.19*sin(t*22.+seed))+.42*wind;
  let dz=whirl*sin(seed*3.+t*7.)+.197*wind;
  return origin+r*vec3f(dx,rise,dz);
}
// A crown of thin accelerated water. Adjacent sectors evaluate the
// same edge at both simulation times. Focus the outward fan on the
// direction in which the body fell, away from the timber rail.
fn swellSheet(p:Particle,st:vec2f,t:f32)->vec3f{
  let a=st.x;let h=st.y;
  let lateral=p.v.xz;
  let salt=p.style.z*TAU;
  let petal=.476*sin(a*5.+salt)+.229*cos(9.*a-.7*salt)+.203*sin(17.*a+salt*.3)+.112*cos(31.*a+salt*2.1);
  let flank=cos(a);
  let normal=vec2f(cos(a)*lateral.x-sin(a)*lateral.y,sin(a)*lateral.x+cos(a)*lateral.y);
  let release=.018*(.91-petal);
  let age=max(0.,t-release);
  let power=p.v.y;
  let lift=power*(2.731+.731*petal+.313*flank);
  let drag=3.779;
  let advance=(1.-exp(-drag*age))/drag;
  let arc=lift*advance-9.81*(age-advance)/drag;
  let crown=.254+.047*flank+.036*petal;
  let wave=sin(11.*h+9.2*age+petal*3.81+salt)*.023;
  let spread=(.757+.445*h+.153*petal)*advance+.047*h*h-.039*sin(3.04*h)+wave;
  let drift=lateral*advance*(1.548+.211*h);
  let xz=p.p.xz+power*normal*(crown+spread)+drift;
  let y=p.p.y-.042+.053*h+max(-.078,arc)*h*mix(.591,1.,smoothstep(-1.,.3,flank));
  return vec3f(xz.x,y,xz.y);
}
// A ribbon of entrained water. The crest travels ballistically. At
// first it is joined to a slower patch on the lake. The whole sheet
// then peels free and stretches out behind the rising lip.
fn lipPoint(p:Particle,uv:vec2f,t:f32)->vec3f{
  let seed=p.style.z;
  let q=uv.x;
  let h=uv.y;
  let wall=1.-h;
  let phase=seed*17.18+4.86*h+t*8.701;
  let angle=seed*3.78+.539*sin(phase);
  let across=vec2f(cos(angle),sin(angle));
  let spread=p.style.y*(1.-h*.626)*(.718+.474*sin(phase*2.37)+.383*h);
  let shear=spread*(q+.539*sin(phase*1.83));
  let age=max(.0,t-wall*(.074+.061*seed));
  let drag=2.42+seed*1.271;
  let wind=(1.-exp(-drag*t))/drag;
  let peel=(1.-exp(-drag*age))/drag;
  let arc=(t-wind)/drag;
  let inner=wind*(.361+.428*seed);
  let curl=mix(inner,wind,smoothstep(.0,.963,h))+.149*q*wind;
  let side=p.p.xz+p.v.xz*curl+across*shear;
  let tall=mix(peel,wind,(.737+.263*h)*h);
  let height=p.p.y+(.943+.212*q*sin(phase))*p.v.y*tall-9.81*arc-.067*wall;
  return vec3f(side.x,height,side.y);
}
@vertex fn air(@builtin(instance_index) i:u32,@builtin(vertex_index) v:u32)->Air{
  var out:Air;
  out.h=vec4f(-2.,-2.,0.,1.);
  let p=particles[i];
  let corner=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[v];
  let now=f.eye.w;
  var center=vec3f(0.);var prior=center;var line=vec3f(0.);
  let seed=p.style.z;
  var opacity=p.style.y;
  var radius=p.style.x;
  var kind=p.style.w;
  if(kind< -2.5){
    let t=now-p.p.w;
    if(t<0.||t>p.v.w){return out;}
    if(kind< -3.5){
      let uv=vec2f(corner.x,(p.style.x+.5*(corner.y+1.))/7.);
      let point=lipPoint(p,uv,t);
      out.p=point;
      out.uv=uv;
      out.h=f.clip*vec4f(point,1.);
      out.prior=f.previous*vec4f(lipPoint(p,uv,max(0.,t-f.screen.w)),1.);
      out.style=vec4f(smoothstep(.0,.018,t)*(1.-smoothstep(.072,.248,t)),seed,t,kind);
      return out;
    }
    let st=(p.style.xy+.5*(corner+1.))*vec2f(TAU/72.,1./3.);
    let point=swellSheet(p,st,t);
    out.p=point;
    out.uv=st;
    out.h=f.clip*vec4f(point,1.);
    out.prior=f.previous*vec4f(swellSheet(p,st,max(0.,t-f.screen.w)),1.);
    let fade=smoothstep(.0,.048,t)*(1.-smoothstep(.182,.476,t));
    out.style=vec4f(fade,seed,t,kind);
    return out;
  }
  if(kind==4.||kind==5.||kind==8.||kind==9.||kind==10.){
    let t=now-p.p.w;
    if(t<0.||t>p.v.w){return out;}
    let point=shed(p,corner,t);
    let h=f.clip*vec4f(point.xyz,1.);
    out.h=h;
    out.uv=corner;
    out.p=point.xyz;
    out.prior=f.previous*vec4f(shed(p,corner,max(0.,t-f.screen.w)).xyz,1.);
    let fade=smoothstep(.185,.518,h.w)*(1.-smoothstep(.73,1.,t/p.v.w));
    out.style=vec4f(opacity*fade,seed,point.w,kind);
    return out;
  }else if(kind==7.){
    let t=now-p.p.w;
    if(t<0.||t>p.v.w||f.eye.y>.17){return out;}
    center=bubblePoint(p,t);
    if(center.y>0.){return out;}
    prior=bubblePoint(p,max(0.,t-f.screen.w));
    line=bubblePoint(p,t+.0011);
    let depth=distance(f.eye.xyz,center);
    opacity*=smoothstep(.08,.48,depth)*(1.-smoothstep(3.,8.,depth));
    opacity*=smoothstep(.0,.024,-center.y)*(1.-smoothstep(.54,1.,t/p.v.w));
    radius*=.687+.65*smoothstep(0.,.23,t);
  }else if(kind<=0.){
    let t=now-p.p.w;
    if(t<0.||t>p.v.w||radius==0.){return out;}
    center=flightPoint(p,t);
    // Gravity is measured from the moving crest at take-off. Actual
    // wave intersection is still resolved by the depth attachment.
    let above=select(center.y,center.y-p.p.y,kind<0.);
    if(above<-.097){return out;}
    prior=flightPoint(p,max(0.,t-f.screen.w));
    let exposure=select(.00281,.00197,kind<0.);
    line=flightPoint(p,t+exposure);
    opacity*=smoothstep(-.088,-.012,above)*(1.-smoothstep(.54,1.,t/p.v.w));
    if(kind< -1.5){
      radius*=.723+3.1*t;
      opacity*=1.-smoothstep(.0,.192,t);
    }
  }else if(kind==1.){
    return plumeBounds(p,corner);
  }else if(kind==6.){
    return dustBounds(p,corner);
  }else if(kind>2.5){
    let d=distance(f.eye.xyz,p.p.xyz);
    if(d>69.){return out;}
    center=p.p.xyz+radius*vec3f(.311,2.377,.173);
    prior=center-vec3f(.073,.396,.042)*f.screen.w;
    line=center;
    opacity*=(1.-smoothstep(39.,68.,d))*smoothstep(.217,.799,d);
    radius*=3.31;
  }else{
    let pulse=crackle(p.p.xyz);
    center=p.p.xyz+radius*vec3f(0.,.382,0.);
    prior=center;line=center;
    opacity*=.956+.061*pulse;
    radius*=1.083;
  }
  let h=f.clip*vec4f(center,1.);
  if(h.w<=.039||any(abs(h.xy)>h.ww+radius*5.)){return out;}
  let dir=f.clip*vec4f(line,1.);
  let back=f.previous*vec4f(prior,1.);
  var travel=(dir.xy/dir.w-h.xy/h.w)*.5*f.screen.xy;
  // The exposure follows the pilot. A bead flying with a wing has
  // less apparent travel than a bead falling into the wake behind it.
  if(kind<=0.&&(f.optic.w<=.0||f.screen.w<=.001)){travel=vec2f(0.);}
  if(kind<=0.&&back.w>.061&&f.optic.w>.0&&f.screen.w>.001){
    let elapsed=clamp(f.screen.w,.003,.067);
    let track=.5*(h.xy/h.w-back.xy/back.w)-vec2f(1.,-1.)*f.jitter.xy;
    let stamp=select(.963,.673,kind<0.)*min(elapsed*.151,f.post.z/60.);
    let exposure=track*f.screen.xy*(stamp/elapsed);
    let valid=smoothstep(.002,elapsed,max(.0,now-p.p.w));
    travel=mix(travel,exposure,.833*valid);
  }
  let reach=length(travel);
  let u=select(vec2f(0.,1.),travel/max(.001,reach),reach>.01);
  let w=vec2f(-u.y,u.x);
  let near=select(h.w,max(.041,h.w-radius*.786),kind>1.5);
  let pixels=radius*f.optic.x/near;
  let crossSection=max(.687,pixels);
  let lengthPx=select(crossSection+min(reach*.5,crossSection*4.1),crossSection,kind>0.);
  if(kind<=0.){
    opacity*=pow(crossSection/lengthPx,.643);
    out.footprint=pixels;
  }
  let offset=(u*corner.y*lengthPx+w*corner.x*crossSection)*2./f.screen.xy;
  out.h=vec4f(h.xy+h.w*offset,h.zw);
  if(kind>1.5){
    let depth=f.optic.y*(f.optic.z-near)/(near*(f.optic.z-f.optic.y));
    out.h.z=h.w*saturate(depth);
  }
  out.uv=corner;
  out.p=center;
  out.prior=vec4f(back.xy+back.w*offset,back.zw);
  out.style=vec4f(opacity*min(1.,pixels/.687),seed,select(p.p.w,p.style.x,kind>1.5),kind);
  return out;
}
// March the actual chamber of each fire in 3D. The density field
// narrows with height and rises faster up the hot centre. All views
// see the same tongues of flame at the same moment.
fn sparkNoise(p:vec3f)->f32{
  let cell=floor(p.y);
  let xz=p.xz+vec2f(17.7,43.1)*cell;
  return mix(noise(xz),noise(xz+vec2f(17.7,43.1)),smoothstep(0.,1.,fract(p.y)));
}
fn combustion(a:Air,r2:f32,limit:f32)->vec4f{
  let k=a.style.z;
  let origin=a.p-vec3f(0.,.382*k,0.);
  let pulse=crackle(origin);
  let t=f.eye.w;
  let seed=a.style.y;
  let ray=unit(projectBack(a.h.xy/f.screen.xy,0.)-f.eye.xyz);
  let delta=(a.p-f.eye.xyz)/k;
  let near=dot(delta,ray);
  let root=near*ray-delta+vec3f(0.,.382,0.);
  let depth=max(.0,near*k);
  if(near-.93>limit/k){return vec4f(0.);}
  let reach=(1.-smoothstep(41.,85.,depth))*f.hearth.y;
  let flare=exp(-7.819*r2)*(1.-smoothstep(.219,.97,r2));
  let halo=vec3f(1.46,.27,.007)*flare*.014;
  var value=halo;
  var mass=.035*flare;
  let blur=1.-reach;
  if(reach>0.){
    let samples=select(9u,17u,depth<13.);
    let step=1.86/f32(samples);
    let jitter=ig(floor(a.h.xy)+f.sun.w%16.);
    for(var j=0u;j<samples;j++){
      let dist=-.93+(f32(j)+jitter)*step;
      if(near+dist>limit/k){break;}
      let p=root+ray*dist;
      if(p.y<-.048||p.y>1.298){continue;}
      let h=p.y+.042;
      let drift=vec2f(.104+.073*pulse,.03)*h*h;
      let curl=vec2f(sin(11.3*h-t*10.4+seed),cos(h*6.4-t*13.1+seed))*(.061+.041*h);
      let v=p.xz-curl-drift;
      let radius=length(v);
      let width=.473-h*.286;
      if(radius>width+.121){continue;}
      let domain=vec3f(v.x,p.y*.786-t*1.331,v.y);
      let slow=sparkNoise(domain*vec3f(6.18,3.63,6.18)+seed);
      let fast=sparkNoise(domain*vec3f(19.1,9.71,19.1)+vec3f(1.7,t*.316,-3.)*seed);
      let folds=sparkNoise(domain*vec3f(39.1,21.52,39.1)+seed*2.);
      let shape=.636*slow+.264*fast+.1*folds;
      let column=1.-radius/(.379-.158*h);
      let fuel=shape*1.27+column*.295+.039*pulse-.347*h-.23;
      let thick=smoothstep(.251,.524,fuel)*(1.-smoothstep(width-.156,width+.079,radius))*smoothstep(-.048,.051,p.y);
      let absorb=1.-exp(-step*thick*3.314);
      let ember=mix(vec3f(1.211,.084,.003),vec3f(5.4,.77,.034),smoothstep(.32,.561,fuel));
      let color=mix(ember,vec3f(10.38,4.17,.53),smoothstep(.577,.912,fuel));
      let add=(1.-mass)*absorb;
      value+=color*add;
      mass+=add;
      if(mass>.975){break;}
    }
  }
  if(blur>.0&&near<limit/k){
    let q=a.uv;
    let hot=exp(-6.3*(2.74*q.x*q.x+square(q.y+.148)));
    value=mix(value,vec3f(4.8,1.461,.081)*hot+halo,blur);
    mass=mix(mass,.76*hot+.039*flare,blur);
  }
  return vec4f(value/max(.003,mass),mass);
}
// Accumulate hot vapour in the ray segment from the eye to the nearest
// solid. Shear grows with height. The field ascends faster at the centre
// of the vessel and curls outward around the slower edges.
fn steam(v:Air,sceneDistance:f32,phase:f32)->vec4f{
  let t=f.eye.w;
  let scale=v.style.z;
  let seed=v.style.y;
  let dir=unit(projectBack(v.h.xy/f.screen.xy,0.)-f.eye.xyz);
  let eye=(f.eye.xyz-v.p)/scale;
  let closest=-dot(dir,eye);
  let d=length(eye)*scale;
  let a=eye+dir*closest;
  let l2=10.1-dot(a,a);
  if(l2<0.){return vec4f(0.);}
  let halfLen=sqrt(l2);
  let near=max(-halfLen,-closest+.002);
  let far=min(halfLen,sceneDistance/scale-closest);
  if(far<=near){return vec4f(0.);}
  let steps=select(5u,11u,d<8.);
  let step=(far-near)/f32(steps);
  let jitter=ig(v.h.xy+f.sun.w%8.);
  var tau=0.;
  var sparkle=0.;
  let drift=vec2f(.137,.044)+.041*vec2f(cos(t*1.07+seed),sin(t*.72+seed));
  let up=t*2.731;
  for(var j=0u;j<steps;j++){
    let h=near+step*(f32(j)+jitter);
    let p=a+dir*h+vec3f(.311,2.377,.173);
    if(p.y<.0||p.y>5.18){continue;}
    let rise=p.y*.176;
    let domain=p.y-up;
    let vapour=vec2f(cos(domain*1.361+seed),sin(domain*.773-seed))*(.088+.18*rise);
    let offset=p.xz-drift*(p.y*.496+.211*p.y*p.y)-vapour;
    let outer=dot(offset,offset);
    if(outer>2.23+.87*rise){continue;}
    let radius=sqrt(outer);
    let shift=domain*.686+.22*radius;
    let twist=spin(offset,domain*.17);
    let q=vec3f(twist+seed,shift+seed*.44);
    let swirl=sparkNoise(q*1.514);
    let fold=sparkNoise(q*3.41-vec3f(.16,.27,.38)*t+swirl*.617);
    var fibre=.48;
    if(d<12.){fibre=sparkNoise(q*7.39+fold*.86);}
    let mass=.449*swirl+.369*fold+.182*fibre;
    let dissipate=(1.-smoothstep(.45,5.18,p.y))*smoothstep(-.01,.439,p.y);
    let curve=1.-smoothstep(.176,.968+.49*rise,radius+.357*(.5-swirl));
    let density=(.034+1.47*smoothstep(.432,.761,mass))*dissipate*curve;
    tau+=step*density;
    sparkle+=step*density*fold;
  }
  let opacity=1.-exp(-tau*.374);
  let glint=sparkle/(.031+tau);
  let sun=visibility(midSun,shadowCoord(1u,v.p,vec3f(0.,1.,0.),.061),1.67);
  let radiance=vec3f(.323,.387,.443)+(.163+.669*pow(phase,11.)+.067*glint)*sunColor()*(.12+.88*sun);
  return vec4f(radiance,.82*opacity);
}
// Tiny moving mirrors integrate over a broad piece of sky. Retain
// the position of the solar highlight separately in the direct lobe.
fn spraySky(r:vec3f)->vec3f{
  let sky=skySpectrum(r);
  let horizon=smoothstep(-.411,.193,r.y);
  if(f.sun.y>.6){
    return mix(vec3f(.129,.171,.163),.728*sky+.731*measuredUpper(r),horizon);
  }
  let overhead=textureSampleLevel(panorama,envFilter,skyPath(r,f.eye.xyz),6.33).rgb;
  return mix(vec3f(.129,.171,.163),.71*sky+.68*overhead,horizon);
}
struct Mist { @location(0) color:vec4f,@location(1) motion:vec4f }
@fragment fn atmosphere(v:Air)->Mist{
  shadowPixel=v.h.xy;
  // Constant per sprite, but perspective interpolation can fall just
  // either side of the integer and turn a bubble into a wood chip.
  let kind=round(v.style.w);
  let surfaceNormal=cross(dpdx(v.p),dpdy(v.p));
  if(kind==1.){return incense(v);}
  if(kind==6.){return powder(v);}
  let uv=v.uv;
  let r2=dot(uv,uv);
  if(r2>1.&&kind<3.5&&kind> -2.5){discard;}
  let seed=v.style.y;
  let life=v.style.x;
  let dir=unit(v.p-f.eye.xyz);
  let phase=saturate(dot(dir,f.sun.xyz));
  // All surface particles at this fragment share a single cascaded
  // shadow query. Plumes and submerged air have their own integration.
  var vis=1.;
  if(kind<.5||(kind>3.5&&kind!=7.)){vis=shadow(v.p,vec3f(0.,1.,0.),false);}
  var alpha=life;var rgb=vec3f(0.);
  if(kind==7.){
    let bubble=bubbleImage(v,dir);
    rgb=bubble.rgb;alpha*=bubble.a;
  }else if(kind< -2.5){
    if(kind< -3.5){
      let film=drawnWater(v,dir,phase,surfaceNormal,vis);
      if(film.w*alpha<.001){discard;}
      let motion=ndcToUv(v.prior.xy/max(.0001,v.prior.w))-v.h.xy/f.screen.xy;
      return Mist(vec4f(film.rgb,film.w*alpha),vec4f(motion,v.prior.w,film.w*alpha));
    }
    // The fast edge frays into rivulets. At the base, small entrained
    // bubbles whiten the folds. Use the actual sun and underlying sky.
    let angle=uv.x;let height=uv.y;let age=v.style.z;
    let along=vec2f(sin(angle),cos(angle));
    let root=along*(6.73+1.424*height)+seed*16.;
    let zip=noise(root);
    let scale=v.p.xz+v.p.y*vec2f(.703,-.88);
    let filament=noise(root*2.7+height*2.97+age*.631);
    let pieces=noise(root*8.5+vec2f(height*14.9-2.36*age,2.91*age));
    let fragments=noise(scale*116.7+pieces*2.9);
    let lace=.213*zip+.227*filament+.32*pieces+.24*fragments;
    let broken=smoothstep(.096,.426,age);
    let holes=smoothstep(.418,.626,lace+.384*(.511-height)-.17*broken);
    let edge=smoothstep(.03,.311,1.-height+.18*(filament-.59))*smoothstep(-.013,.033,v.p.y);
    if(holes*edge<.002){discard;}
    let solar=sunColor()*vis;
    let water=unit(surfaceNormal);
    let pattern=vec3f(zip-.5,filament-.5,fragments-.5);
    let n=unit(water+pattern*.681);
    let reflection=reflect(dir,n);
    let rim=pow5(1.-abs(dot(n,dir)));
    let glint=pow(saturate(dot(reflection,f.sun.xyz)),86.);
    let thin=.047+.074*pow(phase,8.)+.164*pow(phase,24.);
    let aerated=smoothstep(.36,.703,lace+.319*height-.185*zip+.043*broken);
    let dark=mix(vec3f(.026,.083,.083),vec3f(.217,.331,.4),.51+.47*pattern.z);
    let sky=min(vec3f(1.5),spraySky(reflection))*(.31+.69*vis);
    let film=mix(dark,sky,.214+.468*rim);
    let foam=vec3f(.233,.319,.354)+solar*thin;
    rgb=mix(film,foam,.77*aerated)+solar*(glint*1.16+thin*.137);
    alpha*=holes*edge*(.251+.312*aerated+.148*rim);
  }else if(kind==10.){
    // A folded ray floret. Taper at the root and round off the broad
    // upper edge around two small lobes. Thin petals transmit sunlight.
    let along=uv.y*.5+.5;
    let centre=uv.x+.134*uv.y*uv.y-.083;
    let broad=.193+.793*smoothstep(.0,.737,along);
    let lobes=.941-.193*centre*centre+.063*sin(9.47*centre);
    let edge=max(abs(centre)-broad,uv.y-lobes);
    alpha*=1.-smoothstep(-.16,.047,edge);
    if(alpha<.008){discard;}
    let fold=.91+.089*sin(centre*9.17+seed+2.3*uv.y);
    let base=mix(vec3f(.753,.098,.003),vec3f(.99,.576,.027),seed);
    let dye=base*fold*(.49+.56*smoothstep(.014,.83,along));
    let light=vis;
    rgb=dye*(vec3f(.403,.416,.396)+sunColor()*light*(.126+.24*abs(v.style.z)+.148*phase));
  }else if(kind>3.5){
    let wood=kind>4.5;
    let tile=floor(seed*7.999);
    let base=vec2f(.2*(tile%5.),select(.5,0.,tile>=5.));
    let st=base+vec2f(.1,.25)+vec2f(.098,.247)*uv;
    let level=clamp(log2(68.*distance(v.p,f.eye.xyz)/f.optic.x),0.,4.);
    let paint=textureSampleLevel(atlas,repeatTex,st,16,level);
    var edge=select(smoothstep(.17,.66,paint.a),1.-smoothstep(.64,1.,abs(uv.x+.28*uv.y)),wood);
    var bevel=0.;
    if(kind==9.){
      // A flake of plaster has an uneven broken rim and a chalky
      // inner face. The visible edge turns with the sunlit face.
      let face=fract(vec3f(17.73,29.97,51.13)*seed)-.5;
      let a=abs(uv.x+uv.y*face.x*.83);
      let b=abs((.54*uv.x-.78*uv.y)+face.y*.37);
      let c=abs((.63*uv.x+.71*uv.y)+face.z*.48);
      let corner=abs(.831*uv.x-.29*uv.y+face.x*.53);
      let hull=max(max(a,b),max(c,max(.972*abs(uv.y),corner)));
      edge=1.-smoothstep(.859,1.,hull+.109*face.x);
      bevel=smoothstep(.687,.892,hull)*clamp(.713*uv.y+(.83*face.z-.273)*uv.x,-.92,.92);
    }
    alpha*=edge;
    if(alpha<.008){discard;}
    let tint=mix(vec3f(.37,.71,.39),vec3f(1.02,.87,.39),seed*seed);
    let straw=mix(vec3f(.202,.088,.027),vec3f(.652,.389,.121),seed);
    let core=mix(vec3f(.204,.105,.058),vec3f(.637,.522,.395),seed);
    let lime=core*(.773+.27*abs(v.style.z)+.677*bevel);
    let fibre=select(vec3f(.118,.062,.027),straw,kind==8.);
    let albedo=select(tint*paint.rgb,select(fibre,lime,kind==9.),wood);
    let light=vec3f(.333,.397,.446)+vis*sunColor()*(.073+.276*abs(v.style.z)+.23*phase*phase);
    rgb=albedo*light;
  }else if(kind<.5){
    let solar=sunColor()*vis;
    let spray=freeDrop(v,dir,solar,phase,kind);
    rgb=spray.rgb;alpha*=spray.a;
  }else{
    let depth=textureLoad(front,vec2i(v.h.xy),0);
    let limit=distance(f.eye.xyz,projectBack(v.h.xy/f.screen.xy,depth));
    if(kind>2.5){
      let vapor=steam(v,limit,phase);
      alpha*=vapor.w;rgb=vapor.xyz;
    }else{
      let hot=combustion(v,r2,limit);
      alpha=clamp(alpha*hot.a,0.,1.);rgb=hot.rgb;
    }
  }
  if(kind>1.5&&kind<3.5){alpha*=1.-smoothstep(.731,.974,r2);}
  if(alpha<.001){discard;}
  let delta=ndcToUv(v.prior.xy/max(.0001,v.prior.w))-v.h.xy/f.screen.xy;
  return Mist(vec4f(rgb,alpha),vec4f(delta,v.prior.w,alpha));
}
