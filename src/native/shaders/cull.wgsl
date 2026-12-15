// Cull object spheres and classify LOD per view. Every mesh owns a prefix
// of the visibility list. firstInstance points into that prefix.
struct Frustum {
  clip:mat4x4f,
  plane:array<vec4f,6>,
  eye:vec4f,      // xyz, detail bias
  settings:vec4f, // pass mask, limit, count, occlusion
  scale:vec4f,
  strain:vec4f,
  receivers:array<vec4f,12>,
  pages:vec4f,
}
struct Bounds {
  sphere:vec4f,
  limits:vec4f,   // closest, furthest, model ID, view mask
}
struct Indirect {
  length:u32,
  count:atomic<u32>,
  first:u32,
  base:i32,
  begin:u32,
}
@group(0) @binding(0) var<uniform> view:Frustum;
@group(0) @binding(1) var<storage,read> bounds:array<Bounds>;
@group(0) @binding(2) var<storage,read_write> draws:array<Indirect>;
@group(0) @binding(3) var<storage,read_write> visible:array<u32>;
struct ScreenDepth {levels:array<f32,43520>,wet:array<u32,17>,waterLine:array<f32,512>}
@group(0) @binding(4) var<storage,read> field:ScreenDepth;
struct Levels {activeType:u32,l0:u32,l1:u32,l2:u32,l3:u32,l4:u32,opaqueDraw:u32,poseOffset:u32}
@group(0) @binding(5) var<storage,read> detail:array<Levels>;
struct PlacedObject{x:vec4f,y:vec4f,z:vec4f,tint:vec4f,motion:vec4f}
struct ActorPose{now:mat3x4f,previous:mat3x4f}
struct RestExtent{centre:vec4f,extent:vec4f}
@group(0) @binding(6) var<storage,read> items:array<PlacedObject>;
@group(0) @binding(7) var<storage,read> skin:array<ActorPose>;
@group(0) @binding(8) var<storage,read> bodies:array<RestExtent>;

