// Only thin the intervening foliage in the chase view. Keep the limb,
// the falling leaves and everything on the far side of the bird intact.
// Use a material-space threshold so strands move with their parent spray.
fn inTheWay(v:VS,d:f32)->bool{
  if(f.screen.z!=1.||f.chase.x==0.||d>13.){return false;}
  let id=v.flags.x;
  if(id!=16u&&!canopyMaterial(id)&&id!=15u){return false;}
  let boom=f.eagle.xyz-f.eye.xyz;
  let rel=v.p-f.eye.xyz;
  let len=max(.01,length(boom));
  let depth=dot(rel,boom)/len;
  if(depth>len+.29){return false;}
  let side=rel-boom*(depth/len);
  let along=depth/len;
  let opening=.432+.736*along;
  let border=length(side)+1.77*max(0.,depth-len+.22);
  let spray=noise(v.uv*vec2f(19.7,26.1));
  return border<opening*(.736+.641*spray);
}
// Evaluate coverage independently of the expensive material response.
// The same rules, including stochastic sample positions, are used for
// alpha-tested single-pass and split depth/lighting draws.
fn selvage(uv:vec2f,d:f32)->f32{
  let u=uv.x-2.;
  let curve=vec2f(u*6.,uv.y*211.+sin(27.*uv.y+4.38*u));
  let offset=noise(curve*vec2f(1.,.257))*.024+noise(curve)*.033;
  let growth=smoothstep(.009,.066,u-offset);
  let far=smoothstep(2.45,8.,d);
  return mix(growth,smoothstep(.009,.063,u-offset*.536),far);
}
fn opacity(id:u32,mode:u32,uv:vec2f,d:f32,p:vec2f)->f32{
  if(id==40u){return .182+.211*(1.-smoothstep(251.,1314.,d));}
  if(id==70u){
    // A single texel represents a measured area within one of the
    // orthogonal slices. Preserve the silhouette as that area shrinks.
    return mix(.325,.197,smoothstep(438.,1310.,d))+.074*(ig(p+f.sun.w%16.)-.5);
  }
  if(id==65u){
    // Sparse feathery tips shrink sooner than the broad crowns. Account
    // for the area of the individual blades under the mip filter.
    let reed=uv.y>.667;
    let cut=mix(.405,select(.136,.187,reed),smoothstep(12.,99.,d));
    return cut+.038*(ig(p+f.sun.w%16.)-.5);
  }
  if(id==25u){
    let broad=uv.y<.25||uv.y>.75;
    let minimum=select(.135,.119,broad);
    // Preserve area under the mip filter when a spray becomes smaller
    // than its leaves were in the foreground. Hold a quiet silhouette.
    return mix(.389,minimum,smoothstep(19.,137.,d))+(ig(p+f.sun.w%16.)-.5)*.049;
  }
  if(id==22u&&(uv.x>.5||uv.y>.5)){
    // At portrait distances the individual hairs are resolved. Keep
    // the base of a brow continuous, with a much smaller temporal band
    // than at its subpixel ends. Lash roots have their own threshold.
    let deviation=ig(p+f.sun.w%16.)-.5;
    let far=smoothstep(2.1,7.,d);
    let interior=select(1.-uv.x,uv.x-.5,uv.y<.25);
    let root=1.-smoothstep(.003,.106,interior);
    let lower=mix(.321+.103*root,.254,far);
    return select(lower,.396+.068*far,uv.y>.5)+deviation*(.087+.193*far);
  }
  if(id==21u){
    let cover=1.-smoothstep(5.18,8.73,d);
    let soft=smoothstep(2.48,6.57,d);
    let cut=mix(.418,.513,soft)+(.147+.63*soft)*(ig(p+f.sun.w%16.)-.5);
    return cut/max(.001,cover);
  }
  return select(.42,.31,mode==5u);
}
// Keep the close blades as silhouettes. Reduce edge-on spray cards as
// that real geometry comes into range. No change to the forest shadow,
// the water reflection or geometry beyond the eagle.
fn sprayOpacity(id:u32,mode:u32,uv:vec2f,d:f32,screen:vec2f,p:vec3f,g:vec3f)->f32{
  var cut=opacity(id,mode,uv,d,screen);
  if(mode!=10u||d>15.||id!=25u){return cut;}
  {
    let angle=abs(dot(unit(g),unit(p-f.eye.xyz)));
    let edge=1.-smoothstep(.078,.397,angle);
    let thin=1.-smoothstep(5.6,15.,d);
    // Thin the edge-on interior cards first. At an acute angle an
    // entire branch would otherwise read as one long opaque stripe.
    let group=noise(uv*vec2f(48.,31.));
    cut+=thin*(.115+edge*(.66+.26*group));
    cut+=(1.-smoothstep(1.47,6.93,d))*.653*smoothstep(.36,.817,group);
  }
  if(f.screen.z==1.&&d<7.){
    let line=f.eagle.xyz-f.eye.xyz;
    let u=dot(p-f.eye.xyz,line)/max(.001,dot(line,line));
    let radius=distance(f.eye.xyz+u*line,p);
    let opening=smoothstep(.379,1.035,abs(u-.87)*.872+radius);
    let gap=(1.-opening)*(1.-smoothstep(.763,1.047,u))*smoothstep(.71,2.21,length(line));
    // Thin a branch along its own growing pattern. Pixel-space
    // stippling here would sit on top of the moving bird and water.
    if(u>0.&&gap>.012){
      let group=noise(uv*vec2f(49.,37.));
      cut+=.791*smoothstep(.037,.809,gap+.357*(group-.5));
    }
  }
  return cut;
}
@fragment fn fibreTest(v:VS){checkCoverage(v);}
fn checkCoverage(v:VS){
  let id=v.flags.x;
  let uv=v.uv;
  let d=distance(f.eye.xyz,v.p);
  let span=paintWidth(id,v.flags.y);
  let dx=dpdx(uv)*span;let dy=dpdy(uv)*span;
  let normal=cross(dpdx(v.p),dpdy(v.p));
  if(f.screen.z==2.&&lakeSide(v.p.y)<0.){discard;}
  if(inTheWay(v,d)){discard;}
  if(id==61u){
    let mass=straw(uv,max(abs(dx.x),abs(dy.x))).x*v.rim.x;
    if(mass<.408+.118*ig(v.h.xy+f.sun.w%16.)){discard;}
  }else if(id==52u){
    if(uv.x>1.67&&selvage(uv,d)<ig(v.h.xy+f.sun.w%16.)){discard;}
  }else{
    if(id==40u&&uv.x>7.5){
      if(grovePlate(uv,dx,dy).a<.244){discard;}
      return;
    }
    let layer=select(surfaceLayer(id),25u,id==40u);
    if(layer!=0u){
      let a=textureSampleGrad(atlas,repeatTex,uv,i32(layer),dx,dy).a;
      if(a<sprayOpacity(id,v.flags.y,uv,d,v.h.xy,v.p,normal)){discard;}
    }
  }
}
