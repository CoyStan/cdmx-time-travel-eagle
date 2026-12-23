struct Ring { center:vec4f, axis:vec4f }
struct Maps { broad:mat4x4f, top:mat4x4f }
@group(1) @binding(0) var<storage,read> models:array<Landmark>;
@group(1) @binding(1) var<uniform> rings:array<Ring,6>;
@group(1) @binding(2) var<uniform> maps:Maps;
@group(1) @binding(3) var broad:texture_depth_2d;
@group(1) @binding(4) var district:texture_depth_2d;
@group(1) @binding(5) var closeMap:texture_depth_2d;
@group(1) @binding(6) var roofs:texture_depth_2d;
@group(1) @binding(7) var light:sampler_comparison;
@group(1) @binding(8) var probes:texture_cube_array<f32>;
@group(1) @binding(9) var probeFilter:sampler;
struct V {
  @builtin(position) h:vec4f, @location(0) p:vec3f, @location(1) tint:vec3f,
  @location(2) @interpolate(flat) kind:i32, @location(3) uv:vec2f,
  @location(4) normal:vec3f, @location(5) @interpolate(flat) material:vec4f
}
struct Film { @location(0) color:vec4f, @location(1) motion:vec4f }
struct Opaque {
  @location(0) color:vec4f, @location(1) motion:vec4f,
  @location(2) transfer:vec2u, @location(3) coating:vec2u
}
fn vertex(p:vec3f,c:vec3f,k:i32,uv:vec2f)->V{
  return V(f.clip*vec4f(p,1.),p,c,k,uv,vec3f(0.),vec4f(0.,.8,0.,0.));
}
@vertex fn city(input:Packed)->V{
  var v=vertex(modelPoint(input.q),painted(input),select(input.q.w,input.q.w & 15,input.q.w>=0),vec2f(0.));
  if(input.q.w<0){
    let m=models[-input.q.w-1];
    v.normal=smoothNormal(input);
    v.material=vec4f(m.factors.xy,m.style.x,f32(input.detail.y));
  }
  return v;
}
fn corner(i:u32)->vec2f{
  return array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1))[i%6u];
}
@vertex fn land(@builtin(vertex_index)i:u32)->V{
  let a=corner(i)*8000.;
  return vertex(vec3f(a.x,1.,a.y),vec3f(.39,.34,.29),0,a);
}
@vertex fn gate(@builtin(vertex_index)i:u32,@builtin(instance_index)j:u32)->V{
  let g=rings[j];
  let uv=corner(i)*1.22;
  let p=g.center.xyz+g.center.w*vec3f(uv.x*g.axis.x,uv.y,-uv.x*g.axis.y);
  return vertex(p,vec3f(1.),5,uv);
}
@vertex fn traffic(@builtin(vertex_index)i:u32,@builtin(instance_index)j:u32)->V{
  let id=f32(j);
  let uv=corner(i);
  let w=select(1.,-1.,i%12u<6u);
  var q=vec3f(uv,w);
  if(i>=12u){q=select(q.yzx,q.zxy,i>=24u);}
  let lane=select(-1.,1.,j%2u==0u);
  let road=j<70u;
  let a=select(vec2f(23.,198.),vec2f(111.,545.),road);
  let b=select(vec2f(63.,432.),vec2f(389.,1074.),road);
  let axis=normalize(b-a);
  let side=vec2f(axis.y,-axis.x);
  let center=mix(a,b,fract(.618*id+lane*f.eye.w*select(.022,.009,road)));
  let pt=center+side*(lane*1.25+q.x*.24)+axis*q.z*.57;
  var p=vec3f(pt.x,1.43+q.y*.247,pt.y);
  var c=select(vec3f(.94,.91,.81),vec3f(.83,.152,.28),j%3u==0u);
  if(j==104u){
    p=vec3f(60.,7.5,-12.)+q*vec3f(.088,6.5,.088);
    c=vec3f(.71,.72,.68);
  }else if(j>104u){
    let u=(id-105.+q.x*.5+.5)/30.;
    p=vec3f(60.+6.3*u,12.+q.y*1.78-.58*u,-12.+q.z*.022+.64*u*sin(11.*u-f.eye.w*4.));
    c=select(vec3f(.02,.42,.29),vec3f(.97,.94,.86),j>=115u);
    if(j>=125u){c=vec3f(.91,.083,.17);}
    return vertex(p,c,7,vec2f(u-.5,q.y));
  }else if(j>=100u){
    var size=vec3f(.73,.69,8.);
    var off=vec3f(0.);
    if(j==101u){size=vec3f(8.,.142,1.23);off.z=1.;}
    if(j==102u){size=vec3f(3.,.13,.67);off.z=-6.;}
    if(j==103u){size=vec3f(.13,1.2,1.);off=vec3f(0.,1.,-6.);c=vec3f(.12,.23,.34);}
    let t=fract(f.eye.w*.013);
    p=vec3f(-487.+t*328.,218.-t*155.,970.-t*2540.)+off+q*size;
  }
  return vertex(p,c,6,uv);
}
fn film(v:V,c:vec3f)->Film{
  let prev=f.previous*vec4f(v.p,1.);
  let now=f.clip*vec4f(v.p,1.);
  let motion=(prev.xy/max(.01,prev.w)-now.xy/max(.01,now.w))*vec2f(.5,-.5);
  return Film(vec4f(c,1.),vec4f(motion,prev.w,1.));
}
@fragment fn gold(v:V)->Film{
  let r=length(v.uv);
  let d=abs(r-1.);
  let range=distance(v.p,f.eye.xyz);
  if(d>.102||range>390.){discard;}
  let angle=atan2(v.uv.y,v.uv.x);
  let a=angle+.14*f.eye.w;
  let cuts=abs(fract(a*7.64)-.5);
  let glyph=abs(fract(a*1.91)-.5);
  let rim=abs(d-.031);
  let inlay=rim<.009||cuts<.034||(glyph<.07&&d<.044);
  if(d>.055&&glyph>.041){discard;}
  var c=select(vec3f(.014,.009,.021),vec3f(5.,2.54,.37),inlay);
  c+=vec3f(2.6,1.,.081)*exp(-rim*107.);
  if(glyph<.033){c=vec3f(.54,3.,2.12);}
  return film(v,c);
}
fn pcf(map:texture_depth_2d,q:vec3f)->f32{
  let uv=ndcToUv(q.xy);
  let a=vec2f(.88,.37)/f32(textureDimensions(map).x);
  let b=vec2f(-a.y,a.x);
  return .25*(textureSampleCompareLevel(map,light,uv+a,q.z)+textureSampleCompareLevel(map,light,uv-a,q.z)
    +textureSampleCompareLevel(map,light,uv+b,q.z)+textureSampleCompareLevel(map,light,uv-b,q.z));
}
fn margin(q:vec3f)->f32{
  return 1.-smoothstep(.88,.99,max(abs(q.x),abs(q.y)));
}
fn sunlight(p:vec3f,n:vec3f)->f32{
  let offset=n*(1.-.75*abs(dot(f.sun.xyz,n)))+f.sun.xyz*.62;
  let a=(f.shadow[2]*vec4f(p+.049*offset,1.)).xyz;
  let b=(f.shadow[1]*vec4f(p+.143*offset,1.)).xyz;
  let c=(maps.broad*vec4f(p+1.12*offset,1.)).xyz;
  let near=margin(a);let mid=margin(b);
  var direct=0.;
  if(near>0.){direct=pcf(closeMap,a)*near;}
  if(near<1.&&mid>0.){direct+=(1.-near)*mid*pcf(district,b);}
  if(mid<1.&&near<1.){direct+=(1.-near)*(1.-mid)*mix(1.,pcf(broad,c),margin(c));}
  return direct*sunThroughCloud(p);
}
// Sample the local horizon in two rings. A normal offset keeps a wall
// from occluding itself, while retaining deep eaves and narrow courtyards.
fn openness(p:vec3f,n:vec3f,dist:f32)->f32{
  if(dist>380.||p.y>65.){return 1.;}
  var sum=0.;
  let normal=n.xz;
  for(var i=0;i<8;i++){
    let radius=select(1.45,5.7,i>=4);
    let d=array<vec2f,4>(vec2f(1,0),vec2f(-1,0),vec2f(0,1),vec2f(0,-1))[i%4];
    let ray=(d+normal*1.32)*radius;
    let q=(maps.top*vec4f(p.x+ray.x,p.y,p.z+ray.y,1.)).xyz;
    if(any(abs(q.xy)>vec2f(1.))){continue;}
    let uv=vec2i(ndcToUv(q.xy)*vec2f(textureDimensions(roofs)));
    let h=(q.z-textureLoad(roofs,uv,0))*128.;
    sum+=smoothstep(.06*radius,1.4*radius,h);
  }
  return 1.-.085*sum*(1.-smoothstep(240.,380.,dist));
}
fn environment(p:vec3f,r:vec3f,rough:f32)->vec3f{
  let d=normalize(vec3f(r.x,max(.036,r.y),r.z));
  let sky=daylightSky(d,0.);
  let ground=mix(vec3f(.15,.106,.075),vec3f(.52,.405,.303),1.+min(0.,r.y));
  let background=mix(ground,sky,smoothstep(-.06,.105,r.y));
  let index=select(0,select(1,2,p.z>1450.),p.z>625.);
  let origin=array<vec3f,3>(vec3f(26,17,201),vec3f(359,29,1008),vec3f(-24,14,1827))[index];
  // Project to a local box so the reflected street moves during a bank.
  let delta=p-origin;
  let unitRay=select(vec3f(-1.),vec3f(1.),r>=vec3f(0.));
  let edge=(vec3f(95.,75.,95.)-unitRay*delta)/max(abs(r),vec3f(.0001));
  let t=max(.1,min(edge.x,min(edge.y,edge.z)));
  let parallax=1.-smoothstep(42.,82.,length(delta));
  let path=mix(r,normalize(delta+r*t),parallax);
  let hit=textureSampleLevel(probes,probeFilter,path,index,clamp(rough*6.-.36,0.,5.));
  let weight=1.-smoothstep(110.,410.,length(delta));
  return mix(background,hit.rgb+background*(1.-hit.a),weight);
}
fn ridge(uv:vec2f,w:vec2f,edge:vec2f)->f32{
  let q=abs(fract(uv)-.5);
  let coverage=1.-smoothstep(edge-w,edge+w,q);
  return coverage.x*coverage.y;
}
fn hexJoint(st:vec2f,aa:f32)->f32{
  let unitCell=vec2f(1.,1.73205);
  let a=fract(st/unitCell)-.5;
  let b=fract(st/unitCell+.5)-.5;
  let p=abs(select(b,a,dot(a*unitCell,a*unitCell)<dot(b*unitCell,b*unitCell))*unitCell);
  return smoothstep(.454-aa,.498+aa,max(dot(p,vec2f(.5,.866025)),p.x))*(1.-smoothstep(.22,.63,aa));
}
@fragment fn sunlit(v:V)->Opaque{
  let eye=f.eye.xyz-v.p;
  let dist=length(eye);
  let dir=unit(eye);
  let dx=dpdx(v.p);let dy=dpdy(v.p);
  let pixel=max(length(dx),length(dy));
  let hero=v.kind<0;
  let style=i32(v.material.z);let panel=i32(v.material.w);
  var face=unit(cross(dy,dx));
  if(dot(face,dir)<0.){face=-face;}
  var n=face;
  if(hero&&dot(v.normal,v.normal)>.01){
    n=unit(v.normal);
    if(dot(n,face)<0.){n=-n;}
  }
  let sun=f.sun.xyz;
  let horizon=openness(v.p,face,dist);
  let access=sunlight(v.p,face);
  let up=saturate(n.y);
  // A changing per-triangle tangent makes distant rooms flicker. Use the
  // dominant axis for planar coordinates, including the matching view offset.
  let tangent=select(vec2f(0.,1.),vec2f(1.,0.),abs(face.z)>abs(face.x));
  let along=dot(v.p.xz,tangent);
  let planar=select(vec2f(along,v.p.y-1.2),v.p.xz,abs(face.y)>.66);
  let jitter=hash(floor(v.tint.rg*183.));
  let detail=1.-smoothstep(.14,.84,pixel);
  let fine=1.-smoothstep(.018,.18,pixel);
  let veins=noise(planar*1.9);
  let grain=noise(planar*13.)-.5;
  let tiny=hash(floor(planar*59.))-.5;
  let bumps=vec3f(grain,tiny,noise(planar*8.71+38.)-.5);
  let stone=v.kind==0||hero||v.kind==1;
  let tower=style==2||style==6||style==7;
  let soumaya=style==5&&panel==2;
  let copper=style==3&&panel==2&&v.tint.r>1.45*v.tint.g;
  let trim=hero&&panel==2;
  let window=hero&&panel==1;
  let planting=hero&&v.tint.g>max(v.tint.r,v.tint.b)*1.18&&(panel==0||panel==4||panel==-2);
  var pigment=v.tint;
  var rough=v.material.y;
  var metal=v.material.x;
  var pane=0.;
  var emission=vec3f(0.);
  var cavity=1.;
  var bump=.045;
  if(stone){
    rough=clamp(.41*rough+.533,.48,.95);
    metal*=.12;
    let porous=style==8||v.kind==1||panel==4;
    if(porous&&v.tint.r>v.tint.g*1.36){pigment*=vec3f(.87,.65,.58);}
    if(style==6&&panel==0){pigment*=vec3f(.86,.88,.93);}
    let tone=select(vec3f(1.025,.98,.94),vec3f(1.03,.90,.81),porous);
    pigment*=tone*(.955+.09*veins+.19*grain*detail+.16*tiny*fine);
    bump=select(.099,.19,porous);
    if(v.kind==0||abs(face.y)>.75){
      let uv=planar*select(1.19,.57,v.kind==1)*vec2f(1.,1.62);
      let aa=vec2f(clamp(pixel*.93,.002,.37));
      let cell=ridge(uv,aa,vec2f(.481));
      let joint=(1.-cell)*(1.-smoothstep(.18,.54,pixel));
      cavity*=1.-.43*joint;
      pigment*=.973+.15*(hash(floor(uv))-.5)*detail;
      if(v.kind==1){
        pigment=mix(pigment,vec3f(.34,.293,.252),.52);
        let rim=ridge(uv,aa,vec2f(.322,.385));
        pigment*=.84+.17*rim;
      }
    }
  }
  if(v.kind==1&&abs(face.y)<.45){
    let uv=planar*vec2f(1.28+jitter*.47,1.18);
    let w=vec2f(clamp(pixel*1.04,.005,.48));
    let panelSize=vec2f(.25+.104*jitter,.266);
    let fade=1.-smoothstep(115.,310.,dist);
    pane=ridge(uv,w,panelSize)*fade;
    let bevel=ridge(uv,w,panelSize+.047)*fade;
    cavity*=1.-.49*bevel;
    pigment*=.79+.21*smoothstep(1.,5.,v.p.y);
    pigment*=1.-.21*(1.-smoothstep(.0,.085,fract(uv.y)))*detail;
    emission+=pane*step(.942,hash(floor(uv)+jitter))*vec3f(1.05,.425,.103);
  }
  if(window){
    let uv=planar*vec2f(2.25,1.04);
    let w=vec2f(clamp(pixel*1.32,.01,.34));
    let opening=ridge(uv,w,vec2f(.474,.45));
    let view=vec2f(dot(dir.xz,tangent),dir.y)/max(.27,dot(dir,n));
    let inside=uv+.27*view;
    let slats=ridge(inside,w,vec2f(.458,.33));
    let room=hash(floor(uv*vec2f(.34,1.)));
    let slab=1.-smoothstep(.0,.14,fract(uv.y));
    pane=mix(1.,opening,detail*.84);
    if(!tower){pane*=.72;}
    rough=mix(.37,.135+.06*jitter,pane);
    bump=.009;
    pigment*=.34+.24*slats;
    cavity*=1.-.43*slab*detail;
    emission+=step(.86,room)*slats*pane*vec3f(.94,.404,.118)*detail;
    n=unit(n+vec3f(.006,0.,-.005)*sin(uv.x*3.14)*detail);
  }
  if(trim||soumaya){
    metal=select(.84,.972,soumaya);
    rough=select(.293,.168,soumaya);
    bump=.027;
    if(soumaya){
      let st=planar*8.;
      let seam=hexJoint(st,pixel*5.);
      pigment=mix(pigment,vec3f(.79,.825,.861),.65)*(1.-.48*seam);
      rough+=.24*seam;
    }else if(style==4){
      pigment=select(vec3f(.63,.297,.092),vec3f(1.,.63,.127),v.tint.r>v.tint.b*1.6);
      rough=.204;
    }else if(style==3){
      pigment=mix(v.tint,vec3f(.95,.383,.076),select(.27,.4,copper));
      rough=.242;
    }
  }
  if(hero&&panel==3){
    emission+=v.tint*vec3f(1.8,1.06,.63);
    rough=.48;
  }
  if(planting){
    rough=.91;metal=0.;bump=.23;
    pigment*=.84+.35*grain;
  }
  if(v.kind==8){
    pigment=vec3f(.106,.111,.118)*(.84+.27*veins+.37*grain*detail+.61*tiny*fine);
    rough=.84;bump=.26;
  }
  if(v.kind==10){rough=.121;pane=.56;bump=.056;}
  if(v.kind==2){
    let canopy=v.p.xz+v.p.y*vec2f(.66,-.71);
    let leaf=mix(noise(canopy*2.7),hash(floor(canopy*9.)),.56*fine);
    let crown=saturate(.52+face.y*.48);
    pigment*=.31+.65*leaf+.4*crown;
    pigment=mix(pigment,vec3f(.17,.204,.095),.18*smoothstep(80.,420.,dist));
    n=unit(n+vec3f(grain,.39,tiny)*.72);
    emission+=pigment*vec3f(.44,.51,.19)*max(0.,-dot(n,sun))*access;
    cavity*=.64+.33*crown;bump=.55;
  }
  if(v.kind==7){
    if(length(v.uv*vec2f(3.54,1.))<.35){pigment=vec3f(.32,.15,.035);}
    pigment=pow(pigment,vec3f(1.32))*.67;
    emission=pigment*.19;
  }
  // Project micro relief onto the actual surface, filtering subpixel features.
  n=unit(n+(bumps-n*dot(bumps,n))*bump*detail);
  let variance=max(dot(dpdx(n),dpdx(n)),dot(dpdy(n),dpdy(n)));
  let shine=mix(rough,select(.21,rough,window),pane);
  let alpha=sqrt(clamp(pow(clamp(shine+grain*.048*detail,.085,1.),4.)+min(.15,.18*variance),.00039,1.));
  let nv=max(.023,dot(n,dir));
  let nl=max(.0,dot(n,sun));
  let h=unit(dir+sun);let nh=saturate(dot(n,h));
  let vh=saturate(dot(dir,h));
  let a2=alpha*alpha;
  let D=a2/(PI*square(1.+(a2-1.)*nh*nh));
  let visibility=.5/max(.001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  let f0=mix(vec3f(mix(.037,.141,pane)),pigment,metal);
  let F=f0+(1.-f0)*pow5(1.-vh);
  let directSpec=F*min(12.,D*visibility);
  let key=sunSpectrum()*f.params.y*access*nl;
  let diffuse=pigment*(1.-metal)*(1.-.82*pane);
  let upper=mix(vec3f(.215,.288,.395),vec3f(.467,.565,.716),up);
  let bounce=vec3f(.253,.148,.077)*(.82-.58*up)*(.47+.53*access);
  let indirect=(upper*horizon+bounce)*f.params.z*cavity;
  var radiance=diffuse*(indirect+key*(1.-F)/PI)+directSpec*key+emission;
  if(pane>.025||metal>.29){
    let r=reflect(-dir,n);
    let fresnel=f0+(max(vec3f(1.-shine),f0)-f0)*pow5(1.-nv);
    let reflection=environment(v.p,r,shine);
    let tint=select(vec3f(1.),mix(vec3f(.63,.86,1.),vec3f(.82,.96,1.),jitter),tower);
    radiance+=reflection*tint*fresnel*mix(pane,1.,metal)*(.64+.36*horizon)*(1.-.35*shine);
  }
  // A low layer of urban aerosols softens the city at the valley edge.
  // Native airlight still resolves the shafts and sunlit cloud shadows.
  let valley=vec3f(.405,.443,.497)+sunSpectrum()*.039*pow(saturate(dot(-dir,sun)),4.);
  let dust=(.00032+.00168*smoothstep(115.,1050.,dist))*(1.-smoothstep(45.,210.,v.p.y));
  let veil=1.-exp(-max(0.,dist-22.)*dust*(.64+f.air.z));
  let outColor=aerial(mix(radiance,valley,veil),-dir,dist,(f.eye.y+v.p.y)*.5);
  let motion=film(v,outColor).motion;
  let transfer=vec2u(pack4x8unorm(vec4f(sqrt(saturate(diffuse)),.85)),pack4x8snorm(vec4f(n,.4)));
  return Opaque(vec4f(outColor,.866),vec4f(motion.xyz,0.),transfer,vec2u(0));
}
