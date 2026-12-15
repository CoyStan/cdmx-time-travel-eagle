// A single up-looking light field serves the eye, the lake and the
// highlights on everything in between. Radiance is premultiplied by
// opacity. The astronomical disc remains analytic at full resolution.
@group(1) @binding(0) var cumulus:texture_3d<f32>;
@group(1) @binding(1) var parcel:sampler;
@group(1) @binding(2) var illumination:texture_storage_2d<rgba8unorm,write>;

@group(1) @binding(3) var eddy:texture_3d<f32>;
fn cloudPhase(mu:f32,g:f32)->f32{
  return (.25/PI)*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
}
fn skyTransfer(x:vec3f)->vec3f{
  return select(1.055*pow(max(vec3f(0.),x),vec3f(1./2.4))-.055,12.92*x,x<vec3f(.0031308));
}
// Follow a low-discrepancy sequence through the rotating sky.
// Reuse half of the longitudes for two more frames at High.
// Every position on the survey grid gets a direct ray.
// A cut takes a complete fresh survey of the hemisphere.
@group(1) @binding(4) var raster:texture_storage_2d<rgba16float,write>;
@group(1) @binding(5) var retained:texture_2d<f32>;
fn phaseOffset()->vec2u{
  let n=u32(f.drift.w)&7u;
  let q=(n&1u)^((n>>1u)&1u);
  let b=(n&1u)^(n>>2u);
  return vec2u(select(2u*q+b,q,f.focus.w>=2.),n&1u);
}
fn rayDirection(cell:vec2f)->vec3f{
  let a=((cell.x-4.)/2048.-.5)*TAU;
  let y=saturate((cell.y-4.)/576.);
  let pitch=.074+1.49679633*(.468*y/(1.-.532*y));
  let h=sin(pitch);
  let w=cos(pitch);
  let heading=skyHeading(f.clip);
  let k=heading.z;
  let extent=1./(1.+k*cos(a));
  let right=sin(a)*sqrt(1.-k*k)*extent;
  let front=(cos(a)+k)*extent;
  let az=heading.xy*front+vec2f(-heading.y,heading.x)*right;
  return vec3f(az.x*w,h,az.y*w);
}
// High ice sits behind the moving bank. Add its in-scatter and
// transmission here so the lake, rough masonry and photographed sky
// see exactly the same sky, including the fine structure of the plate.
// Remove the photographed solar lobe first. The live sun has its own
// direction and analytical disc.
fn iceLayer(d:vec3f,day:bool,ct:f32)->vec4f{
  let uv=skyPath(d,skyStation(f.eye.xyz,f.eye.w));
  let plate=textureSampleLevel(panorama,envFilter,uv,.687).rgb;
  let old=vec3f(-.43715,.17342,-.88251);
  let dist=length(d-old);
  let angle=select(vec2f(.174,.51),vec2f(.128,.535),day);
  let flare=1.-smoothstep(angle.x,angle.y,dist);
  let offset=select(vec2f(-.281,-.023),vec2f(-.263,-.029),day);
  let other=textureSampleLevel(panorama,envFilter,uv+offset,select(.94,1.31,day)).rgb;
  let sky=mix(plate,other,flare);
  let air=clearDome(d);
  if(day){
    let ice=smoothstep(.066,.273,sky.r-.407*sky.b)*smoothstep(.083,.269,d.y);
    let cloud=vec3f(.919,.953,1.04)*(.218+1.93*sky.g);
    let haze=ct*ct;
    let body=cloud*(.93+.35*haze)+air*(.243+.478*pow(haze,23.));
    return vec4f(body,ice*.177);
  }
  let ice=smoothstep(.057,.243,sky.r-.373*sky.b)*smoothstep(.074,.198,d.y);
  let coverage=pow(ct,7.);
  let wet=mix(vec3f(.719,.749,.839),vec3f(1.233,.964,.697),coverage);
  let body=wet*(.207+1.222*sky.g)+air*(.329+.523*coverage);
  return vec4f(body,ice*.264);
}
// The angular width increases as droplets scatter the beam several
// times. Keep the diffuse return in shadow distinct from the narrow
// forward lobe. Use the same incident light on a roof as in its sky.
fn dropletPhase(mu:f32)->vec2f{
  let halo=.189*cloudPhase(mu,.618)+.752*cloudPhase(mu,.831)+.059*cloudPhase(mu,-.29);
  let second=.621*cloudPhase(mu,.54)+.379*cloudPhase(mu,-.104);
  return vec2f(halo,second);
}
fn rainSource(optical:vec4f,phase:vec2f,powder:f32,day:bool,sun:vec3f,detail:f32,below:f32)->vec3f{
  let T=optical.y;
  let beam=T*T*mix(.479,1.,T);
  let sky=optical.w;
  let rim=optical.z;
  let crown=sky*sky;
  // Lateral diffusion from bright inclines, then a much weaker
  // isotropic lobe from the interior of the bank.
  let single=phase.x*beam;
  let second=phase.y*(.424*T+.144*beam+.056*rim*rim);
  let fill=.0213*rim*rim+.0111*T*rim+.0107*crown;
  let bounced=(second+fill)*select(.8,1.06,day);
  let diffuse=select(vec3f(.289,.441,.819),vec3f(.221,.431,.924),day);
  let ambient=diffuse*((.098+.384*sky+.21*crown)*(.61+.73*detail));
  let ground=select(vec3f(.11,.092,.106),vec3f(.203,.194,.218),day);
  let lifted=ambient+ground*(.19+.163*below);
  return lifted+sun*(powder*(single*(.733+.56*detail)+bounced));
}
fn integrate(cell:vec2f)->vec4f{
  let d=rayDirection(cell);
  let h=d.y;
  let eye=f.eye.xyz;
  let start=STORM_BASE-eye.y;
  let distanceToDeck=max(0.,start)/max(.018,h);
  if(h<.052||start<.1||distanceToDeck>5900.){
    return vec4f(0.,0.,0.,1.);
  }
  let mu=clamp(dot(d,f.sun.xyz),-1.,1.);
  let day=f.sun.y>.6;
  let phase=dropletPhase(mu);
  let fringe=pow(saturate(mu),19.);
  let sun=sunSpectrum()*f.params.y;
  let first=stormCoordinate(eye.xz+d.xz*distanceToDeck);
  // At a shallow angle each sample covers much more horizontal
  // distance. March by path length. Spend the dense samples in the
  // visible part of the sky and its mirror about the lake normal.
  let face=unit(projectBack(vec2f(.5),.00025)-eye);
  let visible=dot(vec3f(d.x,abs(d.y),d.z),vec3f(face.x,abs(face.y),face.z));
  let facing=smoothstep(-.083,.58,visible);
  let steps=u32(ceil((23.+38.*(1.-smoothstep(.108,.59,h))+.391/h)*(.383+.763*facing)));
  let interval=STORM_DEPTH/(h*f32(steps));
  let delta=vec3f(d.xz*interval/STORM_SPAN,1./f32(steps));
  // Stratify the ray without locking the sample planes to the
  // camera's elevation. Longitude and elevation index a stable cone.
  let advect=vec3f(-.000831,.00211,-.002431)*f.eye.w;
  var jitter=ig(cell+(f.drift.w%32.)*vec2f(1.71,3.104));
  var q=vec3f(first,0.)+delta*(.184+.632*jitter);
  var light=vec3f(0.);
  var remaining=1.;
  for(var i=0u;i<steps;i++){
    let medium=textureSampleLevel(cumulus,parcel,q,0.);
    jitter=fract(jitter+.7548777);
    if(medium.x>.009){
      // Erode the fringe at a different scale from the source column.
      // Sink the dark entrained air and entrain smaller bright wisps
      // into the advancing edge. Preserve the broad projected density.
      let swirl=textureSampleLevel(eddy,parcel,q*vec3f(14.,14.,1.75)+advect,0.);
      let small=textureSampleLevel(eddy,parcel,q*vec3f(43.,43.,5.375)
                         +vec3f(swirl.ba*.068,swirl.x*.041)+advect*2.23,0.);
      let shape=dot(swirl.xy,vec2f(.493,.241))+dot(small.xy,vec2f(.186,.08));
      let edgeWeight=1.-smoothstep(.217,.636,medium.x);
      let density=max(.0,medium.x-.037+(shape-.472)*(.263+.387*edgeWeight));
      let extinction=.0811*density;
      let screen=1.-exp(-11.71*density);
      let powder=.288+.712*screen;
      let slab=exp(-extinction*interval);
      let corona=fringe*medium.y*edgeWeight*.072*(.733+.611*small.x);
      let incident=rainSource(medium,phase,powder,day,sun,shape,1.-q.z)+sun*corona;
      light+=incident*(remaining*(1.-slab));
      remaining*=slab;
      if(remaining<.009){break;}
    }
    q+=delta*(.872+.256*jitter);
  }
  let gap=1.-remaining;
  // The eye already integrates extinction up to the base. Include
  // the residual above that depth inside the broken layer only.
  let column=1.-exp(-distanceToDeck*select(.000058,.000021,day));
  let horizon=select(vec3f(.601,.683,.843),vec3f(.507,.773,1.181),day);
  let air=horizon+sun*min(.22,cloudPhase(mu,.73)*.113);
  let airLight=mix(light,gap*air,column);
  let blend=select(1.,.366,day)*smoothstep(.074,.164,h)*(1.-smoothstep(167.,STORM_BASE,eye.y));
  if(day){return vec4f(airLight*(blend*.1),1.-blend*gap);}
  let ice=iceLayer(d,day,saturate(mu));
  let veil=(1.-blend*gap)*ice.a;
  return vec4f((airLight*blend+veil*ice.rgb)*.1,1.-blend*gap-veil);
}
fn toStorage(value:vec4f,xy:vec2f)->vec4f{
  let dither=ig(xy+(f.drift.w%64.)*1.721)-.5;
  return vec4f(skyTransfer(value.xyz),value.a)+dither/255.;
}
@compute @workgroup_size(8,8)
fn convection(@builtin(global_invocation_id) id:vec3u){
  let cell=vec2f(id.xy)+.5;
  textureStore(illumination,id.xy,toStorage(integrate(cell),cell));
}
@compute @workgroup_size(4,4)
fn track(@builtin(global_invocation_id) id:vec3u){
  let every=select(4u,2u,f.focus.w>=2.);
  let xy=id.xy*vec2u(every,2u)+phaseOffset();
  if(xy.x>=2056u){return;}
  let cell=vec2f(xy)+.5;
  textureStore(raster,id.xy,integrate(cell));
}
// Repeated bilinear warps diffuse the high-altitude wisps every
// frame. Keep the negative lobes of a cardinal spline in linear light.
// A four-texel gutter on all sides contains the entire reconstruction.
fn previousWeather(d:vec3f)->vec4f{
  if(d.y<.074){return vec4f(0.,0.,0.,1.);}
  let size=vec2f(textureDimensions(panorama));
  let coord=domeAddress(d,f.survey.xyz);
  let origin=floor(coord-.5)+.5;
  let g=coord-origin;
  let a=.567;
  let lo=-a*g*(1.-g)*(1.-g);
  let hi=-a*g*g*(1.-g);
  let r=g*(a+g*((3.-2.*a)+(a-2.)*g));
  let mid=1.-lo-hi;
  let c=(origin+r/mid)/size;
  let x=(origin-1.)/size;
  let y=(origin+2.)/size;
  let base=textureSampleLevel(panorama,envFilter,c,0.);
  var sum=base*(mid.x*mid.y);
  sum+=textureSampleLevel(panorama,envFilter,vec2f(x.x,c.y),0.)*(lo.x*mid.y);
  sum+=textureSampleLevel(panorama,envFilter,vec2f(y.x,c.y),0.)*(hi.x*mid.y);
  sum+=textureSampleLevel(panorama,envFilter,vec2f(c.x,x.y),0.)*(mid.x*lo.y);
  sum+=textureSampleLevel(panorama,envFilter,vec2f(c.x,y.y),0.)*(mid.x*hi.y);
  return saturate(sum/(mid.x+mid.y-mid.x*mid.y));
}
@compute @workgroup_size(8,8)
fn resolveDome(@builtin(global_invocation_id) id:vec3u){
  let cell=vec2f(id.xy)+.5;
  let ray=rayDirection(cell);
  let through=f.drift.xyz;
  // The density is concentrated in the lowest third of the cloud.
  // Track that sheet. Travel and yaw are distinct, so the same formula
  // works for a hard turn and for a steep ascent without rolling the sky.
  let oldRay=ray+through*(ray.y/max(26.,STORM_BASE+68.-f.eye.y));
  let old=previousWeather(oldRay);
  let scale=select(vec2f(.25,.5),vec2f(.5),f.focus.w>=2.);
  let q=(vec2f(id.xy)-vec2f(phaseOffset()))*scale;
  let size=vec2i(vec2f(2056.,584.)*scale)-1;
  let a=clamp(vec2i(floor(q)),vec2i(0),size);
  let b=clamp(vec2i(ceil(q)),vec2i(0),size);
  let A=textureLoad(retained,a,0);
  let B=textureLoad(retained,vec2i(b.x,a.y),0);
  let C=textureLoad(retained,vec2i(a.x,b.y),0);
  let D=textureLoad(retained,b,0);
  let w=fract(q);
  let centre=mix(mix(A,B,w.x),mix(C,D,w.x),w.y);
  let coverage=abs(old.a-centre.a);
  let forward=abs(old.g-centre.g)*5.;
  let confidence=smoothstep(.114,.47,max(coverage,forward));
  let hit=all(a==b);
  // Large viewpoint motion needs more spatial reconstruction.
  // During a turn retain the high frequency component of old rays.
  let travel=smoothstep(.43,1.71,length(through));
  let sparse=select(.042,.069,f.focus.w>=2.);
  let relight=mix(select(sparse+.039*travel,.386,hit),.69,confidence);
  let result=mix(old,centre,relight);
  textureStore(illumination,id.xy,toStorage(result,cell));
}

