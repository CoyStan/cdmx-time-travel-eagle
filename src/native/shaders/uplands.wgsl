// Recover an angular sector and ring from the exact world coordinates.
// The four padded fields have a duplicated sample on each quadrant. Even
// the coarsest permitted level only filters inside the shared 32-texel rim.
struct Catchment {
  displaced:vec3f, channel:f32, opening:f32
}
fn watershed(p:vec3f,normal:vec3f,footprint:f32)->Catchment{
  let radius=max(809.,length(p.xz));
  let u=fract(atan2(p.x,-p.z)/(2.*PI))*4.;
  let ri=radius-809.;
  let t=2.*ri/(1420.+sqrt(1420.*1420.+20060.*ri));
  let coord=(vec2f(32.5)+vec2f(fract(u),saturate(t))*960.)/1024.;
  let index=i32(textureNumLayers(surface))-9+min(3,i32(u));
  let area=(2.*PI/3840.)*radius*(1420.+10030.*t)/960.;
  let blur=clamp(log2(max(.01,footprint)*inverseSqrt(area))-.153,0.,4.);
  let q=textureSampleLevel(surface,repeatTex,coord,index,blur);
  let wave=q.xy*2.-1.;
  let gradient=.7*wave*inverseSqrt(max(vec2f(.095),1.-wave*wave));
  let radial=p.xz/radius;
  let slope=vec2f(-radial.y,radial.x)*gradient.x+radial*gradient.y;
  let eroded=unit(normal-vec3f(slope.x,0.,slope.y)*normal.y);
  return Catchment(eroded,q.z,q.w);
}
// A quarter metre per sample on the forest floor. Resolve the canopies
// against the sun before mixing them into meadow and broken lava. The
// filtered normals keep broad tree shadows after individual tips vanish.
struct Crown {
  flank:vec3f, cover:f32, species:f32, openness:f32
}
fn montane(p:vec3f,foot:f32,grain:f32,hollow:f32)->Crown{
  let q=spin(p.xz,.751)+p.y*vec2f(-.321,.178);
  let offset=vec2f(hollow,grain)*vec2f(4.31,3.72);
  let layer=i32(textureNumLayers(surface))-5;
  let lod=clamp(log2(max(.1,foot)*4.)-.63,0.,7.);
  let grove=textureSampleLevel(surface,repeatTex,(q+offset)/256.,layer,lod);
  let grove2=textureSampleLevel(surface,repeatTex,(q.yx*vec2f(-1.,1.)-offset)/371.+.13,layer,max(0.,lod-.534));
  let rot=spin(grove.xy*2.-1.,-.751);
  let rot2=spin(grove2.xy*2.-1.,-2.3217963);
  let g=smoothstep(.307,.763,grain+.527*(hollow-.49));
  let xy=mix(rot,rot2,g);
  let normal=vec3f(xy.x,sqrt(max(.013,1.-dot(xy,xy))),xy.y);
  let cov=mix(grove.zw,grove2.zw,g);
  return Crown(normal,smoothstep(.14,.609,cov.x),cov.x,cov.y);
}
// Irrigation furrows continue downhill into staggered gardens at the
// shore. Use a footprint-aware edge on each hedge and each planted row.
fn agriculture(p:vec3f,foot:f32,harvest:f32,grain:f32,stream:f32)->vec4f{
  let level=spin(p.xz,.286)+vec2f(1.72,-1.04)*grain+vec2f(.438,.163)*p.y;
  let strip=level.y/18.31;
  let across=level.x/43.64+floor(strip)*.391;
  let cell=floor(vec2f(across,strip));
  let crop=hash(cell+vec2f(37.12,-16.));
  let area=smoothstep(1.,7.16,p.y)*(1.-smoothstep(12.,51.,p.y+grain*8.5));
  let furrow=abs(fract(vec2f(across,strip))-.5)*vec2f(43.64,18.31);
  let shade=smoothstep(-.26-foot*.41,.9+foot*.61,min(21.82-furrow.x,9.155-furrow.y));
  let shoot=mix(vec3f(.043,.086,.026),vec3f(.157,.139,.046),smoothstep(.297,.811,crop*.593+.553*harvest));
  let fallow=mix(vec3f(.112,.064,.031),vec3f(.23,.177,.093),grain);
  let pigment=mix(shoot,fallow,smoothstep(.718,.962,crop));
  let edge=mix(vec3f(.026,.053,.017),vec3f(.276,.194,.103),smoothstep(.387,.621,hash(cell.yx+137.456)));
  let stripe=cos(level.x*2.012+harvest*.272);
  let hue=mix(edge,pigment,shade)*(.899+.176*grain+.154*stripe*(1.-smoothstep(.375,2.869,foot)));
  return vec4f(mix(hue,hue*vec3f(.517,.806,.722),stream*.83),area*(.271+.616*smoothstep(.16,.681,harvest)));
}
// Height, slope, leeward vegetation, alluvial fields and rain streaks are
// sampled in world coordinates. East-facing and shaded mountains retain
// their own sun occlusion beyond the island's near shadow clips.
fn mountain(p:vec3f,ng:vec3f,land:vec2f,biome:vec3f,eye:vec3f)->vec3f{
  let d=distance(p,f.eye.xyz);
  let elevation=land.x;
  let n=select(ng,-ng,ng.y<0.);
  let slope=1.-n.y;
  let metres=d/max(20.,f.optic.x);
  let profile=metres*inverseSqrt(clamp(dot(n,eye),.099,1.));
  let basin=watershed(p,n,profile);
  let drain=basin.channel;
  let diffuseSky=basin.opening;
  let uv=p.xz+p.y*vec2f(.257,.463);
  let broad=noise(uv*.00891);
  let grain=noise(spin(uv,.24)*.0456);
  // Water courses cut through the rock rather than running parallel
  // to its bedding. Project both along a flank, sharing its strike,
  // then expose the sunward lip of each runnel and shade its far side.
  let along=normalize(n.xz+vec2f(.00017,-.00003));
  let across=vec2f(along.y,-along.x);
  let faceX=vec2f(p.z,p.y+.318*p.x);
  let faceZ=vec2f(p.x,p.y+.292*p.z);
  let incise=vec2f(.097,.026);
  let change=(broad-.5)*1.736+(grain-.5)*.537;
  let p1=faceX*incise+change;
  let p2=faceZ*incise+change;
  let lip=vec2f(.264,.024);
  let cutX=vec2f(noise(p1-lip),noise(p1+lip));
  let cutZ=vec2f(noise(p2-lip),noise(p2+lip));
  let falloff=1.-smoothstep(2.74,6.81,d/f.optic.x);
  let creases=vec2f(cutZ.y-cutZ.x,cutX.y-cutX.x)*falloff;
  let ravine=dot(abs(creases),abs(across));
  let lod=clamp(log2(max(.25,d*.0121)),0.,7.);
  // Different scales of the same scan for exposed ridges, sparse meadow,
  // and the edge between them. Do not carry one tile across the landscape.
  let shift=vec2f(grain*.047,broad*.173);
  let q1=spin(p.xz,.683)*.00584+shift;
  let qx=spin(p.zy,-.386)*.00989+shift.yx;
  let qz=spin(p.xy,.079)*.00891+shift;
  let q2=spin(p.xz,-.159)*.00321-shift.yx;
  let q3=spin(p.xz,1.17)*.01932+vec2f(.016,-.013)*p.y;
  let sq=n*n*n*n;
  let weight=sq/max(.03,sq.x+sq.y+sq.z);
  let cliffX=textureSampleLevel(atlas,repeatTex,qx,27,lod-.085).rgb;
  let cliffZ=textureSampleLevel(atlas,repeatTex,qz,27,lod-.212).rgb;
  let cliff=textureSampleLevel(atlas,repeatTex,q1,27,lod-.64).rgb*weight.y+cliffX*weight.x+cliffZ*weight.z;
  let meadow=textureSampleLevel(atlas,repeatTex,q2,28,lod-1.076).rgb;
  let brush=textureSampleLevel(atlas,repeatTex,q3,27,lod+.871).rgb;
  let faults=textureSampleLevel(surface,repeatTex,q1,10,lod-1.17);
  let fx=textureSampleLevel(surface,repeatTex,qx,10,lod-.585);
  let fz=textureSampleLevel(surface,repeatTex,qz,10,lod-.714);
  let steppe=textureSampleLevel(surface,repeatTex,q2,11,lod-1.778);
  let dry=textureSampleLevel(atlas,repeatTex,uv*.0114,6,lod).rgb;
  let herbs=textureSampleLevel(atlas,repeatTex,spin(uv,.54)*.0313,7,lod+.859).rgb;
  let facets=textureSampleLevel(atlas,repeatTex,uv*vec2f(.018,.038)+vec2f(.023,-.049)*p.y,8,lod+.602).rgb;
  let fissures=clamp(11.7*dot(facets,luminance)+.55*grain,.37,1.45);
  let pines=montane(p,profile,grain,broad);
  let windShadow=biome.y+.256*(grain-.5)+.363*(drain-.226);
  let footSlope=smoothstep(2212.,2367.,elevation);
  let bank=smoothstep(.031,.722,land.y);
  let needlesWet=smoothstep(.31,.821,windShadow+.32*drain);
  let wild=mix(vec3f(.173,.114,.048),vec3f(.033,.071,.032),smoothstep(.124,.681,windShadow));
  let under=clamp(10.81*meadow.g,.316,1.68);
  let sedge=wild*mix(vec3f(.93),herbs*vec3f(2.77,4.74,6.46),.34)*(.42+.68*under);
  let season=biome.z;
  let crop=mix(vec3f(.047,.079,.021),vec3f(.15,.124,.049),smoothstep(.19,.736,season));
  let cultivation=smoothstep(.099,.324,season)*smoothstep(.09,.635,bank);
  let fields=agriculture(p,profile,season,grain,drain);
  let maize=mix(crop,fields.rgb,.886)*(.78+.361*under+.12*grain);
  let cultivated=max(cultivation,fields.a)*smoothstep(.23,.668,bank);
  let lowlands=mix(sedge,maize,cultivated);
  // Forest persists on sheltered ledges. Only the highest or
  // most exposed spurs break through it to bare rock.
  let forestEdge=rampTree(elevation,slope,broad,grain);
  let gully=smoothstep(.237,.812,windShadow*.67+.529*broad+.243*ravine);
  let treeline=mix(forestEdge,1.,gully*.729*(1.-smoothstep(.34,.612,slope))*(1.-smoothstep(3734.,4081.,elevation)));
  let damp=saturate(.48*windShadow+.46*broad+.354*ravine);
  let crowns=smoothstep(.291,.847,.32*broad+.39*grain+.49*herbs.g*4.19);
  let boughs=mix(vec3f(.013,.028,.009),vec3f(.041,.083,.021),crowns);
  let needles=boughs*(.221+.546*under+.29*broad);
  let stand=treeline*footSlope*(1.-.721*cultivated)*(.492+.508*damp);
  let canopy=saturate(stand*(.629+.751*pines.cover)+.127*needlesWet*footSlope);
  let fir=mix(vec3f(.012,.02,.017),vec3f(.043,.081,.027),smoothstep(.212,.757,pines.species));
  let mixed=mix(lowlands,mix(needles,fir,.851)*mix(vec3f(1.21,1.,.831),vec3f(.79,.858,1.152),needlesWet),canopy);
  let escarpments=clamp(cliff.r*7.31,.1,2.06);
  let bands=noise(vec2f(dot(p.xz,vec2f(.0073,-.0041)),.132*p.y+grain*.92));
  let hue=mix(vec3f(.079,.062,.049),vec3f(.129,.121,.106),smoothstep(.17,.832,bands));
  let strata=hue*(.66+dry.r)*fissures*(.341+.772*escarpments);
  let steep=smoothstep(.161,.429,slope+.158*(grain-.41)+.147*(escarpments-.92)+.104*(.52-bands)-.079*ravine);
  let alpine=smoothstep(3820.,4190.,elevation+276.*(grain-.5));
  let outcrop=max(steep*(1.-.542*treeline),alpine);
  let oxides=mix(vec3f(1.064,.935,.836),vec3f(.846,.864,.911),smoothstep(.172,.631,drain));
  let rock=mix(mixed,strata*oxides*(1.261+drain*.296),outcrop);
  let fall=clamp(slope*1.36+max(0.,dot(n,f.sun.xyz))*.17,0.,1.);
  let ice=smoothstep(4028.,4361.,elevation+241.*(broad-.5)+387.*(grain-.45)+262.*(fissures-.93)-fall*582.+ravine*259.+drain*391.-55.);
  let snow=mix(rock,vec3f(.81,.89,.951)*(.816+.17*grain),ice);
  let sediment=mix(vec3f(.061,.048,.031),vec3f(.108,.088,.058),grain);
  let fine=clamp(brush.r*7.6,.19,2.31);
  let albedo=mix(sediment,snow,bank)*(.428+.19*grain+.43*broad+.29*fine);
  let projected=(f.valleySun*vec4f(p+n*1.58+f.sun.xyz*.863,1.)).xyz;
  let vis=valleyVisibility(projected,.651)*sunThroughCloud(p);
  let relief=clamp(.427*biome.x+.738*diffuseSky,.193,1.092);
  let vault=skyIrradiance(p,n);
  let flank=basin.displaced;
  let roots=canopy*(1.-outcrop)*(1.-ice);
  let diffuseExposure=(.561+.524*flank.y)*relief;
  let bounce=vec3f(.126,.098,.073)*(1.-flank.y)*(.46+.831*vis);
  let blueHour=1.-smoothstep(.338,.754,f.sun.y);
  let skylight=(vec3f(.129,.152,.207)+vault.xyz*vec3f(.648,.712,.818))*(1.+.322*blueHour)*diffuseExposure+bounce;
  let broken=smoothstep(.037,.196,slope+.053*treeline);
  let cr=spin((faults.xy-.5)*vec2f(1.,-1.),-.683);
  let cx=spin((fx.xy-.5)*vec2f(1.,-1.),.386);
  let cz=spin((fz.xy-.5)*vec2f(1.,-1.),-.079);
  let breaks=vec3f(cr.x,0.,cr.y)*weight.y+vec3f(0.,cx.yx)*weight.x+vec3f(cz,0.)*weight.z;
  let cracks=mix(vec3f(steppe.x-.5,.0,.5-steppe.y)*1.26,breaks*1.5,broken);
  let shear=vec3f(creases.x*abs(across.x),0.,creases.y*abs(across.y));
  let ns=unit(flank+cracks*(.911+.382*broad)+shear*broken*(.841-.316*ice));
  let facing=dot(n,f.sun.xyz);
  let visibility=saturate(facing*2.87+.414);
  let crownNormal=unit(pines.flank+.45*(flank-vec3f(0.,1.,0.)));
  let sunlit=saturate(dot(ns,f.sun.xyz))*visibility;
  let top=saturate(dot(crownNormal,f.sun.xyz)+.063)*saturate(facing*2.73+.651);
  let canopyShade=.193+.987*smoothstep(.123,.813,pines.openness);
  let nl=mix(sunlit,top*canopyShade,roots);
  let sun=sunColor()*mix(vec3f(.826,.843,.89),vec3f(1.361,1.118,.963),ice)*(vis*nl/PI);
  let gullies=smoothstep(.294,.947,relief+.26*(bands-.5)-.34*ravine);
  let open=smoothstep(.397,.981,diffuseSky);
  let vegetation=mix(1.,.489+1.237*pines.openness,roots);
  let variation=mix((.62+.372*gullies+.186*open-.341*drain)*vegetation,1.,.561*ice);
  // A broken canopy occludes adjacent crowns on the shaded slope.
  let masking=mix(1.,.561+.754*saturate(2.1*nl+.443*crowns),roots);
  let rim=pow(saturate(-dot(eye,f.sun.xyz)),5.);
  let back=vec3f(.491,.643,.232)*(.14+.461*vis)*roots*rim;
  let underside=vec3f(.086,.103,.045)*(1.-abs(n.y))*(.234+.766*vis)+back;
  let color=albedo*(skylight+underside+sun*masking)*variation*(.574+.497*mix(steppe.w,faults.w,broken));
  return uplandAir(p,d,eye,color);
}
fn distant(p:vec3f,n:vec3f,albedo:vec3f,eye:vec3f,d:f32,leaf:bool)->vec3f{
  let canopy=select(.0,1.,leaf);
  let projected=(f.valleySun*vec4f(p+n*.795+f.sun.xyz*1.29,1.)).xyz;
  let vis=valleyVisibility(projected,.57)*sunThroughCloud(p);
  let nl=saturate(dot(n,f.sun.xyz)+.081*canopy);
  let bounced=vec3f(.319,.404,.572)*(.591+.398*n.y);
  let through=(.02+.319*pow(saturate(-dot(eye,f.sun.xyz)),4.))*canopy;
  let sun=sunColor()*((vis*nl+through*(.18+.82*vis))/PI);
  let variation=noise(p.xz*.387+p.y*vec2f(-.51,.41));
  let flecks=noise(p.xz*.875+p.y*vec2f(.438,.396));
  // Keep pale mineral walls and the far, backlit treeline distinct.
  let light=bounced+sun*(.58+.354*variation+.211*flecks);
  let chalk=mix(vec3f(.639,.624,.571),vec3f(.36,.352,.33),smoothstep(.82,.97,n.y));
  let pigment=select(chalk*(.696+.55*variation),vec3f(.626,.657,.712)*(.41+.696*variation+.51*flecks),leaf);
  return uplandAir(p,d,eye,light*albedo*pigment);
}
// Average density of a stratified atmosphere along a sloping path. Use
// the limit for a horizontal ray to avoid an unstable subtraction.
fn columnDepth(base:f32,top:f32,scale:f32)->f32{
  let floorH=min(base,top);
  let span=abs(base-top)*scale;
  let average=select((1.-exp(-span))/max(.0001,span),1.-.5*span,span<.003);
  return exp(-floorH*scale)*average;
}

