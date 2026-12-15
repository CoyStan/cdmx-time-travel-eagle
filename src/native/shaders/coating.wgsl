// A second optical interface over the existing opaque radiance. The
// light solver has already cast the shadow, computed irradiance, included
// the object in the lake image and measured its unoccluded aperture.
// Trace what is reflected in the *other* direction, after the lake,
// people and boats are all visible to these rays.
@group(1) @binding(0) var eyeZ:texture_depth_2d;
@group(1) @binding(1) var energyMap:texture_2d<f32>;
@group(1) @binding(2) var facets:texture_2d<u32>;
@group(1) @binding(3) var pigment:texture_2d<u32>;
@group(1) @binding(4) var banks:texture_2d<f32>;
@group(1) @binding(5) var court:texture_2d<f32>;
@group(1) @binding(6) var traffic:texture_2d<f32>;
@group(1) @binding(7) var soft:sampler;
@group(1) @binding(8) var rooflines:texture_depth_2d;
@group(1) @binding(9) var coarse:sampler;
@group(1) @binding(10) var vaultDepth:texture_depth_2d;
@group(1) @binding(11) var<uniform> vaultView:mat4x4f;

// Recover the horizon of the luminous part of the sky around a point.
// A silhouette is a set of elevation intervals, rather than a shadow
// displaced by a constant radius. At the base of a pole or a heel the
// interval can cover the entire dome. At arm's length it shrinks rapidly.
// An open sector sees sky. A blocked one sees something closer.
// Integrate light radiated by that second surface as seen through the
// cloud-facing depth image. Decode back into the world coordinate
// frame and test parallax against the eye before borrowing its colour.
struct WindowLight {
  access:vec2f, flux:vec3f
}
fn visiblePatch(p:vec3f,d:vec3f)->vec3f{
  let proj=f.clip*vec4f(p+d,1.);
  if(proj.w<.119){return vec3f(0.);}
  let uv=ndcToUv(proj.xy/proj.w);
  if(any(abs(uv-.5)>vec2f(.497))){return vec3f(0.);}
  let at=vec2i(uv*f.screen.xy);
  let range=viewDepth(textureLoad(eyeZ,at,0));
  let tolerance=.062+min(.259,.0063*range);
  let test=1.-smoothstep(.011,tolerance,abs(range-proj.w));
  if(test<.01){return vec3f(0.);}
  let axis=fromOct(textureLoad(facets,at,0).y,8u);
  let incidence=saturate(.27-dot(axis,unit(d)));
  let source=textureLoad(energyMap,at,0).rgb;
  let attenuation=test*incidence/(1.+.671*dot(source,luminance));
  return source*attenuation;
}
fn vaultVisibility(p:vec3f,ng:vec3f,pixel:vec2f)->WindowLight{
  let none=WindowLight(vec2f(1.,0.),vec3f(0.));
  if(f.focus.w<.5||f.focus.y>77.55||f.focus.y<-.03){return none;}
  let clip=vaultView*vec4f(p,1.);
  let taper=(1.-smoothstep(.63,.951,max(abs(clip.x),abs(clip.y))))*(1.-smoothstep(57.,77.,f.focus.y));
  if(taper<.01){return none;}
  let dim=f32(textureDimensions(vaultDepth).x);
  let center=ndcToUv(clip.xy)*dim;
  let across=vec3f(vaultView[0].x,vaultView[1].x,vaultView[2].x)*22.;
  let down=vec3f(vaultView[0].y,vaultView[1].y,vaultView[2].y)*(-22.);
  let pole=vec3f(vaultView[0].z,vaultView[1].z,vaultView[2].z)*(-208.);
  let fit=vec2f(dot(ng,across),dot(ng,down));
  let front=dot(ng,pole);
  let pitch=44./dim;
  // A texel in this field cannot obscure a point farther away
  // than the reconstruction kernel along the projection axis.
  if(clip.z<-.006||clip.z>1.03){return none;}
  let phase=fract(ig(pixel)+.381966*(f.sun.w%8.));
  let a=.997*phase;
  var dir=vec2f(cos(a),sin(a));
  let turn=mat2x2f(.5,.8660254,-.8660254,.5);
  let spans=vec4f(.049,.156,.491,1.43);
  let rotation=vec4f(.38,.13,.27,.36);
  var occupied=.0;
  var flux=vec3f(0.);
  for(var j=0u;j<6u;j++){
    let jitter=fract(.293*phase+.2741*f32(j))-.5;
    let lengths=spans*(1.+1.27*jitter*rotation);
    var blocked=.0;
    var winner=vec3f(0.);
    for(var k=0u;k<4u;k++){
      let tile=floor(center+dir*lengths[k]/pitch);
      let sample=textureLoad(vaultDepth,vec2i(tile),0);
      let h=(clip.z-sample)*208.;
      let offset=(tile+.5-center)*pitch;
      let d2=dot(offset,offset)+h*h;
      let invR=inverseSqrt(d2+.0005);
      let towards=h*invR;
      let slope=(front*h+dot(offset,fit)-.016)*invR;
      let receive=smoothstep(.057,.637,slope);
      let covers=smoothstep(-.19,.872,towards);
      let near=1.-smoothstep(1.13,5.7,sqrt(d2));
      // Discard a distant wall seen right over the point, if no
      // neighbouring texel confirms that it covers any solid angle.
      let support=mix(.4,1.,smoothstep(.031,.388,dot(offset,offset)*invR*invR)+.0);
      let wide=(.39+.61*support)*near;
      let solid=covers*receive*wide;
      winner=select(winner,vec3f(offset,h),solid>blocked);
      blocked=max(blocked,solid);
    }
    if(blocked>.069){
      let d=across*winner.x+down*winner.y+pole*winner.z;
      flux+=blocked*visiblePatch(p,d);
    }
    occupied+=blocked;
    dir=turn*dir;
  }
  return WindowLight(vec2f(saturate(1.-.1666667*occupied),taper),flux*(taper/6.));
}

