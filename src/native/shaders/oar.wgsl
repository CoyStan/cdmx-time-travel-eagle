// The preceding mass and buoyancy dispatch stored the shared deck
// angles and height in drive.trim, already in the local frame.
struct Drive{grip:vec4f, shaft:vec4f, trim:vec4f,seat:vec4f}
@group(0) @binding(7) var<storage,read> strokes:array<Drive>;
const footboard=vec3f(0.,.197,-1.611);
fn afloat(m:mat4x4f,drive:Drive)->mat4x4f{
  let tilt=drive.trim.xy;
  return hinge(slide(m,vec3f(0.,drive.trim.z,0.)),vec3f(0.),vec3f(tilt.y,0.,tilt.x));
}
fn turnHull(deck:mat4x4f,drive:Drive)->mat4x4f{
  if(drive.seat.x==0.){return deck;}
  return hinge(deck,vec3f(0.),vec3f(0.,0.,drive.seat.x));
}
fn mountedOar(m:mat4x4f,drive:Drive)->mat4x4f{
  let y=-drive.shaft.xyz;
  let h=normalize(cross(y,vec3f(0.,0.,1.)));
  let x=h*cos(drive.grip.w)+cross(y,h)*sin(drive.grip.w);
  let z=cross(x,y);
  return m*mat4x4f(vec4f(x,0.),vec4f(y,0.),vec4f(z,0.),vec4f(drive.grip.xyz,1.));
}
// Keep one foot forward when applying power. Both heels and the full
// area under the toes stay on the rolling deck.
fn brace(m:mat4x4f,model:u32,k:u32)->TargetLeg{
  let ankle=pivot(model,7u+6u*k);
  let side=1.-2.*f32(k);
  let goal=vec3f(ankle.x+.049*side,ankle.y,ankle.z+side*.188);
  let centre=(m*vec4f(goal,1.)).xyz;
  return TargetLeg(centre,0.,centre-ankle.y*m[1].xyz,1.,.117*side);
}
