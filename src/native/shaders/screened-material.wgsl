// The colour of an ejected piece is fixed when the crust leaves the face.
// Read the unlit material, not the fire or reflected sky passing over it.
// Reject a bird, passer-by, fixture or wall seen through a window.
struct Flake { birth:vec4f, velocity:vec4f, shape:vec4f, face:vec4f, paint:vec4f }
@group(1) @binding(0) var<storage,read_write> pieces:array<Flake>;
@group(1) @binding(1) var solids:texture_depth_2d;
@group(1) @binding(2) var faces:texture_2d<u32>;
@group(1) @binding(3) var pigments:texture_2d<u32>;

@compute @workgroup_size(64) fn pickup(@builtin(global_invocation_id) gid:vec3u){
  let i=gid.x;
  if(i>=arrayLength(&pieces)){return;}
  let q=pieces[i];
  if(q.paint.w>=0.){return;}
  let seed=q.shape.z;
  let mineral=q.shape.w==9.;
  let stone=mix(vec3f(.184,.102,.056),vec3f(.492,.371,.249),seed);
  let wood=mix(vec3f(.103,.046,.013),vec3f(.206,.126,.047),seed);
  var picked=vec4f(select(wood,stone,mineral),select(2.,0.,mineral));
  if(q.shape.w==8.){
    pieces[i].paint=vec4f(.434,.251,.087,3.);return;
  }
  let n=q.face.xyz;
  let side=unit(cross(vec3f(0.,1.,0.),n));
  let origin=q.birth.xyz-n*.042;
  var total=vec4f(0.);
  var votes=0.;
  // Straddling the crack catches a bit of weathering without a readback.
  for(var j=0u;j<5u;j++){
    let extension=array<vec2f,5>(vec2f(0.),vec2f(-.052,.024),vec2f(.054,-.022),
        vec2f(.021,.079),vec2f(-.021,-.083))[j];
    let p=origin+extension.x*side+vec3f(0.,extension.y,0.);
    let h=f.clip*vec4f(p,1.);
    if(h.w<.102){continue;}
    let uv=ndcToUv(h.xy/h.w);
    if(any(uv<=vec2f(0.))||any(uv>=vec2f(1.))){continue;}
    let at=vec2i(uv*f.screen.xy);
    let material=textureLoad(faces,at,0);
    if(material.x==0u){continue;}
    let kind=(material.x>>24u)-1u;
    let timber=kind==4u||kind==24u||kind==75u||kind==100u||kind==109u;
    let built=kind<=3u||kind==6u||kind==8u||(kind>=11u&&kind<=14u)||kind==27u||
      kind==29u||kind==32u||(kind>=41u&&kind<=46u)||kind==60u||kind==62u||kind==63u||
      (kind>=67u&&kind<=74u)||kind==79u||kind==85u||kind==86u||kind==93u||kind==98u||
      kind==99u||(kind>=102u&&kind<=106u)||kind==111u||kind==113u||kind==114u;
    if(!timber&&!built){continue;}
    let bank=textureLoad(pigments,at,0);
    let surfaceNormal=unpack4x8snorm(bank.y).xyz;
    if(dot(surfaceNormal,n)<.71){continue;}
    let pos=projectBack((vec2f(at)+.5)/f.screen.xy,textureLoad(solids,at,0));
    let w=(1.-smoothstep(.04,.243,distance(p,pos)))*select(.72,1.,j==0u);
    let rgb=unpack4x8unorm(bank.x).xyz;
    let tint=clamp(rgb*rgb,vec3f(.008),vec3f(.82));
    total+=w*vec4f(tint,select(0.,1.,timber));
    votes+=w;
  }
  if(votes>.266){
    let dye=total/votes;
    let t=select(select(0.,1.,dye.r>1.84*dye.b&&dye.g<.61*dye.r),2.,dye.w>.47);
    picked=vec4f(mix(picked.rgb,dye.rgb,.894),t);
  }
  pieces[i].paint=picked;
}
