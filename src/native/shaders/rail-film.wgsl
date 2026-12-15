// The thin lip outruns the foot. Flutes in the sheet feed the edge as
// the ribbons curl, decelerate and tear into the companion droplets.
fn sheerJet(record:Particle,t:f32,arc:f32)->vec3f{
  let u=record.style.z;
  let salt=record.style.w;
  let depth=record.v.w;
  let pulse=.5+.5*sin(u*10.41+cos(u*3.78+salt)+depth*2.76);
  let surge=.131*sin(6.21*u+salt)+.091*cos(12.26*u+salt*4.837+depth)+.064*sin(23.3*u+salt*7.11+2.481*depth);
  let leg=smoothstep(.0,.87,arc);
  let curl=sin(PI*arc);
  let drag=1.213+arc*(.745+1.196*pulse);
  let travel=(1.-exp(-drag*t))/drag;
  let g=9.81*(t-travel)/drag;
  let spit=record.v.xz-record.style.xy;
  let outward=.031+.882*arc+.319*curl+.188*leg*pulse+.284*surge;
  let drift=(spit*outward+record.style.xy)*travel;
  let floor=mix(-.043,.0,leg);
  let rise=record.v.y*(.019+1.013*arc+.128*curl+.541*surge*leg);
  // The crest is already falling while the keel is still pushing
  // the foot outwards. Drain from the free edge back into the lake.
  let foot=smoothstep(.03,.26,t)*(1.-smoothstep(.324,.573,t));
  let feeder=(.027+.059*pulse)*foot*curl;
  let undertow=mix(g,g*arc,foot);
  return record.p.xyz+vec3f(drift.x,floor+rise*travel+feeder-undertow,drift.y);
}
@vertex fn sheer(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->SprayEdge{
  var v:SprayEdge;
  v.h=vec4f(-2.,-2.,.0,1.);
  let first=arrayLength(&particles)-RAIL_BASEu;
  let row=(i-first)/RAIL_COLSu;
  let tile=i+row;
  let corner=array<vec2f,6>(vec2f(0.,0.),vec2f(1.,0.),vec2f(1.,1.),vec2f(0.,0.),vec2f(1.,1.),vec2f(0.,1.))[j%6u];
  let record=particles[tile+u32(corner.x)];
  let age=f.eye.w-record.p.w;
  // Reject a whole patch. Independently rejecting its corners can
  // stretch a triangle across the screen during a fast crossing.
  let a=f.eye.w-particles[tile].p.w;
  let b=f.eye.w-particles[tile+1u].p.w;
  if(max(a,b)<.0||min(a,b)>.662){return v;}
  let arc=(f32(j/6u)+corner.y)/5.;
  let now=sheerJet(record,max(.0,age),arc);
  let prior=sheerJet(record,max(.0,age-f.screen.w),arc);
  v.h=f.clip*vec4f(now,1.);
  v.prior=f.previous*vec4f(prior,1.);
  v.p=now;
  // Unwrap by length along the cypress and height on the lip.
  // A projection onto the lake collapses along a vertical jet.
  v.source=vec2f(record.style.z,3.13*record.style.w+arc*.396);
  // A negative fourth component distinguishes the rolling hull
  // from the thinner wing and claw sheets in the common fragment.
  v.profile=vec4f(arc,age*.343,record.v.w,-1.-record.v.y*.357);
  return v;
}
