// Keep a separate film for each contacting vane. A grazed primary is
// darker and more reflective at its end for a short time after lift-off.
// Shed droplets from the *moving* tip rather than the water plane.
struct Edge { outer:vec4f,inner:vec4f }
struct Film { edge:vec4f,velocity:vec4f,beads:vec4f }
struct Bead { start:vec4f,velocity:vec4f,optics:vec4f }
@group(0) @binding(0) var<uniform> edges:array<Edge,86>;
@group(0) @binding(1) var<uniform> frame:vec4f;
@group(0) @binding(2) var<storage,read> skeleton:array<mat4x4f>;
@group(0) @binding(3) var<storage,read_write> films:array<Film>;
@group(0) @binding(4) var<storage,read_write> beads:array<Bead>;
@group(0) @binding(5) var<storage,read_write> beadIndex:atomic<u32>;

fn dewNoise(n:u32)->vec3f{
  var a=n*vec3u(1376312589u,1013904223u,1664525u)+vec3u(13291u,127u,641u);
  a=(a^(a>>vec3u(16u)))*vec3u(747796405u,19349663u,83492791u);
  return vec3f(a^(a>>vec3u(13u)))*2.32830643654e-10;
}
fn depthAt(p:vec3f)->f32{
  return workingHeight(p.xz,distance(p.xz,harbor.xy))-p.y;
}
@compute @workgroup_size(96)
fn coat(@builtin(local_invocation_index) i:u32){
  if(i>=32u){drainage(i-32u);return;}
  if(i>=22u){return;}
  let slot=arrayLength(&films)-22u+i;
  let local=edges[i];
  let m=skeleton[u32(local.outer.w)];
  let tip=(m*vec4f(local.outer.xyz,1.)).xyz;
  let web=(m*vec4f(local.inner.xyz,1.)).xyz;
  let old=films[slot];
  let dt=frame.y;
  let distanceMoved=distance(tip,old.edge.xyz);
  if(frame.z>0.||dt>.106||distanceMoved>5.){
    films[slot]=Film(vec4f(tip,0.),vec4f(0.),vec4f(0.));
    return;
  }
  if(dt<.00001){return;}
  let v=(tip-old.edge.xyz)/dt;
  var depth=-.21;
  var uptake=0.;
  // Account for a wave crest crossing between displayed frames.
  if(min(min(tip.y,web.y),old.edge.y)<.117){
    let n=clamp(u32(ceil(distanceMoved/.09)),1u,18u);
    for(var j=0u;j<n;j++){
      let t=(.84+f32(j))/f32(n);
      let d=depthAt(mix(old.edge.xyz,tip,t));
      depth=max(depth,d);
      uptake+=smoothstep(-.001,.019,d)/f32(n);
    }
    let inner=depthAt(web);
    depth=max(depth,inner);
    uptake=max(uptake,.76*smoothstep(-.001,.017,inner));
  }
  let raised=smoothstep(.011,.098,tip.y);
  let flex=length(v-old.velocity.xyz)/max(dt,.008);
  let release=raised*(1.27+.061*length(v)+.84*smoothstep(12.,74.,flex));
  let fill=uptake*68.;
  let sink=fill+release+.41;
  let equilibrium=fill/sink;
  let wet=clamp(equilibrium+(old.edge.w-equilibrium)*exp(-sink*dt),0.,1.);
  // Residue follows the web, even when a new view reveals the underside.
  let seep=max(smoothstep(.006,.093,depth)*wet,old.beads.x*exp(-dt*(.76+release)));
  let loss=max(0.,old.edge.w-wet);
  let amount=old.beads.y+loss*raised*12.6;
  let number=min(5u,u32(amount));
  let left=select(0.,amount-f32(number),wet>.002);
  films[slot]=Film(vec4f(tip,wet),vec4f(v,uptake),vec4f(seep,left,depth,raised));
  if(number==0u){return;}
  let first=atomicAdd(&beadIndex,number);
  for(var k=0u;k<number;k++){
    let s=3389u*i+1037u*u32(frame.x*957.)+3221u*k;
    let a=dewNoise(s);
    let b=dewNoise(s+3769u);
    let u=(a.x+f32(k))/f32(number);
    let origin=mix(mix(old.edge.xyz,tip,u),web,.251*b.z);
    let velocity=mix(old.velocity.xyz,v,u)*(.67+.29*a.y)+vec3f(.96,1.313,.96)*(b-.5);
    let r=.00127+.00238*a.z*a.z;
    let p=u32(frame.w)+(first+k)%BLADE_SLOTS;
    beads[p]=Bead(vec4f(origin,frame.x-dt*(1.-u)),vec4f(velocity,.49),
                  vec4f(r,.47+.413*b.x,a.z,0.));
  }
}
