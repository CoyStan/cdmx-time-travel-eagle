// Bounded shader for drivers which interrupt compilation of the full
// material library. All coverage and geometry still use the common path.
// Filtered shadow maps, the directional light volume and bent normals
// keep the shade of a street attached to its actual walls and eaves.
fn simpleSun(p:vec3f,n:vec3f,bird:bool)->f32{
  let close=shadowCoord(2u,p,n,.017);
  let near=coverageWeight(close);
  var lit=0.;
  if(near>0.){
    lit=near*visibility(closeSun,close,.83);
    if(f.aperture.x>0.&&f.screen.z==1.){
      let q=(f.foreground*lightOffset(p,n,.00177)).xyz;
      let amount=(1.-smoothstep(5.3,8.,distance(f.focus.xyz,p)))*coverageWeight(q)*f.aperture.x;
      if(amount>.001){lit=mix(lit,near*visibility(foregroundSun,q,.84),amount);}
    }
  }
  if(near<1.){
    let mid=shadowCoord(1u,p,n,.061);
    let amount=coverageWeight(mid);
    var far=0.;
    if(amount>0.){far=visibility(midSun,mid,.78)*amount;}
    if(amount<1.){
      let q=shadowCoord(0u,p,n,.226);
      let local=coverageWeight(q);
      let valley=(f.valleySun*vec4f(p+n*1.06+f.sun.xyz*.85,1.)).xyz;
      let outer=textureSampleCompareLevel(fixedSun,lightFilter,ndcToUv(valley.xy),1,valley.z);
      let city=textureSampleCompareLevel(fixedSun,lightFilter,ndcToUv(q.xy),0,q.z);
      far+=(1.-amount)*mix(outer,city,local);
    }
    lit+=(1.-near)*far;
  }
  directSky=sunThroughCloud(p);
  let key=eagleSun();
  let q=(f.shadow[3]*vec4f(p+select(vec3f(0.),.0012*n*sign(dot(key,n))+.00071*key,bird),1.)).xyz;
  if(max(abs(q.x),abs(q.y))<1.&&q.z>=0.){
    let shape=visibility(pinionSun,vec3f(q.xy,min(.999999,q.z)),.831);
    lit*=mix(select(.0,.083,bird),1.,shape);
  }
  return lit*directSky;
}

