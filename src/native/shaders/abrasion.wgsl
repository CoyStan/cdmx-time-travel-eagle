// Project the two ends of each mark conservatively. Recover the actual
// surface for every pixel. A passer-by, the bird or a second wall crossing
// behind a window should never inherit the displaced wall's texture.
struct Rub {
  mid:vec4f,
  face:vec4f,
  along:vec4f,
  time:vec4f,
}
@group(1) @binding(0) var<uniform> scrapes:array<Rub,RUB_CAPACITY>;
@group(1) @binding(1) var opaqueZ:texture_depth_2d;
@group(1) @binding(2) var skinIndex:texture_2d<u32>;
@group(1) @binding(3) var incoming:texture_2d<f32>;
struct Stamp{
  @builtin(position) h:vec4f,
  @location(0) @interpolate(flat) index:u32,
}
@vertex fn sweepBound(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->Stamp{
  let r=scrapes[i];
  let bridge=r.along.xyz*r.mid.w;
  let a=f.clip*vec4f(r.mid.xyz-bridge,1.);
  let b=f.clip*vec4f(r.mid.xyz+bridge,1.);
  let ring=r.face.w*2.14+.168;
  let first=min(a.w,b.w)-ring;
  if(max(a.w,b.w)< -ring||dot(f.eye.xyz-r.mid.xyz,r.face.xyz)< -.18){return Stamp(vec4f(2.,2.,.5,1.),i);}
  var lo=vec2f(-1.);
  var hi=vec2f(1.);
  if(first>.063){
    let A=a.xy/a.w;
    let B=b.xy/b.w;
    let span=(vec2f(2.*f.optic.x)/f.screen.xy+max(abs(A),abs(B)))*ring/first;
    lo=max(lo,min(A,B)-span);
    hi=min(hi,max(A,B)+span);
    if(any(lo>=hi)){return Stamp(vec4f(2.,2.,.5,1.),i);}
  }
  let bit=array<vec2f,6>(vec2f(0.),vec2f(0.,1.),vec2f(1.),vec2f(0.),vec2f(1.),vec2f(1.,0.));
  return Stamp(vec4f(mix(lo,hi,bit[j]),.5,1.),i);
}
fn scoredNormal(j:u32)->vec3f{
  let q=vec2f(vec2u(j,j>>8u)&vec2u(255u))*(2./255.)-1.;
  let z=1.-abs(q.x)-abs(q.y);
  let t=(1.-abs(q.yx))*select(vec2f(-1.),vec2f(1.),q>=vec2f(0.));
  return unit(vec3f(select(t,q,z>=0.),z));
}
fn scribe(y:f32,halfSize:f32,blur:f32)->f32{
  return 1.-smoothstep(max(0.,halfSize-blur),halfSize+blur,abs(y));
}
// Depth of the spalled shell in units of the contact width. Large plates
// delaminate on separate planes. The border is broken by coarse aggregate.
fn shellLoss(q:vec2f,salt:f32)->f32{
  let locus=q*vec2f(1.043,1.21)+vec2f(.039,-.053);
  let stratum=noise(locus*5.411+salt*.761)-.5;
  let sand=noise(locus*21.29+13.761)-.5;
  let x=locus.x+.124*locus.y;
  let y=locus.y-.121*locus.x;
  let diagonal=max(abs(.81*x+.553*y+.037),abs(.489*x-.887*y-.038));
  let body=max(diagonal-.512,max(abs(x)-.463,abs(y)-.479));
  let wedge=max(abs(x-y*.309-.255)-.231,abs(y+x*.334+.297)-.178);
  let chip=min(body,wedge+.031);
  let wall=chip+.286*stratum+.089*sand;
  let upper=1.-smoothstep(-.09,.051,wall);
  let lower=1.-smoothstep(-.177,-.083,wall+.096*stratum);
  let slab=.043*upper+.047*lower;
  return max(0.,slab*(.943+.539*stratum+.242*sand));
}
@fragment fn disturb(v:Stamp)->@location(0) vec4f{
  let pix=vec2i(v.h.xy);
  let data=textureLoad(skinIndex,pix,0);
  if(data.x==0u){discard;}
  let id=(data.x>>24u)-1u;
  let wood=id==4u||id==24u||id==75u||id==100u||id==109u;
  let city=(id>=71u&&id<=74u)||id==79u||id==85u||id==86u||id==93u||
     id==98u||id==99u||(id>=102u&&id<=106u)||id==111u||id==113u||id==114u;
  let rock=(id<=3u||id==6u||id==8u||(id>=11u&&id<=14u)||id==27u||id==29u||
    id==32u||id==88u||id==89u||(id>=41u&&id<=46u)||id==60u||id==62u||id==63u||(id>=67u&&id<=70u)||city);
  if(!wood&&!rock){discard;}
  let record=scrapes[v.index];
  let surfaceNormal=scoredNormal(data.y);
  let facing=dot(surfaceNormal,record.face.xyz);
  if(facing<.626){discard;}
  let p=projectBack(v.h.xy/f.screen.xy,textureLoad(opaqueZ,pix,0));
  let local=p-record.mid.xyz;
  let off=abs(dot(record.face.xyz,local));
  let x=dot(record.along.xyz,local);
  let width=record.face.w;
  let crosswise=unit(cross(record.face.xyz,record.along.xyz));
  let t=dot(crosswise,local);
  let over=abs(x)-record.mid.w;
  if(off>.181||over>.86*width||abs(t)>width*1.98){discard;}
  let age=record.time.y;
  let seed=record.time.x;
  let widthInv=1./width;
  let contact=record.time.w;
  let d=length(f.eye.xyz-p);
  let blur=clamp(d*widthInv/(f.optic.x*max(.233,abs(dot((f.eye.xyz-p)/max(.02,d),surfaceNormal)))),.023,.48);
  let surfacePoint=p.xz+vec2f(.519,.891)*p.y;
  let grain=noise(surfacePoint*vec2f(178.,199.)+13.);
  let variance=noise(surfacePoint*37.614);
  // Use a continuous world coordinate across the individual wrist samples.
  let track=dot(record.along.xyz,p);
  let wrist=contact==1.||contact==2.;
  let drift=noise(vec2f(7.313*track,select(seed,0.,wrist)+3.31*t))-.5;
  let y=t*widthInv+drift*.158+.17*(grain-.5);
  let wear=noise(vec2f(x*14.93,19.6*t+seed));
  let dash=noise(vec2f(x*28.63+seed,83.*t));
  let drag=1.-smoothstep(-.85,.83,over*widthInv+.329*(variance-.5));
  let rust=select(1.,.65,record.time.z>.5);
  let lift=record.along.w*drag*smoothstep(.626,.944,facing)*(1.-smoothstep(.063,.181,off))*
     (1.-smoothstep(24.,38.,age))*(1.-smoothstep(21.,34.,d));
  let worn=scribe(y,.331+.339*wear,blur)*(.226+.571*variance);
  let ash=scribe(y,.738+.75*dash,.37+blur)*exp(-age*1.43)*.521;
  let cuts=scribe(y-.091,.095+.11*wear,blur)+.759*scribe(y+.388,.044+.086*dash,blur)
          +.64*scribe(y-.573,.061+.018*wear,blur);
  let ridge=scribe(y-.263,.066,blur)+.69*scribe(y+.263,.026,blur)+.54*scribe(y-.68,.047,blur);
  let snag=smoothstep(.541,.774,.458*dash+.285*grain+.379*wear)*scribe(y,.81,blur);
  let depth=saturate(.72*cuts+.34*worn+.66*snag);
  var coverage=saturate(ash+.721*worn+.803*depth+.715*ridge)*lift;
  let old=textureLoad(incoming,pix,0);
  if(abs(old.a-.61)<.003||abs(old.a-.928)<.003){discard;}
  let exposed=f32((data.y>>21u)&63u)/63.;
  let room=f32(data.y>>27u)/31.;
  let bounce=max(dot(old.rgb,vec3f(.213,.715,.072)),.024*room+.127*exposed);
  let lime=select(vec3f(1.136,1.039,.846),vec3f(1.363,.86,.416),wood);
  let fresh=lime*bounce*(1.132+grain*.567+.199*variance);
  let broken=mix(old.rgb,fresh,saturate((ridge+.39*worn+.634*snag+.391*ash)*rust));
  var exposedGroove=mix(broken,old.rgb*vec3f(.252,.204,.184),depth*(.894-.37*grain));
  if(wrist){
    // Two feet, three load-bearing claws on each. Keep a track stable
    // in metres through a reversal even when the fitted segment changes.
    // The toes spread as pressure rises and the center claw digs deeper.
    let sweep=record.along.xyz;
    let vertical=abs(sweep.y)>.824;
    let samplePoint=select(dot(record.face.xz,vec2f(-p.z,p.x)),p.y,vertical);
    let hand=select(1.,-1.,select(crosswise.y,dot(crosswise.xz,vec2f(-record.face.z,record.face.x)),vertical)<0.);
    let transverse=t*widthInv*hand;
    let shear=.036*sin(samplePoint*10.22)+.063*(variance-.5)+.068*(grain-.5);
    let fleck=hash(floor(surfacePoint*83.));
    let comb=transverse+shear;
    let load=saturate(.18+.8*record.along.w);
    let spread=.368+.132*load+.026*sin(samplePoint*5.43);
    let nearToe=abs(comb)-spread;
    let shoulder=.122+.067*load;
    let cutWidth=.034+.009*load+.017*dash;
    // Conserve energy across subpixel scratches. A solid dark furrow
    // paired with fresh lime stays legible across the motion filter.
    let soft=clamp(blur*.748,.018,.346);
    let foot=sign(comb);
    let facingUp=select(-1.,1.,dot(crosswise,f.sun.xyz)*hand>=0.);
    let crackle=1.-smoothstep(.734,.917,.437*grain+.493*fleck+.291*wear);
    let claw0=nearToe+.043*sin(7.34*samplePoint+.384*foot);
    let claw1=nearToe-shoulder+.038*sin(10.27*samplePoint);
    let claw2=nearToe+shoulder+.042*sin(6.94*samplePoint+foot*.712);
    let carve=scribe(claw0,cutWidth*1.29,soft)+.706*scribe(claw1,cutWidth,soft)+.733*scribe(claw2,cutWidth*.87,soft);
    let lightside=.089*foot*facingUp;
    let chisel=scribe(claw0-lightside,cutWidth*1.11,soft)+.737*scribe(claw1-lightside,cutWidth,soft)+.692*scribe(claw2-lightside,cutWidth,soft);
    let wristBand=scribe(nearToe,.173+.119*wear,.092+soft*.81);
    let freshCut=exp(-2.276*age);
    let chalk=select(vec3f(1.061,.959,.792),vec3f(1.173,.729,.389),wood);
    let scatter=max(min(.325,exposed*.36)+room*.051,bounce);
    let light=chalk*scatter*(1.76+.487*grain+.717*freshCut);
    let sharpened=old.rgb*vec3f(.232,.183,.151);
    let chalky=saturate((.871*chisel+.169*wristBand+.211*ash)*(.83+.22*variance));
    let deep=saturate(carve*(.924-.46*soft)*(.584+.473*crackle));
    let powder=saturate((.12+.31*freshCut)*wristBand*load+.093*ash+.059*worn);
    let line=mix(old.rgb,light,saturate((chalky+.36*powder)*rust));
    let leg=mix(line,sharpened,deep);
    // Space releases the load with a single broader chip at the heel.
    let heel=select(0.,1.-smoothstep(.13,.6,length(vec2f(x*widthInv*1.16,comb*1.71))+.194*grain),contact==2.);
    exposedGroove=mix(leg,mix(fresh*1.6,old.rgb*.18,variance),heel);
    // Lose pressure at a weathered joint, even on the return stroke.
    let gaps=.421+.579*smoothstep(.17,.67,.56*variance+.44*noise(surfacePoint*11.43+vec2f(17.1,3.4)));
    coverage=saturate(lift*gaps*(.882+.247*load)*(chisel+carve+.31*wristBand+.64*powder+heel));
  }
  if(contact==3.){
    // Trace through up to 31 mm of finish. A gaze along the face sees
    // the torn shoulder. The bottom appears only from a steeper angle.
    let dims=select(vec2f(1.,1.),vec2f(.616,1.68),wood);
    let q=vec2f(x,t)*widthInv*dims;
    let eye=unit(f.eye.xyz-p);
    let lean=vec2f(dot(record.along.xyz,eye),dot(crosswise,eye))*dims/max(.163,dot(eye,record.face.xyz));
    let incomingSun=vec2f(dot(record.along.xyz,f.sun.xyz),dot(crosswise,f.sun.xyz));
    let nl=saturate(dot(f.sun.xyz,record.face.xyz));
    let under=shellLoss(q,seed);
    var drop=0.;
    if(under>.001){
      var end=.126;
      for(var k=0;k<5;k++){
        let z=(drop+end)*.5;
        if(z<shellLoss(q-z*lean,seed)){drop=z;}
        else{end=z;}
      }
    }
    let tracePoint=q-drop*lean;
    let foot=max(.015,blur*.52);
    let dx=shellLoss(tracePoint+vec2f(foot,0.),seed)-shellLoss(tracePoint-vec2f(foot,0.),seed);
    let dy=shellLoss(tracePoint+vec2f(0.,foot),seed)-shellLoss(tracePoint-vec2f(0.,foot),seed);
    let slope=vec2f(dx,dy)*dims/(2.*foot);
    let slopeLength=length(slope);
    let fall=dot(incomingSun,slope);
    let exposedFace=saturate((nl+fall)*inverseSqrt(1.+dot(slope,slope)));
    let relief=under*(1.-smoothstep(.072,.284,blur));
    let sunOcclusion=1.-.791*smoothstep(.012,.053,drop-shellLoss(tracePoint+incomingSun*dims*.093,seed));
    // A few thin paths run out into the unbroken plaster. Only an open
    // fracture lets in a dark line. A loose chip has no luminous outline.
    let radius=length(q);
    let a=atan2(q.y,q.x+.00001);
    let ray=sin(3.*a+seed+.374*sin(6.*a+radius*4.)+.154*grain+.212*noise(surfacePoint*28.));
    let crack=scribe(ray*radius,.009+.024*variance,blur)*(1.-smoothstep(.46,1.17,radius));
    let scar=smoothstep(-.017,.046,relief+.013*(grain-.5))*smoothstep(.001,.012,under);
    let deep=smoothstep(.021,.085,drop);
    let rim=smoothstep(.21,.72,slopeLength);
    let chip=smoothstep(.664,.868,grain*.673+.418*wear)*scribe(radius-.454,.164,blur+.131);
    let attenuate=mix(.74,.428,deep)+.158*variance+.112*grain;
    let skyFill=.491+.424*room;
    let response=mix(skyFill,clamp((.28+exposedFace*sunOcclusion)/(.319+nl),.279,1.39),exposed);
    let ceramic=mix(old.rgb*vec3f(.801,.666,.53),bounce*vec3f(1.11,.923,.723),.349+.286*rim);
    let scraped=mix(ceramic,old.rgb*vec3f(1.07,.75,.481),select(0.,.672,wood));
    let cavity=scraped*(attenuate+.34*rim)*response;
    let piece=mix(old.rgb,cavity,saturate(scar+.75*chip));
    let veil=(.179+.138*grain)*ash+.071*rim*scar;
    let dry=mix(piece,fresh*.697,veil);
    exposedGroove=dry*(1.-saturate(.752*crack));
    coverage=saturate((1.14*scar+chip+crack+.398*ash)*lift);
  }
  return vec4f(exposedGroove,coverage);
}
