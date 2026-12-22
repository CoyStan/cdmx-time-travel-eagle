@group(1) @binding(0) var source:texture_2d<f32>;
@group(1) @binding(1) var mainDepth:texture_depth_2d;
@group(1) @binding(2) var motion:texture_2d<f32>;
@group(1) @binding(3) var ambient:texture_2d<f32>;
@group(1) @binding(4) var prior:texture_2d<f32>;
@group(1) @binding(5) var linearSampler:sampler;
@group(1) @binding(6) var medium:texture_3d<f32>;
@group(1) @binding(7) var nearbyPlane:texture_2d<f32>;
@group(1) @binding(8) var material:texture_2d<u32>;
@group(1) @binding(9) var waterHeight:texture_3d<f32>;
@group(1) @binding(10) var rising:texture_2d<f32>;
// Accumulate in a luminance/chroma basis with compressed highlight range.
// A hot water sample or sun glint cannot dominate the next several frames.
fn perceptual(c:vec3f)->vec3f{
  let q=sqrt(clamp(c,vec3f(0.),vec3f(64.)));
  return vec3f(dot(q,vec3f(.25,.5,.25)),(q.r-q.b)*.5,dot(q,vec3f(-.25,.5,-.25)));
}
fn energy(c:vec3f)->vec3f{
  let q=max(vec3f(0.),vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z));
  return q*q;
}
// The sign bit of resolved range is the eagle mask. Keeping it with
// the colour uses no extra attachment, texture slot or storage buffer.
// At a crossing the sky may be 10 km away but a hand, reed or sail
// can be a few millimetres from a primary. Depth alone cannot tell
// which surface we are following. Never interpolate across that split.
struct HistorySample { light:vec3f, depth:f32, support:f32 }
fn interpolateHistory(uv:vec2f,bird:bool,z:f32)->HistorySample{
  // Five-tap, normalised Catmull-Rom reconstruction (suppress corners).
  let size=f.screen.xy;
  let p=uv*size;
  let base=floor(p-.5)+.5;
  let f1=p-base;
  let depths=textureGather(3,prior,linearSampler,uv);
  let same=(depths<vec4f(0.))==vec4<bool>(bird);
  let gap=abs(abs(depths)-z)/max(.115,z);
  // When an edge is passing over a surface with the same material
  // classification, an interpolated depth can fall between both layers.
  // Test the four actual contributors before taking any negative lobes.
  if(!all(same)||any(gap>vec4f(.043))){
    if(!any(same)){return HistorySample(vec3f(0.),0.,0.);}
    // Gather order is lower left, lower right, upper right, upper left.
    let a=vec4f(1.-f1.x,f1.x,f1.x,1.-f1.x);
    let b=vec4f(f1.y,f1.y,1.-f1.y,1.-f1.y);
    let valid=1.-smoothstep(vec4f(.018),vec4f(.073),gap);
    let w=select(vec4f(0.),a*b*valid,same);
    let total=dot(w,vec4f(1.));
    if(total<.031){return HistorySample(vec3f(0.),0.,0.);}
    let last=vec2i(size)-1;
    let origin=vec2i(floor(base));
    var rgb=textureLoad(prior,clamp(origin+vec2i(0,1),vec2i(0),last),0).rgb*w.x;
    rgb+=textureLoad(prior,clamp(origin+vec2i(1),vec2i(0),last),0).rgb*w.y;
    rgb+=textureLoad(prior,clamp(origin+vec2i(1,0),vec2i(0),last),0).rgb*w.z;
    rgb+=textureLoad(prior,clamp(origin,vec2i(0),last),0).rgb*w.w;
    return HistorySample(rgb/total,dot(abs(depths),w)/total,sqrt(total));
  }
  // A slightly steeper interpolant for subpixel pans. Limit the result
  // in perceptual space below, before it can become another sample.
  let tension=select(.699,.566,bird);
  let w0=-tension*f1*(1.-f1)*(1.-f1);
  let w1=1.+f1*f1*(tension-3.+(2.-tension)*f1);
  let w2=f1*(tension+f1*((3.-2.*tension)+(tension-2.)*f1));
  let w3=-tension*f1*f1*(1.-f1);
  let w12=w1+w2;
  let center=(base+w2/w12)/size;
  let left=(base-1.)/size;let right=(base+2.)/size;
  let sharp=textureSampleLevel(prior,linearSampler,center,0.);
  var sum=sharp.rgb*(w12.x*w12.y);
  sum+=textureSampleLevel(prior,linearSampler,vec2f(left.x,center.y),0.).rgb*(w0.x*w12.y);
  sum+=textureSampleLevel(prior,linearSampler,vec2f(right.x,center.y),0.).rgb*(w3.x*w12.y);
  sum+=textureSampleLevel(prior,linearSampler,vec2f(center.x,left.y),0.).rgb*(w12.x*w0.y);
  sum+=textureSampleLevel(prior,linearSampler,vec2f(center.x,right.y),0.).rgb*(w12.x*w3.y);
  return HistorySample(sum/(w12.y+w12.x-w12.x*w12.y),abs(sharp.a),1.);
}
fn contactVis(pos:vec2i,depth:f32)->f32{
  if(depth>247.){return 1.;}
  var sum=0.;var weight=.00001;
  let base=pos>>vec2u(1);
  let frac=vec2f(pos&vec2i(1))*.5;
  let inv=1./max(.032,.009*depth);
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let o=vec2i(x,y);
    let q=textureLoad(ambient,clamp(base+o,vec2i(0),vec2i(textureDimensions(ambient))-1),0).xy;
    let d=vec2f(o)-frac;
    let w=1./(1.+2.1*dot(d,d)+square((q.y-depth)*inv));
    sum+=w*(1.-q.x);
    weight+=w;
  }}
  return 1.-sum/weight;
}
// Lift half-resolution incident light back onto the full-resolution
// surface. Compare depth and orientation before accepting a sample.
fn reconstruct(pixel:vec2i,z:f32,n:vec3f)->vec4f{
  let origin=pixel>>vec2u(1);
  let fraction=vec2f(pixel&vec2i(1))*.5;
  let stride=1./max(.014,.00671*z);
  var energy=vec4f(0.);
  var mass=.0001;
  for(var j=-1;j<=1;j++){
    for(var i=-1;i<=1;i++){
      let off=vec2i(i,j);
      let at=clamp(origin+off,vec2i(0),vec2i(textureDimensions(nearbyPlane))-1);
      let plane=textureLoad(nearbyPlane,at,0);
      let q=textureLoad(ambient,at,0);
      let delta=vec2f(off)-fraction;
      let w=.067+.933*square(saturate(dot(n,plane.xyz)));
      let weight=w/(1.+square((plane.w-z)*stride)+2.174*dot(delta,delta));
      mass+=weight;
      energy+=weight*q;
    }
  }
  return energy/max(.166,mass);
}
// Close the light leaks below the minimum penumbra of the first
// cascade. Integrate only the sun contribution, with a finite occluder
// thickness so the foreground cannot cast a long stripe into the view.
fn sunContact(pixel:vec2f,depth:f32,n:vec3f)->f32{
  let facing=dot(n,f.sun.xyz);
  if(facing<=.027||depth>=22.){return 0.;}
  let light=f.clip*vec4f(f.sun.xyz,0.);
  let step=light.xy*(.5*f.screen.xy*vec2f(1.,-1.))+(.5*f.screen.xy-pixel)*light.w;
  let footprint=depth/f.optic.x;
  let extent=.174+4.37*footprint;
  let thickness=.061+2.*footprint;
  let minGap=.00173+footprint*min(2.741,.68/max(.19,facing));
  let offset=.071+.906*ig(pixel+f.sun.w%16.);
  var best=0.;
  for(var i=0;i<8;i++){
    let t=(f32(i)+offset)/8.;
    let dist=(.369*t+.631*t*t)*extent;
    let z=depth+dist*light.w;
    let q=vec2i(pixel+step*(dist/z));
    let hit=viewDepth(textureLoad(mainDepth,q,0));
    let diff=z-hit;
    let contact=smoothstep(minGap,minGap*1.91,diff)*(1.-smoothstep(.58*thickness,thickness,diff));
    best=max(best,contact*(1.-.472*t*t));
  }
  return best*(1.-smoothstep(12.,22.,depth))*smoothstep(.027,.23,facing);
}
// Integrate short paths below skin in millimetres. Removing one
// factor of sqrt(albedo) on the way in and restoring it at exit
// retains high frequency pigment. Reject cloth and gaps in depth.
fn scatter(pixel:vec2i,z:f32,center:vec3f,albedo:vec3f)->vec3f{
  let turn=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689);
  let phase=6.283185*fract(f.sun.w*.618034);
  var axis=vec2f(cos(phase),sin(phase));
  var energy=center*.683;
  var amount=vec3f(.683);
  let mm=.001*f.optic.x/z;
  for(var k=0u;k<14u;k++){
    let t=(f32(k)+.5)/14.;
    let r=.737+t*t*11.841;
    let q=pixel+vec2i(round(axis*r*mm));
    axis=turn*axis;
    let m=textureLoad(material,q,0);
    if(unpack4x8snorm(m.y).w>=0.){continue;}
    let dz=1000.*(viewDepth(textureLoad(mainDepth,q,0))-z);
    let dist=sqrt(r*r+.582*dz*dz);
    let weight=exp(-dist*vec3f(.384,.722,.936));
    let color=textureLoad(source,q,0).rgb;
    let a=unpack4x8unorm(m.x).rgb;
    energy+=weight*color*(albedo+.077)/(a+.077);
    amount+=weight;
  }
  return mix(center,energy/amount,vec3f(.671,.413,.319)*f.softness.y);
}
// A pixel on a silhouette may see the near layer on one exposure and
// the far layer on the next. Track the near layer's own velocity through
// both. Use the coverage in the previous film even at a partial sample,
// but only when that exact foreground surface still projects onto it.
// Never extend motion or colour across the bird, or past the waterline.
struct Boundary{
  rgb:vec3f,trust:f32,extent:f32
}
fn boundaryHistory(pos:vec2i,uv:vec2f,z:f32,flow:vec4f)->Boundary{
  let last=vec2i(f.screen.xy)-1;
  let diag=array<vec2i,4>(vec2i(-1,-1),vec2i(1,-1),vec2i(1,1),vec2i(-1,1));
  var nearest=z;
  var farthest=z;
  var address=pos;
  for(var j=0u;j<4u;j++){
    let q=clamp(pos+diag[j],vec2i(0),last);
    let depth=viewDepth(textureLoad(mainDepth,q,0));
    address=select(address,q,depth<nearest);
    nearest=min(nearest,depth);
    farthest=max(farthest,depth);
  }
  let discontinuity=smoothstep(.02,.102,(farthest-nearest)/max(.24,nearest));
  if(discontinuity<=.0){return Boundary(vec3f(.0),.0,.0);}
  let moving=textureLoad(motion,address,0);
  if(abs(moving.w-.0625)<.003||moving.w>.72||moving.z<=.031){
    return Boundary(vec3f(.0),.0,.0);
  }
  let p=uv+moving.xy+f.jitter.xy;
  if(any(abs(p-.5)>vec2f(.499))){return Boundary(vec3f(.0),.0,discontinuity);}
  let depth=textureGather(3,prior,linearSampler,p);
  if(any(depth<vec4f(.0))){return Boundary(vec3f(.0),.0,.0);}
  let rel=abs(depth-moving.z)/max(moving.z,.14);
  let range=min(min(rel.x,rel.y),min(rel.z,rel.w));
  let present=1.-smoothstep(.006,.048,range);
  let front=1.-smoothstep(.01,.047,abs(nearest-z)/max(.14,z));
  let span=length((flow.xy-moving.xy)*f.screen.xy);
  // Coverage of a newly uncovered surface should not be inherited
  // from its foreground. Preserve full coverage on the front layer.
  let crossed=smoothstep(.28,2.41,span);
  let agreement=mix(.799-.337*crossed,1.,front);
  let rgb=textureSampleLevel(prior,linearSampler,p,0.).rgb;
  let travel=length((moving.xy+f.jitter.xy)*f.screen.xy);
  let weight=present*agreement*discontinuity*(1.-.214*smoothstep(13.,67.,travel));
  return Boundary(rgb,weight,discontinuity);
}

