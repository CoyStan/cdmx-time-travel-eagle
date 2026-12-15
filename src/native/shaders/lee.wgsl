// The surface solver supplies actual wave heights where people, boats
// and birds touch the water. Here we integrate the exposure of the
// smaller facets, and estimate the column of water behind each one.
// All four channels are fixed in the world, never tied to a wake tile.
@group(1) @binding(0) var heightField:texture_depth_2d;
@group(1) @binding(1) var quay:texture_2d<f32>;
@group(1) @binding(2) var outputField:texture_storage_2d<rgba8unorm,write>;
fn rooftop(q:vec2f)->f32{
  if(max(abs(q.x),abs(q.y))>767.7){return 0.;}
  let at=vec2i((q/1536.+.5)*vec2f(textureDimensions(heightField)));
  return max(0.,112.-128.*textureLoad(heightField,at,0));
}
fn ground(q:vec2f)->vec2f{
  if(max(abs(q.x),abs(q.y))>767.7){return vec2f(14.,0.);}
  let at=vec2i((q/1536.+.5)*vec2f(textureDimensions(quay)));
  let bank=textureLoad(quay,at,0).rg;
  return vec2f(bank.x*15.-1.,bank.y);
}
fn encodeLee(x:vec3f)->vec3f{
  return select(1.055*pow(max(vec3f(0.),x),vec3f(1./2.4))-.055,12.92*x,x<vec3f(.0031308));
}
@compute @workgroup_size(8,8)
fn shelter(@builtin(global_invocation_id) id:vec3u){
  let dims=vec2f(textureDimensions(outputField));
  let uv=(vec2f(id.xy)+.5)/dims;
  let origin=(uv-.5)*1536.;
  let local=ground(origin);
  // The tallest obstruction is not necessarily the nearest bank. The
  // wind crosses open reaches more easily than the roofs behind a quay.
  var exposure=0.;
  var turn=0.;
  var total=0.;
  var distance=0.;
  var farmland=0.;
  let shuffle=.116*(noise(origin*.0217)-.5);
  let upwind=normalize(vec2f(-.926,-.377));
  for(var axis=-3;axis<=3;axis++){
    let angle=f32(axis)*.216;
    let w=1.-abs(angle)*.826;
    let wind=spin(upwind,angle+shuffle);
    var blocked=.0;
    var run=1.;
    var first=137.;
    var s=1.;
    for(var k=0u;k<13u;k++){
      let p=origin+s*wind;
      let high=rooftop(p);
      let coast=ground(p);
      // Height divided by the wake length sets the recovery of the
      // air in the lee of a wall or stand of trees.
      let slope=high/(s+2.91);
      blocked=max(blocked,smoothstep(.031,.402,slope));
      if(coast.x<.11&&first>136.){first=s;}
      run=min(run,mix(smoothstep(.2,89.,s),1.,smoothstep(-.6,1.34,coast.x)));
      s=1.365*s+.846;
    }
    let clear=(1.-.807*blocked)*(.41+.59*run);
    exposure+=w*clear;
    turn+=w*clear*angle;
    total+=w;
    distance+=w*first;
  }
  // Where long rays are unobstructed in both directions the dredged
  // canal gives way to a broader, deeper lake. Farms stain nearby water.
  var basin=0.;
  for(var n=0u;n<12u;n++){
    let dir=spin(upwind,f32(n)*.523598776);
    var width=1.;
    var d=2.3;
    for(var j=0u;j<8u;j++){
      let p=origin+d*dir;
      let bank=ground(p);
      let presence=1.-smoothstep(-.6,4.28,bank.x);
      width=min(width,mix(1.,smoothstep(2.,85.,d),presence));
      farmland+=bank.y*presence*exp(-.065*d);
      d=d*1.79;
    }
    basin+=width/12.;
  }
  let breeze=exposure/total;
  let downwind=sqrt(saturate(distance/(137.*total)));
  let slack=saturate(1.-1.1*breeze);
  let axis=.5+.473*clamp(3.1*turn/max(.173,exposure),-1.,1.);
  let farm=saturate(.097*farmland+.547*local.y);
  let deposited=1.-smoothstep(.0,12.,local.x);
  let trench=smoothstep(2.,13.8,local.x);
  let silt=noise(origin*.0271);
  let beds=noise(spin(origin,.268)*vec2f(.0052,.011)+.77*silt);
  let clarity=basin*(.39+.61*downwind);
  let relief=.18*(1.-deposited)+.092*trench+.525*clarity+
             .199*(beds-.36)+.172*(silt-.5)-.12*farm;
  let shade=.201+.131*slack+.23*deposited+.314*farm-.186*clarity+
            .287*pow(silt,.849)+.371*(beds-.5);
  let field=vec3f(breeze,saturate(relief),saturate(shade));
  textureStore(outputField,id.xy,vec4f(encodeLee(field),axis));
}
