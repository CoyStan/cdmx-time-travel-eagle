struct Minnow {
  @location(0) site:vec3f,
  @location(1) normal:vec3f,
  @location(2) detail:vec3f,
  @location(3) centre:vec4f,
  @location(4) bearing:vec4f,
  @location(5) beat:vec4f,
  @location(6) last:vec4f,
  @location(7) prior:vec4f,
  @location(8) trail:vec4f
}
struct Flank {
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) n:vec3f,
  @location(2) old:vec4f,
  @location(3) local:vec3f,
  @location(4) detail:vec4f
}
struct FryPose {p:vec3f,n:vec3f}

// A lateral travelling wave grows towards the tail. Rotate the cross
// section with the tangent of the spine, including the paired fins.
fn swimSection(q:vec3f,n:vec3f,o:vec4f,a:vec4f,beat:vec4f)->FryPose{
  let stem=saturate(.434-q.z);
  let phase=a.w-7.63*stem;
  let wave=sin(phase);
  let power=.087+.087*beat.x;
  let strength=power*wave-.164*beat.y;
  let delta=strength*stem*stem+.012*sin(a.w+2.53);
  let slope=7.63*power*stem*stem*cos(phase)-2.*strength*stem;
  let axis=vec2f(1.,-slope)*inverseSqrt(1.+slope*slope);
  let body=vec3f(q.x*axis.x+delta,q.y,q.z+.087*delta*stem*wave+q.x*axis.y);
  let normal=vec3f(n.x*axis.x-n.z*axis.y,n.y,n.z*axis.x+n.x*axis.y);
  let cs=cos(a.xyz);
  let sn=sin(a.xyz);
  let right=vec3f(cs.x,0.,-sn.x);
  let ahead=vec3f(sn.x*cs.y,sn.y,cs.x*cs.y);
  let up=cross(ahead,right);
  let axes=mat3x3f(right*cs.z+up*sn.z,up*cs.z-right*sn.z,ahead);
  return FryPose(o.xyz+axes*(body*o.w),axes*normal);
}
@vertex fn shoalVertex(v:Minnow)->Flank{
  let a=swimSection(v.site,v.normal,v.centre,v.bearing,v.beat);
  let b=swimSection(v.site,v.normal,v.last,v.prior,v.trail);
  return Flank(f.clip*vec4f(a.p,1.),a.p,a.n,f.previous*vec4f(b.p,1.),v.site,vec4f(v.detail,v.beat.z));
}

@fragment fn silverScale(v:Flank)->LakeLife{
  let p=v.p;
  let eye=unit(f.eye.xyz-p);
  let s=submergedSun();
  let n=unit(v.n)*select(-1.,1.,dot(eye,v.n)>=0.);
  let q=v.local;
  let seed=v.detail.w;
  let top=smoothstep(.02,.084,q.y+.21*min(.0,q.z+.08));
  let belly=1.-smoothstep(-.087,.0,q.y);
  let stripe=1.-smoothstep(.009,.026,abs(q.y-.009-.005*sin(q.z*12.)));
  let steel=mix(vec3f(.386,.546,.53),vec3f(.637,.636,.391),seed*.816);
  let back=mix(vec3f(.032,.092,.078),vec3f(.113,.149,.043),seed);
  let band=stripe*smoothstep(-.416,-.349,q.z)*(1.-smoothstep(.201,.312,q.z));
  var paint=mix(mix(steel,vec3f(.804,.829,.714),belly),back,top);
  let rim=length(vec2f(q.z-.313,q.y-.018));
  let gill=abs(q.z-.218-.021*cos(23.7*q.y));
  let tail=length(vec2f(q.z+.332,q.y-.008));
  let size=clamp(.431*length(fwidth(q.yz)),.002,.041);
  let small=1.-smoothstep(.009,.031,size);
  let white=1.-smoothstep(.017,.024+size,rim);
  let pupil=1.-smoothstep(.009,.012+size,rim);
  let scale=sin(q.z*199.45+cos(181.*q.y)*1.044);
  let fin=v.detail.z>.5;
  var glint=1.;
  if(fin){
    let ray=.827+.173*cos(v.detail.x*41.4);
    paint=mix(vec3f(.086,.124,.063),vec3f(.301,.341,.172),v.detail.y)*ray;
    glint=.119;
  }else{
    paint*=1.+small*(.067*scale-.417*(1.-smoothstep(.003,.009+size,gill)));
    paint=mix(paint,vec3f(.069,.17,.181),.77*band);
    paint*=.37+.63*smoothstep(.008,.017+size,tail);
    paint=mix(paint,vec3f(.749,.519,.175),white);
    paint=mix(paint,vec3f(.006,.012,.015),pupil);
    glint=1.-.91*top-.28*belly-.47*band+.91*white;
  }
  let drift=ndcToUv(v.old.xy/max(.014,v.old.w))-v.h.xy/f.screen.xy;
  if(p.y>-.031){
    // Once clear of the crest, the rolling flank sees the low sun
    // directly. The dark back stays visible against a bright reflection.
    shadowPixel=v.h.xy;
    let vis=shadow(p,vec3f(0.,1.,0.),false);
    let light=sunColor()*vis;
    let up=vec3f(.286,.366,.461)*(.967+.56*n.y);
    let water=vec3f(.084,.122,.117)*(.7-.51*n.y);
    let silver=saturate(dot(n,unit(f.sun.xyz+eye)));
    let facet=(.443*pow(silver,9.)+1.617*pow(silver,57.))*max(.06,glint);
    let rim=pow(1.-saturate(dot(n,eye)),3.)*(.234+.689*glint);
    let side=saturate(.18+.82*dot(n,f.sun.xyz));
    let c=paint*(up+water+light*side/PI)+facet*light+rim*up;
    return LakeLife(vec4f(c,.955),vec4f(drift,v.old.w,.236));
  }
  let flux=sampleBeam(solarPatch(p,s),-p.y,.411).x;
  let light=shaftColour(s)*downwelling(-p.y,s.y)*flux;
  let side=.31+.69*abs(dot(n,s));
  let bounce=vec3f(.183,.247,.228)*(.96+.43*n.y);
  let mirror=saturate(dot(n,unit(s+eye)));
  let silver=(.583*pow(mirror,9.)+1.04*pow(mirror,51.))*max(.05,glint);
  let sky=.102*glint*pow(saturate(1.-dot(n,eye)),2.)*(1.+n.y);
  let c=throughWater(paint*(bounce+light*side/PI)+silver*light+sky*vec3f(.689,.823,.977),p);
  return LakeLife(vec4f(c,.955),vec4f(drift,v.old.w,.236));
}
