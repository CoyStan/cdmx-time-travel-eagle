// Wind, slope and angular response of the lake. All inputs are in
// metres, seconds and linear radiance. The pressure and displacement
// solvers still own the geometry touched by the pilot, oars and boats.
struct CapillaryFilm {
  slope:vec2f,
  lost:vec2f,
  wind:vec2f,
  energy:f32,
  breeze:f32,
  scale:f32,
  openness:f32
}
fn crossing(axis:vec2f)->vec2f{return vec2f(-axis.y,axis.x);}
fn windTrain(q:vec2f,dx:vec2f,dy:vec2f,water:vec4f,lee:vec4f,bank:f32)->CapillaryFilm{
  return exposedTrain(q,dx,dy,water,lee,bank,vec2f(0.));
}
// An image pixel covers a slanted patch in world space. Across an exposure
// this patch sweeps along a third direction. Singular vectors of the joint
// footprint give one line to integrate and a short axis to band limit.
fn wavePrint(dx:vec2f,dy:vec2f,sweep:vec2f)->vec4f{
  let s=dx*dx+dy*dy+sweep*sweep;
  let p=2.*(dx.x*dx.y+dy.x*dy.y+sweep.x*sweep.y);
  let d=s.x-s.y;
  let r=length(vec2f(p,d));
  let v=select(vec2f(p,r-d),vec2f(r+d,p),d>=0.);
  let a=select(vec2f(1.,0.),v*inverseSqrt(max(1.e-25,dot(v,v))),r>1.e-11);
  return vec4f(a,sqrt(max(vec2f(.0),.5*(s.x+s.y+vec2f(r,-r)))));
}
fn exposedTrain(q:vec2f,dx:vec2f,dy:vec2f,water:vec4f,lee:vec4f,bank:f32,sweep:vec2f)->CapillaryFilm{
  let clock=f.eye.w;
  let lengthSq=max(dot(dx,dx),dot(dy,dy));
  let size=sqrt(lengthSq);
  let stream=normalize(vec2f(.914,.406));
  let side=crossing(stream);
  let qs=vec2f(dot(q,stream),dot(q,side));
  // Sheets of gusts advancing downwind. Obstructions bend a gust
  // towards the clear channel. Keep phase independent of that bend.
  let front=qs-clock*vec2f(1.293,.042);
  let open=noise(front*vec2f(.0053,.0191));
  let reach=front*vec2f(.0411,.114)+vec2f(.83,-.15)*open;
  let train=noise(reach);
  let flow=front*vec2f(.113,.331)+vec2f(train*.86,open*.47);
  let fleck=noise(flow+.411*water.xy);
  let skin=noise(flow*2.61+vec2f(2.18,7.34)*train);
  let gust=mix(.5,.738*fleck+.262*skin,1.-smoothstep(.714,6.2,size));
  let band=mix(.5,train,1.-smoothstep(5.2,39.,size));
  let swell=.523*open+.307*band+.323*gust;
  let wind=spin(stream,(lee.a-.5)*1.174+(open-.5)*.648+(band-.5)*.215);
  let strength=smoothstep(.312,.817,swell);
  let force=mix(.281,1.53,pow(strength,1.276));
  let wide=smoothstep(.31,.98,lee.g);
  let fetch=.37+.383*sqrt(lee.r)+.46*lee.r;
  let blast=water.w*1.61+.317*smoothstep(.041,.213,length(water.xy));
  let amplitude=clamp(force*fetch+blast,.132,1.87)*f.lake.x;
  let wall=.63+.37*smoothstep(.0,2.13,bank);
  let breeze=amplitude*wall;
  // For the visible ellipse, integrate the slope along its longest
  // direction. For the unresolved ellipse, restore its energy in the
  // reflection lobe. The transition spans the spectrum of each band.
  let area=abs(dx.x*dy.y-dx.y*dy.x);
  let thin=area/max(.0001,size);
  let measure=wavePrint(dx,dy,sweep);
  let axis=measure.xy*measure.z;
  let tangent=crossing(measure.xy);
  let exposed=mix(.139,1.37,wide)*(.317+.878*strength);
  let mixEnergy=.61+.466*lee.x;
  // The shelter of a quay and surface-active matter from the
  // banks damp the short capillary bands first. Restore them behind
  // a bow wave or where wind has reopened a lane in the film.
  let stir=smoothstep(.038,.423,blast);
  let reachWind=wide*(.527+.473*lee.r);
  let grime=smoothstep(.103,.819,lee.b);
  let still=saturate((1.-reachWind)*(.772+.416*grime)*(1.-stir));
  let persistence=1.-still*saturate(1.09-.517*strength);
  let damping=mix(vec4f(1.,.942,.433,.192),vec4f(1.),persistence);
  // A quiet film traps the shortest ripples first. Propagating bow
  // waves cut through it and restore the short spectrum in their wake.
  let current=estuaryAt(q);
  let film=saturate(current.w*.766+.413*current.z-.417*wide)*(1.-stir);
  let living=vec4f(.863,.997,1.079,1.111)-film*vec4f(.197,.463,.612,.695);
  let heights=vec4f(.0273*exposed,.0217*breeze,.0232*breeze,.0217*breeze)*damping*living;
  // Slope-weighted mean wavenumber and fraction along the principal
  // wind of each spectrum, measured from the actual four FFT seeds.
  let frequencies=vec4f(1.216,7.726,34.791,131.273);
  let fractions=vec4f(.711,.701,.675,.646);
  let orientation=square(dot(wind,measure.xy));
  let rotation=vec4f(.184,-.357,.261,-.115);
  let jitter=q+.062*vec2f(1.41*open+band,gust+.12*band)-.053*water.xy;
  var slope=vec2f(0.);
  var hidden=vec2f(0.);
  var sharp=.0;
  for(var j=0u;j<4u;j++){
    let k=frequencies[j];
    let along=k*measure.z;
    let transverse=k*measure.w;
    // Area under sinc^2 over each angular spectrum. The three points
    // along the major direction already perform its low-pass filtering.
    let longPower=mix(inverseSqrt(1.+.055*square(along)),1./(1.+.066*square(along)),orientation);
    let thinPower=1./(1.+mix(.066,.033,orientation)*square(transverse));
    let attenuation=sqrt(thinPower)*(1.-smoothstep(1.54,7.49,transverse))*(1.-smoothstep(4.08,12.41,along));
    let expected=vec2f(fractions[j],1.-fractions[j])*square(heights[j]);
    if(attenuation<.002){hidden+=expected;continue;}
    let point=spin(jitter,rotation[j]);
    var middle=surfaceBand(point,j);
    let overlap=smoothstep(.21,1.417,along);
    if(overlap>.002){
      let delta=spin(axis,rotation[j])*.376;
      let a=surfaceBand(point+delta,j);
      let b=surfaceBand(point-delta,j);
      middle+=overlap*(a+b-2.*middle)*.289;
    }
    let across=spin(middle.xy,-rotation[j]);
    let skew=1.+clamp(.147*middle.b+.171*middle.a,-.38,.737);
    let stretch=(1.+.168*square(dot(across,wind))/(.4+dot(across,across)));
    slope+=heights[j]*across*attenuation*skew*stretch;
    sharp+=.198*middle.a*attenuation;
    hidden+=expected*(1.-square(attenuation)*mix(1.,longPower,overlap));
  }
  let coherence=1.-smoothstep(.081,1.24,thin);
  let span=1.-smoothstep(.243,1.93,size);
  let tracking=1.-smoothstep(4.1,18.6,size);
  let across=dot(tangent,water.xy)*tangent;
  let transmission=mix(.0,.87,tracking)*(1.-span);
  let visibleWave=water.xy*span+across*transmission;
  let fronts=noise((qs-clock*vec2f(1.748,.097))*vec2f(.00883,.0336)+open*.741);
  let broadWind=fronts-.5;
  let striae=wind*(.024+.086*strength)*broadWind;
  slope+=striae*(1.-span);
  
  let wake=saturate(3.41*water.w+2.91*length(water.xy));
  let base=mix((.514+.624*sqrt(strength))*(.594+.59*sqrt(lee.x)),1.229,wake);
  let throughWake=mix(.821-.174*film,1.018,wake);
  let broad=visibleWave*(coherence*base*windExposure(bank)*f.lake.x*throughWake);
  let tail=vec2f(.00271,.00168)*square(mixEnergy)*saturate(1.-span*span);
  hidden+=tail*(.426+1.28*strength);
  let residual=(.000051+.000096*square(breeze))*vec2f(1.23,.77);
  let energy=clamp(length(slope)*4.3+strength*.37+sharp*.31,.0,1.);
  // Reflect with the slope of the longer crossing waves. Fine ripples
  // remain in the variance term once they become smaller than a pixel.
  let shoulder=1.+(.511+.427*wake)*span;
  let morning=1.-smoothstep(.181,.574,f.sun.y);
  // Across a ribbon of calm water the bright glare contracts,
  // but the fast transient of a boat or a wing is still present.
  let gusts=smoothstep(.335,.944,open);
  // The fetch imprint remains in narrow windy patches. Mirror
  // stretches open and close with the same advecting gust front.
  let lane=smoothstep(.365,.889,.409*gusts+.591*band);
  let quiet=morning*(1.-wake)*(.984-.075*wide-.107*lane);
  let longWave=1.-quiet*.294;
  let shortWave=1.-quiet*(.939+.041*film);
  let lost=hidden*square(shortWave)+residual*(1.-.752*quiet);
  return CapillaryFilm(longWave*broad*shoulder+shortWave*slope,lost,wind,energy,breeze,size,wide);
}
// Smith masking for a Gaussian ensemble of facets.
fn escaping(mu:f32,alpha:f32)->f32{
  let a=saturate(mu);
  let x=a/max(.00001,alpha*sqrt(1.-a*a));
  let v=x*x;
  return select(saturate((3.535*x+2.181*v)/(1.+2.276*x+2.577*v)),1.,x>1.6);
}
// A directional slope PDF, including the finite area of the sun,
// unresolved capillaries and the elliptical footprint in the camera.
// A minority of rough, wind-torn facets catch the light well after
// the narrow central image of the sun has left the surface.
fn glitter(n:vec3f,v:vec3f,w:CapillaryFilm,moment:vec2f,foam:f32)->f32{
  let l=f.sun.xyz;
  let h=unit(l+v);
  let vn=saturate(dot(v,n));
  let ln=saturate(dot(l,n));
  let parallel=unit(vec3f(w.wind.x,-dot(w.wind,n.xz)/max(.21,n.y),w.wind.y));
  let tangent=cross(parallel,n);
  let hz=max(.01,dot(h,n));
  let plane=vec2f(dot(h,parallel),dot(h,tangent))/hz;
  // The direct disc is sampled here alone. A uniformly bright disc
  // of radius a has variance a²/4 along each diameter. Mapping a
  // change of the incoming direction through normalize(l+v) halves
  // the longitudinal extent and stretches the transverse one further
  // at grazing incidence. Keep the cross term in the wind basis.
  let disk=square(.00465*max(1.,f.air.x))*.0625;
  let axis=vec2f(dot(l,tangent),-dot(l,parallel));
  let cosHL=clamp(dot(l,h),.043,1.);
  let elongated=axis*(sqrt(disk)/cosHL);
  let varp=max(vec2f(.000012),moment*.706+disk+.00121*foam)+elongated*elongated;
  let off=elongated.x*elongated.y;
  let determinant=max(1.e-11,varp.x*varp.y-off*off);
  let radius=max(.0,(dot(plane*plane,varp.yx)-2.*plane.x*plane.y*off)/determinant);
  // Two slope populations. The thin core resolves bright flecks and
  // the broad tail draws extra energy only from disturbed water.
  // Both integrate to one, including the radial Jacobian.
  let foamShare=saturate(foam+.673*w.energy);
  let fraction=.036+.108*foamShare;
  let broad=.034+.048*foamShare;
  let D=mix(exp(-.5*radius),2.*broad/square(1.+broad*radius),fraction)
        /(TAU*sqrt(determinant)*square(hz*hz));
  let alpha=sqrt(varp.x+varp.y);
  let G=escaping(vn,alpha)*escaping(ln,alpha);
  let F=waterReflectance(cosHL);
  let transfer=F*G*D*.25/max(.021,vn);
  // The resolved glints contain substantially more energy than a
  // roof or a cloud. Retain a shoulder only for near-singular slopes.
  let limit=mix(57.3,31.7,smoothstep(.195,.6,f.sun.y));
  return limit*transfer/(1.038*limit+transfer);
}

