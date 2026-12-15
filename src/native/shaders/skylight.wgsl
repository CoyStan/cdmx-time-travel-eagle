// Integrate the horizon seen from points at the level of the courtyards.
// Each azimuth contributes a cosine-weighted sky fraction, a sunlit wall
// bounce, and a short distance contact term. Static map, calculated on load.
@group(1) @binding(0) var roofs:texture_depth_2d;
@group(1) @binding(1) var sunDepth:texture_depth_2d;
@group(1) @binding(2) var result:texture_storage_2d<rgba16float,write>;
fn heightAt(uv:vec2f)->f32{
  return max(0.,112.-128.*textureLoad(roofs,clamp(vec2i(uv*vec2f(textureDimensions(roofs))),vec2i(0),vec2i(textureDimensions(roofs))-1),0));
}
fn sunAt(point:vec3f)->f32{
  let c=f.shadow[0]*vec4f(point,1.);
  let coord=vec2i(ndcToUv(c.xy)*vec2f(textureDimensions(sunDepth)));
  return step(c.z-.00008,textureLoad(sunDepth,coord,0));
}
@compute @workgroup_size(8,8)
fn integrate(@builtin(global_invocation_id) i:vec3u){
  let uv=(vec2f(i.xy)+.5)/vec2f(textureDimensions(result));
  let origin=(uv-.5)*1536.;
  let h=min(2.7,heightAt(uv))+.47;
  var open=0.;var energy=0.;var contact=0.;
  var axis=spin(vec2f(1.,0.),.15*ig(vec2f(i.xy)));
  for(var j=0;j<12;j++){
    var best=0.;var lit=0.;var near=0.;
    var radius=.78;
    for(var k=0;k<7;k++){
      let p=axis*radius;
      let y=heightAt(uv+p/1536.);
      let slope=(y-h)/radius;
      if(slope>best){
        let neighbor=origin+p;
        let surface=vec3f(neighbor.x,y+.24,neighbor.y);
        lit=sunAt(surface)*(.26+.74*saturate(-dot(f.sun.xz,axis)))/(1.+.055*radius);
        best=slope;
      }
      near=max(near,saturate(slope)*max(0.,1.-radius*.29));
      radius*=1.846;
    }
    let sky=1./(1.+best*best);
    open+=sky;energy+=lit*(1.-sky);contact+=near;
    axis=vec2f(.8660254*axis.x-.5*axis.y,.5*axis.x+.8660254*axis.y);
  }
  let openness=open/12.;
  let ambient=(.195+.805*openness)*(1.-.69*contact/12.);
  textureStore(result,i.xy,vec4f(ambient,.028+energy/12.*.793,.195*openness,1.));
}
