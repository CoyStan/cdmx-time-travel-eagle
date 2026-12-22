// A column per thread. Integrate the Beer-Lambert transmittance and the
// in-scattering from the eye outwards, in actual metres along the ray.
// Concentrate depth samples around the eye and between nearby roofs.
@group(1) @binding(0) var worldLight:texture_depth_2d;
@group(1) @binding(1) var streetLight:texture_depth_2d;
@group(1) @binding(2) var localLight:texture_depth_2d;
@group(1) @binding(3) var sunTap:sampler_comparison;
@group(1) @binding(4) var medium:texture_storage_3d<rgba16float,write>;
@group(1) @binding(5) var channel:texture_2d<f32>;
@group(1) @binding(6) var smoothCoast:sampler;
fn transmission(p:vec3f)->f32{
  let b=vec4f(p,1.);
  let near=(f.shadow[2]*b).xyz;
  if(all(abs(near.xy)<vec2f(.994))&&near.z>0.&&near.z<1.){
    return textureSampleCompareLevel(localLight,sunTap,ndcToUv(near.xy),near.z);
  }
  let mid=(f.shadow[1]*b).xyz;
  if(all(abs(mid.xy)<vec2f(.994))&&mid.z>0.&&mid.z<1.){
    return textureSampleCompareLevel(streetLight,sunTap,ndcToUv(mid.xy),mid.z);
  }
  if(f.rift.x>.5){return 1.;}
  let far=(f.shadow[0]*b).xyz;
  if(any(abs(far.xy)>vec2f(.999))){return 1.;}
  return textureSampleCompareLevel(worldLight,sunTap,ndcToUv(far.xy),far.z);
}
fn scattering(cosine:f32,g:f32)->f32{
  return (1.-g*g)/pow(1.+g*g-2.*g*cosine,1.5)/(4.*PI);
}
@group(1) @binding(7) var clearance:texture_2d<f32>;
@group(1) @binding(8) var courtyard:texture_2d<f32>;
@group(1) @binding(9) var lifted:texture_3d<f32>;
@group(1) @binding(10) var ridgeLight:texture_depth_2d;
// Cloud banks and ridges block the direct solar path independently.
// The same low bank that shades a boat can cast a visible shadow
// kilometres through the air when the sun comes over the mountains.
@group(1) @binding(11) var airborne:texture_3d<f32>;
// World coordinates are X, Z, height. The first ten layers contain
// brick addresses. The texels at the three upper edges are shared with
// adjacent bricks, including at the top of each five-layer slab.
fn hearthDensity(point:vec3f)->vec2f{
  let g=point*vec3f(.25,.25,.5)+vec3f(1023.5,1023.5,-.5);
  if(any(g<vec3f(0.))||any(g>=vec3f(2047.,2047.,40.))){return vec2f(0.);}
  let block=vec3u(g)>>vec3u(3u,3u,2u);
  let bytes=vec2u(round(255.*textureLoad(airborne,block,0).rg));
  let code=bytes.x+256u*bytes.y;
  if(code==0u){return vec2f(0.);}
  let slot=code-1u;
  let cell=g-vec3f(block)*vec3f(8.,8.,4.);
  let start=vec3u(9u*(slot&31u),9u*((slot>>5u)&31u),10u+5u*(slot>>10u));
  let uv=(vec3f(start)+cell+.5)/vec3f(textureDimensions(airborne));
  return textureSampleLevel(airborne,smoothCoast,uv,0.).rg;
}
// The last eight sections of the brick texture cover the entire
// settlement at a scale that also resolves in the far valley. Let the
// cooled air roll above the near roofs and dilute below the inversion.
// Position in metres stays fixed as a high-altitude camera banks.
fn roofLayer(p:vec3f,h:f32,t:f32)->vec2f{
  if(h<2.7||h>109.||f.embers.x<=0.){return vec2f(0.);}
  let dims=vec3f(textureDimensions(airborne));
  let seed=(p.xz-vec2f(1.781,1.13)*t);
  let m=noise(seed*.0174+vec2f(.0124,.0081)*h);
  let e=noise(spin(seed,.559)*.0391-vec2f(.0171,.0251)*h+.731*m);
  let q=p.xz+vec2f(m-.5,e-.5)*vec2f(25.,17.);
  let height=h+(m-.5)*8.+(e-.5)*5.;
  let xy=clamp(q/8064.+.5,vec2f(.5)/dims.xy,1.-vec2f(.5)/dims.xy);
  let z=(dims.z-8.+clamp(height/14.,.5,7.5))/dims.z;
  let mass=textureSampleLevel(airborne,smoothCoast,vec3f(xy,z),0.).rg;
  let top=1.-smoothstep(71.,109.,h);
  let bottom=smoothstep(2.7,17.4,h);
  let curl=.451+.743*m+.526*e;
  return f.embers.x*mass*vec2f(.00227,.00196)*(top*bottom*curl);
}
// Along a rising trajectory, the disturbances released at the stove
// travel upward before turning east. The source itself stays anchored.
fn freeColumn(p:vec3f,t:f32,a:f32,b:f32,bank:f32,at:f32)->vec2f{
  if(p.y<=1.74||p.y>=80.||f.embers.x<=0.){return vec2f(0.);}
  let stretch=smoothstep(1.9,18.4,p.y);
  let offset=vec3f(a-.46,b-.48,bank-.44)*vec3f(10.1,8.32,7.22)*stretch;
  let station=p.xzy+offset;
  let s=hearthDensity(station);
  let age=t-.77*p.y;
  let wander=noise((station.xy-vec2f(1.43,.763)*age)*.068+.011*p.y);
  let curl=smoothstep(.126,.867,.463*a+.269*b+.37*wander);
  let veil=.187+1.669*curl*curl;
  let height=smoothstep(1.74,5.11,p.y)*(1.-smoothstep(61.,79.,p.y));
  let fine=1.-smoothstep(183.,473.,at);
  let weight=mix(.704,veil,fine);
  return s*(f.embers.x*height*weight*(1.-smoothstep(381.,541.,at)));
}
fn farBeam(p:vec3f)->f32{
  let projected=(f.valleySun*vec4f(p,1.)).xyz;
  let relief=textureSampleCompareLevel(ridgeLight,sunTap,ndcToUv(projected.xy),projected.z-.000105);
  return relief*sunThroughCloud(p);
}
// Virga trails the parent cloud. Droplets slow in the lower wind,
// curl in a crosswind and evaporate above the ground. Keep a separate
// height for every filament, including the partly evaporated fringe.
fn fallingColumn(p:vec3f,h:f32,t:f32)->f32{
  // Only the warm, low basin below the local inversion supplies a
  // rainy boundary layer. Over the drier ridges the drops evaporate.
  let slope=dot(p.xz,p.xz);
  if(h<=13.||h>STORM_BASE+32.||slope>5017600.){return 0.;}
  let basin=1.-smoothstep(1345600.,5017600.,slope);
  let drop=max(0.,STORM_BASE-h);
  let shear=drop*drop/STORM_BASE;
  let origin=p.xz+vec2f(.228,-.031)*drop+vec2f(.201,.087)*shear;
  let column=stormCoordinate(origin);
  let uv=(vec2f(2050.,2562.)+fract(column)*384.)/vec2f(textureDimensions(panorama));
  let loaded=textureSampleLevel(panorama,envFilter,uv,0.).a;
  if(loaded<.009){return 0.;}
  // A line of equal phase falls at 6.7 metres per second. The larger
  // envelope moves with the front and shears as it loses height.
  let phase=(h+6.7*t);
  let q=origin-stormFlow(t);
  let billow=noise(q*.0131+phase*vec2f(.0034,-.0023));
  let skin=spin(q,.33)+vec2f(9.,21.)*billow;
  let wisps=noise(skin*vec2f(.031,.072)+phase*vec2f(.0042,.0051));
  let shaft=noise(skin*vec2f(.069,.127)+.77*wisps+.0067*phase);
  let sheet=.457*billow+.341*wisps+.202*shaft;
  let depth=STORM_BASE*min(.948,.271+.486*loaded+.423*sheet);
  let wet=smoothstep(0.,118.,depth-drop)*smoothstep(-32.,52.,STORM_BASE-h);
  let density=loaded*wet*(.321+2.54*sheet*sheet);
  return density*f.air.z*.00441*basin;
}
fn rainIntegral(centre:vec3f,span:vec3f,t:f32)->f32{
  // Large cells need a beam integral. The quarter-width points are
  // shared with the sun visibility probes below.
  if(centre.y>STORM_BASE+32.+2.*abs(span.y)||centre.y+2.*abs(span.y)<13.){return 0.;}
  let length2=dot(centre.xz,centre.xz);
  if(length2>8150000.){return 0.;}
  var sum=0.;
  for(var k=0u;k<4u;k++){
    let p=centre+span*(f32(k)-1.5);
    sum+=fallingColumn(p,p.y,t);
  }
  return .25*sum;
}
fn valleyMist(p:vec3f,h:f32,t:f32)->vec3f{
  let w=p.xz-t*vec2f(1.947,.428);
  let origin=spin(w,.308);
  let thermal=noise(origin*vec2f(.000948,.00211));
  let gust=textureSampleLevel(lifted,smoothCoast,fract(
    vec3f(origin*vec2f(.000299,.000551)+.114*thermal,.142+h*.00234)),0.);
  let lift=gust.x;
  let pocket=noise(w*vec2f(.00211,.00269)+thermal-h*vec2f(.004,.003));
  let curling=noise(spin(w,-.077)*vec2f(.0067,.01197)+pocket+.015*h);
  let drift=noise(origin*vec2f(.0173,.0321)+.84*curling+.037*h);
  let body=.331*thermal+.352*pocket+.246*curling+.17*drift+.244*lift;
  let sponge=smoothstep(.218,.836,body);
  // Thermal inversion. Patchy suspended dust, steam at the shoreline
  // and the general moist layer each have a distinct falloff. A higher
  // layer filled by convective lift breaks apart in crosswinds.
  let line=21.+93.*thermal+36.*pocket+44.*lift;
  let edge=smoothstep(.438,.919,body);
  let inversion=(1.-smoothstep(line-22.,line+41.,h))*sponge;
  let veil=exp(-square((h-line)/33.))*edge*edge;
  let broken=exp(-h*.00369)*smoothstep(.056,.614,lift);
  let dry=exp(-h*.00481)*(.000141+.000114*sponge)+.000039*inversion;
  let wet=exp(-h*.0413)*(.000111+.000449*edge)+.000509*veil+
          .000117*inversion*inversion+.000239*broken;
  let gas=.000161*exp(-h*.001457);
  // A lifting inversion leaves clearer air between the lake surface
  // and the first ridges at midday. Keep the wet patch close to shore.
  let sunHeight=smoothstep(.25,.82,f.sun.y);
  let rising=sunHeight*smoothstep(28.,124.,h+39.*pocket);
  let dryFraction=1.-.369*rising;
  return f.air.z*vec3f(gas*(1.-.121*rising),dry*dryFraction,wet*(1.-.614*rising));
}