fn uplandAir(p:vec3f,d:f32,eye:vec3f,color:vec3f)->vec3f{
  let cosine=-dot(eye,f.sun.xyz);
  let mu=saturate(cosine);
  let start=min(d,mix(.0,AIR_END,select(.0,saturate(f.air.y),f.screen.z==1.)));
  if(start>=d){
    let limit=smoothstep(6320.,7234.,length(p.xz))*(1.-smoothstep(0.,.104,-eye.y));
    if(limit>.001){return mix(color,skyColor(-eye),limit);}
    return color;
  }
  // In the planar reflection the entire path is still analytic.
  let path=d-start;
  let origin=f.eye.xyz-eye*start;
  let base=max(0.,origin.y);
  let top=max(0.,p.y);
  let low=columnDepth(base,top,.0237);
  let high=columnDepth(base,top,.00426);
  let beam=pow(mu,5.);
  // The valley is radially compressed. Along long rays the cross
  // section of air represented by the last kilometre is greater than
  // that represented by the first kilometre past the lake.
  let far=smoothstep(874.,6774.,d);
  let highSun=f.sun.y>.6;
  let molecules=vec3f(.000049,.000069,.000101)*path*(.781+.74*far)*select(1.,1.14,highSun);
  let ochre=vec3f(1.,.967,.917)*(.000072+.000213*far)*high*path;
  let weather=vec2f(.77,.47)*f.eye.w;
  let humid=low*path*.000308;
  var coverage=0.;
  var pooling=0.;
  var amount=0.;
  // Sun cut off by an intervening spur lights much less suspended
  // dust than the next sightline through an open gap in the hills.
  // Use the same world shadow as the rocks, sampled at six depths.
  for(var i=0u;i<6u;i++){
    let u=(f32(i)+.5)*.166666667;
    let volumePoint=mix(origin,p,u);
    let q=(f.valleySun*vec4f(volumePoint,1.)).xyz;
    let lit=textureSampleCompareLevel(fixedSun,lightFilter,ndcToUv(q.xy),1,q.z-.00009);
    let w=(volumePoint.xz-weather)*vec2f(.00177,.00337)+volumePoint.y*vec2f(.0064,-.0168);
    let water=noise(w);
    let fleck=noise(w.yx*3.52+water*1.19);
    let moist=smoothstep(.318,.746,.649*water+.351*fleck);
    let h=exp(-max(0.,volumePoint.y)*.0162);
    pooling+=moist*h;
    amount+=h;
    coverage+=(.71+.29*moist)*lit*sunThroughCloud(volumePoint);
  }
  let lit=coverage*.196;
  let moisture=humid*(.258+1.533*pooling/max(.263,amount));
  let blue=vec3f(.24,.404,.677)*(.829+.27*cosine*cosine);
  let pale=select(vec3f(.24,.313,.421),vec3f(.324,.411,.532),highSun)+
    select(vec3f(.907,.553,.313),vec3f(.822,.766,.651),highSun)*(beam*.618+1.192*pow(mu,15.));
  let steam=vec3f(.457,.53,.591)+vec3f(1.,.751,.481)*(.587*beam+1.169*pow(mu,14.));
  let haze=pale*(.621+.382*lit);
  let mist=steam*(.632+.373*lit);
  let extinction=molecules+ochre+vec3f(moisture);
  let emission=blue*molecules+ochre*haze+moisture*mist;
  let trans=exp(-extinction);
  let scatter=emission/max(extinction,vec3f(.00001));
  let light=mix(scatter,color,trans);
  let edge=smoothstep(6320.,7234.,length(p.xz))*(1.-smoothstep(0.,.104,-eye.y));
  if(edge>.001){return mix(light,skyColor(-eye),edge);}
  return light;
}
fn rampTree(elevation:f32,slope:f32,cloud:f32,grain:f32)->f32{
  let e=elevation+421.*(cloud-.38)+172.*(grain-.41);
  return smoothstep(2300.,2800.,e)*(1.-smoothstep(3683.,4107.,e))*(1.-smoothstep(.21,.47,slope));
}
