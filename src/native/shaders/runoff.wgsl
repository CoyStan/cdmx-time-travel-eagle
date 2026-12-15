// Short-lived films rise with the trailing edges. Recover the positions
// from the same crossing record for the eye and previous exposure. Each
// strip narrows as the endpoints separate. Its neck drains into threads.
struct Rivulet {
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) prior:vec4f,
  @location(2) st:vec2f,
  @location(3) @interpolate(flat) flow:vec4f,
}
fn streamLine(d:Particle,salt:vec2f,t:f32,h:f32)->vec3f{
  let v=d.style.xyz;
  let speed=length(v);
  let drag=4.21+2.87*salt.x;
  let step=(1.-exp(-drag*t))/drag;
  let ballistic=step*v-vec3f(.0,9.81*(t-step)/drag,.0);
  let detach=smoothstep(.014,.078+salt.y*.027,t);
  let top=mix(d.p.xyz,d.v.xyz+ballistic*(.758+.197*salt.y),detach);
  let strength=abs(d.style.w);
  let base=d.v.xyz+ballistic*(.037+.172*salt.x+.049*strength);
  let axis=v/max(.01,speed);
  let spun=unit(vec3f(axis.z-.31,.0,.462-axis.x));
  let spring=sin(2.49*h+4.91*salt.x+4.61*t);
  let warp=.083+.046*spring+.054*salt.y;
  let bow=-.071*(.72+salt.x)*min(1.,t*14.);
  let edge=h*(1.-h)*min(.89,t*speed);
  return mix(base,top,h)+edge*(spun*warp+vec3f(.0,bow,.0));
}
fn lineWidth(d:Particle,salt:vec2f,t:f32,h:f32)->f32{
  let pull=length(d.style.xyz)*t;
  let base=.0063+.0096*salt.y;
  let end=.316+.87*h*h+.51*exp(-21.*h);
  let plump=1.+.281*sin(11.7*h+salt.x*13.71+47.*t);
  return base*(.424+.636*abs(d.style.w))*end*plump*inverseSqrt(1.+pull*6.3);
}
fn linePoint(k:u32,salt:vec2f,when:f32,h:f32,x:f32,thin:bool)->vec3f{
  let d=particles[k];
  let age=clamp(when-d.v.w,.0,.25);
  let p=streamLine(d,salt,age,h);
  if(!thin){return p;}
  let w=lineWidth(d,salt,age,h);
  let dir=unit(streamLine(d,salt,age,h+.017)-p);
  let across=unit(cross(dir,p-f.eye.xyz));
  return p+x*w*across;
}
@vertex fn pullFilm(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->Rivulet{
  var v:Rivulet;
  v.h=vec4f(-2.,-2.,0.,1.);
  let base=arrayLength(&particles)-128u;
  let current=base+i*2u;
  let d=particles[current];
  let now=f.eye.w;
  let age=now-d.v.w;
  let thread=j<42u;
  let seed=hash(vec2f(f32(i),83.08));
  let life=.096+.052*seed;
  if(age<.00027||age>life||abs(d.style.w)<.003){return v;}
  var end=current;
  var power=abs(d.style.w);
  if(!thread){
    if(d.style.w<=.0||i==63u){return v;}
    end+=2u;
    let other=particles[end];
    let t=now-other.v.w;
    if(t<.00027||t>.085||abs(other.style.w)<.003){return v;}
    if(abs(t-age)>.021||distance(d.p.xyz,other.p.xyz)>.208||distance(d.v.xyz,other.v.xyz)>.253){return v;}
    power=min(power,abs(other.style.w))*smoothstep(.0,.013,t)*(1.-smoothstep(.028,.085,age));
  }
  let corner=array<vec2f,6>(vec2f(.0,.0),vec2f(1.,.0),vec2f(1.,1.),vec2f(.0,.0),vec2f(1.,1.),vec2f(.0,1.))[j%6u];
  let h=(f32((j/6u)%7u)+corner.y)/7.;
  let k=select(current,end,corner.x>.5);
  let salt=vec2f(hash(vec2f(f32(k-base),3.11)),hash(vec2f(f32(k-base),.257)));
  let x=corner.x*2.-1.;
  let position=linePoint(k,salt,now,h,x,thread);
  let prior=particles[k+1u];
  let old=select(position,linePoint(k+1u,salt,now-f.screen.w,h,x,thread),prior.v.w==particles[k].v.w);
  let fade=smoothstep(.0008,.009,age)*(1.-smoothstep(.46*life,life,age));
  v.h=f.clip*vec4f(position,1.);
  v.p=position;
  v.prior=f.previous*vec4f(old,1.);
  // The sheet spans several stations. The material coordinate keeps
  // increasing across its triangles, while each filament has its own
  // centre and independent winding.
  let across=select(f32(i)+corner.x,x,thread);
  let family=hash(vec2f(floor(f32(i)/26.),18.376));
  v.st=vec2f(across,h);
  v.flow=vec4f(power*fade,age,select(family,seed,thread),select(.0,1.,thread));
  return v;
}
@fragment fn waterStrand(v:Rivulet)->Mist{
  shadowPixel=v.h.xy;
  let eye=unit(f.eye.xyz-v.p);
  let thread=v.flow.w>.0;
  let surface=unit(cross(dpdx(v.p),dpdy(v.p)));
  let face=select(-surface,surface,dot(eye,surface)>.0);
  let axis=unit(dpdx(v.p)*dpdy(v.st.x)-dpdy(v.p)*dpdx(v.st.x));
  let side=unit(cross(eye,axis));
  let cord=unit(face*sqrt(max(.0,1.-v.st.x*v.st.x))+side*v.st.x);
  let h=v.st.y;
  let age=v.flow.y;
  let seed=v.flow.z;
  let sheared=v.st*vec2f(select(2.61,1.4,thread),7.7+18.6*age)+17.34*seed;
  let eddy=noise(sheared);
  let neck=noise(sheared*2.75+vec2f(.327,eddy*1.129));
  let cell=noise(sheared*5.68+neck+1.61*seed);
  let grain=eddy*.431+neck*.313+cell*.256;
  let loose=smoothstep(.014,.091,age);
  let joints=pow(abs(h-.581)*1.67,2.);
  let intact=smoothstep(.192,.589,grain+.18*joints-.419*loose);
  let breakup=smoothstep(.308,.57,grain+.09*(h-.53)-.641*loose);
  let fibers=1.-smoothstep(.653,1.,abs(v.st.x));
  let mask=select(breakup,fibers*intact,thread);
  let weight=v.flow.x*mask;
  if(weight<.003){discard;}
  let perturb=vec3f(eddy,neck,cell)-.5;
  let n=unit(select(face,cord,thread)+perturb*select(.538,.724,thread));
  let reflected=reflect(-eye,n);
  let uv=v.h.xy/f.screen.xy;
  let solar=shadow(v.p,vec3f(.0,1.,.0),false);
  let glint=pow(saturate(dot(reflected,f.sun.xyz)),88.);
  let rim=pow5(1.-saturate(dot(eye,n)));
  let veil=pow(saturate(-dot(eye,f.sun.xyz)),13.);
  let foam=smoothstep(.44,.827,grain+.13*loose+.24*exp(-6.5*h));
  let sky=min(vec3f(1.96),skyColor(reflected))*(.26+.74*solar);
  let env=mix(vec3f(.097,.128,.146),sky,smoothstep(-.097,.231,reflected.y));
  let scatter=vec3f(.171,.227,.231)*(.692+grain*.391)+sunColor()*solar*(.074+.246*veil);
  // A thin sheet next to a feather is almost clear. Bound the bend
  // by the optical thickness, scaled by the true projected distance.
  // A thread refracts the distant bank across a larger angle.
  let depth=1./v.h.w;
  let solid=viewDepth(textureLoad(front,vec2i(v.h.xy),0));
  let gap=max(.0,solid-depth);
  let freed=smoothstep(.003,.146,gap);
  let bend=f.clip*vec4f(n,0.);
  let plane=select(.0066,.011,thread)*(.21+.79*freed);
  let off=(plane/max(.61,2.*depth))*(bend.xy*vec2f(1.,-1.));
  let at=clamp(uv+off,vec2f(.001),vec2f(.999));
  let d=viewDepth(textureLoad(front,vec2i(at*f.screen.xy),0));
  let accept=smoothstep(-.003,.019,d-depth);
  let transmitted=textureSampleLevel(behindSpray,bilinear,mix(uv,at,accept),0.).rgb;
  let fresnel=.0204+.9796*rim;
  let reflection=mix(transmitted,env,1.-square(1.-fresnel));
  let aeration=(.063+.48*foam)*(.167+.833*freed);
  let light=mix(reflection,scatter,aeration)+sunColor()*solar*(1.628*glint+.027*veil);
  let alpha=saturate(weight*(.439+foam*.273+rim*.311+.296*glint)*(.371+.629*freed));
  let delta=ndcToUv(v.prior.xy/max(.001,v.prior.w))-uv;
  return Mist(vec4f(light,alpha),vec4f(delta,v.prior.w,alpha));
}
