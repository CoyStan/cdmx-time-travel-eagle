// The corneal UVs measure transverse distance from the optical axis.
// Recover the axis from the two *curved* surface tangents. Trace a ray
// through the tear film and aqueous humour to the plane of the iris.
fn cornealAxis(n:vec3f,t:vec3f,b:vec3f,uv:vec2f)->vec3f{
  let xy=uv*(9.54/15.1);
  let z=sqrt(max(.061,1.-dot(xy,xy)));
  let tx=t*sqrt(1.-square(xy.y));
  let by=b*sqrt(1.-square(xy.x));
  return unit(n*z-tx*xy.x-by*xy.y);
}
fn raptorEye(p:vec3f,n:vec3f,eye:vec3f,t:vec3f,b:vec3f,uv:vec2f,pixel:f32,cover:f32,skyLight:vec3f)->vec3f{
  let xy=uv*(9.54/15.1);
  let z=sqrt(max(.061,1.-dot(xy,xy)));
  let tx=t*sqrt(1.-square(xy.y));
  let by=b*sqrt(1.-square(xy.x));
  let pole=unit(n*z-tx*xy.x-by*xy.y);
  let forward=unit(tx+pole*xy.x);
  let up=unit(by+pole*xy.y);
  let into=refract(-eye,n,.747);
  let depth=max(.0,(z-.749)*1.583)/max(.27,-dot(into,pole));
  let disk=uv+depth*vec2f(dot(into,forward),dot(into,up))+vec2f(-.012,.022);
  let radius=length(disk);
  let q=disk/max(.12,radius);
  let light=f.sun.xyz;
  let facing=saturate(dot(pole,light));
  let filterWidth=clamp(pixel,.004,.165);

  // Continuous polar noise in the stroma avoids a seam across the iris.
  // Irregular dark crypts cut through the two layers of radial fibres.
  let cloud=noise(8.13*disk+3.5*q);
  let stripe=noise(16.3*q+4.27*disk+cloud);
  let fleck=noise(55.23*q+9.2*disk+1.24*stripe);
  let grain=mix(.5,fleck,1.-smoothstep(.007,.037,pixel));
  let cords=(stripe*.44+grain*.56);
  let fringe=radius+.021*(grain-.5);
  let aperture=.447+.019*sin(2.37*f.eye.w)+.029*(1.-facing);
  let ring=radius-aperture+.032*(cloud-.5);
  let crypts=smoothstep(.53,.812,stripe*.46+cloud*.54)*(1.-smoothstep(.041,.242,abs(ring-.15)));
  let collar=smoothstep(.039,.107,ring)*(1.-smoothstep(.13,.237,ring));
  let lip=1.-smoothstep(.011,.061,abs(ring-.136+.063*stripe));
  let border=smoothstep(.831,.989,radius+.039*stripe);
  let stain=saturate(.709*cords+.32*cloud+.081*collar-.239*crypts);
  var iris=mix(vec3f(.035,.013,.006),vec3f(.411,.182,.058),stain*stain);
  iris+=vec3f(.147,.087,.033)*(lip*.43+smoothstep(.62,.949,cords)*.51);
  iris=mix(iris,vec3f(.012,.006,.003),.971*border);
  iris*=smoothstep(aperture-.017-filterWidth,aperture+.019+filterWidth,fringe);
  let hood=disk.y+.246*disk.x;
  let shelf=1.-smoothstep(-.354,.613,hood);
  let access=skyAccess(p,pole);
  let indirect=mix(vec3f(.112,.079,.051),vec3f(.423,.442,.472),access.x);
  let filmLight=canalBounce(p,pole,n,access);
  let reflected=reflect(-eye,n);
  let surf=foamReturn(p,pole,reflected,access.x);
  let fill=mix(indirect,skyLight,.627)+filmLight+.88*surf.rgb;
  // Return through the translucent stroma opposite the opening of
  // the lid. This narrow crescent travels with the incident light.
  let face=vec2f(dot(light,forward),dot(light,up));
  let crescent=smoothstep(.281,.797,-dot(face,disk))*(1.-border);
  let irisSun=sunColor()*cover*facing*(.187+.318*crescent);
  let pigment=iris*(fill+irisSun)*(.191+.932*shelf);

  // The membrane sweeps from the medial canthus, pauses briefly, then
  // draws back. The two passages occupy a fraction of a second. The
  // intervals follow simulation time and lengthen between sweeps.
  let clock=f.eye.w;
  let epoch=floor(clock/5.781);
  let jitter=hash(vec2f(epoch,11.777));
  let phase=clock-5.781*epoch-1.156-3.671*jitter;
  let blink=smoothstep(0.,.087,phase)*(1.-smoothstep(.106,.243,phase));
  // The translucent third eyelid protects the cornea while immersed.
  // On the way up it leaves a clear view as the head lifts.
  let water=(1.-smoothstep(.009,.457,p.y))*smoothstep(.417,.953,f.dive.x);
  let close=max(blink,water);
  let edge=uv.x+.239*uv.y+.253*square(uv.y+.37)-mix(1.67,-1.41,close);
  let veil=smoothstep(-filterWidth,.031+filterWidth,edge);
  let moisture=1.-smoothstep(.009,.046+filterWidth,abs(edge));
  let membrane=vec3f(.128,.191,.223)*(.77+.23*cloud)*(.377+.713*shelf);
  let tissue=mix(pigment*.349+membrane,pigment*.853+.101*membrane,smoothstep(.0,.54,water));
  let base=mix(pigment,tissue,veil)+vec3f(.038,.047,.05)*moisture;

  // The environment moves over the cornea as the head stabilises in
  // a turn. The highlight depends on the sun, lid, and tear film.
  let film=unit(n+(.058*moisture-.011*veil)*forward);
  let mirror=reflect(-eye,film);
  let view=saturate(dot(eye,film));
  let fresnel=.0229+.86*pow5(1.-view);
  let strip=smoothstep(-.048,.118,mirror.y);
  // An oblique glimpse under the brow. Resolve the bright sky
  // in this part of the cornea even when the iris is in shade.
  let through=smoothstep(.093,.783,mirror.y);
  // Convolve the broad sky with the footprint of the curved tear
  // film. The solar disc is resolved once, in sparkle below.
  let overhead=glossyDome(p,mirror,.037+filterWidth*1.7);
  let daylight=min(vec3f(2.17),overhead)*(.51+.49*access.x);
  let upper=mix(daylight,overhead*access.x,.593*through);
  let skyGap=smoothstep(.166,.369,mirror.y)*(1.-smoothstep(.437,.698,mirror.y));
  let clearSky=skyGap*mix(.237,1.,access.x)*smoothstep(-.173,.567,dot(pole,mirror));
  let lower=mix(vec3f(.089,.064,.033),vec3f(.126,.193,.247),canalShare)*(.429+.571*access.x);
  let reflectedWater=canalImage.w*sunColor()*exp(-square(length(mirror-canalImage.xyz)/(.213+filterWidth)));
  let sky=mix(lower,upper,strip)+clearSky*vec3f(.618,.786,1.073);
  let lid=1.-smoothstep(.451,.791,uv.y+.226*uv.x+.37*square(uv.x));
  let focus=length(mirror-light);
  let cone=.028+filterWidth*.933;
  let core=exp(-square(focus/cone))*.00247/(cone*cone);
  let halo=.041*exp(-square(focus/.105));
  let sparkle=(core+halo)*sunColor()*cover;
  // Account for the angular area of a pixel on the tear film. The
  // narrow strip of sky grows fainter as it becomes less resolved.
  let width=.157+1.14*filterWidth;
  let gleam=smoothstep(-.072,.23,mirror.y)*exp(-square((mirror.y-.283)/width));
  let gap=clearSky*gleam*vec3f(.219,.312,.383)*(.168/width);
  let globe=vec3f(.379,.547,.663)*surf.w*(.711+airCover);
  return base+.00041+lid*((sky+globe)*fresnel+sparkle+moisture*.073+gap+.144*reflectedWater);
}

