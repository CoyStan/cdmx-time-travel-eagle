// Nearby single-bounce diffuse transport. Each pair of radial searches
// estimates a hemisphere slice. Solid-angle intervals use cosine of the
// polar angle as their coordinate, so sectors are equal in solid angle.
// Each interval can claim a sector once. A leaf, arm or cord occupies a
// finite part of the slice, leaving distant light visible past its edge.
// Related work: Therrien, Levesque and Gilet, arXiv:2301.11376.
@group(1) @binding(0) var depthMap:texture_depth_2d;
@group(1) @binding(1) var radiance:texture_2d<f32>;
@group(1) @binding(2) var material:texture_2d<u32>;
@group(1) @binding(3) var reflectorDepth:texture_depth_2d;
@group(1) @binding(4) var reflectors:texture_2d<u32>;
@group(1) @binding(5) var fringeFine:texture_2d<u32>;
@group(1) @binding(6) var fringeWide:texture_2d<u32>;
// The camera sees a narrow sliver of an object at a grazing angle.
// Retain the nearest actual address and its depth in each tile so the
// diffuse gather can find these slivers without a full-resolution march.
// Avoid averaging across depth discontinuities. Offset the lattice with
// the shutter samples to keep it from locking to the camera.
fn gridOrigin()->vec2i{
  let cycle=u32(f.sun.w)%32u;
  return vec2i(vec2u(cycle*13u,cycle*23u)&vec2u(31u));
}
@fragment fn edge8(input:Screen)->@location(0) vec2u{
  let corner=vec2i(input.h.xy)*8-gridOrigin();
  let size=vec2i(f.screen.xy)-1;
  // The camera has a reversed depth buffer. The larger raw value is
  // nearer. The second level compares positive distances in metres.
  var best=0.;
  var point=clamp(corner+4,vec2i(0),size);
  for(var y=0;y<8;y++){
    for(var x=0;x<8;x++){
      let q=clamp(corner+((vec2i(x,y)+4)&vec2i(7)),vec2i(0),size);
      let d=textureLoad(depthMap,q,0);
      if(d>best){best=d;point=q;}
    }
  }
  let address=(u32(point.y)<<16u)|u32(point.x);
  return vec2u(bitcast<u32>(viewDepth(best)),address);
}
@fragment fn edge32(input:Screen)->@location(0) vec2u{
  let corner=vec2i(input.h.xy)*4;
  var best=vec2u(0xffffffffu,0u);
  for(var y=0;y<4;y++){
    for(var x=0;x<4;x++){
      let q=corner+((vec2i(x,y)+2)&vec2i(3));
      let edge=textureLoad(fringeFine,q,0).xy;
      if(edge.x<best.x){best=edge;}
    }
  }
  return best;
}
struct Horizon {pixel:vec2i,z:f32}
fn nearest(pixel:vec2i,shift:u32)->Horizon{
  if(shift==0u){return Horizon(pixel,viewDepth(textureLoad(depthMap,pixel,0)));}
  let t=(pixel+gridOrigin())>>vec2u(shift);
  var record=vec2u(0u);
  if(shift==3u){record=textureLoad(fringeFine,t,0).xy;}
  else{record=textureLoad(fringeWide,t,0).xy;}
  let x=record.y&65535u;
  return Horizon(vec2i(i32(x),i32(record.y>>16u)),bitcast<f32>(record.x));
}
// The eye integral already sees sources in front of the lens. Give it
// those paths at contact distances. Receive the others from the light
// view. Test a point on the segment against the local solid thickness.
fn segment(u:vec3f,d:vec3f,t:f32,occlude:bool,r:f32)->f32{
  let h=f.clip*vec4f(u+t*d,1.);
  let uv=ndcToUv(h.xy/max(.001,h.w));
  if(h.w<.05||any(abs(uv-.5)>=vec2f(.499))){return 1.;}
  let pixel=vec2i(uv*f.screen.xy);
  let z=viewDepth(textureLoad(depthMap,pixel,0));
  let gap=h.w-z;
  let bias=.015+z*.0021;
  if(!occlude){return mix(smoothstep(bias,bias+.137,abs(gap)),1.,smoothstep(r*.45,r,length(d)));}
  if(gap<=bias){return 1.;}
  let depth=abs(unpack4x8snorm(textureLoad(material,pixel,0).y).w);
  return 1.-.947*smoothstep(bias,bias+.041,gap)*(1.-smoothstep(depth+.018,depth+.119,gap));
}
fn emitterAxis(word:u32)->vec3f{
  let ab=vec2f(vec2u(word>>15u,word>>22u)&vec2u(127u))/63.5-1.;
  let z=1.-abs(ab.x)-abs(ab.y);
  let correction=saturate(-z);
  return unit(vec3f(ab+select(vec2f(correction),vec2f(-correction),ab>=vec2f(.0)),z));
}
// Integrate emitted radiance over the solar projection, in square metres.
// The emitter cosine toward the sun cancels against projected area. The
// two remaining cosines are with respect to the emitter-receiver segment.
// Warp a spiral toward the receiving hemisphere. Retain the
// true texel centre and remove the raster slope used in depth comparisons.
fn solarTransfer(p:vec3f,n:vec3f,r:f32,field:f32,rng:f32,seed:f32)->vec3f{
  let matrix=f.shadow[2];
  let q=(matrix*vec4f(p,1.)).xyz;
  let bound=max(abs(q.x),abs(q.y));
  if(bound>=1.||p.y<-.12){return vec3f(0.);}
  let scale=1.-smoothstep(.689,.993,bound);
  let z=f.sun.xyz;
  let right=vec3f(matrix[0].x,matrix[1].x,matrix[2].x)*24.;
  let down=vec3f(matrix[0].y,matrix[1].y,matrix[2].y)*-24.;
  let size=f32(textureDimensions(reflectors).x);
  let cell=48./size;
  let middle=ndcToUv(q.xy)*size;
  let angle=rng*TAU;
  var axis=vec2f(cos(angle),sin(angle));
  let spinGolden=mat2x2f(-.73736888,.67549029,-.67549029,-.73736888);
  // Two radial strata here. The bilateral gather sees nine adjacent
  // differently rotated pairs on a continuous surface at High.
  let count=select(24u,2u,f.focus.w==1.);
  let steps=1./f32(count);
  let range=4.29;
  let bias=vec2f(dot(n,right),dot(n,down))*.78;
  let offset=.019;
  var sum=vec3f(0.);
  for(var i=0u;i<count;i++){
    let u=(f32(i)+seed)*steps;
    let radius=offset+(range-offset)*u*u;
    let w=(range-offset)*2.*u;
    // Normalize the angular transform. Its Jacobian and the radial
    // derivative give the projected area represented by this sample.
    let warp=axis+bias;
    let inv=1./max(.001,dot(warp,warp));
    let angular=(1.+dot(axis,bias))*inv;
    let offset=radius*warp*sqrt(inv);
    let area=angular*w*radius;
    axis=spinGolden*axis;
    let pixel=vec2i(floor(middle+offset/cell));
    let word=textureLoad(reflectors,pixel,0).x;
    if(word==0u){continue;}
    let included=select(field,0.,(word&0x20000000u)!=0u);
    if(included>.996){continue;}
    let m=emitterAxis(word);
    let tilt=max(abs(dot(m,right)),abs(dot(m,down)))/max(.057,dot(m,z));
    let correction=min(.2016,1.11*cell*tilt);
    let gap=(q.z-textureLoad(reflectorDepth,pixel,0))*320.+correction;
    let origin=(vec2f(pixel)+.5-middle)*cell;
    let d=right*origin.x+down*origin.y+z*gap;
    let d2=dot(d,d);
    let a=dot(n,d);
    // A sunny patch also emits into the opposite hemisphere when
    // the lamina is thin. Match the offline solver's transmittance.
    // Keep the same field exclusion as the reflected lobe above.
    let projected=-dot(m,d);
    let leaf=(word&0x40000000u)!=0u;
    let b=select(projected,abs(projected),leaf);
    if(a<.009||b<.009||d2>range*range||p.y+d.y<.006){continue;}
    let softness=1.-smoothstep(.597*range*range,range*range,d2);
    let both=(a-.004)*(b-.004);
    let geom=both*area*select(1.,.641,projected<0.)/square(d2+.0016);
    let reach=segment(p,d,1.,false,r);
    if(reach<.001){continue;}
    let unblocked=segment(p,d,.437,true,r);
    let rgb=vec3f(vec3u(word,word>>5u,word>>10u)&vec3u(31u))/31.;
    let energy=(1.-included)*softness*geom*reach*unblocked;
    sum+=rgb*rgb*energy;
  }
  return sum*(TAU*steps/(PI*PI))*scale;
}
struct Estimate{
  @location(0) value:vec4f,
  @location(1) plane:vec4f
}
fn sector(cosine:f32,jitter:f32)->u32{
  let k=u32(clamp(16.*(cosine+1.)+.5+jitter,0.,32.));
  return select((1u<<(k&31u))-1u,0xffffffffu,k==32u);
}
struct Receiver {
  ray:vec3f,view:vec3f,normal:vec3f,range:f32,point:vec2i,depth:f32,field:f32
}
fn fixedIrradiance(a:f32)->f32{
  return select(.0,saturate((.922-a)/.263),a>.634);
}
fn sweep(p:Receiver,dir:vec2f,span:f32,seed:f32,du:vec3f,dv:vec3f)->vec4f{
  // Equal increments of image angle bunch up along the sides of
  // a wide lens. Project a uniform circle about the actual view ray.
  let tilt=vec2f(dot(p.view,du),dot(p.view,dv))*f.optic.x;
  let along=sqrt(max(.03,1.-dot(tilt,tilt)));
  let sectorDir=normalize(dir+tilt*(dot(tilt,dir)/(along*(1.+along))));
  let axis=sectorDir.x*du+sectorDir.y*dv;
  let up=unit(axis-p.view*dot(axis,p.view));
  let a=saturate(dot(p.normal,p.view));
  let b=dot(p.normal,up);
  let edge=-b*inverseSqrt(max(1.e-6,a*a+b*b));
  var mask=0u;
  let jitter=fract(seed*8.13)-.5;
  let invR=1./square(p.range);
  var sum=vec4f(0.);
  // Follow the front edge of each angular slice. A tall wall or
  // arm can project to a strip only a few pixels wide. At a distance
  // ask a conservative tile for the actual surface and its address.
  let rings=array<f32,9>(1.38,3.75,8.13,17.,29.,54.,94.,163.,279.);
  for(var j=0u;j<8u;j++){
    let radius=mix(rings[j],rings[j+1u],seed);
    if(radius>span){break;}
    let locus=p.point+vec2i(round(radius*sectorDir));
    if(any(locus<vec2i(0))||any(locus>=vec2i(f.screen.xy))){break;}
    let scale=select(select(3u,5u,j>=4u),0u,j<2u);
    let sample=nearest(locus,scale);
    let pixel=sample.pixel;
    let z=sample.z;
    let delta=vec2f(pixel-p.point);
    let width=dot(delta,sectorDir);
    let error=abs(dot(delta,vec2f(-sectorDir.y,sectorDir.x)));
    if(width<.48||error>.938*width+2.5){continue;}
    // A candidate must be in the receiving slice, never behind
    // its origin. We retain the true hit position for foreshortening.
    let stepRay=du*delta.x+dv*delta.y;
    let d=p.ray*(z-p.depth)+stepRay*z;
    let d2=dot(d,d);
    let incidence=dot(p.normal,d);
    if(d2>=p.range*p.range||incidence<=.046*sqrt(d2)+.00018*p.depth){continue;}
    let dist=inverseSqrt(max(1.e-9,d2));
    let vdot=clamp(dot(d,p.view)*dist,-1.,1.);
    let mat=unpack4x8snorm(textureLoad(material,pixel,0).y);
    let source=textureLoad(radiance,pixel,0);
    let water=abs(source.a-.61)<.002;
    let layer=select(abs(mat.w),.227,water);
    // Scale the effective extent at subpixel distances. At large
    // distances a sample covers more than one brick.
    let face=select(mat.xyz,vec3f(0.,1.,0.),water);
    let broad=smoothstep(.276,.408,layer);
    let baseDepth=layer+1.9*p.depth/f.optic.x;
    // A wall continues away from its frontmost texel. Extend solid
    // masonry only, preserving the open space behind foliage and hands.
    let flank=saturate(-dot(face,up));
    let thickness=f.nearby.z*max(baseDepth,broad*flank*min(p.range,p.depth-z));
    // The nearest point in a large tile can belong to an overhang.
    // Check the tangent plane halfway along the proposed segment in
    // the true slice direction. A gap shortens the visible interval.
    var support=1.;
    var radiusZ=thickness;
    let side=dot(face,axis);
    if(scale!=0u&&p.depth>z+.022&&side<-.00007){
      let testZ=z+min((p.depth-z)*.562,thickness*.562);
      let scan=(dot(d,face)-(testZ-p.depth)*dot(p.ray,face))/(testZ*side);
      let testAt=clamp(p.point+vec2i(round(sectorDir*clamp(scan,0.,span))),vec2i(0),vec2i(f.screen.xy)-1);
      let check=viewDepth(textureLoad(depthMap,testAt,0));
      let explored=max(.009,2.*testZ/f.optic.x);
      let deltaZ=min(p.depth-z,thickness);
      let beyond=smoothstep(.018,.187,(p.depth-check)/deltaZ);
      let spread=.247*deltaZ+explored;
      support=select(.0,beyond*(1.-smoothstep(spread,spread*2.47,abs(check-testZ))),scan>.3);
      radiusZ=mix(min(.244*(p.depth-z),thickness),thickness,support);
    }
    let back=d+(p.ray+stepRay)*radiusZ;
    let q=max(edge,dot(back,p.view)*inverseSqrt(max(1.e-8,dot(back,back))));
    if(vdot<=q){continue;}
    let slab=sector(vdot,jitter)&~sector(q,jitter);
    let first=slab&~mask;
    mask|=slab;
    if(first==0u){continue;}
    let low=f32(firstTrailingBit(first));
    let high=f32(firstLeadingBit(first));
    let mid=clamp((low+high+1.)/32.-1.,q,vdot);
    let cosine=saturate(a*mid+b*sqrt(max(0.,1.-mid*mid)));
    let solidAngle=f32(countOneBits(first))*(1./16.)*cosine;
    // The offline paths already include that wall or awning. Keep the
    // near contact of a small object in the same light texel, plus the
    // full response to moving feet and bodies from outside the field.
    let known=p.field*fixedIrradiance(source.a);
    let subpixel=1.-smoothstep(.021,.244,d2);
    // Re-evaluate distance and emitter foreshortening for the
    // covered interval's centre, not the front of the nearer tile.
    let ray=p.view*mid+up*sqrt(max(0.,1.-mid*mid));
    let cosineOut=-dot(ray,face);
    let plane=clamp(-dot(face,d)/max(.097,cosineOut),.0,d2*dist);
    let planeDist=mix(d2,plane*plane,broad*smoothstep(.012,.207,cosineOut));
    let arc=1.-smoothstep(.327*width+2.,.938*width+2.5,error);
    let confidence=mix(.483,1.,support);
    let weight=arc*confidence*solidAngle*(1.-planeDist*invR)*(1.-known*(1.-subpixel));
    let front=saturate(-dot(face,d)*dist*4.27+.086);
    let sourceY=dot(source.rgb,luminance);
    // Bound energy from glints. A mirror is not a diffuse emitter.
    let light=source.rgb*select(1.,.46,water)*front/(1.+max(0.,sourceY-.753));
    sum+=weight*vec4f(light,1.);
  }
  return sum;
}
@fragment fn traceNearby(input:Screen)->Estimate{
  let at=vec2i(input.h.xy)*2;
  let depth=textureLoad(depthMap,at,0);
  let z=viewDepth(depth);
  let data=unpack4x8snorm(textureLoad(material,at,0).y);
  let source=textureLoad(radiance,at,0);
  let water=abs(source.a-.61)<.002;
  let n=select(data.xyz,vec3f(0.,1.,0.),water);
  let plane=vec4f(n,z);
  if(z>=196.||(!water&&abs(data.w)<=.001)){return Estimate(vec4f(0.),plane);}
  let p=(vec2f(at)+.5)/f.screen.xy;
  let ray=(projectBack(p,depth)-f.eye.xyz)/z;
  let du=f.inv[0].xyz*(2./f.screen.x);
  let dv=f.inv[1].xyz*(-2./f.screen.y);
  let view=unit(-ray);
  let rng=ig(vec2f(at)+vec2f(71.,47.)*(f.sun.w%16.));
  let r=clamp(.816+.079*z,1.161,6.47);
  let included=max(fixedIrradiance(source.a),-source.a);
  let point=Receiver(ray,view,n,r,at,z,included);
  let span=min(279.,f.optic.x*r/z);
  let phase16=f.sun.w%16.;
  let spin=fract(ig(vec2f(at))+.3125*phase16);
  let radial=fract(ig(vec2f(at.yx)+vec2f(18.,9.))+.4375*phase16);
  let axes=select(3u,2u,f.focus.w==1.);
  let phi=PI*spin/f32(axes);
  let turn=select(vec2f(.5,.8660254),vec2f(.0,1.),axes==2u);
  let rotate=mat2x2f(turn.x,turn.y,-turn.y,turn.x);
  var dir=vec2f(cos(phi),sin(phi));
  var sum=vec4f(0.);
  for(var k=0u;k<axes;k++){
    let s=fract(radial+f32(k)*.38197);
    sum+=sweep(point,dir,span,s,du,dv);
    sum+=sweep(point,-dir,span,1.-s,du,dv);
    dir=rotate*dir;
  }
  sum*=(1.-smoothstep(127.,196.,z))/f32(axes);
  // Use the live first bounce under a nearby overhang and behind
  // foreground silhouettes. Distant fields retain their own solution.
  var live=vec3f(0.);
  let world=f.eye.xyz+ray*z;
  if(z<45.&&!water&&textureDimensions(reflectors).x>1u&&f.nearby.w!=7.){
    let phase=ig(vec2f(at.yx)*vec2f(1.817,.611)+vec2f(13.719,31.04)*(f.sun.w%32.));
    let trust=max(included,select(.0,.837,abs(source.a-.53)<.001));
    // A 3 by 3 neighbourhood at half resolution forms a rank-1
    // lattice on two concentric annuli. The coprime angular stride
    // keeps adjacent samples on different sides of a receiver.
    let tile=vec2u(at)>>vec2u(1u);
    let cell=tile%vec2u(3u);
    let counter=cell.x+cell.y*3u;
    let start=f32(counter)*.1111111111;
    let frame=f.sun.w%64.;
    let theta=fract(start*4.+frame*.61803399+phase*.118);
    let radius=fract(start+frame*.41421356+rng*.159);
    let sparse=f.focus.w==1.;
    let reflectance=solarTransfer(world,n,r,trust,select(phase,theta,sparse),select(rng,radius,sparse));
    let sky=sunThroughCloud(world)*f.params.y*(1.-smoothstep(25.,45.,z));
    live=sunSpectrum()*sky*reflectance;
    sum=vec4f(sum.rgb+live,sum.a);
  }
  if(f.nearby.w==6.){sum=vec4f(live,.0);}
  return Estimate(min(sum,vec4f(1.37,1.219,1.2,.947)),plane);
}