// Integrate five overlapping hemispheres across a period of the weather.
// The volume translates without deforming, so this expensive part of the
// sky transport needs to run only once. The projected sun, surface and
// camera all cross the result at the same velocity. Never bake the sun
// disc into the diffuse response.
const VAULT=80u;
const BOUNDARY=4u;
const SIDE=VAULT+2u*BOUNDARY;
fn radiance(xz:vec2f,d:vec3f,jitter:f32)->vec4f{
  let high=f.sun.y>.6;
  let up=d.y;
  let mu=dot(d,f.sun.xyz);
  let positive=max(.0,mu);
  let phase=dropletPhase(mu);
  let air=upperAtmosphere(up,mu)*select(vec3f(.717,.906,1.147),vec3f(.654,.887,1.173),high);
  if(up<.083){return vec4f(air,1.);}
  let at=STORM_BASE/up;
  let length=STORM_DEPTH/up;
  let inv=1./27.;
  let first=xz+d.xz*(at/STORM_SPAN);
  let step=vec3f(d.xz*length/STORM_SPAN,1.)*inv;
  var q=vec3f(first,0.)+step*jitter;
  let solar=sunSpectrum()*f.params.y;
  var light=vec3f(.0);
  var remain=1.;
  for(var k=0u;k<27u;k++){
    let field=textureSampleLevel(cumulus,parcel,q,0.);
    if(field.x>.023){
      let alpha=1.-exp(-.0618*(field.x-.022)*length*inv);
      let powder=1.-.61*exp(-11.71*field.x);
      light+=rainSource(field,phase,powder,high,solar,.494,1.-q.z)*(remain*alpha);
      remain*=1.-alpha;
      if(remain<.006){break;}
    }
    q+=step;
  }
  let gap=1.-remain;
  let aerialDepth=exp(-at*.000278)*smoothstep(.091,.219,up);
  return vec4f(mix(air,light+remain*air,aerialDepth),1.-gap*aerialDepth);
}