// A ray transmitted towards the bed crosses layers with different
// irradiance. The instantaneous surface normal decides where we look.
// The normal where the light entered decides what is lit.
fn surfaceIllumination(q:vec2f,local:f32)->f32{
  let p=vec4f(q.x,.043,q.y,1.);
  let coord=(f.shadow[2]*p).xyz;
  let inside=1.-smoothstep(.931,.996,max(abs(coord.x),abs(coord.y)));
  if(inside<.001){return local;}
  let sun=textureSampleCompareLevel(closeSun,lightFilter,ndcToUv(coord.xy),coord.z-.000098);
  return mix(local,sun*sunThroughCloud(p.xyz),inside);
}
fn scatteredSun(q:vec2f,dir:vec3f,path:f32,sun:f32,fluid:LakeWater,near:f32)->vec3f{
  let axis=submergedSun();
  let fg=solarPatch(dir,axis);
  let cosine=max(.032,-dir.y);
  let reach=path*cosine;
  let depth=fluid.loss*reach/axis.y;
  let end=depth+fluid.loss*path;
  let average=axis.y/(axis.y+cosine);
  let far=vec3f(average*sun)*(1.-exp(-end));
  if(near<.001){return far;}
  // An exponential quadrature places points in front of the important
  // shadows. This also follows light that enters to one side of a hull.
  let places=vec4f(.078,.328,.663,.938);
  let widths=vec4f(.173,.326,.327,.174);
  let k=fluid.loss.g*(1.+cosine/axis.y);
  let included=1.-exp(-k*path);
  var integration=vec3f(0.);
  for(var i=0u;i<4u;i++){
    let s=-log(1.-places[i]*included)/k;
    let entry=q+fg*s;
    let local=surfaceIllumination(entry,sun);
    let column=sampleColumn(entry,s*cosine,local);
    let flux=mix(column.y,column.x,.427);
    let weight=widths[i]*flux*exp((vec3f(k)-fluid.loss*(1.+cosine/axis.y))*s);
    integration+=weight;
  }
  return mix(far,integration*fluid.loss*(included/k),near);
}
// Isotropic dome response of a water column. Solved offline with 56
// directions in elevation, 84 in azimuth and 132 layers. The upper
// boundary admits sky light through the critical cone. Upward light
// outside the cone reflects internally before the next scattering.
//
// A is the fraction of the energy removed on the way to the bed that
// is scattered by particles. r is one minus the transmittance to that
// point. The exiting Fresnel and 1/n² factors are still applied later.
fn lakeSkylight(A:vec3f,r:vec3f,c:f32)->vec3f{
  let u=saturate(1.-c);
  let a=r*A;
  let direct=.064179+.060859*u+r*(-.048258-.009888*u+.014974*r);
  let higher=a*(.221405+.088383*u-.227782*r+.175760*a);
  return a*(direct+higher);
}

