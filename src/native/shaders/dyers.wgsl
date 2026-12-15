// Dye lots are picked once per owner, independent of the detail mesh.
// Most of the colour lives in a narrow border, sash or hanging end.
struct DyedPiece { uv:vec2f, dye:vec3f }

fn skein(choice:f32)->vec3f{
  let ash=vec3f(.443,.351,.258);
  let clay=vec3f(.482,.136,.062);
  let ochre=vec3f(.739,.395,.102);
  let faded=vec3f(.719,.602,.457);
  let teal=vec3f(.045,.216,.204);
  let night=vec3f(.051,.105,.158);
  let dark=vec3f(.261,.041,.024);
  let red=select(clay,dark,choice<-.721);
  let blue=select(night,teal,choice>-.115);
  let brown=select(ochre,ash,choice>.316);
  return select(select(red,blue,choice>-.423),select(brown,faded,choice>.508),choice>.136);
}

fn dress(actor:f32,coords:vec2f,amount:f32,tint:vec3f)->DyedPiece{
  let chart=u32(floor(coords.x/16.));
  var uv=vec2f(coords.x-16.*f32(chart),coords.y);
  let end=chart==3u||chart==4u;
  let skirt=chart==1u;
  let lower=chart==0u&&coords.x>5.;
  let lot=traits(actor+4147.);
  let other=traits(actor+19043.);
  let f=select(select(lot.x,lot.y,skirt||lower),other.z,end);
  let style=select(select(.0,1.,f>-.249),select(2.,3.,f>.812),f>.304);
  let cuff=chart==6u||chart==7u;
  if(cuff){
    uv.x=.426*uv.x+select(.177,.461,chart==7u);
    uv.y=1.-.426*(1.-uv.y);
  }
  // Warp count follows the width of the cut piece. Avoid pulling an
  // entire border into the small distance across the hanging ends.
  if(end){uv.x=uv.x*select(.137,.241,lot.z>0.)+.372+.28*lot.w;}
  // Turn an individual bolt and let the ends fall at different
  // heights. Side seams remain periodic. A plain blouse may carry a
  // different pair of bands from the wrap below.
  let mark=select(other.x,other.w,skirt||lower);
  let mirror=select(-1.,1.,mark>.0);
  let trim=select(.0,.119*smoothstep(.21,.96,other.y),!end);
  let st=select(uv.y,1.-uv.y,other.w>.46&&(!cuff||style==2.));
  uv.x=mirror*uv.x+.476*mark+.308*lot.z;
  uv.y=.25*(style+.007+.986*mix(trim,1.,st));
  let woven=skein(lot.z);
  var dye=mix(tint,woven,.054+.137*smoothstep(.611,.899,other.z));
  var load=saturate(.371+amount*.692+lot.w*.191);
  if(skirt||lower){
    dye=mix(woven,tint,.094+.143*smoothstep(.03,.712,other.w));
    load=select(clamp(.489+.413*lot.w,.092,.932),.821+.142*other.x,skirt);
  }
  if(end){
    dye=mix(skein(lot.w),tint,.271);
    load=.614+.263*lot.z+.106*other.z;
  }
  let fade=.969+.071*lot.y;
  let less=select(.0,.191,smoothstep(.247,.71,other.z)>.48&&style==3.);
  let rim=min(uv.y-floor(uv.y*4.)*.25,ceil(uv.y*4.)*.25-uv.y);
  let seam=1.-smoothstep(.002,.006,rim);
  let base=mix(vec3f(1.04,1.092,1.157),dye,saturate(load-less))*fade*(1.-.087*seam);
  return DyedPiece(uv,base);
}

fn binding(actor:f32,p:vec3f,amount:f32,tint:vec3f,color:vec3f)->vec3f{
  let q=traits(actor+4147.);
  let band=amount>.041&&amount<.082&&p.y>1.4;
  let cord=amount>.201&&amount<.251&&p.y>.77&&p.y<1.13;
  let base=color*mix(vec3f(1.),tint,amount);
  if(band||cord){
    let mulberry=traits(actor+3594.);
    let seen=skein(select(q.w,mulberry.z,band));
    let strength=select(.793,.627,band)+.163*q.y;
    let neutral=dot(color,vec3f(.429,.417,.154));
    let lift=select(1.859,1.141,band);
    let dyed=neutral*lift*(vec3f(.042)+1.326*seen);
    return mix(base,dyed,strength);
  }
  return base;
}

// The knot and belt stay attached. Only the free length and width vary.
fn tailor(actor:f32,p:vec3f,uv:vec2f)->vec3f{
  let k=u32(floor(uv.x/16.));
  if(k==0u||k==6u||k==7u){return p;}
  let q=traits(actor+57951.);
  let loose=smoothstep(.17,1.,uv.y);
  let end=k==3u||k==4u;
  let tunic=k==2u;
  let curtain=select(1.,1.-smoothstep(1.004,1.135,p.y),tunic);
  let weight=curtain*loose;
  let change=select(.056,.068,end)*q.w;
  let adjust=select(.042,.166,end)*q.y;
  let ripple=sin(27.*p.y+q.w*3.1+p.x*19.)+cos(19.*p.z+q.x*3.21+11.*p.x);
  let bias=select(.0,.023*q.z,end);
  let lateral=select(.0041,.0062,end)*q.w*ripple;
  let delta=vec3f(adjust*p.x+lateral+bias,change+q.z*p.x*.071+.0053*ripple,.0046*q.x+.0047*ripple);
  return p+weight*delta;
}
