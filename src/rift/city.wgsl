struct Ring { center:vec4f, axis:vec4f }
struct Flight {
  clip:mat4x4f, previous:mat4x4f, eye:vec4f, state:vec4f,
  pad:array<vec4f,2>, rings:array<Ring,6>
}
@group(0) @binding(0) var<uniform> f:Flight;
@group(0) @binding(1) var shadows:texture_depth_2d;
@group(0) @binding(2) var light:sampler_comparison;
struct V {
  @builtin(position) h:vec4f, @location(0) p:vec3f, @location(1) tint:vec3f,
  @location(2) @interpolate(flat) kind:i32, @location(3) uv:vec2f
}
struct Film { @location(0) color:vec4f, @location(1) motion:vec4f }
fn position(q:vec4i)->vec3f{return vec3f(q.xyz)*vec3f(.1,1./128.,.1);}
fn solar(p:vec3f)->vec3f{
  let ground=p.xz+p.y*vec2f(1.05,2.12);
  return vec3f((ground-vec2f(-140.,410.))/1840.,1.-p.y/140.);
}
@vertex fn shadowVertex(@location(0) q:vec4i)->@builtin(position) vec4f{return vec4f(solar(position(q)),1.);}
fn vertex(p:vec3f,c:vec3f,k:i32,uv:vec2f)->V{return V(f.clip*vec4f(p,1.),p,c,k,uv);}
@vertex fn city(@location(0) q:vec4i,@location(1) tint:vec4f)->V{
  return vertex(position(q),tint.rgb,q.w,vec2f(0.));
}
fn corner(i:u32)->vec2f{
  return array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1))[i%6u];
}
@vertex fn land(@builtin(vertex_index)i:u32)->V{
  let a=corner(i)*4200.;
  return vertex(vec3f(a.x,1.,a.y),vec3f(.668,.615,.541),0,a);
}
@vertex fn gate(@builtin(vertex_index)i:u32,@builtin(instance_index)j:u32)->V{
  let g=f.rings[j];
  let uv=corner(i)*1.22;
  let p=g.center.xyz+g.center.w*vec3f(uv.x*g.axis.x,uv.y,-uv.x*g.axis.y);
  return vertex(p,vec3f(1.),5,uv);
}
fn noise(p:vec2f)->f32{return fract(52.982*fract(dot(p,vec2f(.06711,.005837))));}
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
@fragment fn sunlit(v:V)->Film{
  let eye=f.eye.xyz-v.p;
  let dist=length(eye);
  let dir=normalize(eye);
  var n=normalize(cross(dpdy(v.p),dpdx(v.p)));
  if(dot(n,dir)<0.){n=-n;}
  let sun=normalize(vec3f(-1.05,1.,-2.12));
  let sh=solar(v.p+n*.14+sun*.28);
  let visible=textureSampleCompareLevel(shadows,light,sh.xy*vec2f(.5,-.5)+.5,sh.z-.0014);
  let ndl=max(0.,dot(n,sun));
  let high=max(.0,n.y);
  var albedo=v.tint*v.tint;
  var glow=vec3f(0.);
  let building=v.kind==1;
  let glass=v.kind==4;
  if(building||glass){
    let along=dot(v.p.xz,vec2f(n.z,-n.x));
    let uv=vec2f(along*1.65,(v.p.y-1.2)*1.188);
    let opening=abs(fract(uv)-.5);
    let seed=noise(floor(uv)+floor(v.p.xz*.1));
    let band=1.-smoothstep(90.,250.,dist);
    if(abs(n.y)<.4){
      let window=select(opening.x<.32&&opening.y<.27,opening.x<.481&&opening.y<.44,glass);
      let lit=select(0.,1.,window)*band;
      let reflection=reflect(-dir,n);
      let shade=mix(vec3f(.044,.079,.113),vec3f(.42,.618,.77),smoothstep(-.41,.36,reflection.y));
      albedo=mix(albedo,shade*(.62+.34*seed),lit*.88);
      glow+=lit*step(.926,seed)*vec3f(1.26,.563,.156);
      glow+=lit*pow(max(.0,dot(reflection,sun)),27.)*vec3f(4.,2.41,.898);
      albedo*=.69+.31*smoothstep(1.,4.,v.p.y);
    }else if(building){
      albedo=mix(albedo,vec3f(.474,.413,.365),.46);
      let grid=fract(v.p.xz*.69);
      albedo*=.78+.25*noise(floor(v.p.xz*.69))+.17*step(.94,max(grid.x,grid.y));
    }
  }
  if(v.kind==0){albedo*=.89+.19*noise(floor(v.p.xz*3.));}
  if(v.kind==2){albedo*=1.06+.44*noise(floor(v.p.xz*7.));}
  if(v.kind==7){
    if(length(v.uv*vec2f(3.54,1.))<.35){albedo=vec3f(.32,.15,.035);}
    glow=albedo*.47;
  }
  let ambient=vec3f(.25,.294,.41)*(.58+.48*high);
  let beam=vec3f(1.73,1.126,.61)*visible*ndl;
  var color=albedo*(ambient+beam)+glow;
  let air=vec3f(.53,.512,.49)+vec3f(.25,.1,.04)*pow(max(.0,dot(-dir,sun)),4.);
  color=mix(color,air,1.-exp(-dist*(.00116+.00123*smoothstep(320.,1150.,dist))));
  return film(v,color);
}