@compute @workgroup_size(8,8)
fn skyIntegral(@builtin(global_invocation_id) id:vec3u){
  let center=(id.xy+vec2u(VAULT-BOUNDARY))%vec2u(VAULT);
  let xz=(vec2f(center)+.5)/f32(VAULT);
  var top=vec4f(0.);
  var east=vec4f(0.);
  var west=vec4f(0.);
  var north=vec4f(0.);
  var south=vec4f(0.);
  let count=164u;
  let inv=1./f32(count);
  // Fixed equal-area directions make the integral smooth across the map.
  for(var j=0u;j<count;j++){
    let y=(f32(j)+.5)*inv;
    let a=(.372+f32(j))*2.39996323;
    let xzRay=vec2f(cos(a),sin(a))*sqrt(1.-y*y);
    let d=vec3f(xzRay.x,y,xzRay.y);
    let sky=radiance(xz,d,fract(.417+f32(j)*.381966))*2.*inv;
    top+=sky*y;
    east+=sky*max(.0,d.x);
    west+=sky*max(.0,-d.x);
    north+=sky*max(.0,-d.z);
    south+=sky*max(.0,d.z);
  }
  var samples=array<vec4f,5>(top,2.*east,2.*west,2.*north,2.*south);
  for(var i=0u;i<5u;i++){
    let light=samples[i];
    let position=id.xy+vec2u(i*SIDE,0u);
    textureStore(illumination,position,vec4f(skyTransfer(light.rgb/3.5),light.w));
  }
}