fn travelLake(q:vec2f,n:vec3f,eye:vec3f,dist:f32,edge:vec2f,sun:f32,access:vec3f,film:CapillaryFilm)->vec3f{
  let dir=refract(-eye,n,.75019);
  let cosine=max(.219,-dir.y);
  var depth=-floorLevel(q);
  let near=1.-smoothstep(18.,47.,dist);
  if(near>.01){
    depth=mix(depth,-floorLevel(q+dir.xz*depth/cosine),.704*near);
  }
  var path=depth/cosine;
  let bottom=q+dir.xz*path;
  let wall=1.-smoothstep(-.386,.26,bank(bottom).x);
  let contact=smoothstep(-.01,1.11,edge.x);
  path=mix(path,clamp(edge.x/max(.081,length(dir.xz)),.105,path),wall);
  let end=q+dir.xz*path;
  let fluid=lakeWater(mix(q,end,.28));
  let trans=exp(-path*fluid.loss);
  let axis=submergedSun();
  let entry=end+axis.xz*(path*cosine/axis.y);
  let deepSun=mix(sun,surfaceIllumination(entry,sun),near);
  let flux=sampleBeam(entry,path*cosine,deepSun);
  let material=mix(bottomColour(end,path),vec3f(.052,.057,.025),wall);
  let solar=shaftColour(axis);
  let groundLight=exp(-fluid.loss*path*cosine/axis.y);
  let sky=throughWindow(vec3f(.0,1.,.0),access.x);
  let scene=skyLobe(stormCoordinate(q),0.).xyz;
  let diffuse=mix(sky,1.24*scene,.07+.83*smoothstep(17.,248.,dist));
  // Of the original diffuse flux .93358 enters after Fresnel.
  // The mean secant of the transmitted cone is about 1.2. Separate
  // this path to the bed from the sky scattered back up by the water.
  let soft=diffuse*exp(-fluid.loss*1.188*path*cosine)*access.x;
  let ground=material*(.93358*soft+solar*groundLight*(flux.x*axis.y/PI));
  let beam=scatteredSun(q,dir,path,sun,fluid,near);
  let phase=volumePhase(dot(dir,axis));
  let suspended=clamp(fluid.scatter,vec3f(.0),vec3f(.64));
  let column=1.-trans;
  let dome=diffuse*(.263+.737*access.x)*lakeSkylight(suspended,column,cosine);
  // Keep sunlight directional. Its visibility includes the displaced
  // entry point and concentration by the wave field. Additional
  // encounters with particles are broader than this first scattering.
  let a=column*suspended;
  let direct=beam*solar*suspended*(phase+a*(.021+.026*a));
  // Wide paths from the neighbouring lit water enter underneath the
  // shadow of a hull. Keep chromatic attenuation in the suspended layer.
  let shade=saturate(1.-beam.g);
  let neighbouring=vec3f(1.18,1.017,.913)*(.168+.239*shade);
  let lateral=neighbouring*diffuse*column*suspended*(.468+.532*access.x);
  let returnPath=vec3f(1.)/(vec3f(1.)-min(vec3f(.438),.518*a));
  let multiple=(dome+direct+lateral)*returnPath;
  // Light in the upper suspended layer can still escape above a darker
  // water column. Use only the first decimetres of the refracted beam.
  let upper=sampleBeam(q,.267,sun);
  let local=.247*upper.x+.281*upper.y+.472*beam.g;
  let nearVolume=mix(beam.g,local,near);
  let mud=solar*vec3f(.207,.176,.072)*fluid.clay*
    (.022+.057*fluid.clay)*saturate(nearVolume*1.12)*min(1.,path*1.79);
  // Thin crests facing away from the sun carry more transmitted
  // radiance towards the viewer. Their shadow on the bed is separate.
  let wrap=pow(saturate(-dot(eye,f.sun.xyz)+.182),4.);
  let crest=smoothstep(.018,.123,dot(-n.xz,normalize(f.sun.xz)));
  let backlit=fluid.scatter*solar*sun*wrap*crest*(.005+.021*film.energy);
  let occlusion=(.326+.674*contact)*(.472+.528*access.x);
  // Outward change of solid angle at the interface. Fresnel is applied
  // once, after any nearer refracted solids have been intersected.
  // Cooler turbid return at noon, keeping transparent contact rays
  // and the short unhindered path to submerged wood at the same depth.
  let noon=smoothstep(.35,.62,f.sun.y);
  let scatter=mix(vec3f(.719,.752,.995),vec3f(.733,.786,.933),noon);
  return (trans*ground+(multiple+backlit+mud)*scatter)*(.5627*occlusion);
}
