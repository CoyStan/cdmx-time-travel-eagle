// Solve a horizontal potential gradient on the same solid boundary
// as the wave solver, then transport two tracers around piers. Only the
// low frequencies are retained. The pilot and boats still displace the
// short waves every frame. One grid square is about 1.5 metres.
@group(1) @binding(3) var earlier:texture_2d<f32>;
@group(1) @binding(4) var evolved:texture_storage_2d<rgba16float,write>;
const driftHead=vec2f(.7846,.6200);
fn chartMetres(p:vec2i)->vec2f{
  return ((vec2f(p)+.5)/1024.-.5)*1536.;
}
fn neighbour(p:vec2i)->vec4f{
  return textureLoad(earlier,clamp(p,vec2i(0),vec2i(1023)),0);
}
// Each land boundary applies a no-flux condition. The unknown is
// pressure departure from the background plane. Solve that quantity
// to keep small differences between neighbouring cells precise.
fn pressure(p:vec4f,p0:f32,slope:f32)->f32{
  return select(p0-slope,p.x,p.y>.0);
}
@compute @workgroup_size(8,8)
fn siltSources(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let q=chartMetres(p);
  let shore=ground(q);
  if(shore.x< -.16){textureStore(evolved,p,vec4f(0.,-1.,0.,0.));return;}
  let open=lakeConditions(q);
  let mud=smoothstep(.292,.807,noise(q*.031+noise(q*.011)));
  let garden=shore.y;
  let edge=1.-smoothstep(.0,4.4,shore.x);
  let flats=smoothstep(.52,.742,noise(spin(q,-.296)*vec2f(.0147,.0339)));
  let peat=saturate(.113+.547*open.b+.901*mud*edge+.242*garden);
  let live=saturate(.057+.411*(1.-open.r)+.471*flats+.539*edge*garden);
  textureStore(evolved,p,vec4f(0.,.43+.573*open.g,peat,live));
}
@compute @workgroup_size(8,8)
fn channelHead(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let c=neighbour(p);
  if(c.y<.0){textureStore(evolved,p,c);return;}
  let a=neighbour(p-vec2i(1,0));
  let b=neighbour(p+vec2i(1,0));
  let d=neighbour(p-vec2i(0,1));
  let e=neighbour(p+vec2i(0,1));
  let left=pressure(a,c.x,-driftHead.x);
  let right=pressure(b,c.x,driftHead.x);
  let top=pressure(d,c.x,-driftHead.y);
  let bottom=pressure(e,c.x,driftHead.y);
  let average=(left+right+top+bottom)*.25;
  let next=mix(c.x,average,.891);
  textureStore(evolved,p,vec4f(next,c.yzw));
}
@compute @workgroup_size(8,8)
fn channelFlow(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let c=neighbour(p);
  if(c.y<.0){textureStore(evolved,p,vec4f(.0,.0,-1.,-1.));return;}
  let left=pressure(neighbour(p-vec2i(1,0)),c.x,-driftHead.x);
  let right=pressure(neighbour(p+vec2i(1,0)),c.x,driftHead.x);
  let top=pressure(neighbour(p-vec2i(0,1)),c.x,-driftHead.y);
  let bottom=pressure(neighbour(p+vec2i(0,1)),c.x,driftHead.y);
  let flow=driftHead+.5*vec2f(right-left,bottom-top);
  textureStore(evolved,p,vec4f(flow*(.631+.36*c.y),c.zw));
}
fn joinTracer(cell:vec4f,own:vec2f)->vec2f{
  return select(own,cell.zw,cell.b>=0.);
}
@compute @workgroup_size(8,8)
fn meander(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let c=neighbour(p);
  if(c.b<.0){textureStore(evolved,p,c);return;}
  let a=joinTracer(neighbour(p-vec2i(1,0)),c.zw);
  let b=joinTracer(neighbour(p+vec2i(1,0)),c.zw);
  let d=joinTracer(neighbour(p-vec2i(0,1)),c.zw);
  let e=joinTracer(neighbour(p+vec2i(0,1)),c.zw);
  // First order monotone upwind transport with cross-stream diffusion.
  let u=c.xy*(.736/max(.647,dot(abs(c.xy),vec2f(1.))));
  let advect=(select(b,a,u.x>=.0)-c.zw)*abs(u.x)+(select(e,d,u.y>=.0)-c.zw)*abs(u.y);
  let diffuse=.028*(a+b+d+e-4.*c.zw);
  textureStore(evolved,p,vec4f(c.xy,c.zw+advect+diffuse));
}
@compute @workgroup_size(8,8)
fn estuary(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  // Two overlapping strips below the horizon, with one texel margins.
  let row=select(1,3,p.y>=512);
  let source=vec2i(p.x,clamp(p.y-row+2,0,1023));
  var q=neighbour(source);
  if(q.b<0.){
    let a=neighbour(source-vec2i(1,0));
    let b=neighbour(source+vec2i(1,0));
    let d=neighbour(source-vec2i(0,1));
    let e=neighbour(source+vec2i(0,1));
    q=select(select(select(e,d,d.b>=.0),b,b.b>=.0),a,a.b>=.0);
    if(q.b<0.){q=vec4f(.0,.0,.671,.357);}
  }
  let cell=vec2i(p.x+select(0,1024,p.y>=512),p.y%512);
  let colour=clamp(vec3f(.5+.212*q.xy,q.z),vec3f(.0),vec3f(1.));
  textureStore(outputField,cell,vec4f(encodeLee(colour),saturate(q.w)));
}