// Metres of suspended material in a column. A connected band of humid
// air sits in the basin. At roof height both the low particles and their
// illumination depend on the spaces between the buildings. Damp lanes
// carry a much shallower bank of colder droplets drifting off the water.
// Light that has already struck a wave can enter a shadow from below.
// Read the same evolving, depth-resolved light planes used on the walls.
// At a glancing angle the forward lobe faces the observer on the quay.
@group(1) @binding(13) var canalSun:texture_3d<f32>;
// Estimate shelter from four parallel light paths through the leaves
// and pergolas. A shaded pocket can hold suspended moisture long after
// the open street warms up. The centre ray still has to see real sun.
fn shelterAt(p:vec3f,fraction:f32)->f32{
  if(fraction<.015){return .0;}
  let c=(f.shadow[2]*vec4f(p,1.)).xyz;
  let r=max(abs(c.x),abs(c.y));
  if(r>.95||c.z>=1.||c.z<=.0){return .0;}
  let uv=ndcToUv(c.xy);
  let a=vec2f(.0185,.0096);
  let b=vec2f(-.0096,.0185);
  let gap=(textureSampleCompareLevel(localLight,sunTap,uv+a,c.z)
          +textureSampleCompareLevel(localLight,sunTap,uv-a,c.z)
          +textureSampleCompareLevel(localLight,sunTap,uv+b,c.z)
          +textureSampleCompareLevel(localLight,sunTap,uv-b,c.z))*.25;
  return (1.-gap)*(1.-smoothstep(.78,.95,r))*fraction;
}
fn waterVeil(p:vec3f,ray:vec3f,lit:f32,weight:f32)->f32{
  if(weight<=.001||p.y<=.021||p.y>=5.96){return .0;}
  let flow=normalize(-f.sun.xz);
  let space=transpose(mat2x2f(vec2f(flow.y,-flow.x),flow));
  let cells=vec2f(.5,1.5);
  let zero=floor((space*f.focus.xz)/cells+.5)*cells;
  let coord=(space*p.xz-zero)/vec2f(40.,36.);
  let radius=max(abs(coord.x),abs(coord.y));
  if(radius>=.49){return .0;}
  let photon=reflectedPower(canalSun,smoothCoast,coord,p.y);
  // A finite angular footprint for rays reflected by a wind-roughened
  // surface. Use the measured mean elevation to separate it from the sun.
  let az=-dot(flow,ray.xz)*sqrt(max(.0,1.-photon.y*photon.y))-ray.y*photon.y;
  let fwd=.067+.643*scattering(clamp(az,-1.,1.),.548);
  let attenuation=(1.-smoothstep(.347,.49,radius))*(1.-smoothstep(2.41,5.96,p.y));
  return fwd*lit*weight*attenuation*photon.x/(.81+1.92*photon.x);
}
struct Suspension {dust:f32,drops:f32,open:f32,returning:f32,drift:f32}
// Along the three occupied cooking and storage rooms. Samples outside
// these walls still see the valley solution. Position is in metres.
fn kitchenAir(p:vec3f,t:f32)->vec2f{
  if(abs(p.x+574.194)>29.222||abs(p.z-14.018)>3.03||abs(p.y-3.464)>1.56){return vec2f(0.);}
  let middle=abs(p.x+574.223)<9.86;
  let east=p.x> -564.363;
  let origin=select(select(vec3f(-594.109,1.938,14.114),vec3f(-554.280,1.885,13.890),east),vec3f(-574.223,1.958,14.059),middle);
  let local=p-origin;
  let wall=select(select(vec3f(8.993,3.046,2.754),vec3f(9.049,2.726,2.53),east),vec3f(9.603,2.905,2.699),middle);
  let edge=wall-abs(local);
  let room=smoothstep(-.13,.15,min(min(edge.x,edge.y),min(edge.z,local.y)));
  let wake=p-f.eagle.xyz;
  let flow=wake.z*1.53+.687*local.y;
  let curl=exp(-.698*dot(wake,wake))*min(1.,f.params.w*.046);
  let s=vec3f(local.x-.387*t,local.z-.139*t,local.y-.045*t)+curl*vec3f(.16*sin(flow),.32*cos(flow),-.331);
  let pockets=textureSampleLevel(lifted,smoothCoast,fract(s*.227),0.).x;
  let dust=select(select(.0036,.0061,east),.0116,middle)*room*(.567+.869*pockets+curl*.61);
  // Steam leaves the edge of the griddle, draws towards the vent,
  // buckles and disperses under the lintel. The eye ray, moving wing,
  // slats and sun all use one in-scattering integral.
  var steam=0.;
  if(middle&&abs(local.x-3.68)<1.76&&local.y>.204){
    let h=local.y-.204;
    let age=t-1.357*h;
    let drift=.262*h+.127*sin(2.949*h+.99*age);
    let lift=local.xz-vec2f(3.677+h*.096+.113*sin(1.181*age),1.929-drift);
    let radius=.129+.134*h;
    let wisps=textureSampleLevel(lifted,smoothCoast,fract(.481*vec3f(lift,h-.733*t)+.414*pockets),0.).x;
    let taper=smoothstep(.0,.116,h)*(1.-smoothstep(1.38,2.627,h));
    steam=room*.617*exp(-dot(lift,lift)/square(radius))*taper*(.109+1.731*wisps*wisps)/(1.+h*.392);
  }
  return vec2f(dust,steam);
}
fn particulates(p:vec3f,t:f32,h:f32,cell:f32,bank:f32)->Suspension{
  if(h>17.||p.y<-.19){return Suspension(0.,0.,1.,0.,0.);}
  let uv=p.xz/1536.+.5;
  let edge=textureSampleLevel(channel,smoothCoast,uv,0.).xy;
  let wall=textureSampleLevel(clearance,smoothCoast,uv,0.).xy;
  let mark=textureSampleLevel(courtyard,smoothCoast,p.xz/1408.+.5,0.);
  let coast=smoothstep(-.71,1.39,edge.x*15.-1.);
  let opening=mix(wall.x,1.,smoothstep(2.31,11.87,h));
  let w=p.xz-vec2f(.71,.388)*t;
  let a=noise(w*vec2f(.136,.249)+p.y*vec2f(.238,-.441));
  let swirl=noise(spin(w,.24)*.644+vec2f(.048,.076)*t+a+.376*p.y);
  let curl=smoothstep(.413,.84,.331*cell+.317*a+.213*swirl+.186*bank);
  let cap=mix(.697,3.92,curl);
  let floor=1.-smoothstep(.029,cap,h);
  let heavy=coast*floor*(.019+1.126*curl*curl);
  let moisture=(1.-smoothstep(1.34,9.17,h))*(.131+.877*coast)*(.077+1.38*bank*bank*bank);
  let spray=f.weather.x*(.0149*heavy+.00296*moisture);
  let trail=saturate(.173+1.031*mark.b+.548*mark.w-.32*mark.g);
  let road=(1.-coast)*(1.-.746*edge.y)*smoothstep(1.22,1.963,h);
  let thick=(1.-smoothstep(2.17,4.83+5.73*curl,h))*(.051+1.863*curl*curl*curl);
  let prismatic=road*(.0138*trail*thick+.00142*(1.-smoothstep(3.5,12.4,h))*bank);
  let drift=vec3f(w.x*.028+.143*h,w.y*.024-.122*h,.521*a+.231*h);
  let haze=textureSampleLevel(lifted,smoothCoast,fract(drift),0.).x;
  let dust=f.air.z*(prismatic+.0089*haze*thick*road);
  let reflection=wall.y*(1.-smoothstep(1.63,9.92,h));
  // A thin, wind-driven layer over the canal and between the roofs.
  // Banks shed moisture into gaps in the moving canopy. The two cell
  // sizes are in world space. Air inside a house stays transparent.
  let height=1.-smoothstep(.71,4.08+5.43*bank,h);
  let low=1.-smoothstep(.221,.57,f.sun.y);
  let billow=smoothstep(.319,.814,.48*a+.29*swirl+.23*bank);
  let streak=smoothstep(.268,.839,.651*haze+.349*swirl);
  let wake=height*(.083+.724*billow+.667*streak*streak);
  let veil=low*f.weather.x*wake*(.483+.517*opening);
  let vapour=coast*(.000221+.001931*billow*billow*billow);
  let pollen=road*(.00144+.00381*trail);
  // Cool water replenishes a shallow layer even where the taller
  // convection cells are absent. The same flow advects both layers.
  // At the edge of the channel it curls over only the lowest step.
  let reach=coast*(.17+.83*opening);
  let crest=.91+1.12*cell+2.86*bank+1.96*streak;
  let capillary=(1.-smoothstep(.23,crest,h))*(.47+.53*reach);
  let filament=smoothstep(.361,.746,.47*swirl+.27*a+.26*haze);
  let suspended=low*f.weather.x*reach*capillary;
  let sheet=suspended*(.00187+.00421*filament+.00117*billow);
  // Feed the existing shadowed, two-lobe integral. No separate
  // screen pass. A pier can cut the illuminated part of the layer.
  return Suspension(dust+veil*pollen,spray+veil*vapour+sheet,opening,reflection,
    veil*(.47+.53*coast)+suspended*(.21+.34*filament));
}

