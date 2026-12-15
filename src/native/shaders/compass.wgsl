// The angular field follows a moving surface continuously. Measure the
// whole incident sphere once per probe, then integrate against the new
// normal *after* interpolation. Open sky and bounced light keep separate
// spectra around a person's chin, a vessel or the underside of a wing.
@group(2) @binding(18) var<storage,read> directions:array<u32>;
var<private> localCone:vec4f;
var<private> localAperture:f32;
// Carry the integral of the opposite hemisphere through the same
// visibility, interpolation and field overlap as the lit front face.
var<private> transmittedCone:vec3f;
struct Angular {
  colour:vec3f,
  x:vec3f,
  y:vec3f,
  z:vec3f,
  diagonal:vec3f,
  mixed:vec3f
}
fn cosineIntegral(a:Angular,n:vec3f)->vec3f{
  let band1=2.*(n.x*a.x+n.y*a.y+n.z*a.z);
  let band2=1.25*dot(n*n,a.diagonal)+1.875*dot(n*n.yzx,a.mixed);
  return max(.043*a.colour,(1.+band2)*a.colour+band1);
}
// The angular width that works for matte ground over-blurs the
// moving image on the outer keratin. Convolve the same incident field
// with max(dot(r,w),0)^3. Normalising the kernel gives band factors
// 1, 4/5 and 1/2 instead of Lambert's 1, 2/3 and 1/4. No new probes.
fn featherCone(a:Angular,r:vec3f)->vec3f{
  let band1=2.4*(r.x*a.x+r.y*a.y+r.z*a.z);
  let band2=2.5*dot(r*r,a.diagonal)+3.75*dot(r*r.yzx,a.mixed);
  return max(.043*a.colour,(1.+band2)*a.colour+band1);
}
// Evaluate the incident field on the band of directions that a bundle
// of parallel fibres can reflect towards the camera. At a given axial
// cosine j the transverse component traces a half circle. Weight its
// exposed side by cos(phi). Its first moment is pi/4 and its diagonal
// second moments are 2/3 and 1/3. Contract these moments with the same
// degree-two expansion as the diffuse return. Direction reversal of
// the thread and unit illumination must both leave the result unchanged.
fn strandRadiance(a:Angular,n:vec3f,t:vec3f,v:vec3f)->vec3f{
  let aligned=t-n*dot(t,n);
  if(dot(aligned,aligned)<1.e-6){return cosineIntegral(a,n);}
  let x=unit(aligned);
  let z=cross(x,n);
  let j=clamp(-dot(x,v),-1.,1.);
  // Avoid loss of precision when looking down a thread.
  let transverse=cross(x,v);
  let s=dot(transverse,transverse);
  let u=.7853981634*sqrt(s);
  let mean=x*j+n*u;
  let diag=x*x*(j*j)+s*(n*n*2.+z*z)/3.+2.*j*u*x*n;
  let crossM=x*x.yzx*(j*j)+s*(n*n.yzx*2.+z*z.yzx)/3.+j*u*(x*n.yzx+n*x.yzx);
  let l=3.*(mean.x*a.x+mean.y*a.y+mean.z*a.z);
  let q=5.*dot(diag,a.diagonal)+7.5*dot(crossM,a.mixed);
  return max(.043*a.colour,(1.+q)*a.colour+l);
}
fn wallWeight(offset:vec3f,mask:u32)->f32{
  // Distances to the six nearest solid faces, in local cell units.
  // Cross-fade through the quantisation interval of a distance. A wall
  // occludes the probes behind it even when their barycentric weight
  // is higher than the weight on this side of the wall.
  let bits=vec3u(0u,10u,20u)+select(vec3u(0u),vec3u(5u),offset>vec3f(0.));
  let ray=vec3u(mask)>>bits;
  let clearance=vec3f(ray&vec3u(31u))*(1.535/31.);
  let delta=abs(offset)-clearance;
  let excess=max(max(delta.x,delta.y),delta.z);
  return 1.-smoothstep(-.049,.176,excess);
}
fn compassIrradiance(p:vec3f,n:vec3f,ng:vec3f,mode:u32,prior:vec3f,light:f32)->vec3f{
  if(directions[2u]==0u||f.nearby.w<0.||p.y<-.293||f.focus.w<.5){return prior;}
  let moving=mode==1u||mode==2u||mode==3u||mode==4u||mode==5u||mode==6u||mode==8u||mode==11u||mode==17u;
  let foliage=mode==10u||mode==24u||mode==14u;
  let d=distance(p,f.focus.xyz);
  let close=select(9.,27.,moving)*select(.61,1.,f.screen.z==1.);
  if(d>close*1.66||pathTrust>.625){return prior;}
  let fade=(1.-smoothstep(close,close*1.66,d))*(1.-pathTrust);
  let near=p+ng*select(.079,.028,moving);
  let view=unit(p-f.eye.xyz);
  let r=reflect(view,n);
  let thread=fibreAxis.w>.0;
  var result=prior;
  var used=.0;
  for(var field=0u;field<directions[2u];field++){
    let start=4u+8u*field;
    let origin=vec3f(bitcast<vec3i>(vec3u(directions[start],directions[start+1u],directions[start+2u])));
    let dims=vec3i(i32(directions[start+4u]),i32(directions[start+5u]),i32(directions[start+6u]));
    let q=(near-origin)*(.5*f32(directions[start+3u]))-.5;
    let width=vec3f(dims-1)-q;
    let margin=min(q,width);
    if(min(margin.x,margin.z)<.0||width.y<.0||q.y< -1.23){continue;}
    let edge=smoothstep(.06,2.37,min(min(margin.x,margin.z),width.y));
    if(edge<.001){continue;}
    let center=max(q,vec3f(0.));
    let base=vec3i(floor(center));
    let part=fract(center);
    let begin=directions[start+7u];
    var sum:Angular;
    var visibility=.0;var total=.0;var scale=.0;
    for(var i=0;i<8;i++){
      let corner=vec3i(i&1,(i>>2)&1,(i>>1)&1);
      let loc=min(base+corner,dims-1);
      let ix=loc.x+dims.x*(loc.z+dims.z*loc.y);
      let key=begin+6u*u32(ix);
      let mask=directions[key];
      if(mask==0u){continue;}
      let offset=part-vec3f(corner);
      let weights=1.-abs(offset);
      let w=weights.x*weights.y*weights.z*wallWeight(offset,mask);
      if(w<.00003){continue;}
      let dc=unpack4x8unorm(directions[key+1u]);
      let x=unpack4x8snorm(directions[key+2u]);
      let y=unpack4x8snorm(directions[key+3u]);
      let z=unpack4x8snorm(directions[key+4u]);
      let crossMoments=unpack4x8snorm(directions[key+5u]);
      let cloud=mix(light,1.,.242+.758*crossMoments.w);
      let energy=(w*cloud/.89)*dc.rgb*dc.rgb;
      let power=dot(energy,luminance);
      sum.colour+=energy;
      sum.x+=energy*x.rgb;sum.y+=energy*y.rgb;sum.z+=energy*z.rgb;
      sum.diagonal+=power*vec3f(x.w,y.w,z.w);
      sum.mixed+=power*crossMoments.xyz;
      scale+=power;
      visibility+=w*dc.w;
      total+=w;
    }
    if(total<.012){continue;}
    let norm=1./max(.00007,scale);
    sum.diagonal*=norm;sum.mixed*=norm;
    let reliability=smoothstep(.017,.644,total);
    let coverage=edge*reliability*(1.-used);
    let influence=fade*coverage*select(select(.76,.65,foliage),.943,moving);
    let direction=cosineIntegral(sum,n)/total;
    var reflected:vec3f;
    if(fibreAxis.w<.0){
      // Corneal reflection is smooth on this angular grid. Evaluate
      // the reconstructed incident distribution along the reflected
      // ray through a cone proportional to max(cos(theta),0)^9.
      let band1=(30./11.)*(r.x*sum.x+r.y*sum.y+r.z*sum.z);
      let band2=3.75*dot(r*r,sum.diagonal)+5.625*dot(r*r.yzx,sum.mixed);
      reflected=max(.027*sum.colour,(1.+band2)*sum.colour+band1)/total;
    }else if(mode==1u){reflected=featherCone(sum,r)/total;}
    else{reflected=cosineIntegral(sum,r)/total;}
    if(thread){
      let lobe=strandRadiance(sum,n,fibreAxis.xyz,-view)/total;
      reflected=mix(reflected,lobe,fibreAxis.w);
    }
    if(foliage||mode==1u||thread){
      transmittedCone+=influence*cosineIntegral(sum,-n)/total;
    }
    let portion=coverage/max(.00001,coverage+used);
    localCone=vec4f(mix(localCone.xyz,reflected,portion),localCone.w+influence);
    localAperture=mix(localAperture,visibility/total,portion);
    result+=influence*(direction-prior);
    used+=coverage;
    if(used>.998){break;}
  }
  return result;
}