@fragment fn resolve(v:Screen)->@location(0) vec4f{
  let pos=vec2i(v.h.xy);
  let current=textureLoad(source,pos,0);
  let depth=viewDepth(textureLoad(mainDepth,pos,0));
  let vector=textureLoad(motion,pos,0);
  let feather=abs(vector.w-.0625)<.003;
  var ao=1.;
  var bounce=vec3f(0.);
  var surfaceLight=current.rgb;
  let response=select(.922,current.a,current.a>=.0);
  if(f.nearby.x<=.0){
    ao=mix(1.,contactVis(pos,depth),response);
  }else if(depth<196.){
    let data=textureLoad(material,pos,0);
    let water=abs(current.a-.61)<.002;
    let n=select(unpack4x8snorm(data.y).xyz,vec3f(0.,1.,0.),water);
    let coeff=select(unpack4x8unorm(data.x),vec4f(.121,.176,.163,.569),water);
    if(depth<6.5&&unpack4x8snorm(data.y).w<0.&&!water&&f.softness.y>0.){
      surfaceLight=scatter(pos,depth,current.rgb,coeff.rgb);
    }
    let light=reconstruct(pos,depth,n);
    let occlusion=saturate(light.w);
    let affect=f.nearby.x*response;
    let shade=exp(-1.316*occlusion*f.post.x);
    ao=mix(1.,shade,affect*(.161+.839*coeff.a));
    if(!water&&f.softness.x>0.&&coeff.a<.97&&depth<22.){
      let blocked=sunContact(v.h.xy,depth,n);
      ao*=1.-select(.792,.392,unpack4x8snorm(data.y).w<0.)*f.softness.x*(1.-coeff.a)*blocked;
    }
    bounce=light.rgb*(coeff.rgb*coeff.rgb)*(f.nearby.y*affect);
    if(!feather&&!water){
      // A blocked direction can be filled by a secondary reflection
      // on the blocker itself. Retain direct sunlight, integrate the
      // first reflection with the solid angle already in light.rgb and
      // sum higher bounces over the two diffuse surfaces. A warm wall
      // returns more red than blue. Contacts still approach full black
      // as a crevice closes and both escape probabilities disappear.
      let pigment=coeff.rgb*coeff.rgb;
      let sourceY=dot(light.rgb,luminance);
      let lining=light.rgb/(.044+occlusion+sourceY);
      let occluder=mix(vec3f(.312,.242,.182),lining,saturate(2.12*occlusion));
      let paths=vec3f(1.)/(1.-min(.77*occlusion*pigment*occluder,vec3f(.669)));
      let mask=saturate(affect*coeff.a);
      let aperture=pow(max(.0001,1.-occlusion),.539*f.post.x);
      let escaping=mix(1.,aperture,mask);
      let contact=ao/mix(1.,shade,affect*(.161+.839*coeff.a));
      ao=escaping*contact;
      bounce=paths*light.rgb*pigment*(1.31*f.nearby.y*affect);
      bounce+=(paths-1.)*surfaceLight*ao*coeff.a;
    }
    if(f.nearby.w==1.){return vec4f(vec3f(ao),depth);}
    if(f.nearby.w==2.){return vec4f(6.*bounce,depth);}
    if(f.nearby.w==3.){return vec4f(.5+.5*n,depth);}
  }
  let radial=length(vec3f((v.h.xy-.5*f.screen.xy)/f.optic.x,1.))*depth;
  // The clear sky includes the upper atmosphere. Stop at a visible
  // bank of cloud before reaching the end of the valley.
  var rayEnd=radial;
  if(depth>.9997*f.optic.z){
    let ray=unit(projectBack(v.uv,.00031)-f.eye.xyz);
    let cover=1.-angularSky(ray).a;
    let h=mix(1028.,STORM_BASE+68.,smoothstep(.06,.89,cover));
    rayEnd=clamp((h-f.eye.y)/max(.018,ray.y),22.,AIR_END);
  }
  let uvw=vec3f(v.uv,airSlice(rayEnd));
  // Reconstruct inscattering with a compact tent in angle. Each lookup
  // ends at this pixel's own distance, never its neighbour's surface.
  let fogRadius=.397-.174*smoothstep(89.,237.,radial)-.106*(1.-smoothstep(.219,.551,f.sun.y));
  let fogWidth=vec3f(fogRadius,fogRadius,0.)/vec3f(textureDimensions(medium));
  let crossWidth=fogWidth*vec3f(-1.,1.,0.);
  let skyPath=(textureSampleLevel(medium,linearSampler,uvw+fogWidth,0.)
              +textureSampleLevel(medium,linearSampler,uvw-fogWidth,0.)
              +textureSampleLevel(medium,linearSampler,uvw+crossWidth,0.)
              +textureSampleLevel(medium,linearSampler,uvw-crossWidth,0.))*.25;
  let air=mix(vec4f(0.,0.,0.,1.),skyPath,saturate(f.air.y));
  // Store green transmittance in the volume. Recover the weaker
  // long-wave extinction and stronger short-wave extinction from it.
  let path=smoothstep(116.,1618.,rayEnd);
  let transmission=pow(vec3f(max(.000004,air.a)),1.+path*vec3f(-.098,0.,.164));
  var scale=ao*transmission;
  var offsetLight=bounce*air.a+air.rgb;
  if(f.eye.y<.36){
    // The floor, submerged materials and interface already integrated
    // their actual water paths. Remove only the air column and secondary
    // screen-space response behind this layer.
    let ray=unit(projectBack(v.uv,.013)-f.eye.xyz);
    let lens=1.-smoothstep(-.017,.013,portDistance(waterHeight,linearSampler,ray));
    let water=abs(current.a-.61)<.002||abs(current.a-.928)<.002;
    // Apply the same correction to all taps for the jitter filter.
    // Otherwise the surrounding dry pixels project an aerial silhouette
    // onto the lake, even with the camera completely below the surface.
    // The occlusion and bounce belong to the solid at the end of the
    // ray, never to the column of light in front of it. The latter is
    // just about all we see at the range of a wall across the canal.
    let visibility=select(exp(-.241*radial)*(1.-smoothstep(10.,17.,radial)),.0,water);
    surfaceLight=mix(surfaceLight,current.rgb,lens*(1.-visibility));
    scale=mix(scale,vec3f(mix(1.,ao,.369*visibility)),lens);
    offsetLight=mix(offsetLight,.286*visibility*bounce,lens);
  }
  // Integrate the column in front of the opaque and reflected light.
  // Contact, crevice shadows and diffuse return belong to the receiver.
  // A dark leaf behind white steam must not paint black specks on it.
  var plume=select(textureLoad(rising,pos,0),vec4f(0.),f.rift.x>0.);
  if(plume.a>.001){
    // Suppress the stratified integration pattern without blurring
    // the receiver. Never carry smoke over a wing or a nearer surface
    // that has zero coverage. Half-pixel taps blend nine neighbouring
    // ray integrals. The filter follows the actual sensor offset.
    let radius=vec2f(.641)/f.screen.xy;
    let crossRadius=vec2f(radius.x,-radius.y);
    let uv0=v.uv+.666*f.jitter.zw;
    let a=textureSampleLevel(rising,linearSampler,uv0+radius,0.);
    let b=textureSampleLevel(rising,linearSampler,uv0-radius,0.);
    let c=textureSampleLevel(rising,linearSampler,uv0+crossRadius,0.);
    let d=textureSampleLevel(rising,linearSampler,uv0-crossRadius,0.);
    let jump=abs(vec4f(a.a,b.a,c.a,d.a)-plume.a);
    let w=1.-smoothstep(vec4f(.137),vec4f(.341),jump);
    plume=(plume*.317+a*w.x+b*w.y+c*w.z+d*w.w)/(.317+dot(w,vec4f(1.)));
  }
  let clear=1.-plume.a;
  scale*=clear;
  offsetLight=offsetLight*clear+plume.rgb;
  let hdr=surfaceLight*scale+offsetLight;
  let center=perceptual(hdr);
  let tagged=select(1.,-1.,feather)*min(depth,10000.);
  let uv=v.uv+vector.xy+f.jitter.xy;
  let outside=any(abs(uv-.5)>vec2f(.4998));
  let validUV=!outside&&f.optic.w>.01&&vector.z>0.;
  var h=HistorySample(vec3f(0.),0.,0.);
  if(validUV){h=interpolateHistory(uv,feather,vector.z);}
  var boundary=Boundary(vec3f(.0),.0,.0);
  if(!feather&&vector.w<.7&&validUV){
    boundary=boundaryHistory(pos,v.uv,depth,vector);
    let strength=boundary.trust;
    h.light=mix(h.light,boundary.rgb,strength);
    h.depth=mix(h.depth,vector.z,strength);
    h.support=mix(h.support,1.,strength);
  }
  let edge=boundary.extent;
  let movingEdge=edge*smoothstep(1.52,12.,length(vector.xy*f.screen.xy));
  let foreground=edge*(1.-smoothstep(.32,.61,vector.w));

  // The frame sample is displaced by the projection jitter. For a new
  // surface or a fast pan, reconstruct the neighbourhood at the output
  // pixel centre. Use a *bounded* filter, especially across the wing and
  // the one-pixel gaps between feathers. Preserve a lone glint without
  // letting it dominate the statistics of all eight of its neighbours.
  let offset=f.jitter.zw*f.screen.xy;
  let vel=length((vector.xy+f.jitter.xy)*f.screen.xy);
  let rapid=smoothstep(1.4,17.3,vel);
  let pan=smoothstep(.217,3.3,vel);
  let spray=vector.w>.725;
  var moment1=vec3f(0.);var moment2=vec3f(0.);
  var tilt=vec2f(0.);
  var lo=center;var hi=center;
  var loAxis=center;var hiAxis=center;
  var lit=vec3f(0.);var mass=.0;
  var footprintY=vec2f(0.);
  for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let at=clamp(pos+vec2i(x,y),vec2i(0),vec2i(f.screen.xy)-1);
    var c=perceptual(textureLoad(source,at,0).rgb*scale+offsetLight);
    if(x==0&&y==0){c=center;}
    let distance=vec2f(f32(x),f32(y))-offset;
    // Broaden only where the lens covers two depth layers. Integrate
    // unresolved subpixel colour before reprojecting into display space.
    // Resolve coverage near a silhouette with its own sampling
    // footprint. Do not smear a pole into a neighbouring face when
    // a pan separates their angular velocities.
    let support=mix(.758,.383+.019*movingEdge,edge);
    let d2=dot(distance,distance);
    let w=saturate(1.-support*d2);
    var overlap=1.;
    if(foreground>.01&&w>.001&&(x!=0||y!=0)){
      let other=viewDepth(textureLoad(mainDepth,at,0));
      let gap=abs(depth-other)/max(.12,min(depth,other));
      let separate=smoothstep(.016,.139,gap);
      // Keep a narrow foreground thread over the background it
      // crosses. Its own projection now defines the sample centre.
      let span=separate*smoothstep(.112,1.562,d2);
      overlap=1.-foreground*span*(.243+.167*movingEdge);
    }
    let energyWeight=overlap*w*w/(1.+.433*max(.0,c.x-.7));
    lit+=c*energyWeight;mass+=energyWeight;
    footprintY+=energyWeight*vec2f(c.x*c.x,c.x);
    tilt+=vec2f(f32(x),f32(y))*c.x;
    moment1+=c;
    moment2+=c*c;
    lo=min(lo,c);hi=max(hi,c);
    if(x*y==0){loAxis=min(loAxis,c);hiAxis=max(hiAxis,c);}
  }}
  // The sensor integrates radiance, while a square-root average
  // of subpixels produces black seams around bright objects. Recover
  // the missing second moment up to a single stop of local contrast.
  let moment=footprintY/max(.001,mass);
  let power=max(.0,moment.x-moment.y*moment.y);
  let coverage=mix(.0,.726,foreground);
  let compensated=min(.136*moment.y+.008,sqrt(moment.y*moment.y+power)-moment.y);
  let filtered=lit/max(.001,mass)+vec3f(compensated*coverage,0.,0.);
  let mean=moment1/9.;
  let dev=sqrt(max(vec3f(0.),moment2/9.-mean*mean));
  let raw=perceptual(h.light);
  let disparity=abs(h.depth-vector.z)/max(.115,vector.z);
  let valid=1.-smoothstep(.008,select(.051,.034,feather),disparity);
  let confidence=max(h.support*mix(.17,1.,valid),boundary.trust);
  let thin=smoothstep(.051,.183,vector.w)*(1.-smoothstep(.21,.75,vector.w));
  // Preserve as much contrast as possible while cutting off excursions
  // outside of the current luminance/chroma box. Clip along a ray back
  // to the current colour so skin, bright cloth and glints keep their hue.
  // Fit the local illumination to a plane in the sensor. On a
  // three-by-three footprint each slope is its signed moment / 6,
  // and explains 2/3 of the squared slope in the variance. Energy
  // outside this model on a flat surface is mostly unresolved grain
  // and subpixel coverage. A moving edge should converge faster.
  let variance=dev.x*dev.x;
  let qualityOfFit=saturate(dot(tilt,tilt)/(54.*variance+.000031));
  let unresolved=(1.-smoothstep(.127,.722,qualityOfFit))*
      smoothstep(.005,.041,dev.x)*(1.-smoothstep(.03,.43,edge));
  let movingTexture=select(unresolved*confidence*(.13+.87*pan),.0,feather||spray);
  let line=select(smoothstep(.47,.757,qualityOfFit)*confidence,.0,feather||spray);
  let gamma=1.619-.302*pan-.137*rapid+.173*thin+.224*boundary.trust+
     .106*movingEdge+.187*movingTexture-.139*line;
  let band=dev*gamma+vec3f(.0047,.003,.003);
  let lower=max(mix(lo,loAxis,.364)-.005,mean-band);
  let upper=min(mix(hi,hiAxis,.364)+.005,mean+band);
  let anchor=clamp(mix(center,mean,.38),lower,upper);
  let reach=select(anchor-lower,upper-anchor,raw>anchor);
  let shift=abs(raw-anchor)/max(reach,vec3f(.0031));
  let limit=max(1.,max(shift.x,max(shift.y,shift.z)));
  let history=mix(anchor,raw,1./limit);
  let residual=abs(raw.x-mean.x)/(.012+dev.x+.031*boundary.trust);
  let changed=smoothstep(.98,2.39,residual);
  let stable=.909-.036*vector.w;
  let turning=select(.744,.716,feather)+.063*thin;
  let following=mix(stable,turning,.67*pan+.33*rapid);
  let agreement=1.-changed*(.12+.53*rapid);
  // A sample close to the pixel centre is a stronger observation of
  // that pixel than one on its corner. In a pan, centre the incoming
  // samples first so the jitter pattern does not run along a cornice.
  let radius=dot(offset,offset);
  let baseWeight=following+(radius-.161)*.183*pan;
  let integrated=baseWeight+.063*movingTexture*(1.-.83*changed)-.061*line*rapid;
  let alternating=edge*(1.-boundary.trust);
  let influence=clamp(mix(integrated,.747,boundary.trust)-.135*alternating,.52,.93);
  let nearPlane=min(abs(f.eye.y),abs(f.oldEye.y));
  let crossing=select(1.-smoothstep(.007,.24,nearPlane),1.,f.eye.y*f.oldEye.y<0.);
  let weight=f.optic.w*confidence*agreement*influence*(1.-vector.w*mix(.119,.301,rapid))*(1.-crossing*.906);
  let align=clamp((1.-confidence)*.822+.498*pan+select(.0,.141,spray)+radius*.624,.106,.936);
  let footprint=mix(align,1.,.54*movingTexture);
  let fresh=mix(center,filtered,mix(footprint,.988,edge));
  let combined=mix(fresh,history,weight);
  let meanLight=energy(combined);
  // Sqrt-domain interpolation on a thin high-contrast line can darken
  // it. Restore a fraction of the missing second moment. Restrict the
  // energy correction to areas covered by two surfaces.
  let energySum=mix(energy(fresh),energy(history),weight);
  let flux=max(meanLight,min(energySum,meanLight*1.416+.009));
  return vec4f(mix(meanLight,flux,.609*edge),tagged);
}
