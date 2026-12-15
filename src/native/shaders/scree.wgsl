// A chipped, asymmetric flake has an enamel face, a broad unpainted core
// and an open fracture around the perimeter. Adjacent triangles share the
// same displaced point. Rotate the entire body, including its thickness.
struct Flake { birth:vec4f, velocity:vec4f, shape:vec4f, face:vec4f, paint:vec4f }
@group(1) @binding(0) var<storage,read> pieces:array<Flake>;
struct Sliver {
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) earlier:vec4f,
  @location(2) uv:vec3f,
  @location(3) @interpolate(flat) coat:vec4f,
  @location(4) @interpolate(flat) state:vec4f
}
fn flakeCorner(index:u32,seed:f32)->vec3f{
  let front=index<7u;
  let point=index%7u;
  let phase=select(-1.,1.,front);
  if(point==6u){return vec3f(.071,-.034,phase*1.13);}
  let key=f32(point);
  let h=fract((1.+key*2.661)*seed*vec3f(789.78,561.97,346.18));
  let a=(key+.221*(h.y-.5)+.021)*1.047197551;
  let radial=(.687+.361*h.x)*select(.892,1.,front);
  return vec3f(radial*vec2f(cos(a),sin(a)),phase*(.558+.448*h.z));
}
fn tossed(q:Flake,loc:vec3f,t:f32)->vec3f{
  let seed=q.shape.z;
  let wood=q.paint.w>1.5;
  let drag=select(.736+seed*.872,1.3+seed*1.67,wood);
  let advance=(1.-exp(-t*drag))/drag;
  let fall=(t-advance)/drag;
  let n=q.face.xyz;
  let guide=unit(cross(vec3f(0.,1.,0.),n));
  let vertical=cross(n,guide);
  let torque=(.273+.747*q.face.w)*select(1.,-1.,fract(seed*4.21)<.5);
  let turn=seed*TAU+advance*torque*(4.27+16.11*seed);
  let twist=.114*(seed-.5)+advance*torque*(7.19+26.22*fract(seed*13.971));
  let ax=guide*cos(turn)+vertical*sin(turn);
  let ay=cross(n,ax)*cos(twist)+n*sin(twist);
  let az=cross(ax,ay);
  let wind=vec3f(.381*drag,-9.81,.122*drag)*fall;
  let tip=loc.x*ax+loc.y*ay+loc.z*az;
  return q.birth.xyz+advance*q.velocity.xyz+wind+tip;
}
fn pieceScale(q:Flake)->vec3f{
  let timber=q.paint.w>1.5;
  let seed=q.shape.z;
  let breadth=select(.379+.538*fract(seed*11.71),.087+.124*fract(seed*7.93),timber);
  let depth=select(.083+.172*fract(seed*5.91),.047+.067*seed,timber);
  let force=smoothstep(.4,1.34,q.face.w);
  let radius=min(.068,q.shape.x*select(.969+.517*force,1.09,timber));
  return radius*vec3f(1.,breadth,depth);
}
@vertex fn fleck(@builtin(vertex_index) vertex:u32,@builtin(instance_index) k:u32)->Sliver{
  let q=pieces[k];
  let t=f.eye.w-q.birth.w;
  var result:Sliver;
  result.h=vec4f(-2.,-2.,0.,1.);
  if(t<0.||t>=q.velocity.w){return result;}
  let segment=vertex/12u;
  let next=(segment+1u)%6u;
  let local=vertex%12u;
  // Counter-clockwise winding on each visible face of a closed solid.
  let id=array<u32,12>(6u,segment,next,13u,next+7u,segment+7u,
      segment+7u,next+7u,next,segment+7u,next,segment)[local];
  let seed=q.shape.z;
  let surface=select(select(2.,1.,local<6u),0.,local<3u);
  let sample=flakeCorner(id,seed);
  let loc=sample*pieceScale(q);
  let p=tossed(q,loc,t);
  let h=f.clip*vec4f(p,1.);
  let prev=tossed(q,loc,max(.0,t-f.screen.w));
  result.h=h;
  result.p=p;
  result.earlier=f.previous*vec4f(prev,1.);
  let fade=smoothstep(.139,.372,h.w)*(1.-smoothstep(.711,1.,t/q.velocity.w));
  result.uv=sample;
  result.coat=q.paint;
  result.state=vec4f(seed,surface,fade*min(1.,q.shape.y*1.214),q.face.w);
  return result;
}
struct ShardFilm { @location(0) color:vec4f,@location(1) motion:vec4f }
@fragment fn shardLight(v:Sliver,@builtin(front_facing) frontFacing:bool)->ShardFilm{
  let n=unit(cross(dpdy(v.p),dpdx(v.p)));
  if(!frontFacing||v.state.z<.002){discard;}
  shadowPixel=v.h.xy;
  let seed=v.state.x;
  let material=v.coat.w;
  let timber=material>1.5;
  let fired=material>.5&&material<1.5;
  let fresh=select(vec3f(.34,.268,.174),vec3f(.221,.07,.029),fired);
  let core=select(fresh,vec3f(.273,.131,.038),timber);
  let face=v.coat.rgb;
  let inner=mix(face,core,.571+.16*seed);
  let fibre=noise(v.uv.xy*select(vec2f(3.1,3.8),vec2f(2.,23.),timber)+17.81*seed);
  let grain=noise(11.37*v.uv.xy+fibre+seed*24.);
  let cut=v.state.y>1.5;
  let edge=select(.0,.813,cut);
  let pigment=mix(face,inner,select(.0,.76+.218*edge,v.state.y>.5));
  let albedo=pigment*(.653+.374*fibre+.341*grain)*select(1.,.761+grain*.34,cut);
  let vis=shadow(v.p,n,false);
  let access=skyAccess(v.p,n);
  let light=sunColor()*vis;
  let view=unit(f.eye.xyz-v.p);
  let up=.54+.417*n.y;
  let sky=mix(vec3f(.093,.079,.061),vec3f(.338,.416,.503),up)*(.239+.761*access.x);
  let bounce=vec3f(.163,.098,.063)*(.37+access.y+access.z);
  let highlight=pow(saturate(dot(unit(view+f.sun.xyz),n)),13.)*.014;
  let direct=light*saturate(dot(n,f.sun.xyz))*(albedo*.31831+highlight);
  let energy=direct+albedo*(sky+bounce);
  let delta=ndcToUv(v.earlier.xy/max(.0001,v.earlier.w))-v.h.xy/f.screen.xy;
  return ShardFilm(vec4f(energy,v.state.z),vec4f(delta,v.earlier.w,v.state.z));
}

