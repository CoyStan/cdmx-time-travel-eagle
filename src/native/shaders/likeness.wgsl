// Shape variation is keyed by the same permanent actor number in every
// view. Face, teeth, eyes, brows, ears, hair and bands all travel through
// the same continuous field. No duplicated geometry or extra bones.
fn traits(person:f32)->vec4f{
  var x=(u32(person)+3u)*vec4u(747796405u,2246822519u,3266489917u,668265263u);
  x=(x^(x>>vec4u(16u)))*vec4u(1376312589u,1664525u,1013904223u,2654435761u);
  return vec4f(x^(x>>vec4u(13u)))*4.65661287e-10-1.;
}
struct Profile { p:vec3f, n:vec3f }
fn individual(v:vec3f,n:vec3f,person:f32)->Profile{
  let q=traits(person);
  let lengthwise=q.x;let breadth=q.y;
  let head=smoothstep(-.087,-.035,v.y)*(1.-smoothstep(.116,.168,abs(v.x)));
  let jaw=1.-smoothstep(-.044,.029,v.y);
  let dome=smoothstep(.059,.132,v.y);
  let forward=smoothstep(.042,.092,v.z);
  let middle=1.-smoothstep(.017,.058,abs(v.x));
  let bridge=(1.-smoothstep(.006,.03,abs(v.x)))*forward*(1.-smoothstep(.012,.045,abs(v.y-.009)));
  let cheek=forward*(1.-smoothstep(.013,.044,abs(v.y-.016)))*(1.-middle);
  let lip=forward*middle*(1.-smoothstep(.008,.028,abs(v.y+.029)));
  let orbit=forward*smoothstep(.008,.031,v.y)*(1.-smoothstep(.053,.075,v.y));
  let width=.081*breadth-.024*lengthwise+.089*q.z*jaw+.033*q.w*cheek+.048*q.z*orbit;
  let depth=.038*q.w-.043*q.y*jaw+.019*q.x*dome;
  let height=.058*lengthwise-.017*breadth-.041*q.w*jaw+.019*q.z*dome;
  let scale=vec3f(1.)+head*vec3f(width,height,depth);
  // The axis of the bridge, lower lip and chin do not align perfectly.
  let asym=.00184*q.z*bridge-.00157*q.w*jaw-.00114*q.y*lip;
  let rise=.021*q.w*v.x*forward+.0021*q.z*middle*lip-.0016*q.w*orbit;
  let relief=.0057*q.x*bridge+.0034*q.z*cheek-.0031*q.y*lip+.0028*q.w*jaw;
  var normal=n/scale;
  normal.x-=head*.021*q.w*n.y*forward;
  return Profile(v*scale+vec3f(asym,rise,relief)*head,normal);
}
fn complexion(person:f32)->vec3f{
  let q=traits(person+2749.);
  let depth=1.+.191*q.x+.043*q.z;
  let warm=.059*q.y+.019*q.x;
  let gold=.073*q.w;
  return depth*vec3f(.946+warm*.23,.948-warm*.54+gold*.18,.981-warm*.67-gold);
}
// The iris in the source mesh is recessed. Use the curved front of the
// eye for its sky reflection, with a smooth transition to the sclera.
fn cornea(rel:vec3f,centre:vec3f,n:vec3f)->vec3f{
  let offset=rel-centre;
  let lens=normalize(vec3f(offset.xy,sqrt(max(.000016,.00793*.00793-dot(offset.xy,offset.xy)))));
  let rim=smoothstep(.0054,.0093,length(offset.xy));
  return normalize(mix(lens,n,rim));
}

// The two lids have slightly different clear apertures on a neutral
// mesh. Centre within that frame, leaving the top of the iris covered.
fn alignGaze(horizontal:f32,vertical:f32,side:f32)->vec2f{
  return vec2f(side*horizontal+.0068,vertical-.0104*side);
}