fn shade(v:VS,g:Differentials)->vec3f{
  portableCoverage(v);
  let id=v.flags.x;let mode=v.flags.y&65535u;
  if(id==33u){return vec3f(3.6,1.72,.213)*v.color;}
  let ray=f.eye.xyz-v.p;
  let eye=unit(ray);
  let d=length(ray);
  var n=unit(v.n);
  let exposed=dot(n,eye)>=0.;
  if(!exposed){n=-n;}
  let bird=mode==1u;
  let feather=bird&&(id==26u||(id==9u&&v.uv.x<.875));
  let leaf=canopyMaterial(id)||id==16u||id==40u;
  let thin=feather||leaf||mode==5u||mode==16u||mode==14u;
  let span=paintWidth(id,mode);
  let dx=g.dx*span;let dy=g.dy*span;
  let det=sign(dx.x*dy.y-dy.x*dx.y);
  let t=unit((g.dpX*dy.y-g.dpY*dx.y)*det);
  let b=unit((g.dpY*dx.x-g.dpX*dy.x)*det);
  let layer=select(select(surfaceLayer(id),1u,id==62u||id==63u),25u,id==40u);
  var pigment=v.color;
  var rough=.83;
  var ao=1.;
  if(mode==10u){
    let face=select(v.rim.y,v.rim.x,exposed);
    ao=mix(.283+.717*face,1.,smoothstep(69.,149.,d));
  }
  var m=n;
  if(bird||mode==11u||mode==3u||mode==4u||mode==13u||mode==16u||mode==17u||mode==18u||mode==21u||mode==23u||mode==24u){
    let face=select(v.rim.yw,v.rim.xz,exposed);
    ao=mix(select(.208,.377,bird),1.,mix(face.x,face.y,.316));
  }
  if(id==30u){
    let q=v.p.xz+v.p.y*vec2f(.257,.463);
    let lod=clamp(log2(max(.25,d*.0121)),0.,7.);
    let rock=textureSampleLevel(atlas,repeatTex,q*.00584,27,lod-.54).rgb;
    let scrub=textureSampleLevel(atlas,repeatTex,q*.00321,28,lod-.94).rgb;
    let wild=mix(vec3f(.129,.098,.042),vec3f(.036,.061,.023),v.color.y);
    pigment=mix(wild*clamp(9.41*scrub.g,.34,1.63),rock*.78,smoothstep(.11,.57,1.-n.y));
    pigment=mix(pigment,vec3f(.746,.77,.79),smoothstep(4028.,4361.,v.uv.x));
  }else if(id==40u&&v.uv.x>7.5){
    let card=grovePlate(v.uv,dx,dy);
    let q=card.rgb/max(.099,card.a);
    m=groveDirection(v.n,q.xy);
    pigment*=.253+1.183*q.z;
  }else if(layer!=0u){
    let paint=textureSampleGrad(atlas,repeatTex,v.uv,i32(layer),dx,dy);
    pigment*=paint.rgb*reflectance(layer);
    if(leaf){pigment/=max(.223,paint.a);rough=.607;}
    var detail=-1;
    if(layer<=8u){detail=i32(layer);}
    if(layer>=17u&&layer<=20u){detail=i32(layer)+11;}
    if(layer==24u){detail=9;}
    if(layer>=27u){detail=i32(layer)-17;}
    if(id==65u){detail=37;}
    if(id==66u){detail=38;}
    if(id==70u){detail=-1;}
    if(feather){detail=select(32,35,id==26u);}
    if(detail>=0){
      let map=textureSampleGrad(surface,repeatTex,v.uv,detail,dx,dy);
      let y=select(-1.,1.,feather||layer>=35u||(layer>=17u&&layer<=24u));
      m=unit(n+1.54*(t*(map.x-.5)+y*b*(map.y-.5)));
      if(!feather){ao*=.34+.66*map.a;}
      rough=clamp(map.b,.264,1.);
    }
  }else if(id==36u){
    let pupil=length(v.uv);
    pigment=vec3f(.214,.078,.021)*smoothstep(.39,.487,pupil)*(1.-smoothstep(.81,.991,pupil))+.002;
    rough=.117;
  }else if(id==61u||id==52u){
    pigment*=.63+.51*noise(v.uv*vec2f(151.,83.));
  }
  if(bird||id==55u){
    let bottom=(1.-smoothstep(.194,.969,v.rim.z))*(1.-smoothstep(-.021,.147,v.rim.y));
    let wet=select(max(bottom,1.-smoothstep(.0,.117,v.p.y)),saturate(v.prior.z),bird);
    pigment*=1.-.29*wet;
    rough=mix(rough,.251,wet);
  }
  let sun=simpleSun(v.p,n,bird);
  let access=select(skyAccess(v.p,n),vec3f(1.,.13,.06),f.rift.x>.5);
  var sky=mix(vec3f(.175,.119,.083),vec3f(.307,.408,.541),m.y*.5+.5)*access.x+
          vec3f(1.,.698,.402)*(access.y*(.77-.38*m.y)+access.z*.16);
  let region=f.lightField.x*(1.-smoothstep(24.,34.,v.p.y))*(1.-smoothstep(661.,718.,max(abs(v.p.x),abs(v.p.z))));
  if(region>.001&&f.rift.x<.5){
    let offset=n*select(1.24,.347,bird||mode==11u||mode==3u||mode==10u)*f.lightField.w+vec3f(0.,.173,0.);
    sky=mix(sky,volumeSample(cityLight,((v.p+offset).xzy-IslandStart)/IslandSpan,m),region);
  }
  let h=unit(f.sun.xyz+eye);
  let nl=dot(m,f.sun.xyz);let nv=saturate(dot(m,eye));
  let alpha=max(.001,square(square(rough)));
  let spec=alpha/(PI*max(.000001,square(square(saturate(dot(m,h)))*(alpha-1.)+1.)));
  let fresnel=mix(.0347,1.,pow5(1.-saturate(dot(eye,h))));
  let film=min(4.,spec*fresnel/max(.235,4.*nv)) * saturate(nl*4.);
  let forward=pow5(saturate(dot(-eye,f.sun.xyz)));
  let transmission=select(.0,saturate(-nl)*(.18+.39*forward),thin);
  let sheen=select(.0,(.017+.096*pow5(1.-nv))*saturate(1.-abs(dot(h,b))*3.1),feather);
  let cosine=saturate((nl+select(.016,.19,thin))/select(1.016,1.19,thin));
  let reflected=sky*(.013+.081*pow5(1.-nv))*(1.-rough);
  var rgb=(pigment*sky*f.params.z+reflected)*ao+sunColor()*sun*
          ((pigment*(cosine+transmission)/PI+sheen)*(.42+.58*ao)+film);
  if(f.screen.z==1.&&d<236.){
    let size=select(select(.416,.082,thin||bird),-.103,id>=17u&&id<=20u);
    transfer=vec2u(pack4x8unorm(vec4f(sqrt(max(vec3f(0.),pigment)),.931)),
                   pack4x8snorm(vec4f(n,size)));
  }
  if(v.p.y<.26&&(usePrism()||f.focus.y<.22||f.dive.x>.001)){
    let sub=1.-smoothstep(-.07,.09,v.p.y);
    rgb=mix(rgb,rgb*downwelling(-v.p.y,.824)+.17*deepSky(-eye)*pigment,sub);
    if(f.screen.z!=2.&&f.eye.y<.09){
      let fog=exp(-extinction()*d*(1.-smoothstep(-.09,.09,f.eye.y))*sub);
      return mix(deepSky(-eye),rgb,fog);
    }
    return rgb;
  }
  let lit=aerial(rgb,-eye,d,(v.p.y+f.eye.y)*.5);
  if(id==30u&&f.rift.x>.5){
    // Let the low foothills disappear into the same haze as the skyline.
    return mix(lit,vec3f(.53,.512,.49),.76*(1.-smoothstep(0.,520.,v.p.y)));
  }
  return lit;
}
