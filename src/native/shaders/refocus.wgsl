// A light-space grid of upright slices. Shoot sun rays from a regular
// lattice on the water, bin the power crossing each slice, then reconstruct
// the field with a short spatial filter. The lattice is snapped in world
// space, independently of the viewing and shadow cameras.
@group(1) @binding(4) var shoreline:texture_2d<f32>;
@group(1) @binding(5) var localSun:texture_depth_2d;
@group(1) @binding(6) var districtSun:texture_depth_2d;
@group(1) @binding(7) var sunSampler:sampler_comparison;
@group(1) @binding(8) var<storage,read_write> photons:array<atomic<u32>>;
@group(1) @binding(9) var caustic:texture_storage_3d<rgba8unorm,write>;
@group(1) @binding(10) var shipping:texture_2d<f32>;
@group(1) @binding(11) var plumageShadow:texture_depth_2d;
fn cell(i:vec3i)->u32{return u32((i.z*64+i.y)*320+i.x);}
fn pointOnLake(xz:vec2f)->f32{
  let uv=xz/1536.+.5;
  let sample=textureLoad(shoreline,clamp(vec2i(uv*3072.),vec2i(0),vec2i(3071)),0);
  return sample.x*15.-1.;
}
fn incident(position:vec3f)->f32{
  let p=vec4f(position,1.);
  var wing=1.;
  if(f.eagle.y>.017&&f.eagle.y<6.){
    wing=wetOcclusion(position);
  }
  let a=f.shadow[2]*p;
  if(max(abs(a.x),abs(a.y))<.991){
    return wing*textureSampleCompareLevel(localSun,sunSampler,ndcToUv(a.xy),a.z-.000076);
  }
  let b=f.shadow[1]*p;
  return wing*textureSampleCompareLevel(districtSun,sunSampler,ndcToUv(b.xy),b.z-.000094);
}
@compute @workgroup_size(8,8)
fn photonsFromLake(@builtin(global_invocation_id) i:vec3u){
  let along=normalize(-f.sun.xz);let right=vec2f(along.y,-along.x);
  let basis=mat2x2f(right,along);
  let center=floor((transpose(basis)*f.focus.xz)/vec2f(.5,1.5)+.5)*vec2f(.5,1.5);
  let coord=vec2f(i.xy)+.5;
  let q=coord*vec2f(1./24.,.075)-vec2f(20.,54.);
  if(f.sun.y>.6&&q.y< -29.){return;}
  let xz=basis*(q+center);
  let margin=pointOnLake(xz);
  if(margin<.025){return;}
  let solar=incident(vec3f(xz.x,.01,xz.y));
  if(solar<=.001){return;}
  let dist=length(f.focus.xz-xz);
  let pressure=pressureAt(xz,dist,floor(f.focus.xz*8.+.5)*.125);
  let skin=lakeSurface(xz,dist);
  let wind=fetchAt(margin,f.lake.w);
  let water=vec4f(skin.xyz+pressure.xyz*f.probes.z,skin.w);
  let field=water.xyz*wind;
  // Small capillary ripples broaden the beam. Resolve the coherent
  // slopes, including the fronts left by hulls, individual blades and feet.
  let slope=gravityLight(xz,water,margin,wind);
  let n=unit(vec3f(-slope.x,1.,-slope.y));
  let ray=reflect(-f.sun.xyz,n);
  let forward=dot(along,ray.xz);
  if(ray.y<.012||forward<.123){return;}
  let rate=vec2f(dot(right,ray.xz),ray.y)/forward;
  let cosI=saturate(dot(n,f.sun.xyz));
  let cosT=sqrt(1.-square(.75019)*(1.-cosI*cosI));
  let a=(.75019*cosI-cosT)/(.75019*cosI+cosT);
  let b=(cosI-.75019*cosT)/(cosI+.75019*cosT);
  let fresnel=.5*(a*a+b*b);
  // Flux per projected cell area. Count four pencils per 12.5 x 10 cm
  // area of undisturbed lake and include the actual tilted facet area.
  let energy=(1.-.781*skin.w)*solar*cosI*fresnel/(max(.51,n.y)*forward);
  let flux=vec2u(vec2f(1.,ray.y)*(4096.*energy)+.5);
  let first=max(0,i32(ceil((q.y+17.25)/1.5)));
  var entered=0;
  for(var s=first;s<24;s++){
    let dz=f32(s)*1.5-17.25-q.y;
    let p=vec2f(q.x,field.z)+dz*rate;
    if(p.y>6.4||abs(p.x)>20.){break;}
    let rc=vec2i(floor((p+vec2f(20.,0.))*vec2f(8.,10.)));
    if(rc.x>=320||rc.y>=64){break;}
    if(rc.y<0){continue;}
    if(dz>.49&&pointOnLake(xz+ray.xz*(dz/forward))<-.03){
      entered++;
      if(entered>2){break;}
    }
    let address=cell(vec3i(rc,s))*2u;
    atomicAdd(&photons[address],flux.x);
    atomicAdd(&photons[address+1u],flux.y);
  }
}
fn fluxAt(i:vec3i)->vec2f{
  let at=clamp(i,vec3i(0),vec3i(319,63,23));
  let address=cell(at)*2u;
  return vec2f(f32(atomicLoad(&photons[address])),f32(atomicLoad(&photons[address+1u])))/16384.;
}
fn aboveLake(p:vec3i)->vec2f{
  let x=vec3i(1,0,0);let y=vec3i(0,1,0);
  let crossSum=fluxAt(p+x)+fluxAt(p-x)+fluxAt(p+y)+fluxAt(p-y);
  let diagonal=fluxAt(p+x+y)+fluxAt(p-x-y)+fluxAt(p+x-y)+fluxAt(p-x+y);
  let energy=fluxAt(p)*.51+crossSum*.103+diagonal*.0195;
  let encoded=sqrt(energy.x*.461);
  return vec2f(encoded,encoded*energy.y/max(.000032,energy.x));
}
@compute @workgroup_size(8,8)
fn integrateFlux(@builtin(global_invocation_id) id:vec3u){
  let p=vec3i(id);
  let a=aboveLake(p);
  let b=aboveLake(p+vec3i(0,0,12));
  textureStore(caustic,p,vec4f(a.x,b.x,a.y,b.y));
}
fn sunCell(q:vec2i,j:i32)->u32{
  return u32((j*256+q.y)*256+q.x);
}
// Send four pencils per square of undisturbed water. The extra margin
// admits rays that enter at a slant beyond the front of this grid. Both
// lattice phases are tied to the city, including after a camera cut.
@compute @workgroup_size(8,8)
fn throughLake(@builtin(global_invocation_id) id:vec3u){
  let sun=submergedSun();
  let centre=prismCentre(sun);
  let q=(vec2f(id.xy)-271.5)/32.;
  let xz=centre+q;
  let margin=pointOnLake(xz);
  if(margin<-.017){return;}
  let dist=length(f.focus.xz-xz);
  let bow=pressureAt(xz,dist,floor(f.focus.xz*8.+.5)*.125);
  let skin=lakeSurface(xz,dist);
  let wind=fetchAt(margin,f.lake.w);
  let water=vec4f(skin.xyz+bow.xyz*f.probes.z,skin.w);
  let wave=water.xyz*wind;
  let receiver=vec3f(xz.x,.013+wave.z,xz.y);
  let solar=incident(receiver)*sunThroughCloud(receiver);
  if(solar<.003){return;}
  let slope=gravityLight(xz,water,margin,wind);
  let n=unit(vec3f(-slope.x,1.,-slope.y));
  let cosine=dot(n,f.sun.xyz);
  if(cosine<=.0){return;}
  let direction=-refract(-f.sun.xyz,n,.75019);
  let angle=max(.001,dot(n,direction));
  let a=(.75019*cosine-angle)/(.75019*cosine+angle);
  let b=(cosine-.75019*angle)/(cosine+.75019*angle);
  let transmission=1.-.5*(a*a+b*b);
  // Count projected power per horizontal receiver, divided by the area
  // and number of pencils emitted. Absorption happens on the way back.
  let energy=solar*transmission*cosine/max(.074,n.y*f.sun.y);
  let power=min(2.84,energy*(1.-.674*skin.w));
  let flux=u32(.5+power*1024.);
  let travel=direction.xz/max(.171,direction.y);
  let walk=sun.xz/sun.y-travel;
  let origin=q-wave.z*travel;
  for(var j=0;j<12;j++){
    let depth=.096+.409*f32(j);
    let p=vec2i(floor(128.+16.*(origin+depth*walk)));
    if(all(p>=vec2i(0))&&all(p<vec2i(256))){atomicAdd(&photons[sunCell(p,j)],flux);}
  }
}
fn fluxBelow(p:vec2i,z:i32)->f32{
  return f32(atomicLoad(&photons[sunCell(clamp(p,vec2i(0),vec2i(255)),z)]))/4096.;
}
// Test each illuminated cell against the moving wing silhouette. Keep
// a soft edge where the disturbed surface scatters the incident pencil.
fn wetOcclusion(p:vec3f)->f32{
  let at=(f.shadow[3]*vec4f(p,1.)).xyz;
  if(max(abs(at.x),abs(at.y))>=.974||at.z<.28){return 1.;}
  let q=ndcToUv(at.xy);
  let a=vec2f(.00317,.00719)*(.74+3.2*max(0.,at.z-.5));
  let b=vec2f(-a.y,a.x);
  let z=min(.999994,at.z-.019);
  let across=textureSampleCompareLevel(plumageShadow,sunSampler,q+a,z)
             +textureSampleCompareLevel(plumageShadow,sunSampler,q-a,z);
  let along=textureSampleCompareLevel(plumageShadow,sunSampler,q+b,z)
            +textureSampleCompareLevel(plumageShadow,sunSampler,q-b,z);
  return .083+.22925*(across+along);
}
@compute @workgroup_size(8,8)
fn gatherLake(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let j=i32(id.z);
  let x=vec2i(1,0);
  let y=vec2i(0,1);
  let a=fluxBelow(p,j);
  let b=fluxBelow(p-x,j)+fluxBelow(p+x,j)+fluxBelow(p+y,j)+fluxBelow(p-y,j);
  let c=fluxBelow(p-x-y,j)+fluxBelow(p+x-y,j)+fluxBelow(p+x+y,j)+fluxBelow(p-x+y,j);
  // Two footprint sizes. The volume integral is more strongly filtered
  // than a receiver at the focal plane. Encode sqrt to preserve penumbrae.
  let small=.55*a+.087*b+.0255*c;
  let broad=.201*a+.121*b+.07875*c;
  let s=submergedSun();
  let depth=.096+.409*f32(j);
  let site=prismCentre(s)+(vec2f(p)-127.5)/16.;
  let xz=site-depth*s.xz/s.y;
  var energy=vec2f(small,broad);
  if(f.eagle.y<.07&&-depth<f.eagle.y+.62){
    energy*=wetOcclusion(vec3f(xz.x,-depth,xz.y));
  }
  var level=.5;
  var aeration=.0;
  if(j<=2){
    // A cloud of suspended microbubbles follows the measured disturbance
    // of the wave grid. The slice coordinates are aligned to the sun,
    // so undo that shear for entrained air which rises almost vertically.
    let uv=(xz-lakeGrid.xy)*lakeGrid.z;
    let rim=1.-smoothstep(.41,.496,max(abs(uv.x),abs(uv.y)));
    let wake=textureSampleLevel(lakeWake,lakeSampler,uv+.5,0.)*rim;
    let crest=dot(wake.xy,wake.xy);
    let fresh=smoothstep(.062,.94,wake.w);
    let potential=noise(xz*9.16+f.eye.w*.18+1.74*wake.xy);
    let turbulent=fresh*(.173+.679*potential+.314*saturate(crest));
    let reach=.092+.761*turbulent;
    aeration=fresh*(.56+.612*potential)*(1.-smoothstep(.031,reach+.356,depth+wake.z));
    if(j==0){
      // Reuse a spare channel in the top slice. The portable hull layout
      // has no fragment sampler left for the wake itself.
      let dist=length(f.focus.xz-site);
      let bow=pressureAt(site,dist,floor(f.focus.xz*8.+.5)*.125);
      let height=(lakeSurface(site,dist).z+bow.z*f.probes.z)*fetchAt(pointOnLake(site),f.lake.w);
      level=.5+1.37*height;
    }
  }
  textureStore(caustic,vec3i(p+vec2i(0,64),j),vec4f(.446*sqrt(energy),level,aeration));
}
