// One invocation evaluates the joints of one person. Motion vectors from the
// prior pose remain available even when the visible list is reordered.
struct Shape{ x:vec4f,y:vec4f,z:vec4f,tint:vec4f,motion:vec4f }
struct Joint{ now:mat3x4f,previous:mat3x4f }
@group(0) @binding(0) var<storage,read> objects:array<Shape>;
@group(0) @binding(1) var<storage,read> cues:array<Cue>;
@group(0) @binding(2) var<storage,read> pivots:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> bones:array<Joint>;
struct Pose {stance:vec4f,bearing:vec4f,step:vec4f}
@group(0) @binding(4) var<storage,read> activity:array<Pose>;
const TAU=6.28318531;
fn hinge(matrix:mat4x4f,center:vec3f,angles:vec3f)->mat4x4f{
  let s=sin(angles);let c=cos(angles);
  // YXZ order
  let x=vec3f(c.y*c.z+s.y*s.x*s.z,c.x*s.z,-s.y*c.z+c.y*s.x*s.z);
  let y=vec3f(-c.y*s.z+s.y*s.x*c.z,c.x*c.z,s.y*s.z+c.y*s.x*c.z);
  let z=vec3f(s.y*c.x,-s.x,c.y*c.x);
  let offset=center-x*center.x-y*center.y-z*center.z;
  return matrix*mat4x4f(vec4f(x,0.),vec4f(y,0.),vec4f(z,0.),vec4f(offset,1.));
}
fn slide(m:mat4x4f,delta:vec3f)->mat4x4f{
  return mat4x4f(m[0],m[1],m[2],m*vec4f(delta,1.));
}
fn emit(i:u32,value:mat4x4f){
  let r=transpose(value);
  let current=mat3x4f(r[0],r[1],r[2]);
  bones[i]=Joint(current,bones[i].now);
}
fn pivot(id:u32,i:u32)->vec3f{return pivots[id*17u+i].xyz;}
fn cosineRule(l:f32,m:f32,other:f32)->f32{
  return acos(clamp((l*l+m*m-other*other)/(2.*l*m),-1.,1.));
}
// Support and swing are different parts of the gait. The planted foot offsets
// back at walking speed. The toe peels off the ground ahead of the knee bend.
fn toeLength(model:u32)->f32{
  return array<f32,13>(.179,.164,.185,.181,.179,.165,.178,.181,.163,.18,.184,.182,.165)[model];
}
fn sole(clock:f32,step:f32,ankle:vec3f,model:u32)->vec3f{
  let t=fract(clock/TAU+.076);
  let off=smoothstep(.39,.587,t)*(1.-smoothstep(.61,.859,t));
  let toe=off*.64-.147*smoothstep(.841,.983,t)-.147*(1.-smoothstep(.013,.137,t));
  let progress=clamp((t-.552)/.448,0.,1.);
  let forward=.349-t*1.38+1.38*progress*progress*(3.-2.*progress);
  let arc=sin(progress*3.14159);
  // Roll around the planted toe. The measured sole length differs
  // between the fitted body meshes; the height of the ankle does too.
  let radius=toeLength(model);
  let pitch=max(0.,toe);
  let heel=max(0.,-toe);
  let lift=max(0.,radius*sin(pitch)-ankle.y*(1.-cos(pitch))-.003*off);
  let roll=radius*(1.-cos(pitch))+ankle.y*sin(pitch);
  return vec3f(forward+roll,.082*arc+lift+.012*heel,toe)*step;
}
// The contact patch lives on the pavement, independent of heading.
// A moving ankle rolls over this patch, even on a sideways recovery step.
struct Shoe {flat:vec4f,phase:vec4f}
@group(0) @binding(5) var<storage,read_write> planted:array<Shoe>;
struct TargetLeg {point:vec3f,pitch:f32,ground:vec3f,near:f32,turn:f32}

// The step index is continuous, the contact positions are discrete.
// Rise before advancing over an uphill riser. Going down, extend over
// its edge before dropping the foot. Rotate around the planted toe.
@group(0) @binding(6) var<storage,read> treads:array<vec4f>;
fn tread(i:i32,cx:f32,width:f32,length:f32)->vec4f{
  let count=i32(arrayLength(&treads));
  let p=treads[u32((i+count)%count)];
  let heading=vec2f(sin(p.w),cos(p.w));
  let lateral=vec2f(heading.y,-heading.x);
  let at=p.xz+vec2f(cx,0.)+lateral*width-heading*(.067-.0025*cos(p.w))*length;
  return vec4f(at.x,p.y-.011,at.y,p.w);
}
fn stairFoot(bearing:mat4x4f,model:u32,leg:u32,s:f32,cx:f32,slot:u32,time:f32)->TargetLeg{
  let side=1.-2.*f32(leg);
  let scale=bearing[1].y;
  let xScale=length(bearing[0].xz);
  let ankle=pivot(model,7u+6u*leg);
  let w=(ankle.x+side*.012)*xScale;
  let base=i32(floor((s-f32(leg))*.5))*2+i32(leg);
  let t=s-f32(base);
  let current=tread(base,cx,w,scale);
  let next=tread(base+2,cx,w,scale);
  let start=step(1.094,t);
  let u=saturate((t-1.094)/.906);
  let middle=tread(base+1,cx,w,scale);
  let grade=clamp((next.y-current.y)/.254,-1.,1.);
  let ahead=smoothstep(.047,.943,u);
  // Each foot overtakes the other by two treads. Split the swing into
  // two overlapping rolls so that the heel clears one edge at a time.
  let up=grade>0.;
  let ascend=.5*(smoothstep(.155,.552,u)+smoothstep(.615,.982,u));
  let descend=.5*(smoothstep(.007,.334,u)+smoothstep(.386,.799,u));
  let xz=mix(ahead,select(descend,ascend,up),abs(grade));
  let first=select(smoothstep(.256,.608,u),smoothstep(0.,.237,u),up);
  let second=select(smoothstep(.717,1.,u),smoothstep(.304,.58,u),up);
  let heightAt=current.y+(middle.y-current.y)*first+(next.y-middle.y)*second;
  let arc=sin(3.14159265*u);
  let dir=normalize(mix(vec2f(sin(current.w),cos(current.w)),vec2f(sin(next.w),cos(next.w)),xz));
  let sway=arc*side*vec2f(dir.y,-dir.x)*.023;
  let support=mix(current.xz,next.xz,xz)+sway;
  let soleY=heightAt+(.073-.028*abs(grade))*arc*scale;
  let tip=select(.365,.481,grade>0.);
  let pitch=tip*smoothstep(.778,1.098,t)*(1.-smoothstep(1.156,1.539,t));
  let off=toeLength(model);
  let height=sin(pitch)*off+cos(pitch)*ankle.y;
  let pivotDelta=off*(1.-cos(pitch))+ankle.y*sin(pitch);
  // Root width varies by person. On a bend the horizontal part of
  // a rotated foot passes through that non-uniform basis. Undo it
  // here so the same toe remains fixed as the hips rotate over it.
  let unitX=normalize(bearing[0].xz);let unitZ=normalize(bearing[2].xz);
  let along=bearing[0].xz*dot(unitX,dir)+bearing[2].xz*dot(unitZ,dir);
  let foot=support+dir*off*scale-(off-pivotDelta)*along;
  let at=vec3f(foot.x,soleY+height*scale,foot.y);
  let ground=vec3f(support.x,soleY,support.y);
  let forward=normalize(bearing[2].xz);
  let yaw=atan2(dir.x*forward.y-dir.y*forward.x,dot(dir,forward));
  planted[slot]=Shoe(vec4f(ground,time),vec4f(t,start,grade,1.));
  return TargetLeg(at,pitch,ground,1.-start,yaw-side*.062);
}

