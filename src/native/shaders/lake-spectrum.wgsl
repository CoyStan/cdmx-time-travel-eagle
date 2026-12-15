// Four short optical spectra evolve at the same clock as the wavefront
// from each oar and hull. One inverse transform transports four scalar
// fields by packing pairs of conjugate spectra in two complex planes.
@group(1) @binding(0) var<storage,read> wavesAtStart:array<vec4f>;
@group(1) @binding(1) var<storage,read_write> columns:array<vec4f>;
@group(1) @binding(2) var optical:texture_storage_2d<rgba8unorm,write>;
var<workgroup> line:array<vec4f,256>;
fn rotatePhase(v:vec2f,e:vec2f)->vec2f{
  return v*e.x+vec2f(-v.y,v.x)*e.y;
}
fn modes(i:u32,j:u32,band:u32)->vec4f{
  let offset=band*65536u;
  let a=wavesAtStart[offset+i+256u*j];
  if(a.w==.0){return vec4f(0.);}
  let b=wavesAtStart[offset+((256u-i)&255u)+((256u-j)&255u)*256u];
  let theta=-a.z*f.eye.w;
  let phasor=vec2f(cos(theta),sin(theta));
  let field=rotatePhase(a.xy,phasor)+vec2f(1.,-1.)*rotatePhase(b.xy,phasor);
  let derivative=vec2f(-field.y,field.x);
  let k=vec2f(vec2i((vec2u(i,j)+128u)&vec2u(255u))-128)*a.w;
  let frequency=array<f32,4>(.934,6.17,30.3,124.)[band];
  // dx + i dz and scaled height + i negative Laplacian.
  return vec4f(k.x*derivative-k.y*field,frequency*field+derivative*(dot(k,k)/frequency));
}
fn inverse(lane:u32){
  workgroupBarrier();
  for(var width=1u;width<256u;width*=2u){
    let n=lane&(width-1u);
    let a=2u*lane-n;
    let b=a+width;
    let phi=PI*f32(n)/f32(width);
    let rotate=vec2f(cos(phi),sin(phi));
    let pair=line[b];
    let turned=vec4f(rotatePhase(pair.xy,rotate),rotatePhase(pair.zw,rotate));
    let first=line[a];
    line[a]=first+turned;
    line[b]=first-turned;
    workgroupBarrier();
  }
}
@compute @workgroup_size(128)
fn spectrumX(@builtin(local_invocation_index) n:u32,@builtin(workgroup_id) tile:vec3u){
  let y=tile.x;
  let band=tile.y;
  let dest=reverseBits(n)>>24u;
  line[dest]=modes(n,y,band);
  line[dest+1u]=modes(n+128u,y,band);
  inverse(n);
  let at=band*65536u+y+n*256u;
  columns[at]=line[n];
  columns[at+32768u]=line[n+128u];
}
fn writeSlope(x:u32,y:u32,b:u32,v:vec4f){
  let raw=saturate(.5+v*vec4f(.143,.143,.143,.122));
  let rgb=select(1.055*pow(raw.xyz,vec3f(1./2.4))-.055,12.92*raw.xyz,raw.xyz<vec3f(.0031308));
  let value=vec4f(rgb,raw.a);
  let p=vec2i(vec2u(b&1u,b>>1u)*264u+vec2u(x,y)+4u);
  textureStore(optical,p,value);
  let edgeX=x<4u||x>251u;
  let edgeY=y<4u||y>251u;
  let shift=select(vec2i(256),vec2i(-256),vec2u(x,y)>vec2u(127u));
  if(edgeX){textureStore(optical,p+vec2i(shift.x,0),value);}
  if(edgeY){textureStore(optical,p+vec2i(0,shift.y),value);}
  if(edgeX&&edgeY){textureStore(optical,p+shift,value);}
}
@compute @workgroup_size(128)
fn spectrumY(@builtin(local_invocation_index) n:u32,@builtin(workgroup_id) tile:vec3u){
  let x=tile.x;
  let band=tile.y;
  let at=band*65536u+x*256u+n;
  let dest=reverseBits(n)>>24u;
  line[dest]=columns[at];
  line[dest+1u]=columns[at+128u];
  inverse(n);
  writeSlope(x,n,band,line[n]);
  writeSlope(x,n+128u,band,line[n+128u]);
}
