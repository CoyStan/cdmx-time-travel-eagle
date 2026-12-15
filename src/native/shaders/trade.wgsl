// Two actors inspect the same object. Read the solved street positions
// of both, in the same order, with no feedback through this joint pass.
// Four hands can approach the object, but only the first person draws it.
struct Transfer {
  frame:mat4x4f, amount:f32, owner:f32, bow:f32, eyes:f32, voice:f32,
}
fn atCounter(i:u32)->vec4f{
  let o=objects[u32(cues[i].actor.x)];
  let shift=activity[i].stance.xy;
  return vec4f(o.x.w+shift.x,o.y.w,o.z.w+shift.y,o.y.y);
}
fn inspectItem(i:u32,cue:Cue,time:f32)->Transfer{
  let receiving=cue.task.y<0.;
  let mate=u32(cue.task.x)-1u;
  let a=atCounter(select(i,mate,receiving));
  let b=atCounter(select(mate,i,receiving));
  let axis=normalize(vec3f(b.x-a.x,0.,b.z-a.z));
  let x=vec3f(axis.z,0.,-axis.x);
  let up=vec3f(0.,1.,0.);
  let seed=cue.task.z;
  let u=fract(time/(9.63+3.859*fract(seed*8.713))+seed);
  let chime=2.*TAU*u+seed*12.3;
  let low=3.*TAU*u;
  // First lift, pause for four hands, withdraw to inspect and return.
  let offer=smoothstep(.113,.236,u)*(1.-smoothstep(.763,.896,u));
  let accept=smoothstep(.318,.431,u)*(1.-smoothstep(.57,.699,u));
  let attention=smoothstep(.063,.191,u)*(1.-smoothstep(.832,.941,u));
  let mine=select(1.-smoothstep(.269,.374,u)*(1.-smoothstep(.621,.732,u)),
    smoothstep(.134,.257,u)*(1.-smoothstep(.754,.881,u)),receiving);
  let examine=smoothstep(.361,.473,u)*(1.-smoothstep(.539,.664,u));
  let alarm=max(cue.action.y,cues[mate].action.y);
  let ratio=.5*(offer+accept);
  let distanceToBody=.409+.027*alarm;
  let start=a.xyz+axis*distanceToBody*a.w;
  let finish=b.xyz-axis*distanceToBody*b.w;
  let scale=mix(a.w,b.w,ratio);
  let between=offer-accept;
  let flowers=cue.task.w==4.;
  let h=1.087+.037*sin(low+seed)+.128*between+.221*examine
    +.033*sin(6.*TAU*u+seed)-.076*alarm-select(0.,.001,flowers);
  let y=h*scale;
  let side=.038*cos(chime)*(.968-.69*between);
  let p=mix(start,finish,ratio)+x*side+up*y;
  let basis=mat4x4f(vec4f(x*scale,0.),vec4f(up*scale,0.),vec4f(axis*scale,0.),vec4f(p,1.));
  let small=select(1.,.49,cue.task.w==5.||cue.task.w==2.);
  let tilt=vec3f(.106*cos(low)+.173*examine,.067*sin(chime)+.351*examine,
    .099*cos(chime+.441)+.149*examine*sin(low*1.4))*small*(1.-.58*between);
  let frame=hinge(basis,vec3f(0.),tilt);
  let lean=.04+.128*between+.061*(1.-mine)*attention+.024*sin(chime+cue.task.y);
  let gaze=.189+.061*attention+.235*mine-.131*examine;
  let respond=select(1.,-1.,receiving);
  let speech=.5+.5*respond*cos(chime+1.79*sin(low));
  return Transfer(frame,mine,cue.task.y,lean,gaze,speech);
}
fn passItem(frame:mat4x4f,torso:mat4x4f,action:Transfer,
    joint:u32,model:u32,first:u32,side:f32,prop:u32,phase:f32){
  let recv=action.owner<0.;
  let flower=prop==4u;
  let item=action.frame;
  let width=array<f32,6>(0.,.084,.097,.092,.028,.114)[prop];
  let level=select(-.051,-.036,recv);
  let wide=select(.62,1.,recv);
  let offset=vec3f(side*width*wide,select(level,select(-.034,.033,recv),flower),
                      select(select(-.06,-.054,recv),-.022,flower));
  let local=offset*vec3f(action.owner,1.,action.owner);
  let hand=(item*vec4f(local,1.)).xyz;
  let supporting=action.amount*select(1.,.09,flower&&side<0.);
  let up=normalize(frame[1].xyz);
  let out=normalize(frame[0].xyz);
  let toward=normalize(frame[2].xyz);
  let wave=sin(phase+side*.72);
  // The unoccupied arm settles. A few people use the free hand as
  // they talk. The inner forearm rolls with the palm before a catch.
  let lead=select(0.,1.,side==action.owner);
  let show=.099+.771*lead*action.voice+.13*sin(phase*.849);
  let resting=vec3f(side*(.258+.023*wave),.75+.046*wave,.116+.031*sin(1.71*phase));
  let speak=vec3f(side*(.184+.027*wave),1.211+.077*wave,.339+.05*sin(2.13*phase+side));
  let idle=(frame*vec4f(mix(resting,speak,show),1.)).xyz;
  let q=mix(idle,hand,supporting);
  // The presenting palms support the base, the receiver catches
  // the sides. Keep fingers and thumbs on opposite sides of the rim.
  let hanging=mix(-up*.871+toward*.277-out*side*.15,toward*.55-out*side*.603+up*.509,show);
  let finger=mix(hanging,toward*.745-out*side*.521+up*.287,supporting);
  let underneath=select(.769,.457,recv)*supporting*select(1.,.174,flower);
  let away=mix(out,-side*up,underneath);
  palmSolve(frame,torso,joint,model,first,side,q,finger,away);
}
fn palmSolve(frame:mat4x4f,torso:mat4x4f,joint:u32,model:u32,first:u32,
    side:f32,q:vec3f,finger:vec3f,away:vec3f){
  let scale=length(frame[1].xyz);
  let up=normalize(frame[1].xyz);
  let out=normalize(frame[0].xyz);
  let toward=normalize(frame[2].xyz);
  var y=-normalize(finger);
  var z=normalize(cross(away,y));
  var x=cross(y,z);
  var wrist=q+scale*(side*.022*x+.091*y-.014*z);
  let pole=normalize(out*side*.734-up-toward*.332);
  let a0=pivot(model,first);let a1=pivot(model,first+1u);let anchor=pivot(model,first+2u);
  let start=(torso*vec4f(a0,1.)).xyz;
  let L=distance(a1,a0)*scale;
  let R=distance(anchor,a1)*scale;
  // Solve from palm centre to shoulder. Share the bend between
  // forearm and wrist even when the free hand is dropping to the side.
  var elbow=vec3f(0.);
  var end=vec3f(0.);
  for(var k=0u;k<3u;k++){
    let dir=normalize(wrist-start);
    let axis=normalize(pole-dot(pole,dir)*dir);
    let C=clamp(length(wrist-start),.037,L+R-.0001);
    let theta=cosineRule(L,C,R);
    elbow=start+L*(dir*cos(theta)+axis*sin(theta));
    end=start+dir*C;
    if(k<2u){
      let ray=normalize(q-elbow);
      let tip=normalize(finger);
      let sharp=1.-smoothstep(.374,.919,dot(tip,ray));
      y=-normalize(mix(tip,ray,.098+.416*sharp));
      z=normalize(cross(away,y));
      x=cross(y,z);
      wrist=q+scale*(side*.022*x+.091*y-.014*z);
    }
  }
  emit(joint,bindLimb(frame,a0,a1-a0,start,elbow-start));
  emit(joint+1u,bindLimb(frame,a1,anchor-a1,elbow,end-elbow));
  let at=end-scale*(x*anchor.x+y*anchor.y+z*anchor.z);
  emit(joint+2u,mat4x4f(vec4f(x*scale,0.),vec4f(y*scale,0.),vec4f(z*scale,0.),vec4f(at,1.)));
}