// Face UVs are in millimetres. X increases along the growth direction
// of the bill, y is measured around it. A different strip represents
// the two rims of the gape and the pleated skin surrounding the eye.
// Output tangent slopes, relative diffuse reflectance, roughness.
fn rhamphotheca(st:vec2f,pixel:f32,color:vec3f)->vec4f{
  let top=st.x<143.;
  let corner=st.x>363.;
  let ring=st.x>261.&&!corner;
  let skin=ring||corner;
  let wax=select(smoothstep(.049,.273,color.r-color.b),1.,skin);
  let hard=1.-wax;
  let worn=select(0.,smoothstep(88.,112.,st.x),top);
  let polish=hard*(.773+.227*worn);
  let wet=select(0.,1.-smoothstep(.116,.692,st.y),ring);
  let fine=1.-smoothstep(.077,.317,pixel);
  let mid=1.-smoothstep(.414,1.71,pixel);
  var slope=vec2f(0.);
  var colorScale=1.;
  let smoothness=.564-.206*polish-.284*wet;
  var roughness=smoothness;
  if(mid>.0&&st.x>8.){
    // A few worn facets remain visible when the fine scuffes
    // are already below the footprint of a pixel.
    let mark=noise(st*vec2f(.183,.572));
    let grain=noise(st*vec2f(.388,.79)+mark);
    let scuff=smoothstep(.69,.914,grain+.239*(mark-.51))*mid*hard;
    let scaleMark=(.189*grain+.26*mark-.21)*mid;
    colorScale+=scaleMark+.584*scuff;
    slope+=vec2f(scaleMark*.126,.086*scuff-.012*scaleMark);
    roughness+=.078*scuff+.126*scaleMark;
    let q=st+vec2f(.217,-.451)*noise(st*.125);
    let fold=noise(q*vec2f(1.3,.327));
    let vein=noise(q*vec2f(.131,.963)+fold*.079)-.5;
    let scale=vec2f(.818,.566);
    let cell=noise(q*scale)-.5;
    let pore=noise(q*scale+.518)-.5;
    let ripple=noise(q*vec2f(1.819,.314)+.034*vein)-.5;
    slope+=mid*mix(vec2f(.022*cell+.037*ripple,.086*vein),.163*vec2f(pore+.31*ripple,cell),wax);
    colorScale+=mid*(mix(.206*vein+.179*cell+.162*ripple,.216*pore+.181*cell+.084*(fold-.5),wax));
    roughness+=mid*(.104*cell+.062*vein);
    if(fine>.0){
      // Longitudinal scratches and interrupted cross-grain growth.
      let groove=noise(q*vec2f(.373,3.99)+.096*fold);
      let scratch=smoothstep(.649,.894,groove)*smoothstep(.33,.712,fold);
      let lines=noise(q*vec2f(1.338,7.39)+.471*vein)-.5;
      let pebble=q*3.87+cell*.264;
      let a=noise(pebble)-.5;
      let c=noise(pebble+.631)-.5;
      let seam=smoothstep(.184,.491,a);
      let pits=1.-smoothstep(-.461,-.289,c);
      let raised=mix(vec2f(.062*c,.083*lines+.054*(groove-.5)),vec2f(.26*c,.237*a),wax);
      slope+=fine*raised;
      let keratin=.477*scratch+.164*(groove-.5)+.216*lines;
      colorScale+=fine*(mix(keratin,.195*seam-.228*pits+.091*a,wax));
      roughness+=fine*(.108*c+.063*lines+.052*scratch);
    }
  }
  return vec4f(slope,colorScale,clamp(roughness,.259,.689));
}

