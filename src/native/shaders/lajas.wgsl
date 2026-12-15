// Four different 2.16 m beds of hand-set andesite. A continuous
// field follows the survey, then addresses one course at a time.
// All gradients are local to the chosen bed, even at an atlas join.
struct Laja {colour:vec3f, direction:vec3f, cavity:f32, roughness:f32}
fn stoneDepth(uv:vec2f,level:f32)->f32{
  return textureSampleLevel(atlas,repeatTex,uv,43,level).a;
}
fn intersectPaving(plane:vec2f,sight:vec2f,lod:f32)->vec2f{
  // March in material depth. A signed crossing locates both the chip
  // and the polished bed without a displacement at normal incidence.
  let steps=6.;
  let ray=sight/steps;
  let start=plane+.2*sight;
  var p=start;
  var miss=1.-stoneDepth(start,lod);
  var u=1.;
  for(var k=0u;k<6u;k++){
    u-=1./steps;
    p-=ray;
    let distanceToRock=u-stoneDepth(p,lod);
    if(distanceToRock<=0.){
      return p+ray*saturate(-distanceToRock/max(.0001,miss-distanceToRock));
    }
    miss=distanceToRock;
  }
  return p;
}
fn pavers(w:vec3f,eye:vec3f,d:f32,dx:vec2f,dy:vec2f,tint:vec3f)->Laja{
  let location=w.xz;
  let central=1.-smoothstep(108.,110.,max(abs(w.x),abs(w.z)));
  let shelf=smoothstep(1.8,2.16,w.y);
  let civic=max(central,shelf);
  let upright=abs(w.x)>117. && abs(w.z)<13.;
  let z=select(location,vec2f(location.y,-location.x),upright);
  let repeat=1./8.64;
  let du=select(dx,vec2f(dx.y,-dx.x),upright)*repeat;
  let dv=select(dy,vec2f(dy.y,-dy.x),upright)*repeat;
  let soft=smoothstep(14.,193.,d);
  let settle=noise(z*.099+2.161);
  let drift=noise(z*.236);
  let lowBand=2.83*settle+1.713*drift-2.27;
  // Keep the domain monotone in both directions. A bend cannot
  // reverse the courses, even at the junction with a raised terrace.
  let a=noise(z*.19+.277)-.5;
  let b=noise(z*.151-1.14)-.5;
  let ripple=noise(z*1.14-.88)-.5;
  let warp=z+vec2f(.417*a+.317*drift-.25,.44*b+.301*settle-.221)+vec2f(.039,-.051)*ripple;
  let lane=warp.y*(4.*repeat);
  let lot=traits(floor(lane)+16003.);
  let bed=floor((.5+.49999*lot.x)*4.);
  let pitchX=select(-1.,1.,lot.z>0.)*(1.+.194*lot.y);
  let pitchY=select(-1.,1.,lot.w>0.);
  let directionScale=vec2f(pitchX,pitchY);
  let mapX=warp.x*(repeat*pitchX)+lot.w;
  let mapY=(bed+.5+(fract(lane)-.5)*pitchY)*.25;
  let plane=vec2f(mapX,mapY);
  let border=min(fract(lane),1.-fract(lane))*2.16;
  var uv=plane;
  let lod=clamp(log2(max(.1,min(length(du),length(dv))*1536.)),0.,9.);
  let relief=(1.-smoothstep(4.3,10.5,d))*f.paving.y;
  if(relief>.001){
    let ray=select(eye.xz,vec2f(eye.z,-eye.x),upright);
    let slope=ray/max(.155,abs(eye.y));
    let distanceToBed=smoothstep(.008,.033+.026*abs(slope.y),border);
    let signal=intersectPaving(plane,.025*repeat*slope*directionScale*distanceToBed,lod);
    uv=mix(plane,signal,relief);
  }
  let painted=textureSampleGrad(atlas,repeatTex,uv,43,du*directionScale,dv*directionScale);
  let shape=textureSampleGrad(surface,repeatTex,uv,26,du*directionScale,dv*directionScale);
  let height=painted.a;
  // A deep joint at the edge of a patch is packed with the same
  // mineral dust on both sides. Fade out high mip levels before the
  // neighbouring (unrelated) atlas band swamps the sampled stone.
  let continuity=1.-smoothstep(.0,.082,border);
  let traces=1.-.716*continuity;
  let weight=(1.-smoothstep(4.3,7.9,lod))*traces;
  let tight=1.-smoothstep(.21,.724,height);
  let q=vec2f(.887*z.x-.463*z.y,.463*z.x+.887*z.y);
  // Offset the granular bed against the andesite. The broad shape
  // of a run of worn stone never repeats with the larger pebbles.
  let path=q*.1867+vec2f(.113*a-.069*drift,.17*b+.081*settle);
  // At a grazing angle the horizontal extent in the quarry atlas
  // can be nearly constant as the vertical extent grows without bound.
  // Filtering on the smaller axis makes the dust crawl in a low turn.
  let twist=mat2x2f(.887,.463,-.463,.887)*(.1867/repeat);
  let bedX=twist*du;let bedY=twist*dv;
  let residue=textureSampleGrad(atlas,repeatTex,path,8,bedX*1.24,bedY*1.24).g*14.81;
  let fine=textureSampleGrad(atlas,repeatTex,path*2.247+.317,8,bedX*2.71,bedY*2.71).x*13.9;
  let site=textureSampleLevel(districtUse,bilinear,(location+.29*vec2f(fine-.83,residue-.743))/1408.+.5,0.);
  let trail=site.z;
  let pitch=site.w*(1.-shelf);
  let market=pitch*(1.-.513*trail);
  let dirt=max(site.r,site.g)*(1.-shelf);
  let coast=textureSampleLevel(banks,bilinear,location/1536.+.5,0.).x;
  let shore=smoothstep(.006,.099,coast)*(1.-shelf);
  let jitter=.58*(residue-.75)+.31*(fine-.72);
  let dry=.565-.46*civic+.116*lowBand;
  let erosion=saturate(.21+.418*market+.23*jitter+.185*lowBand+.527*dirt+.175*shore);
  var stones=painted.rgb;
  let powder=vec3f(.952,.897,.784)*max(vec3f(.5),sqrt(tint));
  let hue=mix(vec3f(1.132,1.031,.825),vec3f(1.148,1.064,.913),civic);
  let body=mix(.81,.39,soft)*(1.-.277*erosion)*mix(.45,1.,weight);
  stones=mix(vec3f(.361,.316,.286),stones,body);
  let pigment=mix(vec3f(.911,.875,.813),hue,1.-.43*erosion);
  var albedo=stones*powder*pigment;
  var slope=(shape.xy-.5)*2.*directionScale*weight;
  if(upright){slope=vec2f(-slope.y,slope.x);}
  var ao=mix(.99,shape.w,weight);
  var rough=clamp(shape.b+.047*erosion+.011*lowBand-.082*trail+.086,.371,.963);
  if(d<181.){
    // Break up the quarry colour and cover the weathered andesite with
    // compacted dust, lake silt and coarser stone near stalls and trees.
    // The fine mineral domains are rotated and have different scales
    // to the slab itself. Transport both axes of the footprint into
    // each of those frames before filtering. Convert the variance of
    // unresolved submillimetre flakes to roughness at long range.
    let footprint=sqrt(max(.000001,length(dx)*length(dy)));
    let cover=smoothstep(.0018,.0214,footprint);
    // Use the larger of the camera footprint and the diffusion
    // length through the top scattering layer. There is still a
    // coherent highlight from the outer facets at full resolution.
    let radius=.0195;
    let migration=radius/max(.0037,footprint);
    let aperture=sqrt(square(1.193+.522*cover)+migration*migration);
    let lens=mat2x2f(.887,.463,-.463,.887)*(.1867*aperture/repeat);
    let sandy=textureSampleGrad(atlas,repeatTex,path,32,lens*du,lens*dv);
    let grit=textureSampleGrad(surface,repeatTex,path,15,lens*du,lens*dv);
    let sandScale=.276*aperture/repeat;
    let mud=textureSampleGrad(atlas,repeatTex,z*.276,33,du*sandScale,dv*sandScale);
    let worn=textureSampleGrad(surface,repeatTex,z*.276,16,du*sandScale,dv*sandScale);
    let flakes=(.681/repeat)*sqrt(2.25+square(.009/max(.003,footprint)));
    let scoria=textureSampleGrad(atlas,repeatTex,z*.681,34,du*flakes,dv*flakes);
    let quartz=textureSampleGrad(surface,repeatTex,z*.681,17,du*flakes,dv*flakes);
    let crystalline=clamp(scoria.r*15.2+.395,.42,1.82);
    let lightStone=saturate(erosion*.713+.387*(1.-coast));
    let mixed=clamp((.483+jitter)*.46+.25*lowBand+.81*erosion+.513*sandy.r,.0,1.);
    let grains=smoothstep(.33,.91,mixed-.351*trail);
    let packed=mud.rgb*vec3f(1.52,1.658,1.801);
    // Dust adheres to both sides of a loose grain. The brightest
    // flecks are much more diffuse than the exposed stone face.
    let mean=mix(vec3f(.291,.212,.143),packed,.381);
    let glint=smoothstep(.29,.713,sandy.r);
    let aggregate=mix(sandy.rgb*vec3f(1.039,1.057,1.067),mean,.071+.389*glint);
    let sand=mix(packed,aggregate,.211+.674*grains);
    let slopeSilt=vec2f(worn.x-.5,.5-worn.y);
    let slopeGrit=vec2f(grit.x-.5,.5-grit.y);
    let rotated=vec2f(.887*slopeGrit.x+.463*slopeGrit.y,-.463*slopeGrit.x+.887*slopeGrit.y);
    var ground=mix(slopeSilt*.613,rotated,grains)*1.377;
    var fleck=vec2f(quartz.x-.5,.5-quartz.y);
    if(upright){ground=vec2f(-ground.y,ground.x);fleck=vec2f(-fleck.y,fleck.x);}
    let polish=saturate(trail+.672*central);
    let clean=smoothstep(.175,.887,1.-.65*dirt+.472*jitter-.105*lowBand);
    let leave=.837*dry+.162*erosion+.338*dirt+.107*(1.-polish)+.231*tight+.093*continuity;
    // Powder lies in the incisions. After abrasion the top facets
    // of the andesite can show through a continuous bed of dust.
    let scuffed=trail*(1.-shelf);
    let exposure=.092*scuffed*(.657+.49*lowBand)*clean;
    let chaff=market*(.436+.321*jitter+.291*tight+.417*(sandy.r-.31));
    let smear=.103*ripple+.178*(drift-.441)+.091*(grit.a-.816);
    let heap=leave+.362*jitter+.375*(sandy.r-.29)+.103*lowBand+chaff-exposure+smear;
    let sediment=saturate(smoothstep(.284,.764,heap)*f.paving.z)*(1.-smoothstep(133.,181.,d));
    let cracks=1.-.119*(1.-smoothstep(.0,.35,height));
    let abrasion=mix(.679,1.,saturate(.647*polish+.493*(1.-dirt)));
    let speckle=.754+.229*crystalline+.102*(fine-.68);
    albedo*=speckle*cracks*abrasion;
    let soil=sand*(.88+.177*jitter+.11*lightStone);
    let diffuseBed=mix(vec3f(.282,.222,.167),soil,.943-.084*cover);
    let dust=mix(diffuseBed,diffuseBed*vec3f(.821,.727,.619),market);
    albedo=mix(albedo,dust,sediment);
    let grind=smoothstep(.431,.913,scuffed+.481*jitter-.128*lowBand);
    let stain=smoothstep(.32,.757,1.12*erosion+.19*lowBand-.372*jitter+.151*ripple);
    let dragged=stain*smoothstep(.174,.838,market+.514*dirt+.261*shore+.302*tight);
    albedo*=mix(vec3f(1.),vec3f(.733,.684,.517),dragged);
    albedo*=1.+.102*grind*(1.-sediment);
    albedo*=1.-market*(.153+.126*jitter);
    let flakeEnergy=dot(fleck,fleck)+sediment*dot(ground,ground);
    let aggregateRoughness=cover*min(.14,flakeEnergy*1.16);
    slope=mix(slope*.89+fleck*(.938-.333*cover),ground*(1.-.238*cover),sediment*.845);
    ao=mix(mix(ao,1.,.26),grit.a*(.82+.18*worn.a),sediment);
    rough=min(.982,mix(rough,.886-.136*polish+.077*grains,sediment)-.109*grind*clean+aggregateRoughness);
  }
  // Water drains to the hollow side of a patch. Loose powder
  // absorbs the edges. An occasional thin wet film stays reflective.
  let basin=.334*(1.-height)+.151*ripple+.107*drift;
  let spill=market*smoothstep(.334,.859,dirt+.169*lowBand-.293*jitter+basin);
  let locus=.296*shore+.68*spill+.214*dirt+.115*lowBand-.088*trail;
  let wash=saturate(locus)*f.paving.w;
  let slick=smoothstep(.473,.71,locus+basin-.171)*f.paving.w*(1.-smoothstep(27.,56.,d));
  slope*=1.-.881*slick;
  let crust=clamp(.957+.063*lowBand+.129*jitter,.641,1.184);
  albedo*=crust*(1.-.578*wash);
  albedo*=mix(vec3f(1.),vec3f(.742,.856,.627),site.g);
  rough=mix(mix(rough,.317,wash),.134,slick);
  ao*=1.-.36*pow(dirt,5.);
  // Optional city-wide plan, selected at upload. Silt gathers on
  // top. The pigment is lost first from the high parts of the stone.
  if(f.paving.x>1.5 && central>.001 && abs(w.y-1.6)<.026){
    let veins=.024*vec2f(ripple,jitter)+.041*vec2f(fine-.71,residue-.73);
    let uvPlan=(location+veins)/224.+.5;
    let paint=textureSampleGrad(atlas,repeatTex,uvPlan,i32(f.paving.x),dx/224.,dy/224.).rgb;
    let flecks=smoothstep(.527,.797,height+.66*jitter+.271*ripple+.17*lowBand);
    let polish=1.-.56*flecks-.153*erosion-.241*wash;
    let mineral=mix(vec3f(1.),paint,central*clamp(.189+polish,.18,.919));
    let ink=1.-dot(mineral,vec3f(.23,.68,.09));
    albedo*=mineral;
    rough=clamp(rough-.137*ink,.113,.984);
    ao*=1.-.113*ink;
  }
  let surfaceNormal=unit(vec3f(slope.x,1.,slope.y));
  return Laja(albedo,surfaceNormal,ao,rough);
}
