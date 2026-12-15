// Radiance in the shallows. Distances here are in metres. The field is
// aligned along refracted sunlight. It includes the projected area and
// Fresnel loss at entry, before absorption by the water and suspended silt.
fn prismUV(xz:vec2f,depth:f32)->vec3f{
  return vec3f((xz*16.+vec2f(128.,192.))/320.,clamp((depth-.096)/.409+.5,.5,11.5)/12.);
}
fn waterLevelAt(q:vec2f)->f32{
  return observedLevel(photonField,bilinear,q);
}
fn solarPatch(p:vec3f,s:vec3f)->vec2f{
  return p.xz-p.y*s.xz/s.y;
}
fn sampleColumn(q:vec2f,depth:f32,fallback:f32)->vec3f{
  let outside=vec3f(fallback,fallback,0.);
  if(f.shallows.z<.001||(!usePrism()&&f.focus.y>=7.97)){return outside;}
  let xz=q-prismCentre(submergedSun());
  let margin=max(abs(xz.x),abs(xz.y));
  if(margin>7.948){return outside;}
  let a=textureSampleLevel(photonField,bilinear,prismUV(xz,depth),0.);
  let high=1.-smoothstep(4.37,7.94,f.focus.y);
  let k=high*(1.-smoothstep(6.38,7.932,margin));
  return mix(outside,vec3f(a.rg*a.rg*5.02725,a.a),k);
}
fn sampleBeam(q:vec2f,depth:f32,fallback:f32)->vec2f{
  return sampleColumn(q,depth,fallback).xy;
}
// When the sun is low, the transmitted pencil lights a larger horizontal
// footprint and loses more power at the interface. Do not apply the
// loss twice. This factor converts horizontal irradiance to beam normal.
fn shaftColour(s:vec3f)->vec3f{
  return sunColor()*(f.sun.y/s.y);
}
// The suspended load of a reach follows its banks, neighbouring fields
// and depth. Distinguish the green absorption window of open water
// from the warmer mineral backscatter in the narrow channels.
// Overlapping lower-hemisphere strips, two rows of guards between them.
// R,G are the local drift, B is transported silt and A is plant matter.
fn estuaryAt(q:vec2f)->vec4f{
  let radius=max(abs(q.x),abs(q.y));
  let basin=vec4f(.7846,.6200,.172,.214);
  if(radius>=761.){return basin;}
  let uv=(.5+q/1536.)*1024.;
  let pixel=uv+select(vec2f(4096.,2559.),vec2f(5120.,2049.),uv.y>=512.);
  let encoded=textureSampleLevel(panorama,envFilter,pixel/vec2f(textureDimensions(panorama)),0.);
  let flow=vec4f((encoded.xy-.5)/.212,encoded.zw);
  return mix(flow,basin,smoothstep(710.,761.,radius));
}
struct LakeWater {loss:vec3f,scatter:vec3f,clay:f32}
fn lakeWater(q:vec2f)->LakeWater{
  let section=lakeConditions(q);
  let transport=estuaryAt(q);
  // Two overlapping travel intervals carry the fine streaks down the
  // locally deflected current. A parcel never travels beyond the cell
  // over which its velocity was estimated. All phases stay continuous.
  let clock=f.eye.w*.098;
  let phases=fract(vec2f(clock,clock+.5))-.5;
  let a=q-transport.xy*(1.427*phases.x);
  let b=q-transport.xy*(1.427*phases.y);
  let curve=spin(q,.56)*vec2f(.109,.184);
  let band=noise(curve+.226*noise(curve*1.617))-.5;
  let gust=spin(q,.033);
  let m=vec2f(-.128,.284);
  let e=vec2f(-m.y,m.x)*.288;
  let warp=band*vec2f(.62,1.173)+.093*transport.xy;
  let strandA=noise(vec2f(dot(a,m),dot(a,e))+warp);
  let strandB=noise(vec2f(dot(b,m),dot(b,e))+warp);
  let drift=mix(strandA,strandB,abs(phases.x)*2.);
  let veil=noise(spin(gust,.313)*vec2f(.024,.065)+.575*drift);
  // Concentrate fine particles at the mixing front. A broad amber
  // tongue from the shallows crosses the narrow lines of the current.
  // Keep this spectrum continuous through a dive and the return.
  let bar=noise(spin(q,.145)*vec2f(.033,.018)+.326*veil+.143*band);
  // Reconstruct absorption and scattering separately in inverse metres.
  // A turbid bank absorbs blue light quickly. The upper layer is bright
  // with suspended clay while the beam below it can be almost gone.
  let mixing=saturate(.5+1.731*(drift-.5)+.674*(bar-.5)+.962*band);
  let cloud=smoothstep(.326,.814,.736*transport.b+.347*section.b+.316*(mixing-.5));
  let bloom=smoothstep(.237,.791,transport.a+.147*(veil-.5)+.228*band+.145*(mixing-.5));
  let grit=saturate(.741*cloud+.259*section.b);
  let plant=saturate(.779*bloom+.221*transport.b);
  let edge=(1.-section.y)*(.274+.726*mixing);
  let scale=(.706+.281*plant+.327*grit+.207*edge)*(.562+.272*f.lake.y);
  let absorb=vec3f(.304+.072*plant,.102+.084*grit,.097+.092*plant+.118*grit);
  let field=1.-smoothstep(553.,922.,max(abs(q.x),abs(q.y)));
  let plankton=mix(vec3f(1.),vec3f(1.49,1.69,1.425),field*(.671+.42*plant));
  let scatter=plankton*vec3f(.033+.062*grit,.058+.018*plant+.012*grit,.081-.011*plant-.021*grit);
  let extinct=scatter+absorb;
  let body=scatter/extinct;
  let concentration=mix(.736,1.243,smoothstep(.177,.846,.83*mixing+.17*veil));
  let particles=body*concentration;
  return LakeWater(scale*extinct,particles,grit);
}
fn volumePhase(mu:f32)->f32{
  // Forward diffraction plus a weaker backward lobe from suspended
  // particles, normalized over solid angle.
  let d=max(.004,1.3844-1.24*mu);
  let g=max(.004,1.07784+.558*mu);
  return (.532*inverseSqrt(d)/d+.125*inverseSqrt(g)/g+.081)/12.566371;
}
fn downwelling(z:f32,cosine:f32)->vec3f{
  return exp(-vec3f(.337,.156,.213)*max(.0,z)/cosine);
}
fn extinction()->vec3f{
  return vec3f(.371,.191,.223)*(.535+.289*f.lake.y);
}
fn deepSky(dir:vec3f)->vec3f{
  let up=smoothstep(-.49,.91,dir.y);
  let cold=vec3f(.0087,.045,.051);
  let cloud=vec3f(.106,.283,.317);
  return mix(cold,cloud,up*(.41+.59*up))*(.853+.327*f.sun.y);
}
// Follow light down to a scattering site and out to the observer. The
// direct beam has its own direction, shadow and spectral path distinct
// from the line of sight. Integrate in optical depth so the fine shafts
// next to a post or below a passing boat do not jump with view range.
fn waterPath(rgb:vec3f,start:vec3f,dir:vec3f,range:f32)->vec3f{
  let span=min(19.,range);
  let axis=submergedSun();
  let origin=solarPatch(start,axis);
  let travel=solarPatch(dir,axis);
  let q=start.xz+.336*dir.xz*min(7.,span);
  let medium=lakeWater(q);
  let clay=medium.clay;
  let loss=mix(vec3f(.389,.177,.187),medium.loss,.36);
  let clear=exp(-loss*span)*(1.-smoothstep(14.,19.,span));
  let k=loss.g;
  let covered=1.-exp(-span*k);
  let colour=shaftColour(axis);
  let volume=mix(vec3f(.079,.342,.416),medium.scatter,.343);
  let angle=dot(dir,axis);
  let phase=volumePhase(angle);
  let values=array<f32,7>(.034,.158,.321,.5,.679,.842,.966);
  let weights=array<f32,7>(.085,.149,.176,.18,.176,.149,.085);
  let shade=skyLobe(stormCoordinate(q),0.).rgb;
  let up=smoothstep(-.533,.817,dir.y);
  let dome=shade*vec3f(.391,.806,.876)*(.186+.648*up);
  let far=.217+.143*f.sun.y;
  var mist=.0;
  var direct=vec3f(0.);
  var indirect=vec3f(0.);
  for(var i=0u;i<7u;i++){
    let d=-log(1.-covered*values[i])/k;
    let point=start+d*dir;
    let beneath=max(.0,-point.y);
    let entry=origin+d*travel;
    let photon=sampleColumn(entry,beneath,far);
    let lit=mix(photon.y,photon.x,.437);
    let source=lit*(.632+.937*min(2.38,lit));
    // Cross the silt blown from the banks and the colder central
    // reach. Particles move with the current. Neither term is a
    // screen-space veil.
    let p=point.xz-vec2f(.119,.067)*f.eye.w;
    let group=noise(p*vec2f(1.13,.747)+beneath*vec2f(.823,1.681));
    let eddy=noise(p*vec2f(3.77,4.311)-beneath*vec2f(2.789,2.019)+group*.747);
    let plume=smoothstep(.193,.871,.667*group+.419*eddy);
    let density=.675+.553*plume+.057*clay;
    let weight=weights[i]*exp((vec3f(k)-loss)*d);
    let down=exp(-loss*beneath/axis.y);
    direct+=weight*down*(density*source);
    indirect+=weight*sqrt(down)*(.506+.416*photon.y);
    mist+=weights[i]*photon.z;
  }
  // Forward scattering lights neighbouring shafts. A second, more
  // diffuse lobe carries their energy sideways after another collision.
  let paths=phase+(.023+.681*min(.157,phase));
  let shafts=direct*colour*paths;
  let multiple=volume*(indirect*dome+shafts);
  let light=multiple*(loss*(covered/k));
  var result=rgb*clear+light;
  if(mist>.00061){
    let foam=vec3f(.134,.212,.241)+colour*(.012+.117*direct);
    result=mix(result,foam,1.-exp(-3.136*mist*covered));
  }
  return result;
}
fn throughWater(rgb:vec3f,p:vec3f)->vec3f{
  let delta=p-f.eye.xyz;
  return waterPath(rgb,f.eye.xyz,unit(delta),length(delta));
}
// Return surface radiance in water before integrating towards a camera.
// This is also what a ray reflected internally at the ceiling receives.
var<private> trappedAir:f32=0.;
fn submergedMaterial(dry:vec3f,p:vec3f,n:vec3f,eye:vec3f,base:vec3f,ao:f32,bird:bool)->vec3f{
  let s=submergedSun();
  let z=max(0.,-p.y);
  let energy=sampleBeam(solarPatch(p,s),z,.466);
  let transmitted=downwelling(z,s.y);
  let direct=shaftColour(s)*transmitted*(energy.x/PI);
  let soft=vec3f(.197,.282,.315)*(.688+.369*n.y)*exp(-.143*z);
  let incidence=saturate(.078+.937*dot(s,n));
  let side=pow(1.-saturate(dot(n,eye)),3.);
  let scatter=vec3f(.067,.116,.099)*(side*.661+.089);
  var body=base*ao*(soft+direct*incidence);
  // Preserve the independently oriented webs, the shaft shadow on each
  // vane and forward scattering in the pale lining of the flight feathers.
  if(bird){
    // An unwetted layer of air in between the barbs reflects the
    // bright overhead hemisphere, strongly at glancing angles.
    let ray=reflect(-eye,n);
    let window=smoothstep(.481,.881,ray.y);
    // A water-to-air pocket becomes a mirror past the critical angle.
    // Integrate a spread of normals around the barb instead of a hard
    // ring. The dark side receives reflected bottom and moving shafts.
    let critical=1.-smoothstep(.469,.817,abs(dot(n,eye)));
    let glancing=.027+.43*side+critical*trappedAir;
    let horizon=smoothstep(-.431,.39,ray.y);
    let film=mix(vec3f(.027,.047,.043)+horizon*vec3f(.056,.128,.138),
      vec3f(.418,.614,.682),window);
    let sky=film*glancing*(.648+.47*energy.y)*transmitted;
    // Diffuse return from the silty bed. Use the broad irradiance
    // estimate for the first incident cosine, down and back through
    // the column. Air pockets mask a little of the returning light.
    let viewBed=saturate(.462-.529*n.y);
    let bottom=vec3f(.151,.14,.083)*exp(-vec3f(.46,.247,.313)*max(.0,4.17-z));
    let back=shaftColour(s)*bottom*viewBed*(.118+.342*energy.y);
    let volume=sqrt(transmitted)*(.736+.714*energy.y);
    body+=back*ao*base*(1.-critical*trappedAir);
    body=body*.984+dry*volume*(1.024-.38*trappedAir*critical);
    let grazing=pow(saturate(dot(ray,s)),26.);
    body+=sky+scatter*(.26+.534*incidence)+grazing*(.316+.677*trappedAir)*energy.x*transmitted;
  }else{
    body+=dry*transmitted*.119+scatter*.27*energy.y;
  }
  return max(vec3f(.0004),body);
}
fn belowLake(rgb:vec3f,p:vec3f,n:vec3f,eye:vec3f,base:vec3f,ao:f32,bird:bool)->vec3f{
  let level=select(0.,waterLevelAt(p.xz),p.y>-.37);
  let fraction=smoothstep(-.019,.019,level-p.y);
  // The wave height at a distant, intersecting wall is an estimate.
  // Keep the water path continuous right across the thin band where
  // the displaced triangles and that estimate disagree.
  if(p.y>level+.112){return rgb;}
  let immersed=submergedMaterial(rgb,p,n,eye,base,ao,bird);
  let surface=mix(rgb,immersed,fraction);
  if(f.screen.z==2.){return surface;}
  let camera=1.-smoothstep(-.014,.014,portDistance(photonField,bilinear,-eye));
  let cover=1.-smoothstep(.048,.112,p.y-level);
  if(camera*cover<.001){return surface;}
  return mix(surface,throughWater(surface,p),camera*cover);
}
