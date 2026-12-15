// Integrated from public/env/sky.jpg by scripts/scenery/daylight.mjs.
// Local Z faces the sun, X is to its right. The visible sky area is
// measured independently in the three-dimensional irradiance volumes.
fn skySpectrum(dir:vec3f)->vec3f{
  let axis=normalize(f.sun.xz);
  let x=dot(dir.xz,vec2f(-axis.y,axis.x));
  let z=dot(dir.xz,axis);
  let y=dir.y;
  if(f.sun.y>.6){return vec3f(0.429466,0.674906,1.014118)
      +vec3f(-0.063985,-0.068691,-0.046890)*x
      +vec3f(-0.110575,-0.151561,-0.140178)*y
      +vec3f(0.226952,0.259772,0.215264)*z
      +vec3f(0.018888,0.017799,0.008177)*(x*y)
      +vec3f(0.029297,0.034904,0.032988)*(y*z)
      +vec3f(-0.062575,-0.069651,-0.054029)*(x*z)
      +vec3f(-0.002355,0.003347,0.010127)*(3.*y*y-1.)
      +vec3f(0.070945,0.080132,0.066192)*(z*z-x*x);}
  return vec3f(0.545663,0.641854,0.804588)
      +vec3f(-0.039340,-0.034867,-0.018833)*x
      +vec3f(-0.252108,-0.191223,-0.073613)*y
      +vec3f(0.237137,0.178376,0.100904)*z
      +vec3f(0.014363,0.012678,0.006415)*(x*y)
      +vec3f(-0.102810,-0.041904,0.015090)*(y*z)
      +vec3f(-0.040205,-0.038008,-0.025677)*(x*z)
      +vec3f(0.031917,0.013027,-0.014964)*(3.*y*y-1.)
      +vec3f(0.085035,0.074591,0.062752)*(z*z-x*x);
}