// Non-iridescent pennaceous vanes. Two tilted elliptical specular
// distributions, pigment from the cortex and diffuse medulla, and warm
// transmission through the open web. The feather frame follows the
// deformed UV gradients, including the independent terminal primaries.
// At portrait distances one texel of a long vane covers several barbs.
// Continue the web down to the scale of interlocked fibres. Both bands
// are attached to the shaft. Attenuate each against its actual footprint
// in the final view, including grazing angles and a tapering feather.
fn vaneRidges(uv:vec2f,dx:vec2f,dy:vec2f)->vec3f{
  let uv8=uv*vec2f(8.,4.);
  let sheet=floor(uv8);
  let st=fract(uv8);
  let u=(st.x-.5)*2.066116;
  let v=(st.y-.009)*1.01833;
  let side=sign(u);
  let largeVane=sheet.x<3.;
  let cap=select(6.1,13.6,sheet.x==1.||sheet.x==2.);
  let radius=sqrt(max(.00013,1.-pow(max(0.,v),cap)));
  let fan=select(.303,.163,largeVane);
  let chord=fan*radius;
  let reach=abs(u)*(1.+.071*abs(u));
  let slope=chord*reach;
  let curve=v-slope;
  let dv=1.+reach*fan*cap*.5*(1.-radius*radius)/(radius*max(.021,v));
  let normal=vec2f(-side*chord*16.53*(1.+.142*abs(u)),dv*4.07332);
  let pixel=length(vec2f(dot(dx,normal),dot(dy,normal)));
  let clusters=select(83.,169.,largeVane);
  let size=pixel*clusters;
  if(size>1.19){return vec3f(0.);}
  let tag=dot(sheet,vec2f(31.74,9.37))+side*47.29;
  let offset=(noise(vec2f(v*18.3+tag,2.77*u))-.5)*.023*abs(u)*radius;
  let pos=(curve+offset)*clusters;
  let band=1.-smoothstep(.419,1.19,size);
  let groups=vec2f(pos+tag,3.41*u+tag);
  let ridge=noise(groups)-.5;
  let curl=noise(groups+vec2f(.857,0.))-.5;
  let fine=1.-smoothstep(.159,.574,size);
  var filament=.0;
  if(fine>.001){
    let small=vec2f(3.11*pos+tag+ridge*.46,4.13*reach);
    let shaft=noise(small)-.5;
    let lip=noise(small+vec2f(.88,0.))-.5;
    filament=fine*(shaft-.79*lip);
  }
  let strength=smoothstep(.0,.063,reach);
  let groove=(.174*ridge-.136*curl)*band+.368*filament;
  let sheen=(.216*ridge-.165*curl)*band+.331*filament;
  return strength*vec3f(side*groove,-groove*.617,sheen);
}
fn vaneLobe(v:vec3f,l:vec3f,h:vec3f,n:vec3f,axis:vec3f,ax:f32,ay:f32)->f32{
  let nl=dot(n,l);
  let nv=dot(n,v);
  let nh=dot(n,h);
  if(min(nl,min(nv,nh))<.0001){return 0.;}
  let y=unit(cross(n,axis));
  let x=cross(y,n);
  let ht=vec3f(dot(h,x)/ax,dot(h,y)/ay,nh);
  let d=1./(PI*ax*ay*square(dot(ht,ht)));
  let vStretch=vec3f(dot(v,x)*ax,dot(v,y)*ay,nv);
  let lStretch=vec3f(dot(l,x)*ax,dot(l,y)*ay,nl);
  let masking=.5/(nl*length(vStretch)+nv*length(lStretch));
  let vh=saturate(dot(h,v));
  let f0=mix(.041,.85,pow5(1.-vh));
  return min(1.7,d*masking*f0*nl);
}
fn featherSky(r:vec3f,rough:f32)->vec3f{
  let floor=select(vec3f(.184,.131,.096),vec3f(.19,.151,.114),f.sun.y>.6);
  return mix(floor,reflectedDome(r,rough*rough),smoothstep(-.43,.17,r.y));
}
// The barbs part around tracks of water. Keep the groups, the footprint
// of the contact lens and the crest of the beads attached to the web.
fn soakedVane(uv:vec2f,tuft:bool,v:vec3f,n:vec3f,x:vec3f,y:vec3f,film:f32,
              pixel:f32,cover:f32,white:vec3f,base:vec3f)->vec3f{
  let mm=uv*select(vec2f(583.,1129.),vec2f(182.,225.),tuft);
  let width=select(1.17,.76,tuft);
  let groups=mm.x*.551+5.8*noise(mm*vec2f(.024,.0111))-.114*mm.y;
  let detail=1.-smoothstep(1.36,4.81,pixel);
  let ridge=noise(vec2f(groups*.263,mm.y*.019));
  let groove=mix(ridge,noise(vec2f(groups,mm.y*.038)),.84*detail);
  let split=(1.-smoothstep(.184,.397,groove))*(1.-smoothstep(.72,2.94,pixel));
  let cool=base*(1.-.429*split);
  let bend=(groove-.48)*.263;
  let axis=unit(n+x*bend);
  let r=reflect(-v,axis);
  let angle=saturate(dot(v,axis));
  let edge=.021+.407*pow5(1.-angle);
  let sky=white*edge*(.243+.936*groove)*(.362+.638*smoothstep(-.46,.52,r.y));
  let beam=sunColor()*cover*pow(saturate(dot(r,f.sun.xyz)),276.)*.114;
  var liquid=cool*(.841+.168*ridge)+sky+beam;
  if(pixel<5.27){
    let q=mm*vec2f(.114,.091)/width;
    let cell=floor(q);
    let radius=.081+.229*pow(hash(cell+31.),2.03)*film;
    let uvLocal=fract(q)-.5-.341*(vec2f(hash(cell-92.),hash(cell.yx+17.))-.5);
    let xy=uvLocal/radius;
    let d=dot(xy,xy);
    let filterRadius=clamp(.094*pixel/(radius*width),.13,1.48);
    let coverage=(1.-smoothstep(1.-filterRadius,1.+filterRadius,sqrt(d)))*
      smoothstep(.213,.682,hash(cell))*(1.-smoothstep(.97,5.27,pixel));
    if(coverage>.001){
      let cap=unit(n*sqrt(max(.091,1.-.83*d))+.91*(x*xy.x+y*xy.y));
      let reflection=reflect(-v,cap);
      let spec=pow(saturate(dot(reflection,f.sun.xyz)),57.)*cover;
      let rim=1.-saturate(dot(v,cap));
      let light=mix(vec3f(.036,.031,.022),white,smoothstep(-.53,.239,reflection.y));
      let front=smoothstep(-.071,.411,xy.y);
      let drop=cool*(.417+.983*front)+light*(.063+.263*rim)+sunColor()*spec*.196;
      liquid=mix(liquid,drop,coverage);
    }
  }
  return mix(base,liquid,film);
}
fn webAxes(n:vec3f,forward:vec3f,side:vec3f,uv:vec2f,tuft:bool)->mat2x3f{
  let tip=fract(uv.y*select(4.,3.,tuft));
  // The rectangular UV grid contracts to a point. Estimate the axis
  // from the local chord as the ellipse closes, to keep the sunlight
  // from breaking into triangles at the ends of the long primaries.
  let shaftAxis=unit(cross(n,side));
  let parallel=shaftAxis*sign(dot(shaftAxis,forward));
  let strand=unit(mix(forward-n*dot(n,forward),parallel,smoothstep(.631,.976,tip)*.927));
  let ortho=unit(cross(n,strand));
  let transverse=ortho*sign(dot(ortho,side));
  return mat2x3f(strand,transverse);
}
// A short-lived source absent from the static probes. Estimate the
// projected solid angle of the aerated water under either shoulder.
// Its albedo, unlike the unbroken surface, is high at all angles.
fn foamReturn(p:vec3f,n:vec3f,r:vec3f,access:f32)->vec4f{
  if(p.y<-.09||f.shallows.w<=.0||f.chase.w<=.0){return vec4f(0.);}
  let rise=select(1.,f.dive.w,f.dive.w>.0);
  let age=(1.-rise)/1.62;
  let radius=.463+1.713*age;
  let to=f.chase.yz-p.xz;
  let offset=vec3f(to.x,-max(.103,p.y),to.y);
  let dir=unit(offset);
  let size=radius*radius/(radius*radius+dot(offset,offset));
  let falloff=size*mix(abs(dir.y),1.,.387*size);
  let visible=smoothstep(-.084,.136,p.y)*smoothstep(.135,.88,rise);
  let energy=falloff*visible*(.677+.209*rise)*f.shallows.w*f.chase.w;
  let nd=saturate((dot(dir,n)+.541*size)/(1.+.51*size));
  let solar=sunColor()*(f.sun.y/PI)*airCover;
  let incident=solar+vec3f(.309,.421,.576)*access*f.params.z;
  let light=incident*vec3f(.526,.652,.711)*energy;
  let gloss=smoothstep(.534-.777*size,.997,dot(dir,r))*saturate(-r.y+.17);
  return vec4f(light*nd,gloss*energy);
}
// The horn, cere, gape and toe scales face the same pool of
// aerated water as the feathers. The ordinary material response
// already includes the sky, city probes and non-foaming water.
fn keratinBounce(p:vec3f,n:vec3f,v:vec3f,base:vec3f,rough:f32,ao:f32,id:u32,uv:vec2f)->vec3f{
  let shell=id==37u;
  if(!shell&&f.chase.w<=0.){return vec3f(0.);}
  let r=reflect(-v,n);
  let access=skyAccess(p,n).x;
  let foam=foamReturn(p,n,r,access);
  let wet=smoothstep(.14,.971,f.dive.z);
  let cavity=.263+.737*ao;
  let facing=saturate(dot(n,v));
  let reflection=.021+.527*pow5(1.-facing);
  let broad=vec3f(.379,.547,.663)*foam.a*(.711+airCover);
  // Use the live reflected sun from the same column through the lake.
  let spread=.207+.418*rough*rough;
  let halo=exp(-square(length(r-canalImage.xyz)/spread))*canalImage.w*sunColor();
  let gloss=(broad*reflection+.321*halo)*wet;
  let bounced=base*foam.rgb*(.233+.132*wet);
  var transmitted=vec3f(0.);
  if(shell){
    // The yellow wax and the softer edge of the gape scatter
    // sunlight across a short path even when the jaw shades itself.
    let yellow=smoothstep(.051,.197,base.r-base.b);
    let soft=select(.041,.071,uv.x>363.);
    let edge=.417+.583*pow(1.-facing,1.87);
    let through=saturate(-dot(f.sun.xyz,n));
    let wrap=yellow*(soft*through*edge+.008);
    transmitted=base*vec3f(.951,.673,.212)*wrap*sunColor()*airCover;
  }
  let lower=shell&&uv.x>129.&&uv.x<260.;
  // Occlusion under the hooked upper mandible, and fine transverse
  // relief of the softer wax continuing into the cornified edge.
  let lip=smoothstep(164.,217.,uv.x);
  let wax=1.-smoothstep(6.7,17.4,abs(uv.y));
  let bill=select(.951,.409+.389*lip+.158*(1.-wax),lower);
  let irregular=select(1.,.863+.247*noise(uv*vec2f(.171,.297)),shell);
  return (bounced+gloss+transmitted)*cavity*bill*irregular;
}
fn featherBSDF(p:vec3f,n:vec3f,ng:vec3f,v:vec3f,pigment:vec3f,rough:f32,occlusion:f32,
      strand:vec3f,transverse:vec3f,uv:vec2f,measure:vec4f,tuft:bool,retained:f32,shade:f32,sky:vec3f)->vec3f{
  let l=eagleSun();
  let h=unit(l+v);
  let st=fract(uv*select(vec2f(8.,4.),vec2f(6.,3.),tuft));
  let tile=select(floor(uv.x*8.),6.,tuft);
  let u=2.*st.x-1.;
  let a=abs(u);
  let tip=st.y;
  let major=tile<3.;
  let shaft=1.-smoothstep(.002,.025+.027*(1.-tip),a);
  let edge=max(smoothstep(.725,1.,a),smoothstep(.864,1.,tip));
  let ind=smoothstep(-.064,.064,u)*2.-1.;
  let spread=select(.341,.559,major)-.217*tip*tip+.128*rough;
  let barb=unit(strand+transverse*(ind*spread));
  let hook=unit(transverse*.904-strand*(ind*.681));
  let nl=dot(n,l);
  let nv=saturate(dot(n,v));
  let through=saturate(dot(v,-l));
  let along=dot(ng,l);
  let saturation=max(retained,f.dive.z*select(.91,.84,tuft));
  var cling=1.;
  if(saturation>.006){cling=.72+.52*noise(uv*vec2f(47.48,31.6));}
  let film=saturate(saturation*cling*(1.212-.39*measure.w-.217*shaft));
  if(p.y<.261&&usePrism()){
    // Silver pockets cling between neighbouring barbules. Stretch
    // their domains along the web and keep the central shaft clear.
    let angle=ind*st.x-.467*st.y;
    let pocket=noise(vec2f(angle*28.,st.y*6.1)+tile*13.1+pigment.rg*2.);
    let bond=select(.71,1.,tuft);
    trappedAir=(.054+.438*smoothstep(.319,.819,pocket))*(1.-.894*shaft)*
      (.581+.419*occlusion)*bond*(.52+.48*film);
  }
  // The dry primaries show a cooler moving stripe of reflected sky
  // above warm umber. The cortex is more translucent near a worn edge.
  let wear=smoothstep(.41,.927,tip)*smoothstep(.018,.46,1.-measure.w);
  let grainTint=mix(vec3f(1.122,1.023,.957),vec3f(1.36,1.16,1.027),wear);
  let base=pigment*select(1.127,.984,major)*grainTint*(1.-.226*film);
  let tone=saturate(7.53*dot(base,luminance));
  let ao=saturate((occlusion-.269)*1.368);
  let access=skyAccess(p,ng);
  let other=canalBounce(p,n,ng,access);
  // The field has both cosine integrals, at identical probe weights.
  // Thin inner webs show warm light from overhead while the dark
  // upper coverts receive the moving blue-green return off the lake.
  // Occluded roots see mostly their neighbours. Predict a second
  // diffuse encounter there from the local feather albedo.
  let inside=transmittedCone+farSide*(1.-localCone.w);
  let across=inside*f.params.z;
  let featherTint=sqrt(clamp(base,vec3f(.0),vec3f(.768)));
  let reserve=(1.-ao)*(.146+.37*ao)*featherTint;
  let foam=foamReturn(p,n,reflect(-v,n),access.x);
  let mutual=(sky+other+foam.rgb+.533*across)*reserve;
  let fill=(sky+other+foam.rgb)*(ao*.827+.173)+mutual;
  // The dark primary tips reflect a cool moving strip of sky. Broader
  // lobes on the downy tracts soften the reflection on the nape.
  let reflected=reflect(-v,n);
  // Let dark feathers reflect the ground under the wing. At a bank the
  // same highlight can see the warm wall and the sky on successive vanes.
  let aperture=mix(access.x,saturate(2.141*localAperture),localCone.w);
  let opening=featherSky(reflected,rough);
  let oblique=smoothstep(-.424,.463,reflected.y);
  let cover=localCone.w*mix(.916-.721*aperture*oblique,.967-.106*aperture*oblique,enclosed);
  let land=mix(opening,localCone.xyz*(1.041+.421*rough),cover);
  // The broad lower lobe sees a moving patch of open water. The
  // static probes include its diffuse return, while the air / water
  // interface reflects a much brighter sky at a grazing angle.
  let waterAngle=saturate(-reflected.y);
  let lakeF=.021+.847*pow5(1.-waterAngle);
  let above=sky+.652*across;
  let green=vec3f(.116,.194,.237)*(.279+.721*aperture);
  let image=mix(green,above*1.266,lakeF);
  let nearLake=canalShare*smoothstep(-.147,.273,-reflected.y);
  let window=mix(land,max(land,image),nearLake);
  // The aperture and the cosine lobe already include occlusion.
  // Applying the whole normal-facing term again crushed the ventral
  // primaries when the reflection saw the bright mouth of an arch.
  let facingLight=dot(sky+.662*other+foam.rgb,luminance);
  let skyShare=mix(.681,1.,saturate(facingLight*2.78));
  let fresnel=.041+.278*pow5(1.-nv);
  let tilt=dot(reflected,barb);
  // A broad lobe in the shafts, a narrower one in the flatter
  // beard. The optical axis is local to each half of the folded vane.
  let line=dot(barb,v);
  let ribbon=square(1.-square(line));
  let sheen=.624+.214*tilt*tilt+.713*ribbon;
  let gloss=f.plumage.y*select(select(.363,.437,tuft),.519,major)*(1.+1.02*film);
  let reflectedFoam=vec3f(.36,.51,.612)+sunColor()*f.sun.y*airCover*.141;
  let liquidWindow=mix(window,reflectedFoam,foam.a);
  let white=mix(liquidWindow,vec3f(dot(liquidWindow,luminance)),.31);
  let reflectedTint=select(vec3f(.851,.911,1.074),vec3f(.959,.887,.791),tuft);
  let visibleFibres=ao*(1.348-.348*ao);
  // Interlocked hooks have a much wider normal distribution than the
  // glossy face of a barb. Put the remaining part of the dielectric
  // response into a low broad stripe about the crossing fibres. Tint
  // only the part that has already encountered pigmented cortex.
  let hookCos=dot(hook,v);
  let lie=square(1.-square(hookCos));
  let turn=saturate(.137+.612*lie+.298*ribbon);
  let source=sky+other+foam.rgb+.334*across+mutual;
  let filteredLight=mix(source,white,.317);
  let coatTint=clamp(.716+1.614*featherTint,vec3f(.773),vec3f(1.249));
  let enamel=mix(coatTint,vec3f(.873,.976,1.032),.314*film);
  let uncovered=saturate(1.-.837*gloss);
  let budget=.039*uncovered+.011*film;
  let fuzz=visibleFibres*budget*(.217+.917*turn)*select(.967,1.244,tuft);
  let softReturn=filteredLight*enamel*fuzz;
  let skySpec=softReturn+white*mix(reflectedTint,vec3f(.87,1.,1.16),film)*(fresnel*sheen*skyShare*gloss*visibleFibres*(1.-.293*rough));
  let bend=.113*ind-.055*ind*tip;
  let crest=unit(n+.079*strand+bend*transverse);
  let grain=unit(n-.102*strand-bend*.27*transverse);
  let width=max(.117,rough*rough*(1.-.472*film));
  let lobe=vaneLobe(v,l,h,crest,barb,width*.833+.052,width*2.21+.093);
  let haze=vaneLobe(v,l,h,grain,hook,width*.761+.133,width*1.433+.129);
  let surface=pow(saturate(1.-square(dot(barb,h))),28.)*pow(saturate(dot(n,h)),6.);
  let reflectedDirect=(.551*lobe+.211*haze+.023*surface)*gloss;
  // Masking between fibres increases towards grazing angles.
  let angle=saturate(dot(ng,l)*2.921+.481);
  let polish=mix(vec3f(.889,.877,.867),vec3f(1.,.846,.738),tone);
  let rim=pow(1.-nv,2.37);
  let glint=smoothstep(.676,.99,through)*rim;
  let screen=shade*(.257+.743*ao)*angle;
  var specular=polish*sunColor()*screen*reflectedDirect;
  if(canalImage.w>.0004){
    // Trace the reflected sun through the same anisotropic cortex.
    // Capillary slopes within the cell broaden the incident lobe.
    let ray=canalImage.xyz;
    let spread=vaneLobe(v,ray,unit(v+ray),crest,barb,width*.834+.153,width*1.88+.171);
    let lit=saturate(dot(ng,ray)*2.327+.463);
    specular+=polish*sunColor()*(spread*canalImage.w*lit*visibleFibres*gloss*.812);
  }
  // An unpigmented sliver transmits more light. Very little direct
  // light makes it through a stack of overlapping, dark webs.
  let web=clamp(1.-measure.w,.0,1.);
  let thickness=saturate(.061+.618*web+.12*edge+.16*tone)*(1.-.81*shaft)*(1.-.318*film);
  let forwardLobe=pow(through,7.)*(.031+.123*rim+.048*edge);
  // Absorb more in the dark central panel and the wet rachis.
  let thinEdge=.729+.161*edge+.287*tone;
  let trans=(.048*saturate(-nl)+forwardLobe+glint*.123)*thickness*thinEdge;
  let sunlight=sunColor()*airCover;
  let passage=dot(mantleLight,vec2f(.729,.271));
  let penetrates=(.004+.459*pinionCover+.537*passage)*(.251+.749*occlusion);
  // A worn translucent web passes skylight as well as the solar
  // disk. The optical depth is much higher over the central shaft
  // and where a second layer closes a gap. Keep the medulla warmer
  // than the reflection on the outer keratin.
  let thinning=(.062+.82*thickness)*(.279+.721*ao)*select(.734,.367,tuft);
  let transmitted=across*(.089*featherTint+.612*base)*thinning;
  // Light escaping the flanks of a stack is diffuse and reddish.
  // Subtract the directly lit fraction. Exclude thick body depths.
  let overlap=max(.0,mantleLight.y-pinionCover);
  let amber=overlap*(.013+.039*web)*(.423+.577*ao)*(.57+.43*tip);
  let internal=amber*sunlight*featherTint*vec3f(.473,.262,.164);
  let filtered=(sunlight*vec3f(1.,.617,.357)*penetrates*trans+transmitted+internal)*f.plumage.z;
  let diff=saturate(mix(along,nl,.67)*.934+.093);
  let scatter=sqrt(max(base,vec3f(0.)))*through*rim*(.013+.012*tip);
  let velvet=base*(.916/PI)*diff+scatter;
  // A diffuse floor was estimated for the free sky. A measured
  // interior already includes even the long paths below the bird.
  let diffuse=(fill+vec3f(.019,.017,.016)*(1.-.814*enclosed))*base;
  // At a low bank the long open strip on the opposite side of
  // the canal subtends a larger angle than the water under the
  // shoulder. Scatter that shallow return along the outer fibres.
  // The struck face, roots and underwater surfaces stay occluded.
  let wakeSky=canalShare*(1.-enclosed)*(.36+.64*aperture);
  let horizon=(1.-.69*abs(ng.y))*(.43+.57*ribbon);
  let wetEdge=(.26+.34*tip+.87*edge+.42*shaft)*(.82+.37*film);
  let reflectedBank=vec3f(.093,.124,.144)+.327*source+.153*above;
  let lowLight=reflectedBank*(.462*wakeSky*horizon*wetEdge*visibleFibres);
  // When flying into the sun the overlapping vanes screen the
  // skylight reaching the mantle. Resolve the layer thickness once,
  // preserving direct rim light and the transmission of the thin tips.
  let back=smoothstep(.394,.939,through)*(1.-smoothstep(.214,.603,f.sun.y));
  let stacked=(1.-.667*thickness)*(.784+.216*overlap);
  let mantle=saturate(back*stacked*(1.-.446*screen));
  let bodyReturn=diffuse*(1.-.654*mantle)+skySpec*(1.-.572*mantle);
  let rimReturn=filtered*(1.+.941*back*edge*thickness);
  let color=bodyReturn+lowLight*(1.-.37*mantle)+sunColor()*shade*velvet+rimReturn+specular
      +fireLight(p,n,v,base,rough);
  diffuseShare=saturate(dot(diffuse,luminance)*(1.-.654*mantle)/max(.0003,dot(color,luminance)));
  // The droplets become a connected film just below the wave.
  // Let a cap wet progressively instead of switching at a fixed height.
  if(film>.012&&p.y>-.174){
    let pixel=distance(p,f.eye.xyz)*1000./f.optic.x;
    let layer=select(1.,smoothstep(-.113,.063,p.y-waterLevelAt(p.xz)),p.y<.23);
    return soakedVane(uv,tuft,v,n,transverse,strand,film*layer,pixel,screen,white,color);
  }
  return color;
}