// Reflections sweep onto and off the image during a turn. Use the city's
// vertical depth field in world coordinates to recover the missing skyline.
// Use fractional coverage in the lobe, including along the skyline, so a
// single roof texel cannot flash in a moving image.
fn visibleLobe(p:vec3f,r:vec3f,a:f32)->f32{
  let size=vec2f(textureDimensions(rooflines));
  let field=p.xz/1536.+.5;
  let span=.5+a*2.71;
  var visible=1.;
  var d=1.161;
  for(var j=0u;j<10u;j++){
    let uv=field+r.xz*(d/1536.);
    let centre=fract(uv*size-.5);
    let z=textureGather(rooflines,coarse,uv);
    let height=112.-z*128.;
    let distance=p.y+r.y*d-height+.319+.083*d;
    let v=smoothstep(vec4f(-span-.14*d*a),vec4f(span+.649*d*a),distance);
    let light=mix(mix(v.w,v.z,centre.x),mix(v.x,v.y,centre.x),centre.y);
    visible=min(visible,mix(1.,light,smoothstep(.807,2.417,d)));
    d*=1.529;
  }
  return visible;
}

// Reconstruct how far the roof continues *outward* in front of
// the receiver, projected into its normal plane. A normal offset alone
// cannot tell the inside of an arcade from the sun-facing parapet above
// it. Integrate four strips of the roof field. Each represents a band of
// the sky above the doorway. Cross-fade the four neighbouring depth tests
// in visibility, so a narrow parapet does not turn into a tall ramp.
fn overhang(p:vec3f,n:vec3f)->f32{
  let axis=n.xz*inverseSqrt(.017+dot(n.xz,n.xz));
  let uv=p.xz/1536.+.5;
  let dim=vec2f(textureDimensions(rooflines));
  var blocked=.0;
  for(var k=0u;k<4u;k++){
    let distance=array<f32,4>(.573,1.297,2.347,3.931)[k];
    let test=uv+axis*(distance/1536.);
    let c=fract(test*dim-.5);
    let h=112.-textureGather(rooflines,coarse,test)*128.-p.y;
    let vis=smoothstep(vec4f(.176),vec4f(.96),h/(.83+distance));
    let trend=mix(mix(vis.w,vis.z,c.x),mix(vis.x,vis.y,c.x),c.y);
    blocked+=trend*array<f32,4>(.164,.323,.312,.201)[k];
  }
  return blocked;
}
fn fromOct(j:u32,bits:u32)->vec3f{
  let mask=(1u<<bits)-1u;
  let q=vec2f(vec2u(j,j>>bits)&vec2u(mask))*(2./f32(mask))-1.;
  let z=1.-abs(q.x)-abs(q.y);
  let t=(1.-abs(q.yx))*select(vec2f(-1.),vec2f(1.),q>=vec2f(0.));
  return unit(vec3f(select(t,q,z>=0.),z));
}
fn behind(q:vec4f)->f32{
  let uv=ndcToUv(q.xy/q.w);
  let pos=vec2i(uv*f.screen.xy);
  return q.w-viewDepth(textureLoad(eyeZ,pos,0));
}
// Trace in homogeneous coordinates. Refine a crossing of the front
// depth but reject the space below the light layer or behind a body.
// Increase the cone width with roughness, path length and magnification.
fn returnRay(p:vec3f,n:vec3f,r:vec3f,a:f32,foot:f32,phase:f32)->vec4f{
  let origin=f.clip*vec4f(p+n*(.018+.97*foot),1.);
  let step=f.clip*vec4f(r,0.);
  var t=.019+1.7*foot;
  var stride=.041+3.11*foot;
  var previous=.0;
  let start=ndcToUv(origin.xy/origin.w);
  let rayLimit=22.-13.*a;
  for(var i=0u;i<20u;i++){
    t+=stride*(.874+.251*phase);
    let test=origin+step*t;
    if(test.w<.12||t>rayLimit){break;}
    let uv=ndcToUv(test.xy/test.w);
    if(any(abs(uv-.5)>vec2f(.499))){break;}
    let diff=behind(test);
    if(diff>0.&&previous<.023){
      var low=t-stride;
      var high=t;
      for(var j=0u;j<4u;j++){
        let mid=.5*(low+high);
        if(behind(origin+step*mid)>.0){high=mid;}else{low=mid;}
      }
      let plane=origin+step*high;
      let residual=behind(plane);
      let tol=.039+.047*high+foot*4.;
      if(residual<tol*1.67&&high>.03){
        let at=ndcToUv(plane.xy/plane.w);
        let path=length((at-start)*f.screen.xy);
        let border=1.-smoothstep(.418,.497,max(abs(at.x-.5),abs(at.y-.5)));
        let w=(1.-smoothstep(.21*tol,1.67*tol,residual))*border*
             (1.-smoothstep(.518,1.,high/rayLimit))*smoothstep(1.1,6.3,path);
        if(w<.024){break;}
        let cone=clamp(.461*a*high*f.optic.x/plane.w,.38,11.3);
        let rad=cone/f.screen.xy;
        let alt=rad*vec2f(-.753,1.);
        let o=textureSampleLevel(energyMap,soft,at,0.).rgb;
        let mean=(textureSampleLevel(energyMap,soft,at+rad,0.).rgb+
                  textureSampleLevel(energyMap,soft,at-rad,0.).rgb+
                  textureSampleLevel(energyMap,soft,at+alt,0.).rgb+
                  textureSampleLevel(energyMap,soft,at-alt,0.).rgb)*.25;
        return vec4f(min(vec3f(8.),mix(o,mean,.703)),w);
      }
    }
    stride*=1.257;
    previous=diff;
  }
  return vec4f(0.);
}
// The incident field is chromatic. Wet stone sees the vault or a lit
// parapet. A downward facing surface sees the colour of its courtyard.
// Direct solar power is reserved for the distribution of microfacets.
fn ambientRay(r:vec3f,access:f32,up:f32,q:vec3f,vault:f32,level:f32)->vec3f{
  let ray=reflectedDome(r,level);
  let relief=up*(.192+.808*smoothstep(.064,.849,access));
  let horizon=vec3f(.096,.183,.297)*access;
  let sand=vec3f(.143,.083,.052)*(.536+.861*vault);
  let ground=mix(sand,horizon,.38+.27*r.y)+q*.359;
  return mix(ground,ray,relief);
}
fn lightLobe(n:vec3f,v:vec3f,roughSq:f32,f0:f32)->f32{
  let h=unit(f.sun.xyz+v);
  let nl=saturate(dot(n,f.sun.xyz));let nv=max(.034,dot(n,v));
  let nh=saturate(dot(n,h));
  let vh=saturate(dot(v,h));
  let a=roughSq*roughSq+.000031;
  let den=max(.00001,square(nh)*(a-1.)+1.);
  let D=a/(PI*den*den);
  let G=.5/max(.0001,nl*sqrt(nv*nv*(1.-a)+a)+nv*sqrt(nl*nl*(1.-a)+a));
  let F=mix(f0,1.,pow5(1.-vh));
  return D*G*F*nl;
}