// A flake close to the facade cuts out direct sun. Only the surface
// actually behind it receives the penumbra. Reject the eagle and sky.
@group(1) @binding(1) var receiverDepth:texture_depth_2d;
@group(1) @binding(2) var receiverSkin:texture_2d<u32>;
struct Print {
  @builtin(position) clip:vec4f,
  @location(0) @interpolate(flat) point:vec4f,
  @location(1) @interpolate(flat) first:vec4f,
  @location(2) @interpolate(flat) second:vec4f,
}
@vertex fn chipShadow(@builtin(instance_index) k:u32,@builtin(vertex_index) j:u32)->Print{
  var out:Print;
  out.clip=vec4f(2.,2.,-1.,1.);
  let q=pieces[k];
  let sunlight=dot(q.face.xyz,f.sun.xyz);
  let t=f.eye.w-q.birth.w;
  if(sunlight<.129||t<0.||t>min(.39,q.velocity.w)||q.shape.x<.016||q.paint.w>1.5){return out;}
  let c=tossed(q,vec3f(0.),t);
  let shadowRange=(dot(c-q.birth.xyz,q.face.xyz)+.041)/sunlight;
  if(shadowRange<.001||shadowRange>1.53){return out;}
  let intersection=c-shadowRange*f.sun.xyz;
  let h=f.clip*vec4f(intersection,1.);
  if(h.w<.092){return out;}
  let r=pieceScale(q);
  let x=tossed(q,vec3f(r.x,0.,0.),t)-c;
  let y=tossed(q,vec3f(0.,r.y,0.),t)-c;
  // Resolve the projected covariance in a plane normal to the sun.
  let pillar=unit(x-f.sun.xyz*dot(f.sun.xyz,x)+vec3f(.00001));
  let sill=cross(f.sun.xyz,pillar);
  let bound=vec2f(dot(x,pillar),dot(x,sill));
  let across=vec2f(dot(y,pillar),dot(y,sill));
  let pad=r.z*r.z+pow(.005*shadowRange+.61*h.w/f.optic.x,2.);
  let xx=dot(vec2f(bound.x,across.x),vec2f(bound.x,across.x))+pad;
  let yy=dot(vec2f(bound.y,across.y),vec2f(bound.y,across.y))+pad;
  let xy=bound.x*bound.y+across.x*across.y;
  let det=max(1.e-13,xx*yy-xy*xy);
  let frame=array<vec2f,6>(vec2f(-1.,-1.),vec2f(-1.,1.),vec2f(1.,-1.),
                            vec2f(1.,-1.),vec2f(-1.,1.),vec2f(1.,1.))[j];
  // Push the bounding quad towards the eye. Only reconstructed positions
  // participate in the actual visibility test below.
  let span=min(.512,(1.31*r.x+.087)/sunlight);
  let area=(1.12*span*f.optic.x/f.screen.xy)*2.;
  let edge=clamp(area*h.w/max(.05,h.w-span),vec2f(.001),vec2f(.72*h.w));
  out.clip=vec4f(h.xy+edge*frame,h.w*.99999,h.w);
  let soft=(1.-smoothstep(1.02,1.53,shadowRange))*(1.-smoothstep(.265,.39,t));
  let shade=.67*soft*sqrt(saturate((xx-pad)*(yy-pad)/max(1.e-12,xx*yy)));
  out.point=vec4f(c,shade);
  out.first=vec4f(pillar*inverseSqrt(xx),shadowRange);
  out.second=vec4f((sill*xx-pillar*xy)*inverseSqrt(xx*det),.127/sunlight);
  return out;
}
@fragment fn chipMask(v:Print)->ShardFilm{
  let pix=vec2i(v.clip.xy);
  let skin=textureLoad(receiverSkin,pix,0);
  if(skin.x==0u){discard;}
  let sun=f32((skin.y>>21u)&63u)/63.;
  if(sun<.035){discard;}
  let p=projectBack(v.clip.xy/f.screen.xy,textureLoad(receiverDepth,pix,0));
  let d=v.point.xyz-p;
  let dist=dot(f.sun.xyz,d);
  if(dist<.002||abs(dist-v.first.w)>v.second.w){discard;}
  let offset=vec2f(dot(d,v.first.xyz),dot(d,v.second.xyz));
  let w=1.-smoothstep(.361,1.039,dot(offset,offset));
  return ShardFilm(vec4f(0.,0.,0.,w*sun*v.point.w),vec4f(0.));
}