// A loose planning sphere often covers the entire width of an aisle.
// Only on a straddled plane, rotate that plane into the rest frame of
// each joint. Its maximum on the local box encloses every vertex with
// positive influence from that joint. A weighted sum stays inside.
fn posedOutside(i:u32,offset:u32,plane:vec4f)->bool{
  let start=32u*u32(items[i].motion.x);
  for(var j=0u;j<33u;j++){
    let bound=bodies[offset+j];
    if(bound.centre.w<0.){return true;}
    let t=skin[start+u32(bound.centre.w)].now;
    let axis=t*plane.xyz;
    let largest=dot(axis.xyz,bound.centre.xyz)+axis.w+dot(abs(axis.xyz),bound.extent.xyz);
    if(largest+plane.w>= -bound.extent.w){return false;}
  }
  return false;
}
// Select the same anatomical ID in all frusta. The apparent size of its
// silhouette is expressed in pixels or shadow texels per metre. Shoulder
// and forearm poses are performed once before this invocation.
fn fit(source:u32,p:vec3f,r:f32,d:f32,kind:u32)->u32{
  let agent=detail[source].activeType;
  if(agent==2u){
    let g=detail[source];
    let level=view.strain.x;
    if(level==0.){return source;}
    if(kind==32u){return select(g.l1,g.l2,level>=3.);}
    if(kind==16u||kind==2u){return g.l2;}
    let footprint=view.scale.w*view.scale.y/max(.1,d);
    if(level>1.&&footprint<388.){return g.l1;}
    return g.l0;
  }
  if(view.scale.w<=0.||agent!=1u){return source;}
  let g=detail[source];
  let pitch=view.scale.w*view.scale.y;
  if(kind==16u){
    if(view.settings.w<0.){
      // The close map contributes inside eight metres, even though
      // the sun sees far beyond that. Keep the near self-shadow exact.
      if(view.scale.y>.167){
        return select(select(select(g.l3,g.l2,d<18.),g.l1,d<9.2),g.l0,d<3.62);
      }
      return select(select(g.l4,g.l3,d<26.),g.l2,d<9.76);
    }
    if(pitch>210.){
      return select(select(g.l2,g.l1,d<14.),g.l0,d<3.62);
    }
    return select(g.l3,g.l2,d<13.8);
  }
  if(kind!=1u&&kind!=2u){return source;}
  var range=d;
  if(kind==2u){
    let eye=view.eye.xyz*vec3f(1.,-1.,1.);
    range=max(d,length(p-eye)*1.294);
  }
  let scale=clamp((r-1.)*.976,.79,1.08);
  let footprint=pitch*scale/max(.1,range);
  if(footprint>194.){return g.l0;}
  if(footprint>74.){return g.l1;}
  if(footprint>27.14){return g.l2;}
  if(footprint>9.94){return g.l3;}
  return g.l4;
}
fn occluded(c:vec4f,r:f32)->bool{
  let projected=view.clip*c;
  let nearest=projected.w-r;
  if(nearest<2.47){return false;}
  let mid=projected.xy/projected.w;
  // Bound the quotient for all points on the sphere. Include the motion
  // margin of the object's coarse representation and a raster guard band.
  let wide=(view.scale.xy+abs(mid))*(r/nearest);
  let xy=vec2f(.5)+vec2f(.5,-.5)*mid;
  let range=wide*.5+vec2f(.0023,.0046);
  let lower=saturate(xy-range);
  let upper=saturate(xy+range);
  let size=vec2f(256.,128.);
  let diameter=(upper-lower)*size;
  let big=max(diameter.x,diameter.y);
  if(big>32.){return false;}
  let l=select(select(0u,1u,big>1.),select(2u,3u,big>4.),big>2.);
  let grid=vec2u(256u,128u)>>vec2u(l);
  let a=min(vec2u(lower*vec2f(grid)),grid-1u);
  let b=min(vec2u(upper*vec2f(grid)),grid-1u);
  let offset=array<u32,4>(0u,32768u,40960u,43008u)[l];
  let top=offset+a.y*grid.x;
  let base=offset+b.y*grid.x;
  let closest=(projected.z+view.scale.z*r)/nearest;
  let threshold=closest*1.007+.000001;
  if(any(b>a+1u)){
    // Broad trees and walls often straddle several blocks. The whole
    // rectangle, including interior samples, must be behind stone.
    for(var y=a.y;y<=b.y;y++){
      for(var x=a.x;x<=b.x;x++){
        if(field.levels[offset+y*grid.x+x]<=threshold){return false;}
      }
    }
    return true;
  }
  let cover=min(min(field.levels[top+a.x],field.levels[top+b.x]),min(field.levels[base+a.x],field.levels[base+b.x]));
  return cover>threshold;
}
// A virtual camera below the ground can see almost everything. Keep
// objects whose footprint can appear on an exposed mirror tile instead.
// Convert back from the overscanned lens and allow room for changing slope.
fn hiddenFromLake(c:vec4f,r:f32)->bool{
  let projected=view.clip*c;
  let nearest=projected.w-r;
  if(nearest<1.849){return false;}
  let mid=projected.xy/projected.w;
  let pad=vec2f(.079,.143)*mix(1.51,.388,smoothstep(2.,19.,view.eye.y));
  let extent=(view.scale.xy+abs(mid))*(.6035*r/nearest)+pad;
  let xy=vec2f(.5)+vec2f(.6035,-.6035)*mid;
  let a=min(vec2u(31u,15u),vec2u(saturate(xy-extent)*vec2f(32.,16.)));
  let b=min(vec2u(31u,15u),vec2u(saturate(xy+extent)*vec2f(32.,16.)));
  let columns=(0xffffffffu<<a.x)&(0xffffffffu>>(31u-b.x));
  for(var j=a.y;j<=b.y;j++){
    var hits=columns&field.wet[j];
    if(hits!=0u&&view.settings.w==2.){return false;}
    // A reflected ray has to reach the lake before it can hit anything.
    // The virtual camera uses the same clip w at y=0. A vertex closer
    // than every possible wave in this rectangle cannot contribute.
    while(hits!=0u){
      let col=countTrailingZeros(hits);
      if(field.waterLine[j*32u+col]*.961<projected.w+r+.63){return false;}
      hits&=hits-1u;
    }
  }
  return true;
}
@compute @workgroup_size(128)
fn classify(@builtin(global_invocation_id) id:vec3u){
  let kind=u32(view.settings.x);
  if(view.settings.w>=2.&&field.wet[16]==0u){return;}
  var i=id.x;
  let fixed=u32(view.pages.y);
  if(i<fixed){
    if(i>=u32(view.pages.w)){return;}
    let page=u32(view.pages.x)+5u*(i>>5u);
    let entry=detail[page];
    if((entry.poseOffset&kind)==0u){return;}
    let center=bitcast<vec4f>(vec4u(entry.activeType,entry.l0,entry.l1,entry.l2));
    let r=bitcast<f32>(entry.l3);
    let d=length(center.xyz-view.eye.xyz);
    let lower=(d-center.w)*view.eye.w;
    if(lower>min(bitcast<f32>(entry.opaqueDraw),view.settings.y+r)){return;}
    if(view.eye.w>0.&&(d+center.w)*view.eye.w<bitcast<f32>(entry.l4)){return;}
    let q=vec4f(center.xyz,1.);
    let guard=center.w+r;
    for(var a=0u;a<6u;a++){
      if(dot(q,view.plane[a])< -guard){return;}
    }
    let slot=detail[page+1u+((i>>3u)&3u)];
    let row=select(vec4u(slot.activeType,slot.l0,slot.l1,slot.l2),
                   vec4u(slot.l3,slot.l4,slot.opaqueDraw,slot.poseOffset),(i&4u)!=0u);
    i=row[i&3u];
  }else{
    i=i-fixed+u32(view.pages.z);
    if(i>=u32(view.settings.z)){return;}
  }
  let obj=bounds[i];
  let skip=(u32(obj.limits.w)&kind)==0u;
  if(skip&&kind!=4u){return;}
  let r=obj.sphere.w;
  let p=obj.sphere.xyz;
  let d=distance(view.eye.xyz,p)*view.eye.w;
  if((d<obj.limits.x&&view.eye.w>0.)||d>view.settings.y+r){return;}
  let c=vec4f(p,1.);
  let family=detail[u32(obj.limits.z)];
  // The same placement can be in a near camera, a remote mirror and
  // the broad shadow map at once. Only select one mesh for each pass.
  let extension=d>=obj.limits.y||skip;
  if(extension){
    if(family.activeType!=3u||d>=f32(family.l1)){return;}
    if(kind==4u&&family.l2==0u){return;}
  }
  // The planner has already expanded the sphere to include the spread
  // of a pack. Those loose items are no longer inside the joint boxes.
  let loose=family.activeType==1u&&d<92.&&items[i].motion.w>1.;
  let actor=select(0u,family.poseOffset,view.strain.y>0.&&d<92.&&!loose);
  for(var k=0u;k<6u;k++){
    let plane=view.plane[k];
    let gap=dot(plane,c);
    if(gap< -r){return;}
    if(actor!=0u&&gap<r&&posedOutside(i,actor,plane)){return;}
  }
  // Only the closest eight metres can receive the fine shadow. The
  // sun looks 160 m downrange. Keep 12 m of casters past its centre.
  if(view.settings.w<0.&&view.scale.y>.167&&dot(view.plane[5],c)<148.-r){return;}
  // The main camera alone samples this cascade. Intersect its
  // sunward extrusion after the cheaper shadow-volume rejection.
  for(var k=0u;k<u32(view.strain.z);k++){
    let plane=view.receivers[k];
    let gap=dot(plane,c);
    if(gap< -r){return;}
    if(actor!=0u&&gap<r&&posedOutside(i,actor,plane)){return;}
  }
  if((view.settings.w==1.||view.settings.w>=4.)&&occluded(c,r+.29)){return;}
  if(view.settings.w>=2.&&hiddenFromLake(c,r+.372)){return;}
  var chosen=select(fit(u32(obj.limits.z),p,r,d,kind),family.l0,extension);
  if(family.activeType==4u||family.activeType==5u){
    // Each detail cluster has a common anchor and three fixed meshes.
    // Static shadow passes use the silhouette, even at zero view bias.
    let broad=kind==4u||kind==8u||kind==64u;
    var cost=d*select(1.,1.43,kind==2u);
    if(family.activeType==5u&&kind==16u){
      // A sun texel on the 48 m local cascade spans 23 mm. The same
      // foliage in the 7.68 m cascade receives 3 mm texels. Use the
      // density of the actual orthographic image to resolve each.
      let samples=max(1.,view.scale.w*view.scale.y);
      cost=max(cost,1174./samples);
    }
    let nearest=select(family.l0,family.l1,cost*100.>=f32(family.l3));
    chosen=select(nearest,family.l2,broad||cost*100.>=f32(family.l4));
  }
  let bin=select(chosen,family.l3,loose&&chosen==family.l4);
  let idx=atomicAdd(&draws[bin].count,1u);
  visible[draws[bin].begin+idx]=i;
  let first=detail[bin].opaqueDraw;
  if(first!=0u){
    atomicAdd(&draws[first].count,1u);
    atomicAdd(&draws[first+1u].count,1u);
  }
}