@fragment fn glaze(v:Screen)->@location(0) vec4f{
  let pix=vec2i(v.h.xy);
  let input=textureLoad(energyMap,pix,0);
  let data=textureLoad(facets,pix,0);
  if(data.x==0u||abs(input.a-.61)<.003||abs(input.a-.928)<.003||
      f.shallows.y<=.0||f.nearby.w!=0.||f.eye.y<-.031){return input;}
  let id=(data.x>>24u)-1u;
  let z=textureLoad(eyeZ,pix,0);
  let p=projectBack(v.uv,z);
  if(p.y<.015){return input;}
  let toward=f.eye.xyz-p;
  let d=length(toward);let view=toward/d;let footprint=d/f.optic.x;
  if(d>=577.){return input;}
  let ng=fromOct(data.y,8u);
  let micro=fromOct(data.x,12u);
  let rough=f32((data.y>>16u)&31u)/31.;
  let sun=f32((data.y>>21u)&63u)/63.;
  let access=f32(data.y>>27u)/31.;
  let mineral=(id<=3u||id==6u||id==8u||id==11u||id==12u||id==13u||id==14u||
               id==27u||id==29u||id==32u||(id>=41u&&id<=46u)||id==60u||id==62u||id==63u);
  let plant=id==16u||canopyMaterial(id)||id==15u||id==50u||id==7u||id==28u;
  let pot=id==47u||id==53u||id==54u||id==49u;
  let flesh=(id>=17u&&id<=20u);
  let fibre=id==10u||id==23u||id==51u||id==66u||id==61u;
  let glint=id==21u||id==52u;
  let hull=id==55u||id==4u||id==24u;
  let straw=id==5u||id==48u;
  if(!(plant||mineral||pot||flesh||fibre||hull||glint||straw)){return input;}
  let high=f.sun.y>.6;
  let daylight=sunThroughCloud(p);
  let close=1.-smoothstep(19.,72.,d);
  let fade=f.shallows.y*(1.-smoothstep(359.,577.,d))*smoothstep(.015,.13,p.y);
  let s=p.xz+vec2f(.873,-.619)*p.y;
  let chip=noise(s*2.77);
  let mottle=noise(s*.341+.235*chip);
  let moisture=noise(s*.093+mottle*.613);
  // Time spent in sunlight is advected with the rain-bearing air.
  // Shade raises retention, low pressure at the waterside slows loss.
  let history=lastSun(p);
  let reach=saturate(.12+.52*sun+.36*access);
  let evaporation=reach*(.348*history.x+.652*history.w);
  let sheltered=.371*history.z+.629*history.y;
  let cool=saturate(1.-evaporation+.43*(sheltered-.513));
  let retention=.37*moisture+.427*mottle+.203*chip+.273*(cool-.556);
  let normalVariance=saturate((1.-dot(ng,micro))*5.3);
  let loam=textureSampleLevel(court,soft,p.xz/1536.+.5,0.).xy;
  var stain=.0;
  var coat=.0;
  var film=.0;
  var polish=.40;
  var f0=.024;
  var tint=vec3f(1.);
  var slope=.613;
  var absorption=vec3f(1.);
  let plane=saturate(ng.y);
  let wetHeight=1.-smoothstep(1.83,3.28,p.y);
  let water=textureSampleLevel(banks,soft,p.xz/1536.+.5,0.).xy;
  let shore=1.-smoothstep(.105,.943,-water.x*15.+1.);
  let perpendicular=1.-smoothstep(.1,.94,plane);
  if(mineral){
    let lane=textureSampleLevel(traffic,soft,p.xz/1408.+.5,0.);
    let paths=wetHeight*saturate(.13+lane.z*1.87+.711*lane.w-.73*lane.y);
    // Reflecting pools gather toward the lake and at low spots on flat
    // roofs. Small scale relief and scored joints break the reflected
    // image. The shaded low course stays dark long after the sun rises.
    let crown=smoothstep(.587,.948,plane);
    let chips=mix(.412,chip,1.-smoothstep(.056,.47,footprint));
    let speckle=noise(s*11.09+.673*chips);
    let pits=(speckle-.5)*.156*(1.-smoothstep(.016,.124,footprint));
    // Fill wheel-free footpaths in shallow basins. A broad wet
    // perimeter reaches beyond the shiny standing water. Roofs
    // exposed to the sky retain only the last pools in their hollows.
    let roof=select(.0,1.,id==62u||id==63u);
    let basin=noise(spin(s,.483)*vec2f(.223,.433)+vec2f(.347,.632)*(chip+moisture));
    let runoff=(basin-.537)*(.68+.16*roof)+.19*(mottle-.5);
    let openAir=smoothstep(.117,.532,access+.371*sun);
    let saturation=retention+.149*shore*wetHeight+.063*paths+.106*(.632-rough)
                  +.071*(.58-loam.x)*wetHeight+pits+select(.023,.012,high)
                  +crown*(runoff+.058*openAir-.17*(1.-openAir));
    let damp=smoothstep(.288,.722,saturation);
    let pooled=smoothstep(.645,.784,saturation-.137*normalVariance)*crown*openAir;
    let wick=(.193+shore*.703)*perpendicular*(1.-smoothstep(1.21,2.86,p.y+.609*chip));
    let condensation=.617*perpendicular*smoothstep(.301,.87,saturation);
    let rain=saturate(wick+condensation+.973*crown*damp);
    let pore=select(.941,.672,id==6u||id==29u||id==43u||id==44u);
    film=pooled*pore;
    stain=saturate(1.08*rain+.133*film);
    // Wick moisture changes the pigment long after the free surface
    // has drained. Only a continuous layer gives a wet reflection.
    // The upper faces can pool water. On vertical stone only the
    // waterline, pits and fresh splash still carry a complete layer.
    let strand=p.y+.243*(speckle-.5)+.146*(chips-.5);
    let splash=shore*(1.-smoothstep(.166,.864,strand));
    let openPore=smoothstep(.163,.7,rough);
    // A few exposed mineral grains break the water film. The
    // smooth glints remain confined to narrow runnels at the base,
    // and a second, rougher lobe escapes from the saturated stone.
    let rise=shore*(1.-smoothstep(1.611,2.86,strand));
    let flow=.309*chips+.173*mottle+.518*speckle-.21*normalVariance;
    let bead=smoothstep(.49,.647,flow);
    let beads=.083+(.204+.349*bead)*rise;
    let free=mix(1.,max(beads,splash),perpendicular*openPore);
    let skin=rain*free;
    coat=(.046+.535*skin*skin+.521*film)*pore;
    polish=mix(.533,.269,skin)-.142*film+.049*normalVariance;
    slope=mix(.92,.71,stain)*(1.-.965*film);
    f0=mix(.043,.0204,saturate(.73*skin+.27*stain));
    // Wet earth in open shade. Water darkens the mineral grains first.
    // A shallower depression floods later, erasing its small-scale relief
    // and reflecting walls and sky through the interface above the grains.
    if(id==6u&&wetHeight>.013&&d<67.){
      let shelteredPath=(1.-smoothstep(.276,.883,access+.67*sun))*wetHeight*close;
      let lee=shelteredPath*crown;
      let root=perpendicular*wetHeight*(1.-smoothstep(1.592,2.574,strand));
      let field=p.xz*vec2f(.53,1.26);
      let low=noise(field*1.375+.178*mottle);
      let cuts=noise(field*5.39+.317*chip);
      let tiny=mix(.5,speckle,1.-smoothstep(.012,.08,footprint));
      let level=.58*low+.352*cuts+.068*tiny-.072*normalVariance;
      let soaked=smoothstep(.391,.556,level);
      let smoothWater=smoothstep(.517,.593,level);
      let flooded=lee*smoothWater;
      film=max(film,flooded);
      let soak=lee*(.47+.53*soaked);
      stain=max(stain,soak);
      let dense=mix(vec3f(.678,.624,.511),vec3f(.169,.269,.347),soaked);
      absorption=mix(absorption,dense,lee)*mix(vec3f(1.),vec3f(.55,.472,.396),root*shelteredPath);
      coat=mix(coat,.118+.365*soaked+.51*smoothWater,lee);
      polish=mix(polish,.072+.236*(1.-smoothWater)+.287*(1.-soaked),lee);
      slope=mix(slope,.863-.851*smoothWater,lee);
      f0=mix(f0,.0204,soak);
    }
  }else if(hull||straw){
    let wet=saturate((.167+.692*shore)*wetHeight+retention*.51+.113*(cool-.519));
    let adze=select(select(.737,.371,id==55u),.449,straw);
    stain=wet*adze;
    let structural=select(1.,.0,id==55u);
    let grain=(.127+.627*smoothstep(.162,.794,rough))*structural*perpendicular;
    let drain=grain*smoothstep(.178,.976,p.y+.347*(chip-.5));
    let skin=wet*(1.-drain);
    coat=adze*(.284+.756*skin)*(1.-.689*drain);
    polish=.426-.211*skin+.117*drain;
    slope=.941-.363*wet;
  }else if(plant){
    let young=(1.-smoothstep(.42,.811,rough));
    // The dry lamina already reflects in the light pass. Extra
    // specular here comes from moisture lodging on the upper face.
    let leaf=id==16u||canopyMaterial(id);
    let settled=smoothstep(.386,.88,retention+.184*ng.y);
    coat=(.228+.472*young+.127*retention)*select(1.,.14+.927*settled,leaf);
    polish=.489-.156*young-.086*settled;slope=.78;
    f0=.034;
    tint=vec3f(.934,1.029,.847);
  }else if(flesh){
    coat=.246;polish=.477-.173*(1.-rough);slope=.77;
    f0=.028;
  }else if(pot){
    coat=.209;polish=.279+.271*rough;slope=.81;
    f0=.031;
  }else if(fibre||glint){
    coat=select(.153,.281,glint);polish=select(.621,.36,glint);slope=.9;
    f0=.039;
  }
  // Broaden unresolved highlights while conserving their integrated
  // flux. The microscopic slope matters only where the top layer follows
  // it. A continuous puddle has its own normals, independent of the rock.
  let microSpread=normalVariance*slope*slope*(1.-film);
  let spread=mix(.007,.067,smoothstep(.004,.121,footprint))*microSpread;
  let roughSq=max(.012,polish*polish+spread+.024*smoothstep(.071,.58,footprint));
  var N=unit(mix(ng,micro,slope));
  if(film>.013){
    let wave=s*7.2+vec2f(.731,-.446)*f.eye.w;
    let tilt=vec2f(noise(wave),noise(wave*1.522+.741))-.5;
    N=unit(N+vec3f(tilt.x,0.,tilt.y)*(.046*film));
  }
  let nv=clamp(dot(N,view),.001,1.);
  let r=reflect(-view,N);
  let cone=.076+roughSq*1.1;
  let up=smoothstep(-cone,.067+cone,r.y);
  let albedo=unpack4x8unorm(textureLoad(pigment,pix,0).x);
  var entrance=up;
  if(up>.003&&r.y<.87&&coat>.058&&p.y<72.&&footprint<.55){
    let sky=visibleLobe(p,r,roughSq);
    let local=1.-smoothstep(.365,.55,footprint);
    entrance*=mix(1.,.124+.876*sky,local);
  }
  let environment=ambientRay(r,access,entrance,input.rgb,daylight,roughSq);
  var reflected=environment;
  if(close>.0&&coat>.184&&roughSq<.293&&dot(r,ng)>.011&&f.focus.w>.5){
    let phase=ig(v.h.xy);
    let hit=returnRay(p,ng,r,roughSq,footprint,phase);
    let trust=hit.w*close*(1.-smoothstep(.096,.299,roughSq));
    reflected=mix(environment,hit.rgb,trust);
  }
  let fresnel=mix(f0,1.,pow5(1.-nv));
  let visibility=1.-smoothstep(.22,.92,roughSq);
  let geometry=nv/(nv+.519*roughSq);
  let alreadyWet=id==55u;
  let gain=fade*coat*select(1.,.773,alreadyWet);
  let spec=gain*geometry*fresnel*visibility;
  let beam=lightLobe(N,view,roughSq,f0);
  let solar=sunSpectrum()*(sun*f.params.y*gain*beam/(1.+beam*.334));
  // Index matching removes the white pore scatter in damp stone.
  // A longer path through the grains gives the deeper tint.
  let pigmentDepth=clamp(vec3f(.921)-albedo.rgb,vec3f(.158),vec3f(.847));
  let vault=vaultVisibility(p,ng,v.h.xy);
  let disk=vault.access;
  let key=unit(vec3f(.571,1.,.444));
  let towardVault=dot(N,key);
  let softLight=saturate(.271+.729*towardVault);
  let skyAmount=.25+.75*albedo.w;
  let open=disk.x;
  let shade=max(.0,1.-open);
  let cosine=saturate(.52+.762*dot(ng,key));
  let strength=saturate(disk.y*skyAmount*(.379+.621*cosine));
  // Contact closes the blue sky before it closes the warm light
  // scattered by the floor. The disc itself can be a broad highlight
  // even well inside a building's direct solar shadow.
  // The sky disc can only hide the diffuse portion coming through
  // this aperture. It cannot occult the direct sun again or remove
  // the reflected light already integrated inside the enclosure.
  let skyShare=saturate(albedo.w*(.182+.679*access));
  let covered=exp(-vec3f(1.81,2.01,2.38)*strength*shade);
  var cover=mix(vec3f(1.),covered,skyShare);
  let side=1.-smoothstep(.09,.68,abs(ng.y));
  let beamHeight=smoothstep(1.33,2.75,p.y)*(1.-smoothstep(11.,27.,p.y));
  let nearZone=1.-smoothstep(73.,159.,d);
  let diffuseWeight=side*nearZone*beamHeight*albedo.w;
  if(diffuseWeight>.014&&(mineral||hull||fibre)){
    let hood=overhang(p,ng);
    // The fine sky estimate already represents deep recesses. Remove
    // only the light still arriving through each occluded sky strip.
    let strip=smoothstep(.053,.638,hood)*diffuseWeight*smoothstep(.021,.248,access);
    let separation=select(.447,.829,mineral);
    cover*=1.-strip*separation*vec3f(.941,1.,1.023);
  }
  let upward=saturate(.118+.609*ng.y+.296*access);
  let openColour=skyLobe(stormCoordinate(p.xz),1.).rgb*vec3f(.614,.883,1.23);
  let albedo2=albedo.rgb*albedo.rgb;
  let reflectedCloud=pow(saturate(dot(r,key)),mix(12.,3.13,roughSq));
  let veil=1.-smoothstep(.11,.937,sun);
  // Skylight from this direction is already integrated in the
  // diffuse light field. Only the directional excess over that mean
  // appears as a second, broad sky lobe. Do not apply the entire
  // hemisphere once more when the sun enters a cloud.
  let axial=throughWindow(key,.379);
  let excess=max(vec3f(0.),axial-.837*openColour);
  let cloudLight=excess*(.057+.449*veil)*disk.y*open*open;
  let rim=reflectedCloud*gain*fresnel*(.743+.317*upward);
  let diffuseReturn=cloudLight*albedo2*(.432*softLight*skyAmount*upward);
  // The broad field has already counted some of this exchange.
  // Limit the new return to the exposed area taken out of the sky
  // response and keep the Fresnel attenuation on the receiving side.
  let pigmentLight=albedo2*vault.flux;
  let correction=pigmentLight*skyShare*(.431+.271*shade);
  let additional=diffuseReturn+cloudLight*rim+correction;
  // Capillary moisture is already present in the measured stone.
  // Beer attenuation only applies to the additional rain layer. Its
  // depth tends to zero on a dry mineral and rises inside the pools.
  let depth=select(stain,stain*(.239+.617*film+.247*(1.-rough)),mineral);
  // A wet pore absorbs light along the path through the stone.
  // Where water has drained, the same path encounters air and
  // returns more diffuse light, particularly on the chalky face.
  let drained=select(.0,perpendicular*shore*wetHeight*
     smoothstep(.158,.772,p.y)*(1.-saturate(1.613*coat)),mineral);
  let column=depth*fade*(1.-.614*drained);
  let body=(input.rgb*cover+additional)*absorption*exp(-column*(.229+pigmentDepth*.494))*(1.-.844*spec);
  let lit=body+tint*(reflected*spec*1.237*cover+solar);
  return vec4f(max(vec3f(0.),lit),input.a);
}
