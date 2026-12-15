// Cell space is X, map Z, elevation. Both the raster and gather passes
// use the same cell centres. Sizes are supplied once by transport.js.
struct Volume {
  origin:vec3f,edge:f32,inverse:vec3f,layer:f32,grid:vec3f,zone:f32,
}
fn index3d(c:vec3u,width:u32)->u32{return c.x+(c.y+c.z*width)*width;}
fn wrapOct(v:vec2f)->vec2f{return (1.-abs(v.yx))*select(vec2f(-1.),vec2f(1.),v>=vec2f(0.));}
fn octEncode(v:vec3f)->vec2f{
  let n=v/max(1e-5,abs(v.x)+abs(v.y)+abs(v.z));
  return .5+.5*select(n.xy,wrapOct(n.xy),n.z<0.);
}
fn octDecode(v:vec2f)->vec3f{
  let a=v*2.-1.;let z=1.-abs(a.x)-abs(a.y);
  return unit(vec3f(select(a,wrapOct(a),z<0.),z));
}