// An 8x8 group of shafts plus one neighbouring shaft on every side.
// A display sample looks up the four corners at +/-0.397 texels and
// trilinear filtering can touch a texel another unit away. The 3x3
// neighbourhood includes this complete support even on a resize.
@group(1) @binding(12) var solid:texture_depth_2d;
var<workgroup> ranges:array<f32,100>;
override hiddenAir:bool=false;
fn beamEnd(slot:u32,base:vec2i,size:vec2u,steps:u32)->u32{
  let screen=vec2i(textureDimensions(solid));
  let pitch=vec2f(screen)/vec2f(size);
  for(var j=slot;j<100u;j+=64u){
    let q=base+vec2i(i32(j%10u),i32(j/10u))-1;
    let lo=clamp(vec2i(floor(vec2f(q)*pitch)),vec2i(0),screen);
    let hi=clamp(vec2i(ceil(vec2f(q+1)*pitch)),vec2i(0),screen);
    var far=1.;
    for(var y=lo.y;y<hi.y;y++){
      for(var x=lo.x;x<hi.x;x++){
        far=min(far,textureLoad(solid,vec2i(x,y),0));
      }
    }
    let delta=max(abs(vec2f(hi)-f.screen.xy*.5),abs(vec2f(lo)-f.screen.xy*.5));
    let depth=viewDepth(far);
    let radial=depth*length(vec3f(delta/f.optic.x,1.));
    ranges[j]=select(radial,AIR_END,depth>.9996*f.optic.z);
  }
  workgroupBarrier();
  let i=slot%8u+10u*(slot/8u);
  let a=max(max(ranges[i],ranges[i+1u]),ranges[i+2u]);
  let b=max(max(ranges[i+10u],ranges[i+11u]),ranges[i+12u]);
  let c=max(max(ranges[i+20u],ranges[i+21u]),ranges[i+22u]);
  let path=max(max(a,b),c);
  // Include both endpoints of the integration interval and a guard
  // for differences in the last bit of the two logarithmic mappings.
  return min(steps,2u+u32(ceil(f32(steps)*airSlice(path))));
}

