// Shared by the main camera, sun cascades and reflection captures.
struct Landmark {
  lo:vec4f, span:vec4f, axes:vec4f, factors:vec4f, style:vec4f
}
struct Packed {
  @location(0) q:vec4i,
  @location(1) pigment:vec4f,
  @location(2) detail:vec2i
}
fn modelPoint(q:vec4i)->vec3f{
  if(q.w>=0){
    let step=select(.1,.2,q.w>=16);
    return vec3f(q.xyz)*vec3f(step,1./128.,step);
  }
  let m=models[-q.w-1];
  let local=m.lo.xyz+vec3f(q.xyz+32768)*m.span.xyz;
  let xz=vec2f(m.lo.w,m.span.w)+local.x*m.axes.xy+local.z*m.axes.zw;
  return vec3f(xz.x,local.y*m.factors.z+m.factors.w,xz.y);
}
fn painted(v:Packed)->vec3f{
  if(v.q.w<0){return v.pigment.rgb;}
  let c=v.pigment.rgb;
  return select(pow((c+.055)/1.055,vec3f(2.4)),c/12.92,c<=vec3f(.04045));
}
fn smoothNormal(v:Packed)->vec3f{
  let a=models[-v.q.w-1].axes;
  let oct=unpack4x8snorm(u32(v.detail.x & 65535)).xy;
  let z=1.-abs(oct.x)-abs(oct.y);
  let xy=oct+select(vec2f(-1.),vec2f(1.),oct<vec2f(0.))*max(0.,-z);
  let xz=xy.x*a.xy+z*a.zw;
  return normalize(vec3f(xz.x,xy.y*length(a.xy),xz.y));
}
