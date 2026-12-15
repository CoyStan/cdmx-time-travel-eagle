// The two final records for each filament describe this instant and
// the previous one. All other drops continue to use the normal ring.
fn drainage(i:u32){
  if(i>=64u){return;}
  let support=edges[22u+i];
  let width=support.outer.w;
  if(width==0.){return;}
  let vertex=vec4f(support.outer.xyz,1.);
  let a=skeleton[u32(support.inner.x)]*vertex;
  let b=skeleton[u32(support.inner.y)]*vertex;
  let end=mix(a.xyz,b.xyz,support.inner.z);
  let slot=arrayLength(&beads)-128u+i*2u;
  let prev=beads[slot];
  let dt=frame.y;
  let near=min(end.y,prev.start.y)<.263&&max(end.y,prev.start.y)>-.263;
  var depth=-end.y;
  if(near){depth=depthAt(end);}
  let empty=Bead(vec4f(end,depth),vec4f(end,-10.),vec4f(0.));
  if(frame.z>.0||dt>.106||distance(end,prev.start.xyz)>5.||prev.velocity.w==0.){
    beads[slot]=empty;beads[slot+1u]=empty;
    return;
  }
  if(dt<.00001){return;}
  let dir=end-prev.start.xyz;
  let v=dir/dt;
  let rise=v.y;
  let d0=prev.start.w;
  let attached=prev.velocity.w>frame.x-.25;
  let crossUp=depth<.0&&d0>=.0&&rise>.27;
  let crossDown=depth>.0&&d0<=.0&&rise<-.79;
  var point=Bead(vec4f(end,depth),prev.velocity,prev.optics);
  if(!attached){point=empty;}
  beads[slot+1u]=prev;
  beads[slot]=point;
  if(!crossUp&&!crossDown){return;}
  // Bisect only when crossing. The long tip can move half a metre
  // between two waves in a single display frame.
  var lo=.0;var hi=1.;
  var low=d0;var high=depth;
  for(var j=0u;j<3u;j++){
    let h=(lo+hi)*.5;
    let middle=depthAt(prev.start.xyz+h*dir);
    if((middle>0.)==crossUp){lo=h;low=middle;}else{hi=h;high=middle;}
  }
  let cut=mix(lo,hi,abs(low)/max(.0000001,abs(low-high)));
  let time=frame.x-(1.-cut)*dt;
  let foot=prev.start.xyz+cut*dir;
  let outward=normalize(v.xz+vec2f(.00001,.00001));
  let along=vec2f(outward.y,-outward.x);
  let seed=u32(max(.0,frame.x)*17.)*2857u+i*3739u;
  let speed=length(v);
  let power=smoothstep(.21,8.72,abs(rise))*(.33+.67*smoothstep(3.,24.,speed));
  if(crossUp){
    let amount=width*(.271+.839*power);
    let join=select(-1.,1.,support.inner.w>.0);
    beads[slot]=Bead(vec4f(end,depth),vec4f(foot,time),vec4f(v,join*amount));
  }else{
    beads[slot]=empty;
  }
  // Droplets stripped at the stationary surface ride a fraction of
  // the local edge speed. Let adjacent edge patches carry each other.
  let n=u32(width*power*select(7.23,13.17,crossUp)+dewNoise(seed).x);
  if(n==0u){return;}
  let first=atomicAdd(&beadIndex,n);
  for(var j=0u;j<n;j++){
    let q=seed+5237u*j;
    let k=dewNoise(q);let l=dewNoise(q+11u);
    let scale=1.23+3.78*l.y;
    let spread=(l.x-.5)*scale;
    let slip=select(.041+.286*k.y,.153+.841*k.y,crossUp);
    let horizontal=v.xz*slip+along*spread;
    let vy=select(.71+3.28*k.z,rise*(.222+.846*k.z),crossUp);
    let radius=(.00118+.00621*l.z*l.z)*(.678+.322*width);
    let scatter=(k.x-.5)*.072*width*along;
    let origin=foot+vec3f(scatter.x,.003,scatter.y);
    let p=u32(frame.w)+(first+j)%BLADE_SLOTS;
    let delay=.0081*l.z*l.x;
    let age=min(.539,.129+.161*vy);
    beads[p]=Bead(vec4f(origin,time+delay),vec4f(horizontal.x,vy,horizontal.y,age),
      vec4f(radius,.539+.403*k.x,k.y,0.));
  }
}