fn reach(bearing:mat4x4f,a:Pose,model:u32,g:u32,leg:u32,turn:f32,time:f32,boat:bool)->TargetLeg{
  let side=1.-2.*f32(leg);
  let joint=pivot(model,7u+6u*leg);
  let stage=fract(turn/TAU+.076);
  let step=saturate(a.stance.w);
  let goal=sole(turn,step,joint,model);
  let v=a.bearing.xy;
  let axis=v/max(.916,length(v));
  let lateral=abs(axis.x);
  let direct=select(axis,vec2f(0.,1.),length(v)<.0001&&step>.98);
  let shuttle=a.step.w;
  let speedScale=.939-.188*shuttle;
  let radius=toeLength(model);
  let pitch=max(0.,goal.z);
  let roll=radius*(1.-cos(pitch))+joint.y*sin(pitch);
  let across=goal.x-roll;
  let width=-.022+.077*(1.-step)+.064*step*lateral+.068*shuttle;
  let splay=side*width;
  let motion=direct*vec2f(.49,1.)*speedScale;
  var plan=joint.xz+vec2f(splay,0.)+motion*across;
  let m=mat2x2f(bearing[0].xz,bearing[2].xz);
  let origin=bearing[3].xyz;
  let requested=origin.xz+m*plan;
  let heel=planted[g];
  let gap=length(requested-heel.flat.xz);
  let recent=time-heel.flat.w;
  let valid=recent>=-.002&&recent<.109&&abs(heel.flat.y-origin.y)<.248;
  let locked=select(0.,a.step.y,valid&&!boat&&gap<1.29);
  // Follow a cubic swing to a predicted landing. The remaining share
  // of the arc steers the heel and follows a moving destination. Once
  // down, the point stays locked to the paving until the next push-off.
  let progress=smoothstep(.537,.958,stage);
  let old=smoothstep(.537,.958,heel.phase.x);
  let flight=(progress-old)/max(.001,1.-old);
  // Lead the landing by the remaining turn. The foot on the inside
  // of a tightening bend must clear the planted heel on its next swing.
  let rate=clamp(heel.phase.y,-3.4,3.4);
  let lead=clamp(rate*(.097+.128*(1.-stage)),-.472,.472)*locked;
  let cs=cos(lead);let sn=sin(lead);
  let spread=mat2x2f(cs,-sn,sn,cs)*(joint.xz+vec2f(splay,0.));
  let outward=.069*step*smoothstep(.8,2.74,side*rate);
  let landing=spread+vec2f(outward*side,0.)+motion*(step*(.351+(1.-stage)*1.219));
  let next=origin.xz+m*landing;
  let moving=clamp(flight,0.,1.)*smoothstep(.038,.18,step);
  let stepDelta=(next-heel.flat.xz)*moving;
  let reachLimit=recent*(4.94+.66*shuttle+1.33*smoothstep(1.27,2.47,length(v)));
  let swing=stepDelta*min(1.,max(0.,reachLimit)/max(.00001,length(stepDelta)));
  let candidate=mix(requested,heel.flat.xz+swing,locked);
  let under=origin.xz+m*joint.xz;
  let extension=candidate-under;
  let maxReach=(.558+.03*shuttle)*bearing[1].y;
  let chosen=under+extension*min(1.,maxReach/max(.001,length(extension)));
  let cn=vec2f(dot(m[0],m[0]),dot(m[1],m[1]));
  plan=transpose(m)*(chosen-origin.xz)/cn;
  let yaw=atan2(m[1].x,m[1].y);
  let angular=clamp(atan2(sin(yaw-heel.phase.w),cos(yaw-heel.phase.w))/max(.001,recent),-4.,4.);
  let rotate=atan2(sin(heel.phase.z-yaw),cos(heel.phase.z-yaw));
  let pivoting=smoothstep(.567,.677,stage)*(1.-smoothstep(.854,.944,stage))*step;
  let goalYaw=.284*axis.x+.107*angular;
  let allowance=1.029;
  let toeYaw=clamp(mix(goalYaw,rotate,locked*(1.-.363*pivoting)),-allowance,allowance);
  let heading=toeYaw+side*.062;
  let pitched=plan+vec2f(sin(heading),cos(heading))*roll;
  let grade=a.step.x;
  let y=goal.y+grade*plan.y;
  let world=m*pitched+origin.xz;
  let targetY=origin.y+bearing[1].y*(joint.y+y);
  let ground=vec3f(chosen.x,origin.y+grade*plan.y*bearing[1].y,chosen.y);
  planted[g]=Shoe(vec4f(ground,time),vec4f(stage,angular,yaw+toeYaw,yaw));
  let raising=smoothstep(.517,.598,stage)*(1.-smoothstep(.876,.953,stage))*step;
  return TargetLeg(vec3f(world.x,targetY,world.y),goal.z-atan(grade),ground,1.-raising,toeYaw);
}
// The advancing sole goes around the standing one. Steer chiefly
// while the foot is up, using a narrower corridor at full stride.
struct Pair {left:TargetLeg,right:TargetLeg}
fn laneStep(bearing:mat4x4f,left:TargetLeg,right:TargetLeg,slot:u32,effort:f32)->Pair{
  let unitX=normalize(bearing[0].xyz);
  let unitZ=normalize(bearing[2].xyz);
  let scale=length(bearing[1].xyz);
  let ground=left.ground-right.ground;
  let along=abs(dot(unitZ,ground))/scale;
  let travel=1.-smoothstep(.096,.493,along);
  let rate=planted[slot].phase.y;
  let narrowing=clamp(dot(unitZ,ground)*rate*.158,0.,.209);
  let clearance=scale*(.11+.059*travel+.064*effort)+narrowing;
  let width=dot(unitX,ground);
  let force=max(0.,clearance-width);
  let free=vec2f(1.-left.near,1.-right.near);
  let weights=free*free;
  let sum=weights.x+weights.y;
  let drift=min(.016+.081*sum,force)*unitX/max(.062,sum);
  let l=weights.x*drift;
  let r=weights.y*drift;
  var a=left;var b=right;
  a.point+=l;a.ground+=l;
  b.point-=r;b.ground-=r;
  planted[slot].flat+=vec4f(l,0.);
  planted[slot+1u].flat-=vec4f(r,0.);
  return Pair(a,b);
}
// Workers on the petate pivot about the hips and planted knees. The
// instep folds behind the shin and pressure on the toes anchors the pose.
fn kneel(frame:mat4x4f,model:u32,leg:u32,seed:f32)->TargetLeg{
  let side=1.-2.*f32(leg);
  let pitch=1.483+.048*sin(seed*9.6+side);
  let heel=pivot(model,7u+leg*6u);
  let height=toeLength(model)*sin(pitch)+heel.y*cos(pitch)-.008;
  let q=vec3f(heel.x+side*.021,height,-.229+.016*side*cos(seed*7.93));
  let pt=(frame*vec4f(q,1.)).xyz;
  return TargetLeg(pt,pitch,vec3f(pt.x,frame[3].y,pt.z),1.,0.);
}
fn bendFor(bearing:mat4x4f,model:u32,base:u32,hip:vec3f,ankle:vec3f)->f32{
  let thigh=pivot(model,base);let knee=pivot(model,base+1u);let heel=pivot(model,base+2u);
  let lengthY=bearing[1].y;
  let leg=(distance(thigh,knee)+distance(knee,heel)-.002)*lengthY;
  let line=hip-ankle;
  let drop=sqrt(max(.06,leg*leg-dot(line.xz,line.xz)));
  return (drop-line.y)/lengthY;
}
fn solveLeg(bearing:mat4x4f,hips:mat4x4f,which:u32,model:u32,base:u32,side:f32,goal:TargetLeg,adrift:bool,hit:vec4f,plant:f32)->vec2f{
  let upper=pivot(model,base);let lower=pivot(model,base+1u);let foot=pivot(model,base+2u);
  let scale=length(bearing[1].xyz);
  let start=(hips*vec4f(upper,1.)).xyz;
  let ray=goal.point-start;
  let dir=normalize(ray);
  let forward=normalize(bearing[2].xyz);
  let upright=normalize(bearing[1].xyz);
  let out=side*normalize(bearing[0].xyz);
  let sit=select(0.,plant,hit.x==3.);
  var pole=mix(forward+.106*out,upright+.223*out+.38*forward,sit);
  if(adrift){
    let t=hit.y;
    // Turn the knees toward the boat after the trailing feet have
    // cleared the surface, then rotate out for the first high step.
    let turn=interval(t,.922,1.396,2.743,3.163);
    let raise=interval(t,2.972,3.18,3.71,4.116);
    let boat=normalize(bearing[0].xyz);
    let inward=forward*(.421+.163*side*hit.z)-boat*hit.z;
    let step=forward+out*.172+upright*.413;
    if(side*hit.z<0.){
      // The inboard knee leads along the hull. Swing it to the other
      // side of the elbow before rotating the thigh onto the deck.
      let kneeOut=boat*(hit.z*.22)+upright*.647-forward*1.263;
      let kneeUp=upright*1.011-boat*(hit.z*.352)-forward*.23;
      let bend=mix(kneeOut,kneeUp,smoothstep(3.69,3.959,t));
      let kneel=interval(t,2.804,3.101,3.805,4.108);
      pole=mix(mix(pole,inward,turn),bend,kneel);
    }else{
      pole=mix(mix(pole,inward,turn),step,raise);
    }
  }
  let axis=normalize(pole-dot(pole,dir)*dir);
  let a=distance(upper,lower)*scale;
  let b=distance(lower,foot)*scale;
  let c=clamp(length(ray),.081,a+b-.00005);
  let theta=cosineRule(a,c,b);
  var knee=start+a*(dir*cos(theta)+axis*sin(theta));
  var end=start+dir*c;
  if(hit.x==2.&&plant>.05){
    let leg=select(1.,1.-smoothstep(1.372,1.727,hit.y),hit.z*side<0.);
    let q=groundKnee(bearing,start,knee,end,a,b,scale,side,hit.y,leg,goal.point);
    knee=q.knee;end=q.heel;
  }
  if(model>=11u&&(!adrift||plant<.438)){
    let right=normalize(bearing[0].xyz);
    let up=bearing[1].xyz/scale;
    let floorLevel=bearing[3].xyz+up*(.083*scale);
    let drop=dot(up,start-floorLevel);
    let shift=side*.036*scale;
    let radius=sqrt(max(.001,a*a-shift*shift-drop*drop));
    // Blend back toward kneeling on the sphere of each fixed-length
    // link. A hard switch pops a returning rider's knee by a handspan.
    let seated=select(1.,1.-smoothstep(.025,.438,plant),adrift);
    let bent=right*shift+forward*radius-up*drop;
    let h=dot(up,goal.point-floorLevel);
    let ankle=-forward*sqrt(max(.01,b*b-shift*shift-h*h))-right*shift+up*h;
    let near=mix(knee-start,bent,seated);
    let far=mix(end-knee,ankle,seated);
    knee=start+a*normalize(near);
    end=knee+b*normalize(far);
  }
  let thigh=bindLimb(bearing,upper,lower-upper,start,knee-start);
  let shin=bindLimb(bearing,lower,foot-lower,knee,end-knee);
  var toe=hinge(bearing,foot,vec3f(goal.pitch,side*.062+goal.turn,0.));
  toe[3]+=vec4f(end-(toe*vec4f(foot,1.)).xyz,0.);
  emit(which,thigh);emit(which+1u,shin);emit(which+2u,toe);
  let relative=knee-start;let shinRay=end-knee;
  let rise=-atan2(dot(relative,forward),-relative.y)+atan2(lower.z-upper.z,upper.y-lower.y);
  let shinAngle=-atan2(dot(shinRay,forward),-shinRay.y)+atan2(foot.z-lower.z,lower.y-foot.y);
  return vec2f(rise,shinAngle);
}
// The fourth vector of each bone column is used for translation, but
// slot 27 stores a packed 12-channel expression track instead. Accents
// line up with a speaker's gestures. Listeners respond more slowly.
fn expression(idx:u32,model:u32,head:mat4x4f,time:f32,seed:f32,talk:f32,interest:f32,shock:f32,look:f32,pitch:f32,hit:vec4f){
  let center=pivot(model,4u);
  let temperament=fract(.9271*seed);
  let emphasis=smoothstep(-.78,.78,talk);
  let identity=f32(idx/32u);
  let cycle=3.32+1.21*traits(identity).w;
  let u=time/cycle+seed*1.873;
  let shift=traits(floor(u)+identity*2371.);
  let blinkT=cycle*(fract(u)-.5-.292*shift.x);
  let closing=smoothstep(-.083,-.012,blinkT)*(1.-smoothstep(.008,.124,blinkT));
  let again=smoothstep(.162,.237,blinkT)*(1.-smoothstep(.263,.362,blinkT));
  let reflex=select(0.,interval(hit.y,.018,.081,.117,.209),hit.x!=.0);
  let impact=select(0.,interval(hit.y,.392,.46,.513,.633),hit.x==2.||hit.x==3.);
  let submerged=select(0.,interval(hit.y,.31,.423,.86,1.047),hit.x==5.);
  let recoil=max(max(impact,reflex),submerged);
  // Neighbouring fixations share a short saccade. In between, a much
  // smaller correction drifts towards the new point of attention.
  let beat=time*(1.19+.732*temperament)+seed;
  let sample=floor(beat)+identity*9271.;
  let start=traits(sample);let end=traits(sample+1.);
  let phase=fract(beat);
  let dart=mix(start.xy,end.xy,smoothstep(.0,.107,phase));
  let pause=smoothstep(.213,.259,phase)*(1.-smoothstep(.761,.872,phase));
  let glance=(dart.x*.144+.016*end.z*pause)*(1.-.743*shock);
  let inspect=(.174*dart.y+.096*end.w*pause)*(1.-.644*shock);
  // Let the brow follow a wider change of fixation. The cheek and
  // lip respond a moment later. This is a short voluntary movement,
  // released on the next fixation and interrupted by a startle.
  let social=traits(identity+1847.);
  let reach=smoothstep(.385,1.387,length(start.xy-end.xy));
  let liftLook=smoothstep(.026,.216,phase)*(1.-smoothstep(.324,.748,phase));
  let recognise=liftLook*reach*(1.-shock)*(.5+.5*social.w);
  let listen=smoothstep(.109,.334,phase)*(1.-smoothstep(.566,.957,phase));
  let held=listen*reach*(1.-shock)*(.5-.5*social.x);
  let accent=smoothstep(.11,.61,cos((1.82+.37*social.y)*time+seed*2.+.62*dart.x));
  let breath=.5+.5*sin(2.36*time+seed);
  let greeting=interest*(.37+.63*emphasis)*(1.-shock);
  let focus=saturate(.297+.24*accent+.172*temperament+.377*interest-.358*pitch);
  let blink=max(recoil,.994*max(closing,again*select(.0,.914,shift.w>.697)));
  let wide=select(.0,1.,model==1u||model==3u||model==5u||model==8u||model==12u);
  let rest=saturate(.007+.028*temperament+.031*focus+.066*wide+.151*inspect-.091*pitch)*(1.-shock);
  let close=blink+(1.-blink)*rest;
  let frown=clamp(.161*cos(time*.74+seed)+.137*temperament+.039-.12*shock+.612*recoil-.12*greeting,0.,.764);
  // The lower lid rises with the cheek, not with a full blink.
  let smile=.057+.061*traits(identity+327.).y+.076*accent+.192*greeting+.136*held;
  let laugh=clamp(smile-.064-.078*temperament,-.064,.352)*(1.-shock);
  let squint=(.012+.071*focus+.094*frown+.127*smile+.033*wide)*(1.-blink)*(1.-shock);
  let flare=.034+.079*breath+.182*shock+.044*accent;
  let lift=(.03+.089*breath+.214*greeting+.39*shock)*(1.-.813*recoil);
  let ask=.123*traits(identity+418.).x*accent*(1.-shock)+.151*recognise*social.y;
  let left=max(.0,lift+ask+.041*emphasis+.126*recognise);
  let right=max(.0,lift-ask+.035*(1.-emphasis)+.133*recognise);
  let droop=saturate((temperament-.36)*.217+.118*shock-.206*greeting);
  // A relaxed lower lip meets the upper lip. Closures, rounding, and
  // brief held vowels are offset from one another within each phrase.
  let pulse=17.4*time+seed+.79*sin(4.37*time+.61*seed);
  let phrase=smoothstep(-.61,.632,sin(4.77*time+seed)+.26+.419*cos(time*2.8+seed));
  let speak=greeting*phrase;
  let vowel=saturate(.377+.49*sin(pulse)+.246*cos(.78*pulse));
  let exhale=smoothstep(.786,.991,breath)*(.021+.052*accent)*temperament;
  let relaxed=-.061+.012*breath+.029*smile+exhale+.073*held;
  let greetingGap=.033*greeting+.436*speak*vowel;
  let mouth=mix(relaxed+greetingGap,.328+.092*sin(seed),shock)*(1.-recoil*.921);
  let rounding=speak*(.163+.132*cos(pulse*.57))+.106*shock;
  let press=.017+.058*focus+.288*speak*(1.-vowel)+recoil*.194;
  let frame=mat3x4f(vec4f(close,squint,frown,left),vec4f(right,flare,laugh,droop),vec4f(mouth,.273*speak*vowel,rounding,press));
  bones[idx+27u]=Joint(frame,bones[idx+27u].now);
  let eyeBase=arrayLength(&pivots)/19u*17u+model*2u;
  for(var j=0u;j<2u;j++){
    let side=1.-2.*f32(j);
    let centre=pivots[eyeBase+j].xyz;
    let fitted=individual(centre,vec3f(0.,0.,1.),f32(idx/32u));
    let iris=center+fitted.p-vec3f(0.,0.,.0113);
    let rest=alignGaze(pivots[eyeBase].w,pivots[eyeBase+1u].w,side);
    let convergence=.015+.023*interest+.008*focus+.009*shock;
    let turn=rest.x+clamp(.149*look+glance-convergence*side,-.246,.246);
    let raise=rest.y+.024-.212*pitch+.294*inspect+.018*interest-.053*blink;
    var eye=hinge(head,iris,vec3f(raise,turn,0.));
    eye=slide(eye,vec3f(0.,0.,-.0017*blink));
    emit(idx+30u+j,eye);
  }
}
fn fingerPose(idx:u32,model:u32,base:u32,k:u32,side:f32,grip:f32,spread:f32){
  let m=bones[idx+base+5u].now;
  let palm=transpose(mat4x4f(m[0],m[1],m[2],vec4f(0.,0.,0.,1.)));
  let wrist=pivot(model,base+5u);
  let joint=wrist+vec3f(-side*.012,-.092,.021);
  let fist=hinge(palm,joint,vec3f(.034+.057*spread,-side*.027,-side*(.166+.622*grip-.182*spread)));
  let tips=hinge(fist,joint+vec3f(-side*.017,-.039,.006),vec3f(-.03,0.,-side*(.344+grip*.979-.211*spread)));
  let thumb=hinge(palm,wrist+vec3f(-side*.012,-.021,.029),vec3f(.231+grip*.372,side*(.04-.19*grip),side*(.054+.29*grip)));
  emit(idx+21u+k,fist);
  emit(idx+23u+k,tips);
  emit(idx+25u+k,thumb);
}
// Transport the transverse direction of the upper arm onto the elbow
// hinge. An independently shortest rotation for every segment flips the
// inner forearm when the hand rises over the shoulder. Share the bend
// axis at the elbow, then let the radius turn toward the gripping hand.
fn alongArm(rest:vec3f,bent:vec3f,x:vec3f,origin:vec3f,tie:vec3f,scale:f32)->mat4x4f{
  let z0=normalize(cross(vec3f(1.,0.,0.),-rest));
  let y0=-normalize(rest);
  let x0=cross(y0,z0);
  let z=normalize(cross(x,-bent));
  let y=-normalize(bent);
  let rot=mat3x3f(cross(y,z),y,z)*transpose(mat3x3f(x0,y0,z0))*scale;
  return mat4x4f(vec4f(rot[0],0.),vec4f(rot[1],0.),vec4f(rot[2],0.),vec4f(origin-rot*tie,1.));
}
fn turnSleeve(idx:u32,model:u32,k:u32,scaled:f32,articulated:bool,free:f32){
  let arm=8u+6u*k;
  let slot=idx+arm;
  var current=bones[slot+1u].now;
  if(articulated){
    let bind=pivot(model,arm+1u);
    let hand=pivot(model,arm+2u);
    let upper=bones[slot].now;
    let palm=bones[slot+2u].now;
    let elbow=vec4f(bind,1.)*current;
    let wrist=vec4f(hand,1.)*palm;
    let delta=wrist-elbow;
    let d=normalize(delta);
    let above=normalize(elbow-vec4f(pivot(model,arm),1.)*upper);
    let crossAxis=cross(d,above);
    let anchor=vec3f(1.,0.,0.)*mat3x3f(upper[0].xyz,upper[1].xyz,upper[2].xyz);
    let root=normalize(anchor-d*dot(d,anchor));
    let up=vec3f(palm[0].x,palm[1].x,palm[2].x);
    var across=root;
    var projected=up-d*dot(d,up);
    if(free>.0){
      let swung=orient(anchor,cross(above,d),dot(above,d));
      let transport=normalize(swung-d*dot(d,swung));
      across=mix(root,transport,free);
      // At full wrist extension the hand normal points along the arm.
      // Include the transverse thumb axis so a planted palm is stable.
      let thumb=vec3f(palm[0].z,palm[1].z,palm[2].z);
      projected+=cross(thumb,d)*free;
    }
    let restX=normalize(across+(.748-.514*free)*crossAxis);
    let angle=atan2(dot(cross(restX,projected),d),dot(restX,projected)+.0001);
    var turn=clamp(angle,-1.72,1.72);
    if(free>.0){
      // Avoid the ±pi discontinuity as the forearm turns through
      // a fully pronated wrist. The palm can still roll freely.
      let y=dot(cross(restX,projected),d);
      let limited=1.31*y/(.418*scaled+.714*length(projected));
      turn=mix(turn,limited,free);
    }
    let twist=turn*smoothstep(.08,.59,length(projected)/scaled);
    let lateral=cross(d,restX);
    let near=restX*cos(twist*.097)+lateral*sin(twist*.097);
    let far=restX*cos(twist*.932)+lateral*sin(twist*.932);
    let rest=hand-bind;
    let proximal=alongArm(rest,delta,near,elbow,bind,scaled);
    let distal=transpose(alongArm(rest,delta,far,elbow,bind,scaled));
    let m=transpose(proximal);
    bones[slot+1u].now=mat3x4f(m[0],m[1],m[2]);
    current=mat3x4f(distal[0],distal[1],distal[2]);
  }
  bones[idx+28u+k]=Joint(current,bones[idx+28u+k].now);
}
@compute @workgroup_size(32)
fn perform(@builtin(global_invocation_id) i:vec3u){
  let cue=cues[i.x];
  if(cue.actor.x<0.){return;}
  let o=objects[u32(cue.actor.x)];
  let seed=cue.actor.y;let mood=cue.actor.z;let role=cue.actor.w;
  let act=activity[i.x];
  let exchange=cue.task.x>0.;
  var hit=cue.reaction;
  let responding=hit.x!=0.;
  let adrift=hit.x==5.;
  // Give a checking step time to turn the shoulder before the palm
  // comes up. Retain any anticipatory duck already in progress.
  let alarm=select(.081,.116,hit.x>=1.&&hit.x<=3.);
  let shock=max(cue.action.y,select(.0,interval(hit.y,.0,alarm,.35,1.32),responding));
  let time=cue.action.z;
  var deal:Transfer;
  if(exchange){deal=inspectItem(i.x,cue,time);}
  let offBalance=select(.0,interval(hit.y,.066,.338,1.618,2.786),hit.x==2.||hit.x==3.);
  let reply=select(.0,cue.task.z*offBalance,hit.x==2.||hit.x==3.);
  let look=clamp((cue.action.x+select(act.bearing.z,0.,exchange))*(1.-offBalance*.831)+reply*1.41,-1.29,1.29);
  let sampleId=u32(max(0.,-o.motion.w));
  let holding=sampleId>0u;
  let concern=select(0.,cue.task.z,role==0.&&cue.task.x==0.&&!holding&&!responding);
  let idx=u32(o.motion.x)*32u;let model=u32(o.motion.y);
  let climbing=role==7.;
  let clock=select(act.stance.z,act.stance.z*3.14159265,climbing);
  let walk=select(act.stance.w,.715,climbing);
  let rowing=role==4.;
  let passenger=role==8.;
  var bearing=transpose(mat4x4f(o.x,o.y,o.z,vec4f(0.,0.,0.,1.)));
  bearing[3]+=vec4f(act.stance.x,0.,act.stance.y,0.);
  if(role==9.){
    // Tied alongside. Same wave probes and history as the moving crew.
    let drive=strokes[i.x];
    emit(idx+20u,turnHull(afloat(bearing,drive),drive));
    return;
  }
  var oarFrame=bearing;
  var pull=0.;var returnStroke=0.;
  if(rowing){
    // Boat entries use a dense run at the head of the cue list.
    let drive=strokes[i.x];
    let boat=afloat(bearing,drive);
    bearing=slide(boat,footboard);
    oarFrame=mountedOar(bearing,drive);
    emit(idx+20u,turnHull(boat,drive));
    pull=drive.shaft.w;
    returnStroke=drive.trim.w;
  }
  if(passenger){
    let drive=strokes[i.x];
    let boat=afloat(bearing,drive);
    let seat=drive.seat;
    let position=vec3f(seat.w,.117,seat.x);
    // The falling side is measured in the hull frame, also for passengers
    // who started seated backwards. Turn toward the rail as they slip.
    let free=select(.0,interval(hit.y,.036,.381,4.156,4.795),adrift);
    // A rider looking astern rolls the other way in their own frame.
    // Keep the shortest path. Do not spin them halfway round the seat.
    let aft=cos(seat.y)<0.;
    let square=select(0.,3.14159265,aft);
    if(adrift&&aft){hit.z=-hit.z;}
    let at=hinge(slide(boat,position),vec3f(0.),vec3f(0.,mix(seat.y,square,free),0.));
    bearing=mat4x4f(at[0]*seat.z,at[1]*seat.z,at[2]*seat.z,at[3]);
    emit(idx+19u,bearing);
  }
  let cooking=cue.task.x<0.;
  var prep:Work;
  if(cooking){
    prep=prepare(bearing,cue);
    emit(idx+20u,prep.tool);
  }
  let row=select(0.,1.,rowing);
  let laden=select(0.,1.,model==0u||model==6u||model==7u);
  let standing=1.-walk;
  let low=role==5.||role==6.||passenger;
  var responsePose:Recovery;
  if(responding){responsePose=recovery(hit,low,seed,cue.task.zw);}
  if(!exchange&&!cooking&&!climbing){
    let transfer=select(1.,1.-smoothstep(.021,.291,hit.y),responding);
    let flinch=cue.task.y*transfer;
    let pinch=abs(flinch);
    // Someone with both hands free can tuck their chin behind a
    // forearm. Drop onto bent knees and hinge at the waist, keeping
    // the feet in the same solve. See stature() for the sweep.
    let crouch=select(0.,smoothstep(.125,.64,o.motion.w)*smoothstep(.224,.741,pinch)*
      smoothstep(.457,.883,cue.action.y),role==0.&&laden<.5);
    responsePose.pelvis+=vec3f(0.,-.202*crouch,-.102*crouch);
    responsePose.torso.x+=.401*crouch;
    responsePose.skull.x-=.135*crouch;
    // Drop the knees first and turn the shoulders while the planted
    // ankle (or seat) remains fixed. Keep the eyes on the crossing.
    responsePose.pelvis+=select(vec3f(.069*flinch,-.086*pinch,-.023*pinch),vec3f(0.),low);
    responsePose.torso+=vec3f(.16*pinch,-.36*flinch,-flinch*select(.297,.409,rowing));
    responsePose.skull+=vec3f(.096*pinch,.194*flinch,flinch*.219);
  }
  // Bend at the knees and lean forward before offering an empty hand.
  // The second arm provides balance. Tools and both sides of a sale
  // retain their own target instead.
  responsePose.pelvis+=vec3f(.046*cue.task.w,-.232,.046)*concern;
  responsePose.torso+=vec3f(.438,-.064*cue.task.w,.086*cue.task.w)*concern;
  responsePose.skull+=vec3f(-.284,.026*cue.task.w,0.)*concern;
  let routine=select(1.,1.-responsePose.plant,adrift);
  let trading=select(0.,1.,role==1.||role==2.||role==5.);
  let vendor=select(0.,1.,role==1.||role==5.);
  let attention=.5+.5*sin(time*1.1+seed);
  let explain=select(act.bearing.w,deal.voice,exchange);
  let duck=shock*(1.-responsePose.plant)*(.21+.79*smoothstep(.21,.64,mood))*select(1.,.636,exchange);
  let talk=sin(time*(2.07+.44*mood)+seed)*standing*routine;
  let place=time*(.981+.736*fract(seed*5.89))+seed;
  let work=select(0.,.5+.5*sin(place),low)*(1.-shock)*select(1.,.26,passenger);
  let sell=smoothstep(.23,.938,explain)*vendor*(1.-shock);
  let bend=select(select(select(.114*sell,.181+.387*work,low),deal.bow,exchange),prep.lean,cooking);
  let response=sin(time*6.72+seed)*shock*routine;
  let phase=clock+.42;
  let sway=(.019*row+.026*sin(phase)*walk+select(.028,.016,low)*sin(seed+time*.712)*standing)*routine;
  let step=saturate(walk);
  let slot=u32(o.motion.x)*2u;
  var left:TargetLeg;var right:TargetLeg;
  if(rowing){
    left=brace(bearing,model,0u);right=brace(bearing,model,1u);
  }else if(climbing){
    left=stairFoot(bearing,model,0u,act.stance.z,act.step.x,slot,time);
    right=stairFoot(bearing,model,1u,act.stance.z,act.step.x,slot+1u,time);
  }else{
    left=reach(bearing,act,model,slot,0u,clock,time,rowing);
    right=reach(bearing,act,model,slot+1u,1u,clock+3.14159,time,rowing);
    if(low){
      left=kneel(bearing,model,0u,seed);
      right=kneel(bearing,model,1u,seed);
    }else{
      let pair=laneStep(bearing,left,right,slot,act.step.w);
      left=pair.left;right=pair.right;
    }
  }
  if(responsePose.plant>.0001){
    left=balanceFoot(bearing,model,0u,hit,responsePose,left);
    right=balanceFoot(bearing,model,1u,hit,responsePose,right);
  }
  let planted=select(0.,responsePose.plant,hit.x==2.||hit.x==3.);
  let hipsAt=slide(bearing,vec3f(sway*(1.-planted),0.,0.));
  let flexL=bendFor(bearing,model,5u,(hipsAt*vec4f(pivot(model,5u),1.)).xyz,left.point);
  let flexR=bendFor(bearing,model,11u,(hipsAt*vec4f(pivot(model,11u),1.)).xyz,right.point);
  let posture=-.063*step*pow(abs(cos(phase)),2.)-mix(.181,.105,row)*duck-.016-row*(.061+.018*pull-.012*returnStroke);
  let hip=pivot(model,0u);
  let support=min(flexL,flexR);
  let adjust=select(.0,-.022-.011*sin(clock*2.),climbing);
  let normalBob=select(min(posture+adjust,max(-.229,support-.009)),.341-hip.y,low);
  let bob=mix(normalBob,select(-.016,.341-hip.y,low),responsePose.plant);
  let stoop=select(0.,.118-.092*bearing[2].z+.026*cos(clock*2.),climbing);
  let root=slide(bearing,vec3f(select(sway*(1.-planted),0.,low),bob,select(.0,-.113,low))+responsePose.pelvis);
  // A turn may start on a planted foot. Keep the pelvis aligned with
  // the supporting legs, then let the shoulders lead the change of route.
  let span=left.point-right.point;
  let along=dot(span,normalize(bearing[2].xyz));
  let across=dot(span,normalize(bearing[0].xyz));
  let narrow=(1.-smoothstep(.064,.211,across))*step;
  let footAxis=atan2(across,max(.045,abs(along)));
  let swivel=-sign(along)*clamp(.223-footAxis,0.,.497)*narrow;
  let hipAngle=(.113*cos(phase)*step*(1.-narrow)+swivel+.015*laden*sin(time*3.+seed))*(1.-planted);
  let hips=hinge(root,hip,vec3f(select(.025,0.,low),hipAngle,.041*sin(phase)*step+select(.028,.007,low)*talk)+responsePose.torso*vec3f(.19,.56,.46));
  // Neighbours acknowledge each other between steps. The look leads
  // the turn and the hand comes up last. A distinct rest in every cycle
  // keeps a new choice of movement continuous across the interval edge.
  let habit=traits(o.motion.x+6171.);
  let cycle=2.873+.911*habit.z;
  let stride=time/cycle+seed*.939;
  let decision=traits(floor(stride)+739.*o.motion.x+5071.);
  let pause=fract(stride);
  let settle=smoothstep(.061,.226,pause)*(1.-smoothstep(.587,.941,pause));
  let release=1.-smoothstep(.0,.764,max(shock,concern));
  let casual=select(.0,release,(role==0.||role==3.||climbing)&&!holding&&!exchange&&!cooking);
  let neighbour=casual*(1.-smoothstep(.092,.748,abs(look)))*(1.-.69*laden);
  let openPalm=neighbour*select(.49+.51*standing,.286,climbing);
  let listen=smoothstep(-.433,.627,decision.x)*neighbour;
  let acknowledge=smoothstep(.023,.162,pause)*(1.-smoothstep(.592,.846,pause))*listen;
  let sidelong=(.428+.139*habit.w)*select(-1.,1.,decision.w>.0);
  let conversational=settle*openPalm*smoothstep(-.178,.883,decision.y);
  let inclination=.102*acknowledge*sin(17.46*pause-.763);
  let lean=casual*(.066*habit.w+.063*decision.z*settle)*standing;
  let cant=casual*(.027*habit.z+.067*decision.w*settle)*standing;
  let breath=.011*sin(time*2.32+seed);
  var spine=vec3f(.162*row+.139*pull-.062*returnStroke+(.056*step+.203*laden)*(1.-planted)+ .39*duck+stoop+bend+.041*vendor*attention+breath,-.051*cos(phase)*step,-sway*.87)*routine+responsePose.torso;
  spine+=vec3f(lean,.164*sidelong*listen*settle,cant);
  let shoulders=vec3f(breath+.048*talk-.054*conversational,(-.332*pull-.132*cos(phase)*step+.081*talk+.182*look+.197*listen*settle*sidelong)*routine,.012*response-.443*cant);
  if(hit.x==3.&&laden>.5){
    let stop=braceLoad(model,hip,hip.y+bob+responsePose.pelvis.y,spine,shoulders);
    spine.x+=stop;
    responsePose.skull.x-=.71*stop;
  }
  let mid=hinge(root,hip,spine);
  let chest=hinge(mid,pivot(model,2u),shoulders);
  if(rowing){
    let held=adjustOar(bearing,chest,model,oarFrame);
    oarFrame[3]=mix(held[3],oarFrame[3],responsePose.reach);
  }
  let neck=hinge(chest,pivot(model,3u),vec3f(-.17*pull-.189*laden-.434*stoop-.232*duck-.133*shock,.27*look,.022*talk)*routine+responsePose.skull);
  let shipLook=select(.0,.29*tanh(sin(.731*time+seed)*3.7)*(1.-shock),passenger);
  let focus=.711*sidelong*acknowledge+prep.aim+shipLook+(.22*tanh(sin(.87*time+seed*3.)*3.)+.106*sin(.93*time+seed))*select(1.,.289,exchange)*(1.-.719*offBalance)+.683*look;
  let lower=select(0.,.228+.087*bearing[2].z,climbing)+select(trading*(.14+.161*attention)+.075*laden+.042*sell,select(.253+.142*work,-.018+.161*work,passenger),low);
  let glance=hinge(neck,pivot(model,4u),vec3f(select(select(lower,deal.eyes,exchange),prep.nod,cooking)*(1.-shock)-.064*step-.637*cue.action.w*(1.-offBalance)-.086*shock+.031*talk+.038*response+inclination-.67*lean,focus,.046*sin(.83*time+seed)+.069*acknowledge*habit.w)*routine);
  expression(idx,model,glance,time,seed,talk,max(trading*explain,.671*conversational),shock,look,cue.action.w,hit);
  emit(idx,hips);emit(idx+1u,mid);emit(idx+2u,chest);emit(idx+3u,neck);emit(idx+4u,glance);
  var sampleFrame=bearing;
  if(exchange){
    sampleFrame=deal.frame;
    emit(idx+20u,sampleFrame);
  }else if(holding){
    // Rest the offered object in both palms, lift it while speaking and
    // withdraw it when startled. Slot 20 is shared by both IK goals and
    // the independently culled ceramic, food, flower or woven mesh.
    let offer=explain*(1.-shock);
    let rhythm=sin(phase*.731+seed);
    let delicate=sampleId==4u;
    let near=sampleId==5u||sampleId==2u;
    let small=select(.0,-.049,delicate);
    let cupped=vec3f(.067*sin(place)*cos(phase*.32),1.108+.046*rhythm+.143*offer+small,.331+.147*offer);
    let seated=vec3f(.044*cos(place)+.012,.527-.211*work+.038*rhythm,.263+.127*work+.045*offer);
    let shield=vec3f(-.057,select(1.094,.536,low),.279);
    let lap=vec3f(.017*cos(place),.419-.022*work+.014*rhythm+small,.223+.029*work);
    let rest=select(select(cupped,seated,low),lap,passenger);
    let anchor=mix(rest,shield,smoothstep(.16,.628,shock));
    let rock=select(.186,.079,near)*select(1.,.536,passenger);
    let tilt=vec3f(-.076+rock*cos(place),.214*sin(place*.79),rock*.812*sin(2.*place+.4));
    // The passenger lets go. The goods tip over on the deck and
    // remain aboard until the hands return to the seat.
    let loose=select(.0,interval(hit.y,.071,.417,4.173,4.697),adrift);
    let fallen=vec3f(-hit.z*.167,.029,.384);
    let spill=vec3f(.064,.826,hit.z*.072);
    let position=mix(anchor,fallen,loose);
    sampleFrame=hinge(slide(bearing,position),vec3f(0.),mix(tilt,spill,loose));
    emit(idx+20u,sampleFrame);
  }
  // People vary how they take the weight, even between two steps
  // of the same length. Rest the free forearm for part of a walk.
  // Keep the palm fixed on a mecapal while the elbow turns under it.
  let balance=.36+.29*laden+.17*habit.z;
  let elbowRest=settle*casual*smoothstep(-.46,.826,decision.y);
  let counter=casual*(.129*sin(clock+seed+.873)*walk+.218*habit.y);
  let reposition=counter+elbowRest*(.282+.111*decision.w);
  var palmSupport=select(.0,responsePose.reach,hit.x==1.);
  if(hit.x==2.||hit.x==3.){
    let forward=hit.x==2.;
    palmSupport=interval(hit.y,.0,.071,select(2.997,3.276,forward),select(3.194,3.489,forward));
  }
  for(var k=0u;k<2u;k++){
    let base=5u+k*6u;
    let side=1.-2.*f32(k);
    let turn=clock+f32(k)*3.14159;
    let p0=pivot(model,base);
    var leg=left;
    if(k!=0u){leg=right;}
    let knee=solveLeg(bearing,hips,idx+base,model,base,side,leg,adrift&&responsePose.plant>.018,hit,responsePose.plant);
    let upper=knee.x;let lowerLeg=knee.y;
    let lift=select(0.,1.,mood*side<0.||mood<.25);
    let nearArm=smoothstep(.05,.91,trading*(.39+.68*explain+.286*side*sin(seed+clock)));
    let protect=shock*select(.41,1.,side*(mood-.5)<0.);
    let character=traits(o.motion.x+37.);
    let style=.329+.069*character.x+.074*abs(act.bearing.x);
    let swing=style*cos(turn+.312+.089*character.w)*walk*(1.-.526*laden)+.036*cos(place*2.+side)+.049*character.z;
    let hold=select(0.,1.,(model==6u&&side>0.)||(model==0u&&side<0.&&mood>.521)||(model==7u&&side<0.));
    let pinch=select(u32(act.step.z)%2048u,u32(act.step.z)/2048u,k>0u);
    let close=smoothstep(.071,.839,f32(pinch)/2047.);
    let shield=close*smoothstep(.09,.57,protect);
    let guard=saturate(.729*protect+.181*lift*shock);
    // Offer the free hand. Keep both arms inside the clearance
    // interval calculated by the crowd solver at a close pass.
    let address=conversational*(1.-hold)*(1.-close)*smoothstep(-.21,.61,side*habit.x);
    let gesture=(1.-close*.826)*nearArm+.863*address;
    let free=casual*(1.-hold)*(1.-close);
    let preferred=.5+.5*side*habit.x;
    let fold=(1.-hold)*(1.-close)*balance*(.215*free*preferred+elbowRest*(.531+.53*preferred));
    let roll=.432*address+free*(.103*habit.z+.069*sin(turn-.487));
    let forward=.253*fold-.071*free*preferred;
    let upperArm=mix(swing+forward-.053-.49*gesture-.112*vendor-1.18*protect-.671*hold,-.277-.087*guard,shield);
    let elbow=mix(-.167-fold-.19*step-.164*cos(turn+.49)*step-gesture*(.85+.29*talk)-.823*protect-1.48*hold,
      -1.73-.524*guard,shield);
    let sleeved=model==1u||model==5u||model==8u||model==12u;
    let freeArm=select(.016,.181,sleeved);
    let flare=side*(freeArm+.023+.073*fold+.051*free*preferred-.016*step+.029*talk+.192*gesture+.238*protect*(1.-.832*close)+.079*lift*trading+.038*laden);
    let arm=hinge(chest,pivot(model,base+3u),vec3f(upperArm,-side*(.098+.341*nearArm+roll),flare));
    let forearm=hinge(arm,pivot(model,base+4u),vec3f(elbow,side*.068,-side*(.097+.063*trading)));
    let hand=hinge(forearm,pivot(model,base+5u),vec3f(.132+.161*talk+.123*fold-.25*address,-side*(.129+.41*roll),-side*(.064+.157*nearArm-.074*fold)));
    var responseHand=responsePose;
    if(rowing){
      // Lift the near end by the throat first, then slide to the
      // working grip as the other hand takes the crossbar.
      let lower=adrift&&side>0.;
      let closeUp=select(.0,interval(hit.y,3.18,3.79,4.35,4.723),lower);
      let nearEnd=slide(oarFrame,vec3f(.0,.411*closeUp,.0));
      paddleGrip(bearing,chest,idx+base+3u,model,base+3u,side,nearEnd);
      if(lower){responseHand.reach*=1.-smoothstep(3.905,4.173,hit.y);}
    }else if(cooking){
      kitchenHand(bearing,chest,prep,idx+base+3u,model,base+3u,side);
    }else if(exchange){
      passItem(bearing,chest,deal,idx+base+3u,model,base+3u,side,u32(cue.task.w),place);
    }else if(holding){
      present(bearing,chest,sampleFrame,idx+base+3u,model,base+3u,side,sampleId,place);
    }else if(low||vendor>.5){
      tend(bearing,chest,idx+base+3u,model,base+3u,side,place,work,low,sell,mood,shock);
    }else if(hold>0.){
      carry(bearing,chest,glance,idx+base+3u,model,base+3u,side,reposition);
    }else{
      emit(idx+base+3u,arm);emit(idx+base+4u,forearm);emit(idx+base+5u,hand);
    }
    if(concern>.001){
      offerHand(bearing,chest,idx+base+3u,model,base+3u,side,side*cue.task.w>0.,concern);
    }
    // A carrier reaches with the hand on the departing side.
    // Keep the other wrist and fingers wrapped around the head strap.
    if(hit.x==7.&&side*hit.z<=0.){responseHand.reach=0.;}
    if(responseHand.reach>.001){
      catchHand(bearing,chest,idx+base+3u,model,base+3u,side,hit,responseHand,hold>.5);
    }
    turnSleeve(idx,model,k,length(bearing[1].xyz),concern>.001||responding||rowing||holding||exchange||hold>0.||low||vendor>.5,palmSupport);
    let clench=select(select(.212+.107*sin(turn+1.39)+.129*step,.959+.211*row,rowing||hold>0.),.484+.173*sin(place+side),holding);
    let catchGrip=deal.amount*select(1.,.074,exchange&&cue.task.w==4.&&side<0.);
    let open=select(saturate(max(concern,max(shock,nearArm))*(1.-hold)*(1.-row)),.341+.359*deal.voice,exchange);
    let grip=select(clench,.119+.059*sin(place+side)+.373*catchGrip,exchange);
    let curl=mix(select(grip,prep.reach,cooking),.083+select(.418,-.083,planted>.0)*responseHand.grasp,responseHand.reach);
    let spread=max(select(open,.147,cooking),responseHand.reach*.78);
    fingerPose(idx,model,base,k,side,curl,spread*(1.-.87*select(0.,responseHand.grasp,adrift)));
    let woman=sleeved;
    let soft=mix(upper,.71*upper,.825*smoothstep(.53,1.26,-upper));
    let hang=select(select(upper,soft,climbing),.469*upper+.209*lowerLeg,woman);
    var skirt=hinge(root,p0,vec3f(hang+.024*sin(turn-.74)*walk,.036*sin(phase),side*.023));
    if(!woman&&!climbing){
      let cloth=bones[idx+base].now;
      skirt=transpose(mat4x4f(cloth[0],cloth[1],cloth[2],vec4f(0.,0.,0.,1.)));
    }
    emit(idx+17u+k,skirt);
  }
  let cloth=hinge(chest,pivot(model,2u),vec3f(.102+.068*step+.106*sin(turning(time,seed)),.11*cos(phase+.33)*walk,.064*talk));
  // The boatman has no mantle. His free palette slot carries the paddle.
  if(rowing){emit(idx+19u,oarFrame);}else if(!passenger){emit(idx+19u,cloth);}
}
fn turning(time:f32,seed:f32)->f32{return 1.78*time+seed;}
fn orient(v:vec3f,axis:vec3f,dp:f32)->vec3f{
  return v+cross(axis,v)+cross(axis,cross(axis,v))/max(.0001,1.+dp);
}
fn bindLimb(m:mat4x4f,bind:vec3f,bindDir:vec3f,origin:vec3f,dir:vec3f)->mat4x4f{
  let a=normalize((m*vec4f(bindDir,0.)).xyz);let b=normalize(dir);
  let dp=dot(a,b);let axis=cross(a,b);
  let x=orient(m[0].xyz,axis,dp);let y=orient(m[1].xyz,axis,dp);let z=orient(m[2].xyz,axis,dp);
  return mat4x4f(vec4f(x,0.),vec4f(y,0.),vec4f(z,0.),vec4f(origin-x*bind.x-y*bind.y-z*bind.z,1.));
}
struct Grasp{wrist:vec3f,x:vec3f,y:vec3f,z:vec3f}
fn bindPalm(frame:mat4x4f,paddle:mat4x4f,side:f32)->Grasp{
  // Hands are closed with the thumb along the timber. The upper palm
  // presses down on the cross piece and the lower palm wraps the shaft.
  let top=side<0.;
  let grip=(paddle*vec4f(0.,select(-.472,.029,top),0.,1.)).xyz;
  let scale=length(frame[0].xyz);
  let rise=dot(grip-frame[3].xyz,frame[1].xyz)/(scale*scale);
  let forward=frame[2].xyz+select(-.249,.31+1.26*(rise-1.281),top)*frame[1].xyz;
  let z=select(paddle[1].xyz,paddle[0].xyz,top);
  let y=normalize(z*dot(z,forward)/(scale*scale)-forward)*scale;
  let x=cross(y,z)/scale;
  let wrist=grip+side*.042*x+.085*y-.015*z;
  return Grasp(wrist,x,y,z);
}
// Project the full rigid shaft, keeping both hands within their allowed
// arm spans even when the paddler lowers a shoulder to dodge the eagle.
fn adjustOar(frame:mat4x4f,torso:mat4x4f,model:u32,paddle:mat4x4f)->mat4x4f{
  let a0=pivot(model,8u);
  let a1=pivot(model,9u);
  let a2=pivot(model,10u);
  let scale=length(frame[0].xyz);
  let span=(distance(a0,a1)+distance(a1,a2)-.006)*scale;
  let p0=bindPalm(frame,paddle,1.).wrist-(torso*vec4f(a0,1.)).xyz;
  let p1=bindPalm(frame,paddle,-1.).wrist-(torso*vec4f(pivot(model,14u),1.)).xyz;
  var fix=vec3f(0.);
  for(var j=0;j<4;j++){
    let a=p0+fix;
    fix-=a*max(0.,1.-span/max(length(a),.001));
    let b=p1+fix;
    fix-=b*max(0.,1.-span/max(length(b),.001));
  }
  return mat4x4f(paddle[0],paddle[1],paddle[2],paddle[3]+vec4f(fix,0.));
}
fn paddleGrip(frame:mat4x4f,torso:mat4x4f,joint:u32,model:u32,first:u32,side:f32,paddle:mat4x4f){
  let hand=bindPalm(frame,paddle,side);
  let scale=length(frame[0].xyz);
  let pole=normalize((frame*vec4f(side*.791,-.644,-.173,0.)).xyz);
  let prior=bones[joint+2u].now;
  workGrip(frame,torso,joint,model,first,hand.wrist,-hand.y,pole,scale,0.);
  let anchor=pivot(model,first+2u);
  let p=vec4f(anchor,1.)*bones[joint+2u].now;
  let base=p-hand.x*anchor.x-hand.y*anchor.y-hand.z*anchor.z;
  emit(joint+2u,mat4x4f(vec4f(hand.x,0.),vec4f(hand.y,0.),vec4f(hand.z,0.),vec4f(base,1.)));
  bones[joint+2u].previous=prior;
}
fn present(frame:mat4x4f,torso:mat4x4f,base:mat4x4f,joint:u32,model:u32,first:u32,side:f32,prop:u32,phase:f32){
  let scale=length(frame[1].xyz);
  let radius=array<f32,6>(0.,.079,.107,.108,.035,.124)[prop];
  let level=select(-.032,.027*side,prop==4u);
  let q=vec3f(side*radius,level,.023*side+.018*cos(phase*2.6));
  let center=(base*vec4f(q,1.)).xyz;
  let finger=normalize((base*vec4f(-side*.493,.217,.722,0.)).xyz);
  let wrist=center-finger*(.074*scale)+frame[0].xyz*side*.019;
  let pole=normalize((frame*vec4f(side*.92,-1.,-.293,0.)).xyz);
  workGrip(frame,torso,joint,model,first,wrist,finger,pole,scale,.074);
}
fn tend(frame:mat4x4f,torso:mat4x4f,joint:u32,model:u32,first:u32,side:f32,phase:f32,work:f32,low:bool,sell:f32,mood:f32,shock:f32){
  let scale=length(frame[1].xyz);
  let busy=select(.23,1.,side*(mood-.5)>.0);
  let wave=sin(phase*1.33+side*2.31);
  let pull=sell*busy;
  var palm=vec3f(.141*side+.048*wave, .937+.233*pull+.066*wave, .318+.291*pull+.048*wave);
  var fingerAxis=vec3f(-.539*side,-.317+.47*pull,.76);
  if(low){
    palm=vec3f(side*(.149+.041*wave)+.071*work*wave,.458-.274*work*busy+.039*wave,.327+.237*busy+.083*work);
    fingerAxis=vec3f(-.492*side,-.376-.52*work,.73);
  }
  let rise=smoothstep(.093,.71,shock);
  palm=mix(palm,vec3f(side*.187,select(1.374,.847,low),.286),rise);
  let pole=normalize((frame*vec4f(side*.85,-.83,-.33,0.)).xyz);
  let finger=normalize((frame*vec4f(mix(fingerAxis,vec3f(-.247*side,.83,.27),rise),0.)).xyz);
  let wrist=(frame*vec4f(palm,1.)).xyz-finger*.072*scale;
  workGrip(frame,torso,joint,model,first,wrist,finger,pole,scale,.072);
}
fn strap(head:mat4x4f,torso:mat4x4f,local:vec3f)->vec3f{
  let q=vec4f(local,1.);
  return mix((torso*q).xyz,(head*q).xyz,smoothstep(-.246,.011,local.z));
}
fn carry(frame:mat4x4f,torso:mat4x4f,head:mat4x4f,joint:u32,model:u32,first:u32,side:f32,roll:f32){
  // Follow the very same head/chest blend as the two cords of the
  // mecapal. Orient the palm across the curve, independently of the arm.
  let skull=pivot(model,4u);
  let before=strap(head,torso,skull+vec3f(side*.071,.067,-.022));
  let tie=vec3f(side*.111,skull.y+.034,-.071);
  let grip=strap(head,torso,tie);
  let after=strap(head,torso,vec3f(side*.146,skull.y-.026,-.143));
  let scale=length(frame[1].xyz);
  let z=normalize(after-before);
  let down=normalize(cross(z,head[0].xyz));
  let across=cross(down,z);
  let y=normalize(down+side*.392*across);
  let x=cross(y,z);
  let wrist=grip+scale*(side*.048*x+.109*y-.017*z);
  let pole=normalize((frame*vec4f(side*(1.013-.579*roll),-.873-.492*roll,.77+.836*roll,0.)).xyz);
  let prior=bones[joint+2u].now;
  workGrip(frame,torso,joint,model,first,wrist,normalize(-y-.13*side*x+.228*z),pole,scale,-1.);
  let anchor=pivot(model,first+2u);
  let p=vec4f(anchor,1.)*bones[joint+2u].now;
  let offset=p-scale*(x*anchor.x+y*anchor.y+z*anchor.z);
  emit(joint+2u,mat4x4f(vec4f(x*scale,0.),vec4f(y*scale,0.),vec4f(z*scale,0.),vec4f(offset,1.)));
  bones[joint+2u].previous=prior;
}
// For loose work use the point on the bowl, cloth or produce as the
// target. Roll the elbow toward an easier reach before distributing the
// remaining angle between the forearm and open hand. The paddle and
// mecapal have their own fixed contact frames and never slide.
fn workGrip(frame:mat4x4f,torso:mat4x4f,joint:u32,model:u32,first:u32,wrist:vec3f,finger:vec3f,pole:vec3f,scale:f32,handle:f32){
  let a0=pivot(model,first);let a1=pivot(model,first+1u);let a2=pivot(model,first+2u);
  let start=(torso*vec4f(a0,1.)).xyz;
  let L=distance(a1,a0)*scale;let R=distance(a2,a1)*scale;
  let reach=max(0.,handle)*scale;
  let anchor=wrist+finger*reach;
  var aim=finger;
  var elbow=vec3f(0.);
  var end=vec3f(0.);
  let passes=select(1u,3u,handle>0.);
  for(var i=0u;i<passes;i++){
    let delta=anchor-aim*reach-start;
    let dir=normalize(delta);
    let reference=normalize(pole-dot(pole,dir)*dir);
    let C=clamp(length(delta),.037,L+R-.0001);
    let theta=cosineRule(L,C,R);
    let bend=L*sin(theta);
    let along=L*cos(theta);
    end=start+dir*C;
    let firstArm=normalize(dir*(C-along)-reference*bend);
    let angle=1.-smoothstep(.269,.893,dot(firstArm,finger));
    let blend=select(select(.0,.636,handle<0.),.461,handle>0.)*angle;
    let around=normalize(reference-blend*(finger-dir*dot(dir,finger)));
    elbow=start+dir*along+around*bend;
    if(handle>0.){
      let out=normalize(end-elbow);
      // Soften the end of the reach to avoid a snapping change of grip
      // when a trader begins to shield the face.
      let align=dot(out,finger);
      let cosine=mix(max(align,.784),1.,.073*(1.-smoothstep(.731,.896,align)));
      let turn=finger-out*align;
      let amount=sqrt(max(0.,1.-cosine*cosine)/max(.000001,dot(turn,turn)));
      aim=normalize(out*cosine+turn*amount);
    }
  }
  let handAxis=select(.012,-.012,first==8u);
  emit(joint,bindLimb(frame,a0,a1-a0,start,elbow-start));
  emit(joint+1u,bindLimb(frame,a1,a2-a1,elbow,end-elbow));
  emit(joint+2u,bindLimb(frame,a2,vec3f(handAxis,-.092,.021),end,aim));
}

fn reachHand(frame:mat4x4f,torso:mat4x4f,joint:u32,model:u32,first:u32,wrist:vec3f,finger:vec3f,pole:vec3f,scale:f32){
  let a0=pivot(model,first);let a1=pivot(model,first+1u);let a2=pivot(model,first+2u);
  let start=(torso*vec4f(a0,1.)).xyz;
  let dir=normalize(wrist-start);
  let axis=normalize(pole-dot(pole,dir)*dir);
  let L=distance(a1,a0)*scale;let R=distance(a2,a1)*scale;
  let C=clamp(length(wrist-start),.037,L+R-.0001);
  let theta=cosineRule(L,C,R);
  let elbow=start+L*(dir*cos(theta)+axis*sin(theta));
  let end=start+dir*C;
  emit(joint,bindLimb(frame,a0,a1-a0,start,elbow-start));
  emit(joint+1u,bindLimb(frame,a1,a2-a1,elbow,end-elbow));
  emit(joint+2u,bindLimb(frame,a2,vec3f(0.,-1.,.17),end,finger));
}
