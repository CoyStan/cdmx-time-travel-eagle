// Surface irradiance from the static city's cosine-weighted paths.
// Two metres per page, oriented to the dominant face of a piece of
// masonry, timber, cloth or earth. Nobody moving is in this cache.
// Each occupied texel retains its own depth and two daylight estimates.
@group(2) @binding(11) var<storage,read> pathLight:array<u32>;
var<private> pathTrust:f32;
var<private> pathExposure:f32;
struct LightChart {
  grid:vec3i,
  first:u32,
  n:i32
}
struct LightSample {radiance:vec3f,aperture:f32,weight:f32,slope:vec3f,solar:f32}
fn tileAddress(area:LightChart,t:vec3i,face:u32)->u32{
  let id=t.x+area.grid.x*(t.z+area.grid.z*t.y);
  return pathLight[area.first+u32(id)*6u+face];
}
fn surfacePaths(geom:vec3f,relative:vec3f,edge:f32,area:LightChart)->LightSample{
  let a=abs(geom);
  let axis=select(select(2u,1u,a.y>=a.z),0u,a.x>=max(a.y,a.z));
  let u=(axis+1u)%3u;let v=(axis+2u)%3u;
  let face=2u*axis+u32(geom[axis]>0.);
  let tangent=vec2f(geom[u],geom[v]);
  let block=vec3i(relative);
  let page=tileAddress(area,block,face);
  let extent=f32(area.n);
  let pixel=fract(vec2f(relative[u],relative[v]))*extent-.5;
  let low=vec2i(floor(pixel));
  let amount=fract(pixel);
  let centre=2.*fract(relative[axis]);
  let span=2./extent;
  let inverse=1./(.024+.237*span);
  let bright=u32(f.sun.y>.6);
  let angular=pathLight[0]==0x33454741u;
  var light=vec3f(0.);var access=0.;var total=.0;
  var moments=vec3f(0.);
  for(var i=0;i<4;i++){
    let offset=vec2i(i&1,i>>1);
    let point=low+offset;
    var j=point;
    var base=page;
    if(any(point<vec2i(0))||any(point>=vec2i(area.n))){
      let step=select(vec2i(0),vec2i(-1),point<vec2i(0))+select(vec2i(0),vec2i(1),point>=vec2i(area.n));
      var next=block;
      next[u]+=step.x;next[v]+=step.y;
      if(any(next<vec3i(0))||any(next>=area.grid)){continue;}
      j-=step*area.n;
      base=tileAddress(area,next,face);
    }
    if(base==0u){continue;}
    let header=pathLight[base+u32(j.y)];
    let mask=1u<<u32(j.x);
    if((header&mask)==0u){continue;}
    let start=base+(header>>16u)+2u*countOneBits(header&(mask-1u));
    let morning=unpack4x8unorm(pathLight[start]);
    let noon=unpack4x8unorm(pathLight[start+1u]);
    let diff=vec2f(offset)-amount;
    let distanceToFace=(2.5*morning.w-.25-centre)*geom[axis]+span*dot(diff,tangent);
    let gap=abs(distanceToFace)*inverse;
    let kernel=1.-abs(diff);
    let w=kernel.x*kernel.y*(1.-smoothstep(.37,1.87,gap));
    let rgb=select(morning.rgb,noon.rgb,bright==1u&&!angular);
    let energy=w*rgb*rgb;
    light+=energy;
    if(angular){
      let value=dot(energy,vec3f(.2126,.7152,.0722));
      moments+=value*vec3f((noon.xy*255.-31.)*(1./22.),noon.z);
    }
    access+=w*noon.a;
    total+=w;
  }
  let inv=1./max(.001,total);
  let normalise=1./max(.000087,dot(light,vec3f(.2126,.7152,.0722)));
  let derivative=moments*normalise;
  var slope=vec3f(0.);
  slope[u]=derivative.x;slope[v]=derivative.y;
  slope[axis]=-dot(tangent,derivative.xy)/geom[axis];
  return LightSample((inv/.59)*light,access*inv,edge*smoothstep(.044,.811,total),slope,derivative.z);
}
fn chartIrradiance(p:vec3f,n:vec3f,ng:vec3f,mode:u32,prior:vec3f,sky:f32)->vec3f{
  // Reserve the fully directional field for the eagle, lake traffic,
  // swaying foliage and crowds, and for any uncharted surface.
  let passive=mode==0u||mode==13u||mode==16u||(mode>=18u&&mode<=21u)||mode>=25u;
  if(!passive||p.y<.019||pathLight[2u]==0u||f.nearby.w== -1.){return prior;}
  let distanceToEye=distance(p,f.focus.xyz);
  if(distanceToEye>173.){return prior;}
  let fine=1.-smoothstep(73.,173.,distanceToEye);
  var covered=.0;
  var result=prior;
  for(var i=0u;i<pathLight[2u];i++){
    let base=4u+8u*i;
    let chartOrigin=vec3f(bitcast<vec3i>(vec3u(pathLight[base],pathLight[base+1u],pathLight[base+2u])));
    let grid=vec3i(i32(pathLight[base+4u]),i32(pathLight[base+5u]),i32(pathLight[base+6u]));
    let q=.5*(p-chartOrigin);
    let span=min(q,vec3f(grid)-q);
    if(any(span<=vec3f(0.))){continue;}
    let margin=min(min(span.x,span.z),f32(grid.y)-q.y);
    let fade=smoothstep(.037,1.49,margin);
    let chart=LightChart(grid,pathLight[base+7u],i32(pathLight[base+3u]));
    let sample=surfacePaths(ng,q,fade,chart);
    if(sample.weight<.001){continue;}
    // A moving cloud mainly affects the warm returned component. The
    // cosine integral stays attached to the tangent plane. Preserve
    // short-wavelength relief and the directional response of the sky.
    let angular=pathLight[0]==0x33454741u;
    let diffuse=(.21+.47*sample.aperture)*(n.y-ng.y)+.19*dot(n-ng,f.sun.xyz);
    let limit=.282+.718*saturate(dot(n,ng));
    let fineSlope=dot(n-ng,sample.slope)*limit;
    let direction=clamp(1.+select(diffuse,fineSlope,angular),.452,1.661);
    let sunShare=select((1.-sample.aperture)*select(.39,.604,f.sun.y>.6),sample.solar,angular);
    let direct=mix(1.,sky,sunShare);
    let response=sample.radiance*direct*direction;
    let portion=sample.weight*(1.-covered);
    let trust=portion*fine*select(.889,.748,mode==16u||mode==13u||mode==21u);
    pathTrust+=trust;
    pathExposure=mix(pathExposure,sample.aperture,portion/(covered+portion));
    result+=trust*(response+vec3f(.0086,.008,.0091)-prior);
    covered+=portion;
    if(fade>.999||covered>.998){break;}
  }
  return result;
}
