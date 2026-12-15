// Direction, steepness and phase of the nine trains in Flor/currents.py.
// World Z points south, the Cycles reference uses Y north. Solve dy and
// reflect it once for each normal. Heights and both tangent components
// share their phase, even as the 32 metre simulation tile scrolls.
export const trains=[
  [3.74,9,.017,.12],[2.06,31,.025,2.9],[1.14,-26,.039,.64],
  [.815,17,.056,4.31],[.544,33,.042,.03],[.392,2,.051,1.88],
  [.303,24,.037,3.44],[.236,-12,.039,.33],[.161,54,.032,2.51]
]
const dispersion=trains.map(([w,deg,s,ph])=>{
  const k=Math.PI*2/w,a=deg*Math.PI/180
  return [k*Math.cos(a),k*Math.sin(a),k*.037,ph,Math.sqrt(k*(9.806+.000072*k*k)),s/k*Math.min(1,w*1.13/.42)]
})
// Precompute all static coefficients in double precision. Three lanes of
// independent phases for each scale. Source this after the last solver step
// so the analytic wind never accumulates in the time integrated impulses.
const band=start=>{
  const v=i=>'vec3f('+dispersion.slice(start,start+3).map(d=>d[i].toFixed(11)).join(',')+')'
  return `{
    let kx=${v(0)}; let ky=${v(1)}; let bend=${v(2)};
    let phase=kx*d.x+ky*d.y+bend*warp+${v(3)}-${v(4)}*t;
    let c=cos(phase)*${v(5)};
    height+=dot(sin(phase),${v(5)});
    gradient+=vec2f(dot(c,kx),dot(c,ky))+dWarp*dot(c,bend);
  }`
}
export const crossingWGSL=`
@group(0) @binding(7) var<uniform> crossClock:vec4f;
fn crossingWaves(xz:vec2f)->vec3f{
  let d=vec2f(xz.x+208.,-xz.y-329.);
  // Flight starts at world clock 3 s. Reference is after 401 fixed steps.
  let t=crossClock.x-9.683333333;
  let lobe=vec4f(.429*d.x+.236*d.y+.77,1.13*d.y-.117*d.x-.593*t,
                 .45*d.x+.22*d.y,.66*d.y-.6*d.x);
  let s=sin(lobe); let c=cos(lobe);
  let gain=.632+.219*s.x+.102*c.y;
  let dGain=.219*c.x*vec2f(.429,.236)-.102*s.y*vec2f(-.117,1.13);
  let warp=.226*c.z+.273*s.w;
  let dWarp=-.226*s.z*vec2f(.45,.22)+.273*c.w*vec2f(-.6,.66);
  var height=0.;
  var gradient=vec2f(0.);
  ${band(0)}
  ${band(3)}
  ${band(6)}
  return vec3f(gradient*gain+height*dGain,height*gain)*vec3f(1.61,-1.61,1.61);
}`
