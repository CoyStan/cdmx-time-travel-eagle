@group(2) @binding(0) var fixedSun:texture_depth_2d_array;
@group(2) @binding(1) var midSun:texture_depth_2d;
@group(2) @binding(2) var closeSun:texture_depth_2d;
@group(2) @binding(3) var pinionSun:texture_depth_2d;
@group(2) @binding(4) var lightFilter:sampler_comparison;
@group(2) @binding(6) var coverage:texture_2d<f32>;
@group(2) @binding(7) var bilinear:sampler;
@group(2) @binding(8) var cityLight:texture_3d<f32>;
@group(2) @binding(9) var templeLight:texture_3d<f32>;
@group(2) @binding(10) var marketLight:texture_3d<f32>;
@group(2) @binding(12) var photonField:texture_3d<f32>;
@group(2) @binding(13) var banks:texture_2d<f32>;
@group(2) @binding(15) var<storage,read> oil:array<vec4f>;
@group(2) @binding(16) var foregroundSun:texture_depth_2d;
@group(2) @binding(17) var northLight:texture_3d<f32>;
var<private> shadowPixel:vec2f;
fn crackle(p:vec3f)->f32{
  let seed=dot(p,vec3f(3.973,1.613,-.746));
  let t=f.eye.w;
  return sin(t*12.6+seed)+.53*sin(t*18.2+seed*.31)+.32*cos(t*33.6-seed);
}
// Finite emitter above the burning coals. The bowl screens surfaces
// directly beneath. Keep the red fill along the stone immediately below.
fn fireLight(p:vec3f,n:vec3f,view:vec3f,base:vec3f,rough:f32)->vec3f{
  if(f.hearth.x<.001||max(abs(p.x),abs(p.z))>=800.||p.y>=79.){return vec3f(0.);}
  let tile=vec2u(floor(p.xz*.1)+80.);
  let list=vec2u(oil[tile.x+tile.y*160u].xy);
  var sum=vec3f(0.);
  for(var i=list.x;i<list.y;i++){
    let lamp=oil[i];
    let size=lamp.w;
    let q=(lamp.xyz-p)/size;
    let dd=dot(q,q);
    if(dd>34.81){continue;}
    let pulse=crackle(lamp.xyz);
    let v=q+vec3f(.054*pulse,.323+.046*pulse,.026*pulse);
    let dir=unit(v);
    let mask=(1.-smoothstep(.54,1.,dir.y))*.935+.065;
    let taper=1.-smoothstep(4.,34.81,dd);
    let flux=(.69+.128*pulse)*taper*mask/(.405+dot(v,v));
    let diff=base*(saturate(dot(n,dir)*.964+.197)+.077);
    let h=unit(dir+view);
    let spec=pow(saturate(dot(n,h)),mix(74.,9.,rough))*.11;
    sum+=vec3f(1.,.397,.097)*(diff+spec)*flux;
    let coal=(1.-smoothstep(.321,.639,length(q.xz)))*(1.-smoothstep(.078,.24,abs(q.y)));
    let structure=noise(p.xz*24.+p.y*16.);
    let burn=coal*(.167+.833*smoothstep(.395,.76,structure))*(.811+.138*pulse);
    sum+=burn*vec3f(1.37,.163,.012)*saturate(n.y+.19);
  }
  return sum*f.hearth.x;
}
fn sunColor()->vec3f{return f.params.y*sunSpectrum();}
fn visibility(map:texture_depth_2d,q:vec3f,soft:f32)->f32{
  let uv=ndcToUv(q.xy);
  let inv=soft/f32(textureDimensions(map).x);
  let a=vec2f(.824,.344)*inv;
  let b=vec2f(-a.y,a.x);
  var t=textureSampleCompareLevel(map,lightFilter,uv+a,q.z);
  t+=textureSampleCompareLevel(map,lightFilter,uv-a,q.z);
  t+=textureSampleCompareLevel(map,lightFilter,uv+b,q.z);
  t+=textureSampleCompareLevel(map,lightFilter,uv-b,q.z);
  return t*.25;
}
fn valleyVisibility(q:vec3f,soft:f32)->f32{
  let uv=ndcToUv(q.xy);
  let a=vec2f(.824,.344)*(soft/f32(textureDimensions(fixedSun).x));
  let b=vec2f(-a.y,a.x);
  let first=textureSampleCompareLevel(fixedSun,lightFilter,uv+a,1,q.z)+textureSampleCompareLevel(fixedSun,lightFilter,uv-a,1,q.z);
  let second=textureSampleCompareLevel(fixedSun,lightFilter,uv+b,1,q.z)+textureSampleCompareLevel(fixedSun,lightFilter,uv-b,1,q.z);
  return (first+second)*.25;
}
fn lightOffset(p:vec3f,n:vec3f,bias:f32)->vec4f{
  let nl=dot(n,f.sun.xyz);
  let normal=n*(smoothstep(-.161,.109,nl)*2.-1.);
  let shift=bias*(normal*(1.-.8*abs(nl))+.37*f.sun.xyz);
  return vec4f(p+shift,1.);
}
fn shadowCoord(index:u32,p:vec3f,n:vec3f,bias:f32)->vec3f{
  return (f.shadow[index]*lightOffset(p,n,bias)).xyz;
}
fn coverageWeight(q:vec3f)->f32{
  let u=max(abs(q.x),abs(q.y));
  return (1.-smoothstep(.826,.998,u))*step(0.,q.z)*step(q.z,1.);
}
// Reconstruct a blocker distance in metres, on a plane tangent to the
// receiving surface. A low sun otherwise self-shadows a whole paving slab
// as soon as the filter reaches past its first texel.
fn penumbra(map:texture_depth_2d,q:vec3f,n:vec3f,span:f32,range:f32,projection:mat4x4f)->f32{
  if(f.air.x<.01||f.focus.w<.5||f.screen.z==2.){return visibility(map,q,1.05);}
  let pixels=f32(textureDimensions(map).x);
  let uv=ndcToUv(q.xy);
  let at=uv*pixels;
  let spacing=span/pixels;
  let metric=spacing/range;
  let nl=dot(n,f.sun.xyz);
  let projected=(projection*vec4f(n,0.)).xy*vec2f(.5,-.5)*span;
  let slope=projected*metric*nl/max(.0081,nl*nl);
  let angular=.00465*f.air.x/spacing;
  let reach=clamp(angular*23.,1.21,5.27);
  // Rotating the kernel in blocks of a quarter shadow texel creates
  // bands on nearby faces. Decorrelate on the film plane, and centre
  // the average on each receiver's own subtexel position.
  let cell=select(floor(at*4.),floor(shadowPixel),f.aperture.y>.5);
  let phase=TAU*fract(ig(cell)+.618034*(f.sun.w%32.));
  var a=vec2f(cos(phase),sin(phase));
  let turn=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689);
  var mass=.0001;
  var distance=0.;
  for(var k=0u;k<7u;k++){
    let p=floor(at+a*reach*sqrt(f32(k)/6.));
    let z=textureLoad(map,vec2i(p),0);
    let gap=(q.z+dot(slope,p+.5-at)-z)*range;
    let w=smoothstep(.036,.483,gap);
    mass+=w;distance+=max(gap,0.)*w;
    a=turn*a;
  }
  let radius=clamp(distance/mass*angular,.76,10.5);
  var light=0.;
  for(var k=0u;k<9u;k++){
    let offset=a*radius*sqrt((f32(k)+.5)/9.);
    light+=textureSampleCompareLevel(map,lightFilter,uv+offset/pixels,q.z+dot(slope,offset));
    a=turn*a;
  }
  return light/9.;
}
// Project the silhouette from the eagle's own 2.95 mm light grid.
// A receiver behind the shadow camera's short far plane can still be
// in the umbra. Never compare behind clear depth (1.0). Keep the real
// separation for estimating the penumbra on the water or the street.
fn eagleShadow(p:vec3f)->f32{
  let delta=p-f.eagle.xyz;
  let range=-dot(delta,eagleSun());
  if(range< -1.49||range>109.||dot(delta,delta)-range*range>3.38){return 1.;}
  let q=(f.shadow[3]*vec4f(p,1.)).xyz;
  if(max(abs(q.x),abs(q.y))>=1.){return 1.;}
  let point=vec3f(q.xy,min(.999999,q.z));
  let softness=.00465*f.air.x*max(range,0.)*338.91;
  if(softness<1.46){return visibility(pinionSun,point,.876);}
  let angle=(ig(shadowPixel)+.618034*(f.sun.w%16.))*TAU;
  let uv=ndcToUv(q.xy);
  var arm=vec2f(cos(angle),sin(angle))*softness/1024.;
  let turn=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689);
  var value=0.;
  for(var i=0u;i<8u;i++){
    let radius=sqrt((f32(i)+.29)/8.);
    value+=textureSampleCompareLevel(pinionSun,lightFilter,uv+arm*radius,point.z);
    arm=turn*arm;
  }
  return mix(.125*value,1.,smoothstep(36.,106.,range));
}
var<private> directSky:f32=1.;
var<private> airCover:f32;
var<private> pinionCover:f32;
// Distance from the sun-facing surface of the plumage, in metres.
// Integrate the surviving flux before filtering. Averaging depth
// across an open notch would let light through an entire wing.
// The first mean free path spans one thin vane, the second allows
// a weaker return through the looser, overlapping contour feathers.
var<private> mantleLight:vec2f;
fn vaneTransport(field:texture_depth_2d,uv:vec2f,z:f32,span:f32,incidence:f32)->vec2f{
  let size=vec2i(textureDimensions(field));
  let pc=uv*vec2f(size)-.5;
  let bp=vec2i(floor(pc));
  let st=fract(pc);
  let lo=clamp(bp,vec2i(0),size-1);
  let hi=clamp(bp+1,vec2i(0),size-1);
  let top=vec4f(textureLoad(field,lo,0),textureLoad(field,vec2i(hi.x,lo.y),0),
                textureLoad(field,vec2i(lo.x,hi.y),0),textureLoad(field,hi,0));
  let weight=vec2f(1.-st.x,st.x).xyxy*vec4f(1.-st.yy,st.yy);
  // Clamp the grazing correction near the contour. The capture
  // texel is 2.95 mm across, including a little raster depth bias.
  let offset=.0011+.0026*square(1.-incidence);
  let path=max(vec4f(0.),(z-top)*span-offset);
  return vec2f(dot(weight,exp2(-path*284.)),dot(weight,exp2(-path*64.3)));
}
fn mantleShade(p:vec3f,n:vec3f)->f32{
  // Compare close to the front face of a web, without the large
  // stand-off a wall or a tree needs. A tucked cover overlaps its
  // neighbour by millimetres. Retain those seams as the bird rolls.
  let key=eagleSun();
  let side=select(-1.,1.,dot(n,key)>0.);
  let q=(f.shadow[3]*vec4f(p+.000971*n*side+.000644*key,1.)).xyz;
  let uv=ndcToUv(q.xy);
  let angular=saturate(abs(dot(n,key)));
  mantleLight=vaneTransport(pinionSun,uv,q.z,6.4,angular);
  let radius=mix(.51,.87,angular);
  let axis=vec2f(.000956,.000413)*radius;
  let turn=vec2f(axis.y,-axis.x);
  var result=textureSampleCompareLevel(pinionSun,lightFilter,uv,q.z)*.314;
  for(var i=0u;i<2u;i++){
    let offset=select(turn,axis,i==1u);
    result+=.1715*(textureSampleCompareLevel(pinionSun,lightFilter,uv+offset,q.z)
        +textureSampleCompareLevel(pinionSun,lightFilter,uv-offset,q.z));
  }
  return result;
}
// The shadow of a 0.55 degree solar disc. A depth discontinuity
// changes the support continuously in *metres*. The blocker survey
// follows a fixed spiral in light space rather than the eye's current
// pixel, so a bank cannot rotate the noise through a shadow.
fn solarDisc(map:texture_depth_2d,q:vec3f,n:vec3f,span:f32,range:f32,proj:mat4x4f,bird:bool)->f32{
  if(bird){return penumbra(map,q,n,span,range,proj);}
  if(f.air.x<.01||f.focus.w<.5||f.screen.z==2.){return visibility(map,q,1.05);}
  let size=f32(textureDimensions(map).x);
  let uv=ndcToUv(q.xy);
  let at=uv*size;
  let pitch=span/size;
  let nl=dot(n,f.sun.xyz);
  let local=(proj*vec4f(n,0.)).xy*vec2f(.5,-.5)*span;
  let slope=local*((pitch/range)*nl/max(.009,nl*nl));
  let angular=.0048*mix(1.,f.air.x,.337)/pitch;
  let reach=clamp(angular*12.,1.27,5.11);
  var axis=vec2f(.9659258,.258819);
  let turn=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689);
  var total=.0001;
  var blockers=.0;
  for(var j=0;j<7;j++){
    let r=f32(j)/6.;
    let x=at+axis*(reach*r);
    let p=floor(x);
    let z=textureLoad(map,vec2i(p),0);
    let gap=(q.z+dot(slope,p+.5-at)-z)*range;
    let w=smoothstep(.017,.213,gap)*(1.-.443*r);
    total+=w;
    blockers+=min(67.,max(.0,gap))*w;
    axis=turn*axis;
  }
  let distance=blockers/total;
  let sun=angular*distance;
  // Convolve the projected limb with the shadow texel. Near the foot
  // the distribution is smaller than one texel. Integrate that case
  // with a square-symmetric four point rule without stochastic jitter.
  let radius=min(10.5,sqrt(.375+sun*sun));
  let extent=select(4u,12u,radius>1.461);
  var sum=.0;
  var weight=.0;
  var v=vec2f(.9238795,.3826834);
  for(var i=0u;i<extent;i++){
    let outer=i>=4u;
    let width=select(mix(.64,.39,smoothstep(1.09,1.46,radius)),.838,outer);
    let share=select(1.,.884*smoothstep(1.461,2.36,radius),outer);
    let delta=v*(width*radius);
    let lit=textureSampleCompareLevel(map,lightFilter,uv+delta/size,q.z+dot(slope,delta));
    sum+=share*lit;
    weight+=share;
    v=select(vec2f(-v.y,v.x),vec2f(v.x-v.y,v.x+v.y)*.707106781,outer);
  }
  return sum/weight;
}
fn shadow(p:vec3f,n:vec3f,isPlumage:bool)->f32{
  let nearQ=shadowCoord(2u,p,n,.017);
  let weight=coverageWeight(nearQ);
  var lit=0.;
  if(weight>0.){
    var foreground=0.;
    if(f.aperture.x>0.&&f.screen.z==1.){
      let near=1.-smoothstep(5.3,8.,distance(f.focus.xyz,p));
      if(near>.001){
        let q=(f.foreground*lightOffset(p,n,.00177)).xyz;
        foreground=near*coverageWeight(q)*f.aperture.x;
        if(foreground>.001){lit=solarDisc(foregroundSun,q,n,7.68,320.,f.foreground,isPlumage)*foreground;}
      }
    }
    if(foreground<1.){lit+=solarDisc(closeSun,nearQ,n,48.,320.,f.shadow[2],isPlumage)*(1.-foreground);}
    lit*=weight;
  }
  if(weight<1.){
    let middle=shadowCoord(1u,p,n,.061);
    let w=coverageWeight(middle);
    var low=0.;
    if(w>0.){low=w*solarDisc(midSun,middle,n,226.,1000.,f.shadow[1],isPlumage);}
    if(w<1.){
      let high=shadowCoord(0u,p,n,.226);
      var v=1.;
      let amount=coverageWeight(high);
      if(amount>0.){
        v=textureSampleCompareLevel(fixedSun,lightFilter,ndcToUv(high.xy),0,high.z);
      }
      if(amount<1.){
        let q=(f.valleySun*vec4f(p+n*1.06+f.sun.xyz*.85,1.)).xyz;
        v=mix(valleyVisibility(q,.664),v,amount);
      }
      low+=(1.-w)*v;
    }
    lit+=low*(1.-weight);
  }
  directSky=sunThroughCloud(p);
  lit*=directSky;
  if(isPlumage){
    airCover=lit;
    pinionCover=mantleShade(p,n);
    lit*=mix(.081,1.,pinionCover);
  }else if(lit>.001){
    lit*=eagleShadow(p);
  }
  return lit;
}
fn skyAccess(p:vec3f,n:vec3f)->vec3f{
  let uv=(p.xz+.51*n.xz)/1536.+.5;
  let data=textureSampleLevel(coverage,bilinear,uv,0.).rgb;
  let influence=1.-smoothstep(1.6,10.,p.y);
  return mix(vec3f(1.,.13,.06),data,influence);
}
var<private> farSide:vec3f;
// Zeroth and first moment of radiance reflected by the scene, plus
// the solid angle and centroid of the visible opening, after projection
// onto the receiving plane. These fields cross-fade at district edges.
var<private> skyWindow:vec4f;
var<private> wallReturn:vec4f;
var<private> fieldTrust:f32;
var<private> newWindow:bool;
fn volumeSide(field:texture_3d<f32>,uv:vec3f,n:vec3f,thin:bool,blend:f32)->vec3f{
  let margin=2./f32(textureDimensions(field).z);
  let coord=vec3f(uv.xy,clamp(uv.z,margin,1.-margin)*.25);
  let sky=textureSampleLevel(field,bilinear,coord,0.);
  let flux=textureSampleLevel(field,bilinear,coord+vec3f(0.,0.,.25),0.);
  let pole=textureSampleLevel(field,bilinear,coord+vec3f(0.,0.,.5),0.);
  let energy=flux.xyz;
  let lobe=pole.xyz*2.-1.;
  let skyCosine=saturate(sky.w*.5+dot(sky.xyz-.5,n)*1.064);
  let angular=clamp(1.+1.75*dot(lobe,n),.096,2.72);
  // The first moment of visibility points towards openings in the
  // courtyard. It steers the spectral estimate near an occluder.
  let available=unit(sky.xyz-.5);
  let aperture=unit(n+available*(.123+.534*(1.-sky.w)));
  let light=mix(vec3f(.334,.432,.609),skySpectrum(aperture),.827);
  // Reflected energy already includes diffuse skylight. Only attenuate
  // the part that responds to passing clouds on the direct path.
  let diffuse=energy*energy*angular*(.494+.506*directSky);
  let indirect=skyCosine*light*f.lightField.y+diffuse*f.lightField.z;
  if(newWindow){
    let second=textureSampleLevel(field,bilinear,coord+vec3f(0.,0.,.75),0.);
    let u=(vec2f(pole.a,second.x)-.5)/5.25;
    let m=(second.yzw-.5)/5.25;
    let qn=vec3f(u,-u.x-u.y)*n+m*n.yzx+m.zxy*n.zxy;
    let first=(sky.xyz-.5)/1.88;
    // V is a binary function on the sphere. The first three coefficients
    // of 4 max(dot(n,d),0) against V are 1, 2 and 15/8 in this basis.
    let opening=saturate(.5*sky.w+2.*dot(first,n)+1.875*dot(n,qn));
    let axis=unit(first*.593+qn+n*(sky.w/6.)+vec3f(.0,.019,.0));
    let ratio=clamp(1.+1.97*dot(lobe,n),.107,2.97);
    let value=energy*energy*ratio;
    skyWindow=mix(skyWindow,vec4f(axis,opening),blend);
    wallReturn=mix(wallReturn,vec4f(value,flux.a),blend);
    fieldTrust=mix(fieldTrust,1.,blend);
  }
  if(thin){
    // The two cosine integrals share all three texture samples. The
    // first moments reverse sign on the other side of a leaf or feather.
    let open=saturate(sky.w*.5-dot(sky.xyz-.5,n)*1.064);
    let lobeBack=clamp(1.-1.75*dot(lobe,n),.096,2.72);
    let air=vec3f(.334,.432,.609)*open*f.lightField.y;
    let returnFlux=energy*energy*lobeBack*(.494+.506*directSky)*f.lightField.z;
    farSide=mix(farSide,air+returnFlux+vec3f(.016,.013,.012),blend);
  }
  return indirect+vec3f(.016,.013,.012);
}
fn volumeSample(field:texture_3d<f32>,uv:vec3f,n:vec3f)->vec3f{
  return volumeSide(field,uv,n,false,0.);
}
fn probeWindow(x:vec3f)->f32{
  return 1.-smoothstep(.782,.981,max(max(abs(x.x-.5),abs(x.y-.5))*2.,x.z));
}
// Commit each lobe after evaluating both fields. An older angular
// volume can still contribute in the wall without double weighting.
var<private> chamberBack:vec3f;
var<private> enclosed:f32;
fn blendChamber(q:vec4f){
  let weight=q.w;
  let m=mix(q.xyz,chamberBack,.291);
  let aperture=saturate(dot(m,luminance)*1.197);
  let prior=localCone.w*(1.-weight);
  let next=prior+weight;
  let fraction=weight/max(.0001,next);
  localCone=vec4f(mix(localCone.xyz,m,fraction),next);
  localAperture=mix(localAperture,aperture,fraction);
  transmittedCone=mix(transmittedCone,chamberBack,weight);
  farSide=mix(farSide,chamberBack,weight);
  pathTrust*=1.-weight;
  skyWindow=mix(skyWindow,vec4f(0.,1.,0.,aperture),weight);
  fieldTrust=mix(fieldTrust,1.,weight);
  enclosed=weight;
}
fn volumeIrradiance(p:vec3f,n:vec3f,ng:vec3f,mode:u32,ambient:vec3f)->vec3f{
  let thin=mode==10u||mode==24u||mode==14u||mode==1u||fibreAxis.w>.0;
  farSide=ambient;
  if(f.lightField.x<.001){return ambient;}
  let roomLight=roomFlux(p,n,ng,thin);
  if(roomLight.w>.999){blendChamber(roomLight);return mix(ambient,roomLight.rgb,f.lightField.x);}
  let mobile=mode==1u||mode==11u||mode==3u||mode==10u;
  let inset=select(1.24,.347,mobile)*f.lightField.w;
  let offset=ng*inset+vec3f(0.,select(.219,.111,mobile),0.);
  let extra=select(vec3f(0.),vec3f(0.,.261,.319),mode==19u);
  let shifted=p+offset*select(.432,.421,mobile)+extra;
  let a=(shifted.xzy-PrecinctStart)/PrecinctSpan;
  let b=(shifted.xzy-TradeStart)/TradeSpan;
  let central=probeWindow(a)*f.probes.x;
  let shore=probeWindow(b)*f.probes.y;
  let c=(shifted.xzy-NorthStart)/NorthSpan;
  let north=probeWindow(c)*f.aperture.w;
  var indirect=ambient;
  newWindow=mode!=1u;
  skyWindow=vec4f(.0,1.,.0,saturate(.5+.5*n.y));
  wallReturn=vec4f(0.);
  fieldTrust=.0;
  if(max(max(central,shore),north)<.999){
    let weight=(1.-smoothstep(24.,34.,p.y))*
              (1.-smoothstep(661.,718.,max(abs(p.x),abs(p.z))));
    if(weight>.001){
      let uv=((p+offset).xzy-IslandStart)/IslandSpan;
      indirect=mix(ambient,volumeSide(cityLight,uv,n,thin,weight),weight);
    }
  }
  if(shore>.001){indirect=mix(indirect,volumeSide(marketLight,b,n,thin,shore),shore);}
  if(north>.001){indirect=mix(indirect,volumeSide(northLight,c,n,thin,north),north);}
  if(central>.001){indirect=mix(indirect,volumeSide(templeLight,a,n,thin,central),central);}
  let transport=chartIrradiance(p,n,ng,mode,indirect,directSky);
  let oriented=compassIrradiance(p,n,ng,mode,transport,directSky);
  var irradiance=oriented;
  if(mode!=1u){
    // World-space quadrature. Separate real sky paths from those that
    // have hit a surface, so a passing cloud does not switch off all the
    // reflected light. The second moments bend the opening toward the
    // actual sky. Surface rays correct the broad volume at its contacts.
    let day=f.sun.y>.6;
    let axis=unit(skyWindow.xyz);
    let facing=saturate(.5+.5*ng.y);
    let chartShare=max(pathTrust,localCone.w);
    let geometric=mix(skyWindow.w,pathExposure,pathTrust);
    // The angular volume stores an unprojected aperture. Its hemisphere
    // includes directions below the receiving plane. Combine with the
    // directional estimate, especially on an underside of a roof.
    let local=localAperture*saturate(.422+1.14*facing);
    let window=mix(geometric,local,.631*localCone.w);
    let aperture=saturate(mix(skyWindow.w,window,.794));
    let up=unit(mix(n,axis,.437+.469*sqrt(1.-aperture))+vec3f(.0,.161,.0));
    let orientation=unit(vec3f(up.x,max(.034,up.y),up.z));
    let projected=saturate(aperture/max(.14,facing));
    let integrated=throughWindow(orientation,projected);
    let broad=skyIrradiance(p,orientation).rgb/max(.43,.5+.5*orientation.y);
    let far=smoothstep(14.,218.,distance(f.eye.xyz,p));
    let dome=mix(integrated,broad*1.263,.097+.826*far);
    let skyFlux=dot(dome,luminance);
    let ground=smoothstep(.478,.968,ng.y);
    let lower=1.-smoothstep(3.,19.,p.y);
    let normalLight=saturate(max(.0,n.y)*.53+.47);
    let hue=mix(vec3f(.921,.962,1.),vec3f(1.),ground);
    // A thin opening sees mostly blue. In the cloud shadow the
    // sky still supplies light from warm sunlit rooftops nearby.
    let morning=mix(vec3f(.72,.892,1.157),vec3f(.664,.879,1.286),directSky);
    let openSky=select(morning,mix(vec3f(.889,.938,1.081),vec3f(.841,.904,1.193),directSky),day);
    let skyReturn=hue*dome*aperture*f.lightField.y*openSky;
    // Re-illuminate wall paths with the solar share measured at bake.
    // The coloured finite scattering series loses energy on every hit
    // and sees progressively less of its original direction.
    let room=1.-aperture;
    let wall=room*vec3f(.281,.207,.139);
    let returnFlux=mix(.537+.47*skyFlux,directSky*f.params.y,wallReturn.w);
    let first=wallReturn.rgb*(returnFlux*f.lightField.z);
    let reflected=mix(first,vec3f(dot(first,luminance)),.217)/(1.-wall);
    let radiance=skyReturn+reflected;
    let direction=skySpectrum(orientation);
    let flux=max(.143,dot(direction,luminance));
    let scale=clamp(dome/flux,vec3f(.52),vec3f(1.97));
    let corrected=oriented*mix(vec3f(.984,1.,1.033),scale,saturate(aperture*.891));
    let contrast=clamp((.038+dot(corrected,luminance))/(.038+dot(radiance,luminance)),.51,1.644);
    let anchors=radiance*mix(1.,contrast,chartShare*mix(.619,.243,ground));
    let visible=fieldTrust*(.813-.327*chartShare+.157*ground);
    irradiance=mix(corrected,anchors,visible);
    let moving=reflectedSunlight(p,n,ng);
    let white=dot(moving.rgb,luminance);
    let solar=mix(moving.rgb,vec3f(white),.331)*vec3f(1.032,1.,1.042)/(1.+.363*white);
    let overlap=directSky*(.427+.373*wallReturn.w);
    irradiance=irradiance*(1.-overlap*moving.w)+solar*1.47;
    // Long paths behind clutter or beneath a roof. The lake reflects a
    // cool window toward low hulls. Narrow openings receive less of it.
    let under=saturate(.43-.743*ng.y);
    let warm=select(vec3f(.133,.094,.064),vec3f(.173,.139,.109),day);
    let fill=warm*(.479+.543*directSky+.311*skyFlux);
    irradiance+=fill*(room*lower*under);
    let floor=min(vec3f(1.46),dome*openSky)*ground*(.12+.88*normalLight)*aperture;
    irradiance=mix(irradiance,max(irradiance,floor),.849);
    irradiance+=dome*(.084*room*aperture);
    // The broad light near the horizon travels under an awning where
    // the zenith cannot. Its spectrum is set by the neighbouring court.
    // Only a low receiver with an open side collects this component.
    let lane=lower*ground*(.319+.681*aperture)*smoothstep(.083,.391,aperture);
    let reflectedWall=mix(vec3f(1.173,1.,.843),vec3f(1.29,1.,.711),directSky);
    let nearbyWall=mix(openSky,reflectedWall,select(.416,.191,day)+directSky*.488);
    let shutter=(.142+.263*room+.126*(1.-directSky))*select(.886,.747,day);
    irradiance+=skyFlux*nearbyWall*(lane*shutter);
    // At dawn, a narrow slot between tall wet walls admits blue
    // skylight. A probe displaced towards the middle of the lane
    // also sees bright upper masonry hidden from the receiver.
    // Use the measured aperture to limit that excess. Keep direct
    // sunlight and the separately traced water return intact.
    let slot=1.-smoothstep(.069,.411,aperture);
    let traced=saturate(.79*chartShare+.49*fieldTrust);
    let nearGrade=lower*(1.-smoothstep(.213,.553,f.sun.y));
    let wetWall=1.-smoothstep(.17,.83,abs(ng.y));
    let enclosure=slot*nearGrade*traced*(.327+.673*wetWall);
    let lost=vec3f(.716,.586,.371);
    irradiance*=1.-lost*enclosure;
    if(f.nearby.w==12.){return vec3f(skyWindow.w,wallReturn.w,chartShare);}
    if(f.nearby.w==13.){return radiance;}
    if(f.nearby.w==11.){return moving.rgb;}
  }
  if(roomLight.w>.001){blendChamber(roomLight);}
  return mix(ambient,mix(irradiance,roomLight.rgb,roomLight.w),f.lightField.x);
}
// Retain direction and flux separately. The image on a glossy vane
// responds to the wave slope even at the same diffuse return.
var<private> canalImage:vec4f;
var<private> canalShare:f32;
// Low faces get blue-green sky reflected up from the canal. Separately
// evaluate the concentrated beam that the evolving wave normals focus.
fn canalBounce(p:vec3f,n:vec3f,ng:vec3f,access:vec3f)->vec3f{
  return waterIrradiance(p,n,ng,access,false);
}
fn waterIrradiance(p:vec3f,n:vec3f,ng:vec3f,access:vec3f,world:bool)->vec3f{
  if(p.y>=6.4||f.shallows.w+f.shallows.z<=0.){return vec3f(0.);}
  let coast=textureSampleLevel(banks,bilinear,(p.xz+ng.xz*.281)/1536.+.5,0.).x*15.-1.;
  let lowSun=1.-smoothstep(.218,.56,f.sun.y);
  if(coast<-.951&&lowSun<.001){return vec3f(0.);}
  // Off the water, ask whether the mean reflected ray actually started
  // over water. A narrow trampling path behind the edge sees the lake.
  // Shadow and footprint are already present in the focused light field.
  var margin=.0;
  if(lowSun>.001&&p.y>.02&&p.y<5.3&&coast<.43){
    let foot=p.xz+f.sun.xz*(max(.0,p.y)/max(.11,f.sun.y));
    let water=textureSampleLevel(banks,bilinear,foot/1536.+.5,0.).x*15.-1.;
    margin=smoothstep(-.31,.94,water)*lowSun*(1.-smoothstep(2.9,5.3,p.y));
  }
  if(coast<-.951&&margin<.001){return vec3f(0.);}
  let aperture=max(smoothstep(-.946,.43,coast),margin*.764);
  let ceiling=saturate(.618-.561*n.y);
  let scale=1.-smoothstep(.7,6.4,p.y);
  canalShare=scale*aperture*saturate(f.shallows.w)*smoothstep(-.098,.046,p.y);
  let retained=1.-.719*max(pathTrust,localCone.w);
  var ambient=vec3f(.097,.161,.194)*ceiling*access.x*aperture*f.shallows.w*scale*retained;
  if(world&&f.focus.w>.5){
    // Integrate the wide low lobe of the water, including diffuse light
    // which left the lake after scattering. The brightest patch lies
    // in the sunward portion of the canal, under moving cloud.
    let h=max(.0,p.y);
    let xz=p.xz+ng.xz*(.84+.372*h);
    let wet=textureSampleLevel(banks,bilinear,xz/1536.+.5,0.).x*15.-1.;
    let area=smoothstep(-.227,.97,wet);
    let tile=stormCoordinate(xz);
    let zenith=skyLobe(tile,.0).rgb;
    let projection=vec4f(xz.x,.019,xz.y,1.);
    let uv=(f.shadow[2]*projection).xyz;
    let valid=1.-smoothstep(.89,.999,max(abs(uv.x),abs(uv.y)));
    let lit=textureSampleCompareLevel(closeSun,lightFilter,ndcToUv(uv.xy),uv.z-.000157);
    let local=mix(access.x,lit,valid)*sunThroughCloud(projection.xyz);
    // Water and light arriving from the opposite bank occupy the
    // lower hemisphere. The long, grazing sky image is almost white at
    // the waterline. This is present even below a passing cloud.
    let incident=throughWindow(vec3f(.0,1.,.0),.93);
    let pool=mix(incident,1.21*zenith,smoothstep(27.,163.,distance(f.eye.xyz,p)));
    let surface=vec3f(.061,.146,.127)*local*sunColor()*.14+pool*vec3f(.196,.253,.248);
    let lowAngle=saturate(.837-.97*abs(n.y));
    let lower=surface+pool*vec3f(.099,.114,.124)*lowAngle;
    let sideFacing=saturate(dot(n,ng));
    // A deep inlet restricts the return lobe even where the surface
    // can still scatter the sun directly. The lost solid angle is
    // strongest at the foot of a sheltered wall.
    let port=saturate(.389*access.x+.402*sideFacing+.314*area);
    let coupling=mix(.473,1.,port*port);
    let visibility=.451+.549*access.x;
    let reflected=lower*coupling*(.716+.284*retained)*f.shallows.w*visibility*area*scale*ceiling;
    ambient=mix(ambient,reflected,.867);
  }
  if(f.shallows.z<=0.){return ambient;}
  let along=normalize(-f.sun.xz);let right=vec2f(along.y,-along.x);
  let basis=transpose(mat2x2f(right,along));
  let center=floor((basis*f.focus.xz)/vec2f(.5,1.5)+.5)*vec2f(.5,1.5);
  let q=(basis*p.xz-center)/vec2f(40.,36.);
  let fade=(1.-smoothstep(.369,.494,max(abs(q.x),abs(q.y))))*scale;
  if(fade<.001){return ambient;}
  let reflectedSun=reflectedPower(photonField,bilinear,q,p.y);
  let facing=sqrt(1.-square(reflectedSun.y));
  let ray=vec3f(-along.x*facing,-reflectedSun.y,-along.y*facing);
  let power=reflectedSun.x*f.shallows.z*fade*directSky*aperture;
  canalImage=vec4f(ray,power*smoothstep(-.098,.046,p.y));
  let toward=-dot(n.xz,along)*facing-n.y*reflectedSun.y;
  let reflected=reflectedSun.x*f.shallows.z*fade*saturate(toward+.048);
  if(world){
    let wet=smoothstep(-.083,.089,p.y);
    let launch=p.xz+f.sun.xz*(max(.0,p.y)/f.sun.y);
    let cloud=sunThroughCloud(vec3f(launch.x,.0,launch.y));
    let rippled=reflected*cloud*wet;
    let colour=sunColor()*mix(vec3f(.912,1.014,1.087),vec3f(1.314,1.267,1.165),lowSun);
    // Compensate for loss of contrast across the 1.5 m depth splats.
    // Retain energy in shadow and compress the high tail near a focus.
    return ambient+colour*aperture*(2.369/PI)*(rippled/(1.+1.74*rippled));
  }
  return ambient+sunColor()*directSky*reflected*(aperture/PI);
}
// Directional albedo of the visible microsurfaces. The white-furnace
// integral is in unused zw of the light grid. Lookup uses sqrt(cosine)
// for resolution at a grazing angle. Return single and multiple scatter.
fn furnace(view:f32,rough:f32,ior:f32)->vec2f{
  let p=32.*saturate(vec2f(sqrt(view),rough));
  let at=min(vec2u(p),vec2u(31u));
  let delta=p-vec2f(at);
  let j=at.y*33u+at.x;
  let coefficients=mix(mix(oil[j].zw,oil[j+1u].zw,delta.x),
                       mix(oil[j+33u].zw,oil[j+34u].zw,delta.x),delta.y);
  let once=coefficients.x*ior+coefficients.y;
  let lost=1.-coefficients.x-coefficients.y;
  let average=ior+(1.-ior)/21.;
  let extra=once*lost*average/max(.01,1.-lost*average);
  return vec2f(once,extra);
}
// Light along the cone about the specular direction. Broad lobes take
// the directional response of their own street. Narrower lobes can see
// a cloud or a dark opening beyond the walls. The sun is integrated by
// the direct lobe and must stay out of the lookup.
fn glossyDome(p:vec3f,r:vec3f,rough:f32)->vec3f{
  // The lobes are filtered from this sky at four roughnesses.
  return reflectedDome(r,rough*rough);
}
fn directionalSheen(p:vec3f,n:vec3f,v:vec3f,nv:f32,rough:f32,f0:f32,ao:f32,access:vec3f,ambient:vec3f,field:vec3f,city:bool)->vec4f{
  let energy=furnace(nv,rough,f0);
  let r=reflect(-v,n);
  let direction=unit(mix(r,n,.429*rough*rough));
  let aperture=mix(mix(access.x,pathExposure,pathTrust),localAperture,localCone.w);
  let visibility=saturate(.069+.77*aperture+.161*access.x);
  let horizon=.033+.679*rough*rough;
  let above=smoothstep(-horizon,horizon,direction.y);
  let floor=field*(.56+.54*rough);
  let fill=mix(floor,ambient*access.x,above);
  let scatter=mix(fill,localCone.xyz,localCone.w);
  let extent=(1.-smoothstep(.231,.844,rough))*above*visibility;
  var sky=scatter;
  if(extent>.014){
    let colour=glossyDome(p,direction,rough);
    sky=mix(scatter,colour,extent);
  }
  let cavity=saturate(pow(nv+ao,exp2(-14.*rough-1.))-1.+ao);
  let single=sky*energy.x;
  let multiple=field*energy.y;
  return vec4f((single+multiple)*cavity,energy.x+energy.y);
}
// Project a small patch of the crown into the two finest world sun
// cascades. Integrate paths through the canopy above each moving
// sample. The metre-scale mean free path is much shorter for blue
// than for green. A remote building occludes rather than transmits.
fn leafPaths(map:texture_depth_2d,q:vec3f,span:f32,range:f32)->vec4f{
  let size=f32(textureDimensions(map).x);
  let centre=ndcToUv(q.xy)*size;
  let taps=array<vec2f,7>(vec2f(.0),vec2f(.032,.076),vec2f(-.092,.037),
      vec2f(-.082,-.111),vec2f(.134,-.068),vec2f(.214,.073),vec2f(-.118,.233));
  var flux=vec3f(.0);
  var chord=.0;
  let sigma=vec3f(2.13,1.249,3.49);
  let scale=size/span;
  for(var j=0u;j<7u;j++){
    let at=vec2i(clamp(centre+taps[j]*scale,vec2f(0.),vec2f(size-1.)));
    let path=max(0.,(q.z-textureLoad(map,at,0))*range);
    let leaf=smoothstep(.031,.182,path);
    let tr=exp2(-sigma*path);
    flux+=tr*leaf;
    chord+=leaf*(1.-tr.g);
  }
  return vec4f(flux,chord)/7.;
}
fn crownScatter(p:vec3f)->vec4f{
  if(f.focus.w<.5||f.screen.z!=1.){return vec4f(0.);}
  let q=(f.shadow[2]*vec4f(p,1.)).xyz;
  let live=coverageWeight(q);
  var estimate=vec4f(.0);
  if(live>.0){estimate=leafPaths(closeSun,q,48.,320.)*live;}
  if(live<1.){
    let t=(f.shadow[1]*vec4f(p,1.)).xyz;
    let mid=coverageWeight(t);
    if(mid>.0){estimate+=leafPaths(midSun,t,226.,1000.)*(1.-live)*mid;}
  }
  return estimate;
}
// Apply the long tail of the diffusion profile only to the fraction
// of incident sunlight reaching skin. The surface normals, roughness,
// specular and first scatter remain local. The light-depth atlas gives
// distance in the correct sunward direction even on the far side of
// the head. A distant wall contributes no light through the shadow.
var<private> skinOptics:vec2f;
fn dermalReturn(p:vec3f,ng:vec3f,incident:vec3f)->vec4f{
  if(f.screen.z!=1.||f.aperture.x<=.001){return vec4f(0.);}
  let close=1.-smoothstep(4.7,7.16,distance(f.focus.xyz,p));
  if(close<=.001){return vec4f(0.);}
  let clip=f.foreground;
  let q=(clip*vec4f(p,1.)).xyz;
  let trust=f.aperture.x*close*coverageWeight(q);
  if(trust<.001){return vec4f(0.);}
  let dim=f32(textureDimensions(foregroundSun).x);
  let extent=7.68;
  let range=320.;
  let step=extent/dim;
  let centre=ndcToUv(q.xy)*dim;
  let base=vec2i(floor(centre-.5))-1;
  // Predict light depth on the local plane before measuring the
  // remaining optical path. Shadow-map slope bias is conservative on
  // that plane. Never turn facet-to-facet changes of bias into colour.
  let normal=(clip*vec4f(ng,0.)).xy*vec2f(.5,-.5)*extent;
  let cosine=dot(ng,f.sun.xyz);
  let slope=normal*(cosine/max(.073,square(cosine)));
  let widths=vec3f(.00418,.00241,.00153);
  let profile=.72134752/(widths*widths+.077*step*step);
  let feel=vec3f(.00683,.00394,.00266);
  let density=.72134752/(feel*feel);
  var flux=vec3f(0.);var flat=vec3f(0.);
  for(var j=0;j<4;j++){
    for(var i=0;i<4;i++){
      let xy=base+vec2i(i,j);
      let at=textureLoad(foregroundSun,xy,0);
      let offset=(vec2f(xy)+.5-centre)*step;
      let r2=dot(offset,offset);
      let gap=(q.z-at)*range;
      let path=clamp(gap+dot(slope,offset)-.00124,.0,.032);
      let gate=square(saturate(1.-r2/(5.19*step*step)));
      let sheet=gate*exp2(-profile*r2);
      flat+=sheet;
      flux+=sheet*exp2(-density*square(path));
    }
  }
  let transport=flux/max(vec3f(.0001),flat);
  let edge=1.-smoothstep(.061,.567,cosine);
  let passage=vec3f(.063,.031,.012)*edge;
  return vec4f(transport*max(incident,passage),trust*(.836+.164*edge));
}
// Fraction of diffuse illumination that can respond to local visibility.
// The raster pass stores this beside the albedo and surface direction.
var<private> diffuseShare:f32;
// Pass the actual sun and vault visibility to the outer dielectric layer.
// This includes the soft penumbra, moving cloud and local sky aperture.
var<private> irradianceMask:vec2f;
var<private> fibreAxis:vec4f;
fn lighting(p:vec3f,n:vec3f,ng:vec3f,v:vec3f,base:vec3f,rough:f32,ao:f32,id:u32,mode:u32,
            tangent:vec3f,uv:vec2f,crew:bool)->vec3f{
  let l=f.sun.xyz;
  let h=unit(v+l);
  let nl=dot(n,l);let nv=clamp(dot(n,v),.001,1.);
  let nh=saturate(dot(n,h));let vh=saturate(dot(v,h));
  let isFeather=mode==1u;
  let vis=shadow(p,ng,isFeather);
  let climateKey=select(vec3f(1.046,1.003,.981),vec3f(.996,1.031,1.063),f.sun.y>.6);
  let incoming=sunColor()*vis*select(climateKey,vec3f(1.),isFeather);
  let access=skyAccess(p,ng);
  let ambient=mix(vec3f(.175,.119,.083),vec3f(.307,.408,.541),n.y*.5+.5);
  let reflectedLight=vec3f(1.,.698,.402)*(access.y*(.77-.38*n.y)+access.z*.16);
  // Hair reflects along the lock. Mix a smaller cylindrical return
  // into the broad response of the crossing yarns in woven cotton.
  let strand=id==21u||id==52u;
  let yarn=id==23u||id==51u;
  let cornea=id==22u&&uv.x<.5&&uv.y<.5;
  fibreAxis=vec4f(tangent,select(select(select(.0,-1.,cornea),.317,yarn),.819,strand));
  // Micro-occlusion acts only on paths that have not already hit
  // the near geometry. The broad return sees the unresolved cavity
  // more than once and is coloured by its lining.
  let trapped=1.-ao;
  let pore=ao/(vec3f(1.)-min(base,vec3f(.789))*(.763*trapped));
  let escape=select(mix(pore,vec3f(sqrt(max(.0,ao))),.42),vec3f(ao),isFeather);
  let incidentSky=volumeIrradiance(p,n,ng,mode,ambient*access.x+reflectedLight);
  let margin=1.-smoothstep(.75,3.8,abs(p.y));
  let skyGate=select(.0,saturate(.182+.735*access.x),!isFeather);
  // A grazing return from warm plaster and wet stone. Limit the long
  // paths to open water and its crews rather than enclosed rooms.
  let boat=mode==3u||(mode==11u&&crew);
  let barrier=select(.0,1.-enclosed,boat);
  let lateral=vec3f(.223,.129,.065)*skyGate*margin*barrier*(1.-.487*abs(n.y));
  let skyFill=(incidentSky+lateral)*escape*f.params.z;
  let dome=mix(mix(access.x,pathExposure,pathTrust),localAperture,localCone.w);
  irradianceMask=saturate(vec2f(vis,.829*dome+.171*access.x));
  let r2=max(.022,rough*rough);
  let a=r2*r2;
  let d=a/(PI*max(.000001,square(nh*nh*(a-1.)+1.)));
  let gv=abs(nl)*sqrt(nv*nv*(1.-a)+a);
  let gl=nv*sqrt(nl*nl*(1.-a)+a);
  let geom=.5/max(.0001,gv+gl);
  // The water film on a hull has a different normal-incidence
  // reflectance to a fired pot, green leaf or the cornea.
  let wetWood=id==55u;
  let filmCoverage=select(.0,1.-smoothstep(.254,.446,rough),wetWood);
  let polished=id==47u||id==53u||id==54u;
  let f0=mix(select(.0347,.042,polished),.02037,filmCoverage);
  let fresnel=mix(f0,1.,pow5(1.-vh));
  var spec=min(8.,fresnel*d*geom);
  if(filmCoverage>.001){
    // Convolve the film with a wider distribution from the adze marks
    // beneath. A clean angle reflects a bright moving disc. The rough
    // side of the same log spreads it over a greater solid angle.
    let slope=a+.019;
    let d2=slope/(PI*max(.000001,square(nh*nh*(slope-1.)+1.)));
    let gv2=abs(nl)*sqrt(nv*nv*(1.-slope)+slope);
    let gl2=nv*sqrt(nl*nl*(1.-slope)+slope);
    let broad=fresnel*d2*.5/max(.0001,gv2+gl2);
    spec=mix(spec,broad,.706*filmCoverage);
  }
  let wrap=select(.016,.19,mode==2u||mode==5u||mode==10u||mode==14u||mode==15u||isFeather);
  let light=saturate((nl+wrap)/(1.+wrap));
  var direct=base*(.963/PI)*light+vec3f(spec*saturate(nl)*.83);
  if(!isFeather){
    // Burley rough diffuse, including the retrodiffuse shoulder.
    // Reduce single scattering at grazing incidence and account for
    // the colour returned from one additional microscopic encounter.
    let incidence=pow5(1.-light);
    let grazing=pow5(1.-nv);
    let broad=.5+2.*rough*vh*vh;
    let lobe=mix(1.,broad,incidence)*mix(1.,broad,grazing);
    // Erode colour saturation at grazing angles where additional
    // white interface reflections escape after a second encounter.
    let bounced=1.+(min(vec3f(.816),base)-.382)*(.219*rough*rough);
    let response=lobe*(1.-.064*rough)*bounced;
    let storage=select(select(1.,.941,id==3u),.768,id==4u||id==48u);
    let flake=select(.72,.358,id==4u||id==47u||id==49u||id==53u||id==5u);
    direct=base*(storage*light/PI)*response+vec3f(spec*saturate(nl)*flake);
  }
  var diffuse=(skyFill+waterIrradiance(p,n,ng,access,!isFeather)*ao)*base;
  var reflected=vec3f(0.);
  let dermis=f.softness.y;
  if(dermis>.0){
    if(id>=17u&&id<=20u){
      // Three scattering widths at the sun terminator. Retain a finer
      // highlight on the stratum corneum than in the diffuse response.
      let c=mix(nl,dot(ng,l),.773);
      let spread=vec3f(.382,.227,.138);
      let broad=.5*(vec3f(c)+sqrt(c*c+spread*spread))*smoothstep(-.28,.116,dot(ng,l));
      let transmitted=vec3f(.034,.015,.008)*pow(saturate(dot(v,-l)),2.9)*saturate(-c)*(.8-.56*nv);
      let sheen=1.-smoothstep(.318,.751,rough);
      let thin=skinOptics.x;
      let crease=skinOptics.y;
      let softOil=.0041*pow(nh,14.1)*(.33+.67*ao);
      let pores=spec*(.107+.146*sheen)*(1.-.42*crease);
      let tissue=dermalReturn(p,ng,broad);
      let share=tissue.w*vec3f(.391,.239,.163);
      let total=.914/PI;
      let local=base*(total*broad*(1.-share)+transmitted);
      let soft=local+vec3f((pores+softOil)*saturate(nl));
      direct=mix(direct,soft*(.436+.564*ao),dermis);
      // Even a shaded ear can transmit sunlight. Keep the blood-red
      // edge shallow and let very thin folds filter the blue band.
      let back=smoothstep(-.069,.498,-c);
      let red=mix(vec3f(1.),vec3f(.761,.328,.17),back);
      let diffuseLight=tissue.rgb*red*directSky*share*(total*dermis);
      // Return warm light through the thinnest fitted areas. The
      // incident term is still bounded by the shadowed sun cascade.
      let transmission=thin*back*(.155+.845*pow(saturate(dot(v,-l)),2.));
      let glow=vec3f(.063,.0137,.0084)*directSky*tissue.w*transmission;
      diffuse+=sunColor()*base*(diffuseLight+glow)*(.529+.471*ao);
      diffuse+=dermis*base*(vec3f(.038,.037,.041)+vec3f(.034,.018,.011)*(1.-nv))*(.53+.47*ao);
      // The diffuse cheek can be in shade while the oily planes of
      // the lower lid, nose and lip still reflect the bright upper sky.
      // Use the rough surface cone, retaining the pore normal near the
      // lens. Occlusion narrows this lobe at folds and under an awning.
      let visible=saturate(.12+.88*access.x)*ao;
      let ray=reflect(-v,n);
      let cone=mix(.091,.718,rough*rough);
      let horizon=smoothstep(-cone,.51+cone,ray.y);
      let returnSky=mix(vec3f(.42,.563,.664)*horizon+reflectedLight*.516,
        localCone.xyz*(.827+.42*horizon),localCone.w);
      let wax=.012+.069*pow5(1.-nv);
      let level=.17+.898*(1.-smoothstep(.281,.692,rough));
      let horizonHair=pow5(1.-nv)*(.003+.027*pow(saturate(-dot(v,l)),3.));
      reflected+=dermis*visible*returnSky*(wax*level+horizonHair);
    }
    if(id==21u||id==52u){
      // Treat each hair lock as a parallel bundle of fibres. The
      // secondary lobe scatters through the slightly pigmented core.
      let t1=unit(tangent-.112*n);
      let t2=unit(tangent+.161*n);
      let s1=pow(saturate(1.-square(dot(h,t1))),68.);
      let s2=pow(saturate(1.-square(dot(h,t2))),24.);
      let strip=saturate(.247+.91*nl)*(.094+.906*pow(nh,4.));
      let coarse=id==52u;
      let melanin=saturate(dot(base,luminance)*13.);
      let glint=vec3f(.0123,.0126,.0139)*s1+vec3f(.0088,.0061,.0051)*s2;
      let gleam=glint*strip*select(.729,.569,coarse)*(.61+.69*melanin);
      // Longitudinal scattering about a cylinder. The narrow band of
      // visible sky moves independently of the sunward specular arc.
      // Keep its energy on the outer cuticle, even over very dark hair.
      let crossAxis=unit(cross(n,tangent)+vec3f(1e-6,0.,0.));
      let along=unit(cross(crossAxis,n));
      let slope=dot(h,along);
      let fibreCosine=sqrt(max(.001,1.-square(dot(v,along))));
      let tilt=clamp(.046+.036*(rough-.45),.02,.076);
      let scatterWidth=.081+.087*rough;
      let band=exp2(-.816*square((slope-tilt)/scatterWidth));
      let ring=pow(nh,6.)*(.587+.413*fibreCosine);
      let crown=band*ring*(.291+.709*light);
      let fibreSpec=(gleam+vec3f(.018,.0176,.0173)*crown)*smoothstep(-.11,.226,dot(ng,l));
      let front=.0052*spec*saturate(nl);
      let rim=pow(saturate(dot(v,-l)),6.)*pow(1.-nv,1.71);
      let fine=coarse&&uv.x<-.022&&uv.x>-1.48;
      let edge=select(1.,.273,fine);
      let fibreDiffuse=base*(.812/PI)*light;
      // Break the long highlight into locks. Preserve grazing transmission.
      let sheenWidth=clamp(1.027-2.17*(rough-.288),.128,1.12);
      // A tight bundle exposes only a fraction of its cylinders at
      // once. Scattering through the pigmented core is much warmer.
      let veil=clamp(.307+.79*ao,.36,1.);
      let highlights=((fibreSpec+front)*sheenWidth+rim*vec3f(.017,.009,.006))*edge*veil;
      direct=mix(direct,fibreDiffuse+highlights,dermis);
      let sheen=mix(ambient,localCone.xyz,localCone.w);
      let back=transmittedCone+farSide*(1.-localCone.w);
      let absorption=mix(vec3f(.59,.39,.27),vec3f(1.),melanin);
      let tint=.0074*absorption+.0027;
      let loose=select(1.,.43,fine);
      let frontSky=sheen*(tint+.031*pow5(1.-nv));
      let through=(.004+.039*pow5(1.-nv))*back*absorption;
      let mirror=reflect(-v,unit(n+tilt*along));
      let lobe=smoothstep(.016,.663,mirror.y);
      let returnWindow=reflectedDome(unit(vec3f(mirror.x,max(.097,mirror.y),mirror.z)),.197);
      let visible=skyWindow.w*fieldTrust+(1.-fieldTrust)*access.x;
      let transmission=.236+.764*smoothstep(.09,.72,visible);
      let gloss=vec3f(.0121,.0127,.0137)*(.727+.772*pow5(1.-nv));
      let skyBand=returnWindow*gloss*lobe*transmission;
      let cuticle=clamp(1.346-1.476*rough,.218,1.);
      let internally=.208*sqrt(max(base,vec3f(0.)))*vec3f(.221,.132,.108);
      diffuse+=internally*(skyFill+back*.512)*ao*dermis*loose;
      reflected+=((frontSky+skyBand)*cuticle+through*.74)*ao*dermis*loose;
    }
    if(id==22u&&(uv.x>.5||uv.y>.5)){
      direct=mix(direct,base*(.735/PI)*light+vec3f(.092*spec*saturate(nl)),dermis);
    }
    if(id==22u&&uv.x<.5&&uv.y<.5){
      let r=reflect(-v,n);
      // A tiny image of the upper hemisphere rides on the clear
      // cornea. Occlusion follows the moving margin of the upper lid.
      let high=smoothstep(-.18,.263,r.y);
      let aperture=(.153+.847*high)*smoothstep(.142,.604,ao);
      let tear=1.-smoothstep(.059,.116,rough);
      let fresnel=.0198+.136*pow5(1.-nv);
      let domeImage=min(vec3f(1.467),skyColor(r));let sheen=domeImage*fresnel;
      let litSky=unit(vec3f(l.x,.399+l.y*.758,l.z));
      // A section of the bright horizon mirrored by a curved tear
      // film. Integrate over the pixel footprint so tiny images of
      // the sun get wider and fainter together during an approach.
      let axis=vec3f(-v.z,0.,v.x);
      let horizon=unit(v*vec3f(.939,.326,.939)+axis*.279+vec3f(.0,.237,.0));
      let angle=distance(p,f.eye.xyz)/max(.001,.0079*f.optic.x);
      let detail=1./(1.+38.*angle*angle);
      let aperturePower=max(11.,157.*detail);
      let strip=pow(saturate(dot(horizon,r)),aperturePower);
      let bright=pow(saturate(dot(litSky,r)),aperturePower*.707);
      let disc=pow(saturate(dot(r,l)),aperturePower*1.45)*detail;
      let horizonLight=smoothstep(-.27,.52,r.y);
      let gutter=max(vec3f(.047,.047,.053),min(vec3f(1.21),domeImage));
      let wetEdge=(vec3f(.018,.021,.027)+.109*gutter)*tear*(.226+.774*horizonLight)*sqrt(ao);
      let lid=.271+.729*ao;
      let warm=vec3f(1.,.937,.871);
      direct=base*(.263*light)*lid*warm+vec3f(.252*disc*ao);
      let point=detail*(.563*bright+1.407*strip)*vec3f(.887,.947,1.);
      let open=.47+.53*access.x;
      // The small reflection contains the sky opening behind the
      // viewer. A shaded eye can see bright sky or sunlit plaster.
      // Allow a coloured return below the horizon from the ground.
      let image=localCone.xyz*localCone.w;
      let window=smoothstep(.081,.519,dot(localCone.xyz,luminance));
      let brightEdge=1.+localCone.w*(window-.534)*.843;
      let facing=lid*(.586+.414*high);
      let film=vec3f(.973,1.,1.033)*(fresnel+.021*tear);
      let reflection=film*image*facing*f.params.z;
      let clean=(1.-.277*localCone.w)*sheen+point*brightEdge;
      reflected+=dermis*(aperture*open*clean+wetEdge+reflection);
      diffuse=diffuse*(.817*lid+.268)+base*(.059+.036*access.x)*lid;
    }
  }
  if(f.softness.z>0.&&(id==51u||id==23u)){
    let lint=pow5(1.-nv)*(.536+.464*light);
    let through=saturate(-nl)*(.043+.044*pow(saturate(-dot(l,v)),3.));
    let thread=pow(saturate(1.-square(dot(h,tangent))),9.)*pow(nh,3.);
    let velvet=(.012*thread+.039*lint)*(sqrt(base)+.121);
    direct=mix(direct,base*((.787/PI)*saturate((nl+.074)/1.074)+through)+velvet+.081*spec*saturate(nl),f.softness.z);
    // Attenuate the path across the weave with the same dye as the
    // sun lobe. A folded hem has less exposed area on the far side.
    let back=transmittedCone+farSide*(1.-localCone.w);
    let density=smoothstep(.44,.93,ao);
    let veil=(.036+.135*density)*(.579+.421*saturate(-nl));
    let tint=sqrt(max(base,vec3f(0.)))*vec3f(.287,.229,.201);
    let yarnLight=back*veil*(base*.771+tint);
    let lining=base*(.007+lint*.041);
    // Subtract the share that saw the opposite side of the fabric.
    diffuse=diffuse*(1.-veil*f.softness.z)+(yarnLight*f.params.z+lining)*ao*f.softness.z;
  }
  if(id==16u||canopyMaterial(id)||(id==0u&&mode==24u&&uv.x>=3.99)){
    // A translucent lamina divides one energy budget between its two
    // sides. Compute separate cosine integrals for the light arriving
    // from each side and attenuate long paths through chlorophyll.
    let forward=saturate(-dot(v,l));
    let blade=1.-smoothstep(.626,.799,rough);
    let turn=saturate(-nl);
    let leaf=smoothstep(.0,.124,base.g);
    let cultivated=mode==24u;
    let petal=cultivated&&uv.x>=5.99;
    let through=select(blade*(.292+.093*leaf),.427,petal);
    let throughLight=transmittedCone+farSide*(1.-localCone.w);
    let scatter=crownScatter(p);
    let enclosure=saturate((.317+.683*scatter.w)*(1.-.734*dome));
    let wax=saturate(.526*nv+.474*ao);
    let reflectedSide=1.-through;
    let absorptance=exp2(-vec3f(.85,.254,1.936)*enclosure);
    let filtered=select(vec3f(1.072,1.169,.638)*absorptance,vec3f(1.034,1.012,1.181),petal);
    // The diffuse faces keep broad-band reflection. Chlorophyll
    // mostly filters the transmitted band.
    let gold=(1.-smoothstep(.221,.47,l.y))*blade*pow5(forward);
    let green=mix(vec3f(1.137,1.084,.929),vec3f(1.354,1.156,.741),gold);
    let incident=base*select(green,vec3f(1.),petal);
    // Surface wax and the fibre direction favour transmission close
    // to the solar axis. Divert a little energy from broad transmission
    // to a much smaller glazed shoulder as the sun moves past the crown.
    let early=(1.-smoothstep(.222,.51,l.y))*blade*(1.-.642*enclosure);
    let crest=pow5(forward);
    let forwardLobe=1.+1.682*pow(forward,7.)+early*(6.37*square(crest)*crest-.481);
    let backLobe=turn*max(.432,forwardLobe);
    let frontLobe=mix(saturate(nl),light,.328);
    let specular=spec*saturate(nl)/(1.+spec*24.);
    direct=(incident/PI)*(reflectedSide*frontLobe+through*filtered*backLobe)
           +vec3f(specular*reflectedSide*.712);
    let passage=select(1.,.141+.859*ao,cultivated||mode==10u);
    let inside=incident*filtered*throughLight*f.params.z*passage;
    diffuse=diffuse*vec3f(1.,1.03,.925)*reflectedSide*absorptance+inside*through;
    let available=max(.0,directSky-vis);
    let secondary=available*sunColor()*scatter.rgb*absorptance;
    let overcast=saturate(1.-directSky);
    // Scattering from a broad bright bank penetrates the top
    // shoots from the entire upper hemisphere. Sunlight on the
    // other hand has to cross every cell on its way down.
    let diffuseCap=smoothstep(.069,.486,dome)*overcast;
    diffuse+=skyFill*incident*vec3f(.381,.536,.186)*diffuseCap;
    diffuse+=secondary*incident*(.053+.059*blade);
    // A leaf seen against a bright hemisphere is lit through the
    // upper shoots as well as by the sliver of clear sky in its cell.
    diffuse+=skyFill*incident*vec3f(.118,.142,.115)*(.516+.484*blade)*(.81+.19*ao);
    let rim=square(1.-nv)*blade;
    reflected+=rim*(throughLight*.0091+.0014*secondary)*wax*passage;
    if(mode==10u){
      // A narrow patch of sun can enter through a high branch even
      // when the diffuse dome is blocked. Avoid double shadowing it.
      let shelter=1.-ao;
      // Light scattered out of a gap still has to pass the rest of
      // the crown on the way to the eye. Apply the strongest loss in
      // forward scatter, where adjacent leaves share the same gap.
      let path=shelter*(.307+1.287*forward*forward);
      let lossThrough=exp2(-path*vec3f(.642,.548,.871));
      diffuse*=exp(-vec3f(1.02,.856,1.267)*shelter)*lossThrough;
      direct*=(1.-.116*shelter)*lossThrough;
      reflected*=lossThrough;
    }
    if(cultivated){
      // Long paths through overlapping blades absorb green last.
      let soak=(1.-ao)*select(vec3f(1.42,.95,1.81),vec3f(.627),petal);
      diffuse*=exp(-soak);
      let seam=select(.766,.846,petal);
      direct*=mix(seam,1.,ao);
    }
  }
  if(mode==3u&&id==49u&&uv.x< -21.5){
    let back=saturate(.226-.78*nl);
    direct+=base*vec3f(.158,.115,.064)*back;
    diffuse+=base*skyFill*.281;
  }
  if(!isFeather){
    if(id==5u||id==61u){
      // A stack of reeds is porous. The incoming and the emerging
      // radiance traverse different lengths inside the mat. Across
      // the grain one reed screens the next much faster than along it.
      let loose=id==61u;
      let grain=unit(tangent-ng*dot(tangent,ng)+vec3f(0.,.00001,.00001));
      let up=abs(dot(ng,l));
      let face=abs(dot(ng,v));
      let crossSun=sqrt(saturate(1.-square(dot(grain,l))));
      let crossEye=sqrt(saturate(1.-square(dot(grain,v))));
      let reach=1.-smoothstep(13.,42.,distance(p,f.eye.xyz));
      // Outside resolving distance a pixel covers several gaps and
      // a larger patch of the continuous, lighter underlying cover.
      let layer=select(.173+.671*reach,.248+.593*reach,loose);
      let cavities=saturate((1.-ao)*3.71+.21*(1.-up));
      let overlap=.479*crossSun/(.471+up)+.457*crossEye/(.346+face);
      let packing=select(.177,.359,loose)+.19*cavities;
      let depth=packing+overlap*.308;
      let attenuation=exp2(-depth*layer*vec3f(.834,1.,.819));
      let path=exp2(-overlap*layer*.246);
      let shade=saturate(1.-layer*.483*(1.-ao));
      // The sides of the stalks return a desaturated grazing band.
      // Keep the directional fibres visible after the broad shading.
      let film=max(.0,1.-square(dot(grain,h)));
      let rim=.0069*pow(film,43.)*pow(nh,3.)*saturate(nl);
      let reflectedSide=base*skyFill*(1.-path)*vec3f(.101,.136,.211);
      direct=direct*attenuation*path+rim*shade;
      diffuse=diffuse*attenuation*shade+reflectedSide;
    }
    // The same broad directional sky illuminates chalk, wood
    // and a deep glaze differently. Light trapped in lime returns
    // diffusely, the polished glaze reflects it at the interface,
    // and timber loses energy as the ray crosses the grain.
    let bank=1.-directSky;
    if(id==1u||id==45u||id==55u){
      let facing=saturate(.391+.618*n.y);
      let opening=smoothstep(.04,.89,dome);
      let roughFill=throughWindow(unit(vec3f(n.x,.531+facing,n.z)),.786);
      let incomingWall=roughFill*opening*ao*bank;
      let gain=select(.224,.338,id==55u);
      diffuse+=base*incomingWall*(gain-.094*facing);
    }
    // Skylight entering a cast shadow has already lost the solar
    // disc. A large part of the rest of the hemisphere is still
    // visible near the ground beside a narrow upright object.
    let shade=saturate(directSky-vis);
    if(id==3u&&ng.y>.58){
      let open=smoothstep(.19,.781,dome)*smoothstep(.34,.949,ao);
      let diffuseCap=shade*open*smoothstep(.241,.763,rough);
      let pore=saturate(rough*rough*1.34);
      // Small slopes below the mean scattering distance reradiate
      // towards the bed normal, with a wider, faintly warm lobe.
      let weight=.246*pore;
      let broad=base*(.866/PI)*saturate(dot(ng,l))*vec3f(1.023,.991,.954);
      direct=mix(direct,broad,weight);
      diffuse*=1.-.109*bank*open;
      diffuse+=base*skyFill*vec3f(.319,.392,.459)*diffuseCap;
    }
    if(id==1u||id==2u||id==45u||id==55u){
      let slab=id==2u;
      let plane=abs(ng.y);
      let hydrophilic=smoothstep(.139,.727,canalShare);
      let chalk=select(.107,.271,slab)*(.436+.564*hydrophilic);
      let skyExposure=smoothstep(.074,.702,dome);
      let shield=smoothstep(.192,.799,ao);
      let incidence=saturate(dot(ng,l));
      let porous=select(1.,.79,id==55u)*smoothstep(.231,.694,rough);
      let film=(1.-porous)*saturate(1.-.33*plane);
      // Re-radiate light at the large-scale surface normal. It has
      // lost the high-frequency imprint of the outer normal map.
      let exitant=.081+.233*square(1.-nv);
      let diffuseBack=incidence*porous*shield*(1.+exitant);
      let transmit=chalk*(1.-.486*plane);
      let chalkSun=vec3f(1.201,.986,.846)*(diffuseBack*transmit/PI);
      let skySide=skyFill*pow(max(.0,dome),.466)*shield;
      let exposedSide=(1.-plane)*skySide*base;
      diffuse+=exposedSide*(.156*shade+.258*bank)*vec3f(1.112,.972,.838);
      direct=direct*(1.-.797*porous*transmit)+base*chalkSun;
      diffuse=diffuse*(1.-.153*film*(1.-skyExposure))+
         base*skySide*(.093+.143*bank)*transmit;
    }
    if(id==4u||id==48u||polished){
      let openGrain=saturate((.937-rough)*1.736);
      // Concave gaps between the poles of an awning lose skylight
      // to the opposite pole during the first pass through the mat.
      let upward=smoothstep(.287,.834,ng.y);
      let matting=select(.0,upward*smoothstep(.331,.873,rough),id==4u||id==48u);
      let depth=select(.103+.133*openGrain+.193*matting,.093+.096*openGrain,polished);
      // Rough timber returns light from the ground into the weave.
      let backlit=select(.0,1.,id==48u||id==4u);
      let ground=vec3f(1.41,.933,.584)*max(.0,.494-.57*ng.y);
      diffuse+=base*ground*(.127*ao*backlit*(.396+.604*bank));
      direct*=1.-.196*matting;
      diffuse*=1.-.819*depth;
      direct*=1.-select(.039,.077,polished);
    }
    // A wet cypress strake is not a piece of dry bark. The varnish
    // directs a broad reflection of sky and water over the side. Small
    // steps in the grain widen the solid angle at grazing incidence.
    if(id==55u){
      let r=reflect(-v,n);
      let horizon=.5+.5*saturate(1.-abs(r.y));
      let facing=saturate(.39+.61*n.y);
      let sky=throughWindow(unit(vec3f(r.x,max(.15,r.y),r.z)),.533);
      let open=smoothstep(.1,.631,dome);
      let skirt=mix(vec3f(.393,.343,.294),vec3f(.814,.791,.742),facing);
      let returned=sky*horizon*skirt*(.139+.861*open);
      diffuse+=base*returned*(.42+.64*(1.-directSky));
      reflected+=returned*(.019+.035*pow5(1.-nv));
    }
    // Model the achromatic part reflected at the interface of dielectrics.
    // It is visible in the high-contrast light reflected off red pavement.
    if((id>=17u&&id<=20u)||yarn||polished||id==49u||id==48u){
      let sat=saturate(1.-rough);
      let warmBase=dot(diffuse,luminance);
      let blend=.078+.156*sat;
      diffuse=mix(diffuse,vec3f(warmBase),blend);
      let annulus=vec3f(.935,.978,1.043);
      diffuse*=mix(vec3f(1.),annulus,directSky);
    }
    // A polished shoulder, an upright face and a strip of damp wood
    // all catch the broad opening across an alley. The brightest
    // bounce is near a light floor looking into a deep shadow.
    let upright=1.-abs(ng.y);
    let living=(id>=17u&&id<=23u)||yarn||id==10u||id==66u;
    let wood=id==4u||id==55u||id==48u;
    let hidden=1.-vis*saturate(dot(l,ng)*1.67);
    let accessSide=saturate((.311+.68*upright)*dome+.231*access.x);
    let wrapFill=hidden*accessSide*ao*select(select(.119,.396,wood),.469,living);
    diffuse+=skyFill*base*wrapFill*vec3f(.973,1.132,1.441);
  }
  var result=diffuse+incoming*direct+reflected+fireLight(p,n,v,base,rough);
  diffuseShare=saturate(dot(diffuse,luminance)/max(.0003,dot(result,luminance)));
  let environment=mix(ambient*access.x,localCone.xyz,localCone.w);
  var returnLight=environment*ao*(.014+.127*pow5(1.-nv))*(1.-.75*rough);
  let glass=id==22u||id==36u;
  let fibre=id==9u||id==21u||id==52u||id==26u;
  let close=(1.-smoothstep(42.,79.,distance(f.focus.xyz,p)))*f.focus.w;
  if(close>.0&&!glass&&!fibre&&f.nearby.w!=8.){
    let skin=id>=17u&&id<=20u;
    let matte=id==23u||id==51u;
    let glaze=directionalSheen(p,n,v,nv,rough,f0,ao,access,ambient,skyFill,!isFeather);
    // The waxy skin lobe and cloth sheen cover some of this response.
    // A cutout carries a mix of gaps, many leaf normals and a
    // diffuse reverse face. Only the resolved upper wax contributes
    // an image of the sky. The remaining area scatters it.
    let cutout=id==16u||canopyMaterial(id)||(mode==24u&&id==0u&&uv.x>=3.99);
    let exposed=select(1.,.491,id==5u||id==61u);
    let gain=select(select(select(exposed,.463,matte),.283,skin),.289,cutout);
    let loss=saturate(glaze.a-f0)*.89;
    let deposit=glaze.rgb*gain-diffuse*loss;
    returnLight=mix(returnLight,deposit,close);
  }
  result+=returnLight;
  let forwards=saturate(-dot(v,l));
  if(id==15u||id==50u){
    let translucent=select(1.,.02,id==15u&&uv.x>.50&&uv.y>.50);
    result+=translucent*base*(sunColor()*(.065+.36*pow(forwards,4.))*(.238+.762*vis)*saturate(-nl)+vec3f(.018));
  }
  if(id==26u){
    let satin=pow(saturate(1.-square(dot(h,tangent))),13.)*pow(nh,4.);
    result+=incoming*(.024*satin)*(base+.121);
    result+=base*.087+sunColor()*pow(forwards,4.)*(.007+.042*pow(1.-nv,3.))*(.14+.86*vis);
  }
  if(isFeather&&id==38u&&uv.x<=1.001&&uv.y<=1.001){
    // Fine ribbons count as solid geometry. At subpixel widths most
    // light seen through them is from the neighbouring plumage. Use
    // the opposing diffuse integral and a broad fibre reflection to
    // keep isolated threads from casting black flecks in the moving eye.
    let back=transmittedCone+farSide*(1.-localCone.w);
    let field=.63*skyFill+.37*back*f.params.z;
    let film=smoothstep(.0,.93,f.dive.z);
    let tinted=sqrt(max(base,vec3f(.0)))*vec3f(.126,.107,.089);
    let scatter=field*(tinted+.016+.007*film)+base*back*.282;
    let rim=square(1.-nv);
    let body=mix(vec3f(.017,.012,.008),base,.38);
    let sunward=sunColor()*airCover*saturate(-nl)*(.137+.176*rim);
    result+=(scatter+body*sunward)*(.527+.473*ao);
  }
  if(isFeather&&id==9u){
    let tile=floor(uv.x*8.);
    let shaft=abs(fract(uv.x*8.)-.5);
    let edge=smoothstep(.409,.496,shaft)+.34*smoothstep(.67,.99,fract(uv.y*4.));
    let satin=pow(saturate(1.-square(dot(h,tangent))),17.)*pow(nh,5.);
    let rim=pow(1.-nv,3.);
    let trans=pow(forwards,3.);
    let tone=mix(vec3f(.37,.259,.15),vec3f(1.,.735,.491),smoothstep(.011,.087,dot(base,luminance)));
    result+=base*vec3f(.108,.111,.127);
    if(tile<7.){
      result+=incoming*tone*(satin*(.035+.072*rim)+.001*(1.-smoothstep(.001,.023,shaft)))*ao;
      result+=vec3f(1.,.596,.289)*sunColor()*trans*(.19+.81*vis)*(.002+.021*rim+.011*edge+.014*saturate(-nl))*ao;
    }
  }
  return result;
}
