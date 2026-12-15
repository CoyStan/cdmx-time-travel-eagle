@group(0) @binding(12) var<storage,read> region:array<vec4f>;
// Linear filtering takes place in square-root radiance. Maintain two
// sources through all six directional lobes. Never bake direct solar
// visibility into the surface, so the wing still shadows the floor.
fn chartAxis(uv:vec2f,t:vec3f,axis:f32,layer:i32,light:vec2f)->vec3f{
  let near=uv+vec2f(0.,2.*axis*t.y);
  let far=near+vec2f(t.x,0.);
  let next=vec2f(0.,t.y);
  let open=mix(textureSampleLevel(surface,bilinear,near,layer,0.).rgb,
    textureSampleLevel(surface,bilinear,far,layer,0.).rgb,t.z);
  let solar=mix(textureSampleLevel(surface,bilinear,near+next,layer,0.).rgb,
    textureSampleLevel(surface,bilinear,far+next,layer,0.).rgb,t.z);
  return open*open*light.x+solar*solar*light.y;
}
fn chartFace(uv:vec2f,t:vec3f,n:vec3f,layer:i32,light:vec2f)->vec3f{
  let w=n*n;
  let axis=select(vec3f(0.,2.,4.),vec3f(1.,3.,5.),n<vec3f(0.));
  return chartAxis(uv,t,axis.x,layer,light)*w.x+
    chartAxis(uv,t,axis.y,layer,light)*w.y+
    chartAxis(uv,t,axis.z,layer,light)*w.z;
}
fn readChamber(texel:vec2f,steps:vec3f,n:vec3f,layer:i32,scale:f32,weight:f32,thin:bool)->vec4f{
  let t=steps*vec3f(1./1024.,1./1024.,1.);
  let uv=texel/1024.;
  let day=smoothstep(.21,.66,f.sun.y);
  let light=vec2f(f.lightField.y/.93, f.lightField.z/1.179*
    (f.params.y/1.492)*(.081+.919*directSky)*mix(.251,1.,day))*scale;
  let face=chartFace(uv,t,n,layer,light);
  var back=face;
  if(thin){back=chartFace(uv,t,-n,layer,light);}
  chamberBack=back;
  return vec4f(face,weight);
}
// Project into the house basis only to address the grid. The encoded
// hemispheres don't turn with the walls or with the camera.
fn chamberPoint(d:vec3f,r:vec2f)->vec3f{
  return vec3f(r.x*d.x-r.y*d.z,d.y,r.y*d.x+r.x*d.z);
}
fn coveredFloor(p:vec3f)->bool{
  for(var i=1;i<=i32(region[0].x)*6;i+=6){
    let q=p-region[i].xyz;
    let bounds=region[i+1].xyz;
    if(abs(q.y+bounds.y)<.12&&all(abs(chamberPoint(q,region[i+4].xy).xz)<bounds.xz)){return true;}
  }
  return false;
}
fn roomFlux(p:vec3f,n:vec3f,ng:vec3f,thin:bool)->vec4f{
  let range2=dot(p-f.focus.xyz,p-f.focus.xyz);
  let reach=region[0].y;
  if(range2>=reach||region[0].x<.5){return vec4f(0.);}
  var best=0;
  var inner=0.;
  var q=vec3f(0.);
  for(var i=1;i<=i32(region[0].x)*6;i+=6){
    let local=chamberPoint(p-region[i].xyz,region[i+4].xy);
    let d=region[i+1].xyz-abs(local);
    let dist=min(min(d.x,d.z),d.y+.314);
    if(dist>.006){best=i;inner=dist;q=local;break;}
  }
  if(best==0){return vec4f(0.);}
  let axis=region[best+4];
  let dx=chamberPoint(.067*ng,axis.xy);
  let grid=region[best+3];
  let lo=region[best+2];
  let size=vec3f(lo.w,axis.w,grid.w);
  let t=clamp((q+dx-lo.xyz)*grid.xyz,vec3f(0.),size-1.);
  let row=min(floor(t.y),size.y-2.);
  let texel=vec2f(t.x+region[best+1].w+size.x*row,t.z+region[best+5].x)+.5;
  let fade=smoothstep(.006,.293,inner)*(1.-smoothstep(reach*.482,reach,range2));
  return readChamber(texel,vec3f(size.x,size.z,t.y-row),n,i32(region[best].w),axis.z,fade,thin);
}