@compute @workgroup_size(8,8)
fn integrateAir(@builtin(global_invocation_id) gid:vec3u,@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) block:vec3u){
  let size=textureDimensions(medium);
  var finish=size.z;
  if(hiddenAir){finish=beamEnd(lane,vec2i(block.xy)*8,size.xy,size.z);}
  if(any(gid.xy>=size.xy)){return;}
  let pixel=vec2f(gid.xy);
  let uv=(pixel+.5)/vec2f(size.xy);
  let ray=unit(projectBack(uv,.00025)-f.eye.xyz);
  let mu=dot(f.sun.xyz,ray);
  let solar=sunSpectrum()*f.params.y;
  // Below a low sun the second path through the valley can cross
  // several hundred metres of smoke, vapour and suspended dust.
  // The ground light is already metered. These are excess columns
  // seen by the local phase function over the first city blocks.
  let slant=1./max(.092,f.sun.y);
  let twilight=1.-smoothstep(.195,.662,f.sun.y);
  let sunUp=f.sun.y>.6;
  // The overhead sky is also an extended source. Light reaching the
  // forward lobe through another aerosol layer has a less selective
  // spectrum than light straight from the sun. Integrate both terms
  // in the air volume so a solid can still stop the light.
  let forward=twilight*smoothstep(.484,.938,mu);
  let primary=vec3f(1.)+forward*vec3f(-.124,-.023,.122);
  let returnBeam=forward*vec3f(.543,.692,.881);
  // A broad molecular lobe, a fine forward peak for the humid layer,
  // and a warmer, less transparent return at the level of the stalls.
  let blue=vec3f(.387,.755,1.431);
  let zenith=vec3f(.164,.295,.511);
  let rayleigh=solar*(.05968*(1.+mu*mu))*blue;
  let bulk=solar*select(.397*scattering(mu,.68)+.066*scattering(mu,.857),
    .414*scattering(mu,.69)+.064*scattering(mu,.862),sunUp);
  let pollen=solar*vec3f(1.,.792,.561)*(.971*scattering(mu,.584)+.0094);
  let mist=solar*(.586*scattering(mu,.657)+.151*scattering(mu,.822));
  let ground=vec3f(.159,.127,.103)*select(.69,.96,sunUp);
  let dome=skyIrradiance(f.eye.xyz,ray);
  let ambient=mix(.389*zenith+.269*dome.rgb,ground,.367+.291*ray.y);
  // Above the city, secondary light arrives across an extended solid
  // angle. The upper hemisphere is bright sky and clouds. The lower
  // hemisphere is sky reflected off lake, roofs and green foothills.
  // Take the low harmonics of the phase function by separating the two
  // contributions. A clear gas and the forward peak of dust integrate
  // the same incident field with different weights.
  let vault=skyIrradiance(f.eye.xyz,vec3f(.0,1.,.0)).rgb;
  let surface=mix(vec3f(.119,.163,.165),vec3f(.32,.243,.153),sunThroughCloud(f.eye.xyz));
  let angular=mix(vault,dome.rgb,.449);
  let skyWindow=throughWindow(vec3f(.0,1.,.0),1.);
  let diffuse=mix(surface,mix(angular,skyWindow,.618),saturate(.5+.39*ray.y));
  let isotropic=.5*(skyWindow+surface);
  let wide=solar*scattering(mu,.411);
  let multiple=select(.668,.819,sunUp);
  var flux=vec3f(0.);
  var diffuseSun=vec3f(0.);
  var remaining=1.;
  var distance=0.;
  var jitter=fract(ig(pixel)+.618034*(f.sun.w%32.));
  let t=f.eye.w;
  let hazeColour=select(vec3f(1.,.688,.417),vec3f(1.,.958,.862),sunUp);
  let sky=vec3f(.149,.294,.663)*(.827+.554*mu*mu);
  let aerosolBeam=solar*(.368*scattering(mu,.586)+.037*scattering(mu,.816));
  let liquidBeam=solar*(.427*scattering(mu,.694)+.079*scattering(mu,.841)+.0081);
  for(var k=0u;k<finish;k++){
    let next=airDistance((f32(k)+.5)/f32(size.z));
    let step=next-distance;
    let at=distance+.5*step;
    let p=f.eye.xyz+ray*at;
    let h=max(0.,p.y);
    // The opaque interface consumes the eye integral at lake height.
    // Deeper refraction has its own attenuation in the water pass.
    // Carry a guard interval for the trilinear and cross-ray filter.
    if(f.eye.y>.34&&p.y< -1.37-.018*at){
      for(var z=k;z<finish;z++){
        textureStore(medium,vec3u(gid.xy,z),vec4f(flux,remaining));
      }
      return;
    }
    if(at>541.){
      // Use smaller stratified intervals for sunlight than for particle
      // density. A narrow opening between clouds can cross a whole cell.
      let quarter=ray*(step*.25);
      let centre=p+quarter*((jitter-.5)*.578);
      let illumination=(farBeam(centre-1.5*quarter)+farBeam(centre-.5*quarter)+
         farBeam(centre+.5*quarter)+farBeam(centre+1.5*quarter))*.25;
      let shower=rainIntegral(centre,quarter,t);
      let highStreet=roofLayer(p,h,t);
      let far=valleyMist(p,h,t)+vec3f(0.,0.,shower);
      let totalMist=far+vec3f(0.,highStreet);
      let density=totalMist.x+totalMist.y+totalMist.z;
      let tau=density*step;
      let local=1.-exp(-tau);
      let gas=sky+rayleigh*(.081+.182*illumination);
      let dust=vec3f(.128,.221,.345)+illumination*(.131*hazeColour+aerosolBeam);
      let drops=vec3f(.103,.186,.286)+illumination*(.198*hazeColour+liquidBeam);
      // Integrate transmission between cloud and cell as well as the
      // observer path. Light removed from the beam partly fills the
      // diffuse lobes. Preserve large sun shafts at the inversion.
      let exposed=mix(.645,1.,illumination);
      // The painted walls and lime paving under the observer occupy a
      // vanishing solid angle above the lake. Over the shore the lower
      // lobe sees a dark, green slope. A cloud above that slope, rather
      // than the one at the eye, controls the secondary solar radiance.
      let overHills=smoothstep(762.,2141.,length(p.xz));
      let lowField=mix(vec3f(.081,.159,.196),vec3f(.097,.176,.068),overHills);
      let skyReturn=mix(vec3f(.109,.144,.153),vec3f(.059,.096,.053),overHills);
      let lower=skyReturn*(.822+.178*illumination)+lowField*illumination;
      // Aerosols close to the ground absorb some of the light. Apply
      // single scattering albedo to the source only. Extinction must be
      // unchanged for a ray looking past the layer into clear sky.
      let nearSurface=exp(-h*.0057);
      let wetAlbedo=1.-vec3f(.138,.084,.107)*nearSurface;
      let dryAlbedo=1.-vec3f(.177,.121,.149)*nearSurface;
      let outside=smoothstep(541.,1644.,at)*(.891-.467*smoothstep(218.,867.,h));
      let lowerDelta=outside*(lower-surface);
      let isoAbove=isotropic+.5*lowerDelta;
      let upperHalf=diffuse+(.5-.39*ray.y)*lowerDelta;
      let colourAir=mix(gas,(isoAbove*exposed+rayleigh*illumination)*vec3f(.751,.928,1.037),multiple);
      let colourDust=mix(dust,(upperHalf*(.837+.163*exposed)+wide*illumination)*vec3f(.946,.95,.923),multiple);
      let colourWet=mix(drops,(upperHalf*.971+liquidBeam*illumination*1.71)*vec3f(.98,.991,1.),multiple);
      let wetLight=colourWet*wetAlbedo;
      // Feed the cloud-lit side of each curtain. Farther inside, the
      // direct lobe gives way to the cooler, diffuse skylight.
      let scattered=mix(wetLight,.483*upperHalf+vec3f(.024,.047,.091),.78*smoothstep(.0,.003,shower));
      let soot=highStreet.x*(.276*colourDust+.084*upperHalf);
      let steam=highStreet.y*(.488*wetLight+.324*colourDust);
      let color=(colourAir*far.x+colourDust*dryAlbedo*far.y+wetLight*(far.z-shower)+scattered*shower+soot+steam)/max(1e-8,density);
      // The upper valley receives the full diffuse bank. At high
      // altitudes the overhead optical depth falls away with height.
      // Most of the forward fill travels through moisture in the
      // first few tens of metres. The higher ridges see dry air.
      let halo=(1.-smoothstep(171.,1094.,h))*(1.-.802*smoothstep(26.,163.,h));
      flux+=remaining*local*color*(primary+returnBeam*halo);
      remaining*=1.-local;
      textureStore(medium,vec3u(gid.xy,k),vec4f(flux,remaining));
      distance=next;
      jitter=fract(jitter+.41421356);
      continue;
    }
    let w=p.xz-vec2f(.693,.341)*t;
    let broad=noise(w*.0097+vec2f(.013,-.021)*h);
    let fine=noise(spin(w,.187)*.0573+vec2f(.073,.0361)*h+.173*broad);
    let eddy=smoothstep(.248,.89,broad*.62+fine*.473);
    let bank=smoothstep(.339,.827,.374*broad+.546*fine+.096*noise(w*.231+t*.067));
    let q=particulates(p,t,h,eddy,bank);
    // Concentrate the moving column at openings. The initial
    // metres stay transparent over a dry street, with a narrower
    // veil on a bright backlit canal.
    let gate=smoothstep(6.,64.,at);
    let dawn=1.-smoothstep(.221,.57,f.sun.y);
    let window=dawn*(1.-smoothstep(13.,42.,at));
    // Give a beam room between the crown and the ground. Fractional
    // shadow coverage comes from the geometry itself. Frame motion changes
    // the seen column, never its density at a fixed point.
    let shafts=window*min(1.,q.drift*1.96+q.open*.529);
    let pocket=shelterAt(p,shafts);
    // Dust separates from damp air at the quay. Backlight is strongest
    // in the foliage gaps. Disperse it above roof height, letting distant
    // silhouettes stay crisp even when a cooking fire is in the foreground.
    let edgeOfShade=smoothstep(.022,.875,pocket);
    let rayWork=window*(.016+4.168*edgeOfShade);
    let lowBeam=window*smoothstep(.34,1.361,h)*(1.-smoothstep(4.8,8.6,h));
    let setting=lowBeam*(.37+.63*bank)*(.53+.47*q.open);
    let pollenVeil=setting*edgeOfShade*(.00384+.0218*q.drift);
    let dust=q.dust*mix(.071,.441,gate)*(1.-.228*twilight)+q.dust*rayWork*.576+pollenVeil;
    // Strong daylight evaporates much of the suspended water
    // above the thin, continuously replenished sheet at the surface.
    let evaporation=select(1.,1.-.571*smoothstep(.34,2.29,h),sunUp);
    let vapor=q.drops*(mix(.217,.662,gate)*evaporation*(1.-.346*twilight)+.261*rayWork);
    // Tie the near extinction to the layered reference at this
    // height. Farther off the survey takes over in the same volume.
    let layer=twilight*(1.-smoothstep(21.,109.,h));
    let gas=f.air.z*mix(.000101+.000132*exp(-h*.0131),.000044,layer);
    let veil=exp(-h*.0487)*(.157+eddy*eddy*1.931);
    // A broad, humid boundary layer sits above the dusty streets. Its
    // top breaks up as the lake breeze meets warmer columns over land.
    // Keep the same extinction at the interface to the valley solver.
    let wisps=spin(p.xz-t*vec2f(1.947,.428),.308);
    let inversion=noise(wisps*vec2f(.0031,.0063)+.0028*h);
    let depth=1.-smoothstep(.0,63.+114.*inversion,h);
    let basin=depth*(.000178+.000663*inversion*inversion)*select(.624,1.,sunUp);
    // A shallow boundary layer is topped by drier free air. Local
    // moisture abuts the warm columns rising off the sunlit roofs.
    let clear=select(1.,.422+.689*(1.-smoothstep(6.,52.,h)),sunUp);
    let aerosol=f.air.z*(.000115+.000383*veil+basin)*clear*(1.-.178*layer);
    let field=freeColumn(p,t,broad,fine,bank,at);
    let cooled=roofLayer(p,h,t)*(.161+.839*q.open);
    let ash=(.0184*field.x+cooled.x)*(1.-.684*dawn);
    let silver=(.0134*field.y+cooled.y)*(1.-.667*dawn);
    let shower=fallingColumn(p,h,t);
    let warm=kitchenAir(p,t);
    let density=gas+aerosol+dust+vapor+ash+silver+shower+warm.x+warm.y;
    let removed=1.-exp(-density*step);
    let span=ray*(.25*step);
    let centre=p+span*((jitter-.5)*.623);
    // Integrate the fast, sharp change at the lip of a shadow.
    let local=(transmission(centre-1.5*span)+transmission(centre-.5*span)+
       transmission(centre+.5*span)+transmission(centre+1.5*span))*.25;
    // The light at the tip of a shaft can be an entire block away
    // from its centre. Integrate the cloud footprint along the ray,
    // just as for a narrow shadow on a floor.
    var sun=sunThroughCloud(p);
    if(step>17.){
      sun=sun*.294+.353*(sunThroughCloud(centre-1.413*span)+sunThroughCloud(centre+1.413*span));
    }
    // Integral of the overhead column for two droplet scales and
    // the mineral layer. Include a short extra path through the local
    // plume. Thick shafts should shade their own interior.
    let suspended=vec3f(.000148,.000432,.000521);
    let heights=vec3f(267.,38.,6.85);
    let column=dot(suspended*heights,exp(-h/heights));
    let stove=(ash+.72*silver)*4.6+(dust+vapor)*mix(9.3,3.54,dawn);
    let through=exp(-slant*f.air.z*column-min(.739,stove*slant));
    let visibility=local*sun*mix(1.,through,layer);
    let environment=ambient*(.186+.817*q.open)*(.486+.514*sun);
    let reflected=environment+ground*(.172+visibility*q.returning*2.35);
    let urban=ash*(.46*bulk+wide*.409)+silver*(.414*mist+.546*liquidBeam);
    let droplet=(wide*.233+mist*.462)*shower*exp(-shower*131.);
    let domestic=solar*(warm.x*(.008+scattering(mu,.523))*vec3f(.909,.891,.851)+warm.y*scattering(mu,.244)*vec3f(.917,.909,.914));
    let amber=mix(vec3f(1.),vec3f(1.229,1.067,.978),window);
    let source=(rayleigh*gas+bulk*aerosol+amber*(pollen*dust+mist*vapor)+urban+droplet+domestic)/max(.000001,density);
    // Backlight reflected by nearby roofs and the ground also enters
    // the suspended layer, including inside a cast shadow. This is the
    // low angular frequency part of the field.
    if(k%5u==0u){
      diffuseSun=vec3f(0.);
      if(h<10.&&at<68.&&f.focus.w>.5){
        diffuseSun=reflectedSunlight(p,-ray,vec3f(0.)).rgb;
      }
    }
    let load=(dust+vapor+ash+silver)/max(.000001,density);
    let reflectedBeam=waterVeil(p,ray,sun,window*min(q.drift*1.19,1.));
    let glint=solar*vec3f(1.176,1.077,1.021)*(reflectedBeam*load*f.shallows.z*4.31);
    let soot=max(.0,ash-.23*silver)/max(.000001,density);
    // Close to a gap, warm dust sees the full sun through the actual
    // four sub-cell visibility samples. The same leaves and sagging mats
    // can occult it in flight. The opposite side remains open, cool shade.
    let scatteredEdge=pollen*visibility*max(.0,mu)*pollenVeil/max(.000001,density);
    let foreground=reflected*(1.-.547*soot)+source*visibility+glint+diffuseSun*(.137+.644*load)+1.623*scatteredEdge;
    let altitude=1.-exp(-.027*h-.0037*at);
    let distanceLight=mix(isotropic,diffuse,.688)*(.743+.257*sun)+source*visibility;
    let emission=mix(foreground,distanceLight,multiple*altitude*(1.-.953*load));
    // Fraction of the forward lobe coupled to the longer sky path.
    // The first few metres admit almost no secondary contribution.
    let screenLayer=1.-.802*smoothstep(26.,163.,h);
    let reach=smoothstep(43.,164.,at)*(1.-smoothstep(171.,1094.,h))*screenLayer;
    flux+=remaining*removed*emission*(primary+returnBeam*reach);
    remaining*=1.-removed;
    textureStore(medium,vec3u(gid.xy,k),vec4f(flux,remaining));
    distance=next;
    jitter=fract(jitter+.41421356);
  }
}
