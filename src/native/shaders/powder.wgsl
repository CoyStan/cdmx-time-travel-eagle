// A heel entrains a small, flattened pocket of fine earth. Air drag
// quickly brings the impulse into the street wind while the heavier
// grains fall out. All dimensions and time increments are in metres
// and seconds in the scene.
fn liftDust(p:Particle,age:f32)->vec3f{
  let advance=(1.-exp(-4.16*age))/4.16;
  let drift=vec3f(.294,-.123,.157);
  return p.p.xyz+p.v.xyz*advance+drift*(age-advance);
}
fn dustBounds(p:Particle,corner:vec2f)->Air{
  var out:Air;
  out.h=vec4f(-2.,-2.,0.,1.);
  let age=f.eye.w-p.p.w;
  let ttl=p.v.w;
  if(age<=0.||age>ttl){return out;}
  let u=age/ttl;
  let center=liftDust(p,age);
  let radius=p.style.x+(.218+.079*p.style.z)*sqrt(u)+.087*u;
  let nearPlane=f.optic.y;
  let clip=f.clip*vec4f(center,1.);
  if(clip.w+radius<nearPlane||clip.w>39.){return out;}
  let near=max(nearPlane,clip.w-radius);
  let far=max(near,clip.w+radius);
  let delta=radius*2.*f.optic.x/f.screen.xy;
  let lo=clip.xy-delta;
  let hi=clip.xy+delta;
  let bottom=max(vec2f(-1.),min(lo/near,lo/far));
  let top=min(vec2f(1.),max(hi/near,hi/far));
  if(any(top<=bottom)){return out;}
  let q=nearPlane*(f.optic.z-near)/(near*(f.optic.z-nearPlane));
  let lifetime=smoothstep(0.,.091,u)*(1.-smoothstep(.026,1.,u));
  let density=p.style.y*lifetime*(1.-smoothstep(19.,39.,clip.w));
  out.h=vec4f(mix(bottom,top,.5+.5*corner),saturate(q),1.);
  out.p=center;
  out.uv=vec2f(age,u);
  out.prior=vec4f(liftDust(p,max(0.,age-f.screen.w)),p.p.y-.026);
  out.style=vec4f(radius,density,p.style.z,6.);
  return out;
}
fn powder(v:Air)->Mist{
  let uv=v.h.xy/f.screen.xy;
  let dir=unit(projectBack(uv,0.)-f.eye.xyz);
  let d=textureLoad(front,vec2i(v.h.xy),0);
  let limit=distance(projectBack(uv,d),f.eye.xyz);
  let k=v.style.x;
  let age=v.uv.x;
  let seed=v.style.z;
  let wide=vec3f(1.,.396+.226*v.uv.y,1.)*k;
  let r=dir/wide;
  let speed=length(r);
  let axis=r/speed;
  let start=(f.eye.xyz-v.p)/wide;
  let hit=-dot(start,axis);
  let q=start+axis*hit;
  let sq=dot(q,q);
  if(sq>=1.){discard;}
  let halfLen=sqrt(1.-sq);
  let near=max(-halfLen,-hit);
  let far=min(halfLen,limit*speed-hit);
  if(far<=near){discard;}
  let jitter=fract(ig(v.h.xy)+.61803399*(f.sun.w%16.));
  let step=(far-near)*.16666667;
  var tau=0.;
  for(var i=0u;i<6u;i++){
    let s=near+(f32(i)+jitter)*step;
    let at=q+s*axis;
    let h=v.p.y+at.y*wide.y-v.prior.w;
    if(h<0.){continue;}
    let a=vortex(at*vec3f(2.7,1.48,2.7)+31.142*seed-age*.691);
    let b=vortex(at*vec3f(6.14,3.16,6.14)+a.zxw+age+seed*41.);
    let pile=smoothstep(-.317,.296,a.y+b.w*.53+.22*a.x);
    let edge=dot(at,at)+.186*a.z+.113*b.x;
    tau+=step*max(0.,1.-edge)*(.266+1.12*pile)*smoothstep(.0,.027,h);
  }
  let alpha=1.-exp(-tau*v.style.y*.777);
  if(alpha<.001){discard;}
  let old=f.previous*vec4f(v.prior.xyz+wide*q,1.);
  let delta=ndcToUv(old.xy/max(.00001,old.w))-uv;
  let mu=saturate(dot(dir,f.sun.xyz));
  let heat=vec3f(.849,.693,.521)*sunColor()*smokeLight(v.p);
  let direct=(.104+.38*pow(mu,7.)+.762*pow(mu,32.))*heat;
  let albedo=vec3f(.174,.159,.141)+direct;
  return Mist(vec4f(albedo,alpha),vec4f(delta,old.w,min(.046,.213*alpha)));
}
