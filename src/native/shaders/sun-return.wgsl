// Each surviving light-map sample is a small patch of sunlit surface.
// Its area in the map already includes the cosine toward the emitter.
// Estimate the light arriving at every cell by integrating that projected
// area, its directional moment and the true, coloured diffuse reflectance.
@group(1) @binding(0) var distantDepth:texture_depth_2d;
@group(1) @binding(1) var distantEnergy:texture_2d<u32>;
@group(1) @binding(2) var localDepth:texture_depth_2d;
@group(1) @binding(3) var localEnergy:texture_2d<u32>;
@group(1) @binding(4) var outgoing:texture_storage_2d<rgba8unorm,write>;

fn encodeReturn(x:vec3f)->vec3f{
  let a=saturate(x);
  return select(1.055*pow(a,vec3f(.416666667))-.055,12.92*a,a<vec3f(.0031308));
}
fn emitterNormal(bits:u32)->vec3f{
  let ab=vec2f(vec2u(bits>>15u,bits>>22u)&vec2u(127u))/63.5-1.;
  let z=1.-abs(ab.x)-abs(ab.y);
  return unit(vec3f(ab+
           select(vec2f(saturate(-z)),vec2f(-saturate(-z)),ab>=vec2f(.0)),z));
}
fn depthAt(pos:vec2i,fine:bool)->f32{
  if(fine){return textureLoad(localDepth,pos,0);}
  return textureLoad(distantDepth,pos,0);
}
fn valueAt(pos:vec2i,fine:bool)->u32{
  if(fine){return textureLoad(localEnergy,pos,0).x;}
  return textureLoad(distantEnergy,pos,0).x;
}
// Reject a cell only if every point which can read it lies outside
// *both* view frusta. Include the trilinear support and the offset from
// the wall. In a steep bank the lake may see a larger region than the eye.
fn reaches(clip:vec4f,pad:vec2f)->bool{
  return all(abs(clip.xy)<vec2f(clip.w)+pad);
}
@compute @workgroup_size(8,8)
fn sunBounces(@builtin(global_invocation_id) id:vec3u){
  let fine=id.z<20u;
  let index=vec3f(vec2f(id.xy),select(f32(id.z)-20.,f32(id.z),fine));
  let field=lightStart(fine)+index+.5;
  let p=(field*lightSpacing(fine)).xzy;
  let projection=f.shadow[select(1u,2u,fine)];
  let axis=(projection*vec4f(p,1.)).xyz;
  let region=select(226.,48.,fine);
  let range=select(1000.,320.,fine);
  let dimension=select(3072.,2048.,fine);
  let cell=region/dimension;
  let right=.5*region*vec3f(projection[0].x,projection[1].x,projection[2].x);
  let down=-.5*region*vec3f(projection[0].y,projection[1].y,projection[2].y);
  let centre=ndcToUv(axis.xy)*dimension;
  let start=select(.493,.139,fine);
  let reach=select(18.867,7.289,fine);
  let extent=max(abs(axis.x),abs(axis.y));
  let location=vec2u(lightCell(vec2f(id.xy),f32(id.z))-vec2f(6144.,2560.));
  let scale=2.*f.optic.x/f.screen.xy;
  let radius=select(6.361,1.713,fine);
  let pad=radius*sqrt(1.+scale*scale);
  let q=vec4f(p,1.);
  let used=reaches(f.clip*q,pad)||reaches(f.mirror*q,pad);
  if(!used||extent>=.961||p.y<.01||textureDimensions(localEnergy).x<2u){
    textureStore(outgoing,location,vec4f(.0));
    textureStore(outgoing,location+vec2u(512,0),vec4f(.735,.735,.735,.0));
    return;
  }
  let mask=1.-smoothstep(.742,.958,extent);
  let own=max(.0,range*(axis.z-depthAt(vec2i(centre),fine)));
  let phase=ig(field.xy+vec2f(19.,7.)*field.z);
  let phi=phase*TAU;
  var spoke=vec2f(cos(phi),sin(phi));
  let turn=mat2x2f(-.73736888,.67549029,-.67549029,-.73736888);
  let inv=1./49.;
  var power=vec3f(.0);
  var direction=vec3f(.0);
  var weight=.0;
  for(var j=0u;j<49u;j++){
    let u=(f32(j)+.173+.622*phase)*inv;
    let distance=start+u*u*(reach-start);
    let pos=vec2i(centre+spoke*(distance/cell));
    spoke=turn*spoke;
    if(any(pos<vec2i(0))||any(pos>=vec2i(i32(dimension)))){continue;}
    let word=valueAt(pos,fine);
    if(word==0u){continue;}
    let n=emitterNormal(word);
    let nl=dot(f.sun.xyz,n);
    let tilt=max(abs(dot(n,right)),abs(dot(n,down)))/max(.068,nl);
    let bias=min(.621,cell*1.11*tilt);
    let gap=range*(axis.z-depthAt(pos,fine))+bias;
    let offset=vec2f(pos)+.5-centre;
    let d=cell*(right*offset.x+down*offset.y)+f.sun.xyz*gap;
    let r2=dot(d,d);
    if(r2>reach*reach||p.y+d.y<.026){continue;}
    let l=d*inverseSqrt(max(.0001,r2));
    let facing=-dot(n,l);
    let translucency=select(.0,.587,(word&0x40000000u)!=0u);
    let toward=max(facing,-translucency*facing);
    if(toward<.013){continue;}
    let point=p+d;
    let light=sunThroughCloud(point);
    // A new ridge between leaving the source and reaching the receiver
    // blocks the transfer. Allow the receiver to be in its own shade.
    let over=(axis.z-depthAt(vec2i(centre+offset*.568),fine))*range;
    let delta=over-gap*.568;
    let opening=1.-smoothstep(.21+cell*4.,1.23+distance*.316,delta-.573*min(own,4.17));
    let radius=1.-smoothstep(.548,1.,r2/(reach*reach));
    let solid=distance*(reach-start)*2.*u*(TAU*inv)*toward/(r2+start*start);
    let pigment=vec3f(vec3u(word,word>>5u,word>>10u)&vec3u(31u))/31.;
    let luminous=pigment*pigment*(min(.611,solid)*radius*opening*light);
    let m=dot(luminous,luminance);
    power+=luminous;
    direction+=m*l;
    weight+=m;
  }
  let strength=power*sunSpectrum()*(f.params.y/(PI*PI));
  let dominant=direction/max(.0001,weight);
  textureStore(outgoing,location,vec4f(encodeReturn(strength/6.3),mask));
  textureStore(outgoing,location+vec2u(512,0),vec4f(encodeReturn(dominant*.5+.5),min(1.,weight)));
}
