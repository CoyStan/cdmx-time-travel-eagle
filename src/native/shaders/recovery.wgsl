// One continuous performance from interrupted walk or stroke to recovery.
// Feet and hands have independent contacts. All offsets are in the local
// metre frame before stature and the moving deck transform are applied.
struct Recovery {
  pelvis:vec3f, torso:vec3f, skull:vec3f,
  plant:f32, reach:f32, grasp:f32, immerse:f32, rail:vec2f, instinct:vec4f
}
fn interval(t:f32,a:f32,b:f32,c:f32,d:f32)->f32{
  return smoothstep(a,b,t)*(1.-smoothstep(c,d,t));
}
// Loaded backs can rest on the cargo. Find the lowest pitch for which
// both bottom corners of the carrying frame clear the stone. These are
// the bind-space rims from provisions, rigidly attached to joint 2.
// For the YXZ hinge the height of each rim is h + b cos(x) - z sin(x).
fn braceLoad(model:u32,hip:vec3f,height:f32,spine:vec3f,shoulders:vec3f)->f32{
  var rim=vec3f(.079,.941,-.512);
  if(model==6u){rim=vec3f(.112,.8789,-.4877);}
  if(model==7u){rim=vec3f(.1204,.8906,-.4809);}
  let frame=hinge(mat4x4f(vec4f(1.,0.,0.,0.),vec4f(0.,1.,0.,0.),vec4f(0.,0.,1.,0.),vec4f(0.,0.,0.,1.)),pivot(model,2u),shoulders);
  let roll=vec2f(sin(spine.z),cos(spine.z));
  var stop=-1.57;
  for(var i=0;i<2;i++){
    let v=(frame*vec4f(rim,1.)).xyz-hip;
    let b=dot(roll,v.xy);
    let a=-v.z;
    stop=max(stop,asin(clamp((.002-height)/length(vec2f(a,b)),-1.,1.))-atan2(b,a));
    rim.x=-rim.x;
  }
  let delta=stop-spine.x;
  let cushion=max(.0,.135-abs(delta));
  return max(delta,0.)+cushion*cushion/(4.*.135);
}
fn recovery(hit:vec4f,seated:bool,seed:f32,rail:vec2f)->Recovery{
  var r:Recovery;
  let kind=hit.x;let t=hit.y;let side=hit.z;let load=hit.w;
  let blink=interval(t,.0,.09,.144,.38);
  let check=interval(t,.0,.132,.227,.55);
  let tip=interval(t,.018,.25,.36,.813);
  let lead=interval(t,.0,.168,.44,.97);
  let spring=interval(t,.27,.48,.53,.91);
  let catchup=interval(t,.46,.73,.78,1.42);
  let force=.52+.48*load;
  if(kind==5.){
    // Work in the rider's scaled seat or footboard frame. The shoulders
    // go over first. The body turns toward the gunwale under the water.
    let out=smoothstep(.067,.592,t);
    // The blow drives a shoulder. The other arm can still be on the
    // paddle for several frames before it opens to check the fall.
    let habit=.5+.5*sin(seed*16.579+1.715);
    let ducking=.5+.5*sin(seed*9.631+3.475);
    let hand=.5+.5*cos(11.471*seed+1.41*side);
    let decision=.5+.5*sin(seed*38.951+2.87*side);
    r.instinct=vec4f(habit,ducking,hand,decision);
    let checkFall=interval(t,.039+.031*hand,.143+.082*hand,.258,.493);
    let recoil=interval(t,.0,.084,.121,.311);
    let tuck=interval(t,.067,.275,.316,.563);
    let dive=interval(t,.018,.437,.512,.936);
    let sink=interval(t,.424,.665,.728,1.093);
    let swim=interval(t,.713,1.147,2.18,2.849);
    let reach=smoothstep(1.659,2.701,t);
    let pull=smoothstep(2.871,3.482,t);
    let across=smoothstep(3.441,4.207,t);
    let gather=smoothstep(4.241,4.798,t);
    let twist=interval(t,.548,1.312,3.431,4.097);
    let wave=sin(t*6.742+seed);
    let loose=interval(t,.066,.325,4.17,4.733);
    // Body weight passes through one hand, then a knee. The hips
    // skim the rail at the top of the pull, low over the lead foot.
    let neutral=select(.886,.341,seated);
    let duck=mix(neutral,select(.664,.436,seated),smoothstep(.075,.292,t));
    let level=select(-.527,-.464,seated)+.037*wave*swim-.156*sink+.082*reach;
    let clear=select(0.,interval(t,.093,.281,.362,.487)*.254,seated);
    let plunge=mix(duck,level,smoothstep(.183,.594,t))+clear;
    let rise=mix(plunge,rail.y+.182,pull);
    let hip=mix(rise,select(.435,.375,seated),across)+.068*interval(t,3.261,3.698,3.96,4.285);
    let step=mix(hip,neutral,gather);
    let off=mix(1.098*out+.142*swim,rail.x+.342,reach);
    let over=mix(off,rail.x+.114,pull);
    let lateral=mix(over,0.,across)+.039*tuck;
    r.pelvis=vec3f(side*lateral,step-neutral,select(-.047,.108,seated)*loose+.039*wave*swim-.069*tuck);
    let pitch=interval(t,.92,1.35,2.1,2.973)*(.191+.092*wave)+.217*twist+
      1.013*interval(t,3.141,3.529,3.597,4.091)+select(1.13,.583,seated)*interval(t,3.717,4.118,4.137,4.721);
    r.torso=vec3f(.248*tuck+pitch,-side*(1.523*twist+.103*wave*swim+.132*tuck),
      -side*(1.329*dive+.077*wave*swim+.101*interval(t,3.136,3.57,3.753,4.124)));
    r.skull=vec3f(.256*check-.68*pitch+.113*sink,side*(.363*check-.12*swim),side*.178*dive);
    let rotation=(habit-.42)*checkFall;
    r.torso+=vec3f(.374*rotation+.097*recoil,
      side*(.648*rotation-.164*recoil),
      side*(.227*recoil-.167*checkFall*decision));
    // Averted eyes lead a tuck. Leave the horizon level for a moment
    // while the ribcage drops, then follow the shoulder into the wave.
    r.skull+=vec3f(.231*ducking*checkFall,.233*side*(recoil-.687*rotation),
      .147*side*recoil-.101*side*rotation);
    r.plant=loose;
    r.reach=interval(t,.004,.141+.089*hand,4.119,4.598);
    r.grasp=interval(t,2.157,2.714,3.532,4.057);
    r.immerse=sink;
    r.rail=rail;
    return r;
  }
  if(kind==2.||kind==3.){
    let forward=kind==2.;
    let duration=select(3.24,3.52,forward);
    // The pelvis lands first on a backwards fall. On a trip the knees
    // take the load, one palm lands before the other and the gaze drops
    // to the stone. Shift the weight over one foot before standing.
    let down=interval(t,.047,.491,duration-1.31,duration-.173);
    let impact=interval(t,.328,.486,.507,.694);
    let post=interval(t,.011,.303,duration-.864,duration-.087);
    let rise=interval(t,duration-1.551,duration-1.013,duration-.91,duration-.24);
    let drift=sin(seed*1.62)*.021;
    let sway=lead*(1.-select(.68,0.,forward)*down);
    let sideStep=side*(.054*sway+.035*down-.064*rise);
    r.pelvis=vec3f(sideStep,-select(.791,.555,forward)*down-select(.012,.028,forward)*impact,
      select(-.224,.036,forward)*down+.146*rise);
    let pitch=select(-.837,1.335,forward)*down+select(1.161,-.459,forward)*rise+.055*impact+.052*tip;
    r.torso=vec3f(pitch,side*(.136*check+(.067+drift)*down+.139*rise),-side*(.161*sway+.043*down-.11*rise));
    let see=interval(t,.689,1.242,1.582,2.59);
    r.skull=vec3f(select(.646,-.347,forward)*down+.21*blink+.12*impact-.116*rise-.204*see,
      side*(.128*lead-.37*see-.179*rise),side*(.107*lead-.066*see));
    r.plant=down;
    r.reach=post;
    r.grasp=interval(t,.133,.436,duration-1.634,duration-1.058);
    return r;
  }
  if(kind==7.){
    // The lighter end of the strap jumps up. Turn under the load,
    // get a hand after the spray and look up as it goes past.
    let tug=interval(t,.0,.105,.173,.389);
    let follow=interval(t,.042,.226,.492,1.149);
    let drop=interval(t,.202,.37,.421,.772);
    r.pelvis=vec3f(side*(.081*follow-.044*tug),-.107*tug-.032*drop,-.052*tug)*force;
    r.torso=vec3f(.164*tug-.357*follow,side*(.61*follow+.113*tug),side*(.132*tug-.248*follow))*force;
    r.skull=vec3f(-.389*check+.121*drop,side*(.395*follow+.218*tug),side*.156*check);
    r.reach=interval(t,.011,.179,.366,.799);
    return r;
  }
  if(kind==8.){
    // Keep both grips. The blade catches as the rower drops a shoulder
    // and turns to follow the bird. One leg checks the roll of the deck.
    let duck=interval(t,.0,.154,.205,.486);
    let turn=interval(t,.033,.229,.618,1.411);
    r.pelvis=vec3f(side*(.16*duck-.064*spring),-.181*duck-.083*turn,-.057*lead)*force;
    r.torso=vec3f(.49*duck-.207*turn,side*(.561*turn-.136*blink),side*(.183*spring-.49*lead))*force;
    r.skull=vec3f(-.323*lead-.072*turn,side*(.424*turn+.211*check),side*.221*blink);
    return r;
  }
  if(kind==6.){
    // Fighting for balance with the blade still in the water.
    let dive=interval(t,0.,.274,.309,1.43);
    r.pelvis=vec3f(side*.129*dive,-.224*dive,-.05*tip)*force;
    r.torso=vec3f(.417*dive-.139*catchup,side*.45*tip,side*(.273*spring-.39*lead))*force;
    r.skull=vec3f(.193*blink-.196*tip,side*.257*tip,side*.2*lead);
    return r;
  }
  // A missed step has two distinct footfalls. A seated or occupied
  // worker keeps hold of the item and turns one shoulder to the bird.
  let step=select(0.,1.,kind==1.);
  let recoil=tip-.49*spring+.31*catchup;
  r.pelvis=vec3f(.126*side*recoil,-.165*tip-.089*catchup,.083*lead)*force*step;
  r.torso=vec3f(.294*tip-.148*spring+.17*catchup,side*(.32*check-.21*spring),
    side*(.16*spring-.342*tip))*force;
  r.skull=vec3f(.201*blink-.237*tip,-side*.217*tip,side*.131*lead);
  r.plant=step*lead*.68;
  r.reach=step*interval(t,.011,.245,.462,1.037);
  return r;
}

fn balanceFoot(m:mat4x4f,model:u32,k:u32,hit:vec4f,r:Recovery,normal:TargetLeg)->TargetLeg{
  let a=pivot(model,7u+6u*k);
  let t=hit.y;let side=1.-2.*f32(k);
  let near=hit.z*side;
  let swing=select(0.,.132,near<0.);
  let late=t-swing;
  var toe=vec3f(a.x+side*.117,a.y+.12*interval(late,.06,.151,.229,.35),a.z+.202*near);
  var pitch=.083;
  if(hit.x==2.){
    // Roll the foot onto the toes behind the knee. On the way up
    // bring the far foot around the outside of the loaded knee.
    let lead=select(.0,1.,near<0.);
    let push=interval(t,1.413,2.058,2.43,3.16)*lead;
    let around=interval(t,1.369,1.731,1.762,2.031)*lead;
    pitch=mix(1.479,.012,push);
    let height=toeLength(model)*sin(pitch)+a.y*cos(pitch);
    toe=vec3f(a.x+side*(.069+.216*around)+hit.z*.028,height+.104*around,mix(-.048,.481,push));
  }
  if(hit.x==3.){
    let gatherFoot=interval(t,1.259+.14*near,2.016+.14*near,2.446,3.087);
    let extend=.5+.5*near;
    pitch=mix(-.131-.387*extend,0.,gatherFoot);
    let heel=a.y*cos(pitch)-.051*sin(pitch);
    toe=vec3f(a.x+side*(.121-.038*gatherFoot),heel,mix(.168+.294*extend,.056+.153*extend,gatherFoot));
  }
  if(hit.x==5.){
    let seated=model>=11u;
    let kick=sin(t*10.13+side*1.571);
    let swim=interval(t,.694,1.096,2.39,2.977);
    let phase=t-select(.281,0.,near<0.);
    let leave=smoothstep(.219+.029*near,.597+.029*near,t);
    let down=smoothstep(.487,.889,t);
    let bring=smoothstep(2.81,3.389,t);
    let raise=smoothstep(3.219,3.626,phase);
    let aboard=smoothstep(3.492,3.928,phase);
    let press=smoothstep(3.668,3.935,phase);
    let furthest=r.rail.x+.814+.131*kick*swim;
    let trailing=r.rail.x+.379;
    let push=smoothstep(.773,1.235,t);
    let shift=interval(t,.551,1.03,3.592,4.098);
    let turn=mix(side,near,shift);
    let trail=vec3f(hit.z*mix(trailing,furthest,push)+side*.084*(1.-down),
      .246+.121*near-1.511*down+.158*kick*swim,
      turn*(.213+.067*swim)+.127*kick*swim);
    let pull=vec3f(hit.z*(r.rail.x+.438),-.449,near*.214);
    let reach=vec3f(hit.z*(r.rail.x+.278),r.rail.y+.111,near*.179);
    let lift=mix(mix(trail,pull,bring),reach,raise);
    var braceAt=vec3f(a.x+side*.049,a.y,a.z+side*.188);
    if(seated){braceAt=vec3f(a.x,a.y+.075,a.z-.199);}
    var step=mix(lift,braceAt,vec3f(aboard,press,aboard));
    let over=interval(phase,3.277,3.621,3.691,3.923);
    step.z=mix(step.z,.017+.067*near,over);
    let nose=interval(t,.169,.397,.439,.644);
    let landing=mix(.421+.219*kick*swim,.024,raise)*(1.-press);
    let local=normal.point-m[3].xyz;
    let planted=vec3f(dot(local,m[0].xyz),dot(local,m[1].xyz),dot(local,m[2].xyz))/dot(m[0].xyz,m[0].xyz);
    toe=mix(planted,step,leave);
    toe.y+=.329*nose;
    pitch=mix(normal.pitch,landing,leave);
  }
  let point=(m*vec4f(toe,1.)).xyz;
  let w=r.plant;
  let angle=mix(normal.pitch,pitch,w);
  var ankle=mix(normal.point,point,w);
  if(hit.x==2.||hit.x==3.){
    // Blending two valid endpoints along a chord sends a rolling sole
    // under the ground. Re-evaluate the rolling radius at this angle.
    let foot=select(-.051,toeLength(model),angle>0.);
    let height=a.y*cos(angle)+foot*sin(angle);
    ankle.y=max(ankle.y,m[3].y+m[1].y*(height-.003));
  }
  return TargetLeg(ankle,angle,normal.ground,normal.near,mix(normal.turn,.119*side,w));
}

// Both links retain their lengths. The bent knee now takes the load on
// the ground plane, and the planted toes determine the heel position.
struct Folded {knee:vec3f,heel:vec3f}
fn groundKnee(frame:mat4x4f,start:vec3f,knee:vec3f,end:vec3f,a:f32,b:f32,
              scale:f32,side:f32,age:f32,weight:f32,heel:vec3f)->Folded{
  let forward=normalize(frame[2].xyz);let right=normalize(frame[0].xyz);
  let up=normalize(frame[1].xyz);
  let floorPoint=frame[3].xyz+up*(.032*scale);
  let drop=dot(up,start-floorPoint);
  let shift=side*.056*scale;
  let radius=sqrt(max(.00001,a*a-shift*shift-drop*drop));
  let down=interval(age,.277,.468,2.356,2.697);
  let w=weight*down*(1.-smoothstep(.78,.991,drop/a));
  let axis=normalize(right*shift+forward*radius-up*drop);
  var pivotPoint=start+a*normalize(mix((knee-start)/a,axis,w));
  var offset=pivotPoint-start;
  let under=max(.0,-dot(up,pivotPoint-floorPoint));
  if(under>0.){
    let flat=offset-up*dot(up,offset);
    offset=normalize(flat)*sqrt(max(.0001,a*a-drop*drop))-up*drop;
    pivotPoint=start+offset;
  }
  // During the transfer to the opposite foot use a circular sweep of
  // the shin, preserving the toe height as the knee comes forwards.
  let dy=clamp(dot(up,heel-pivotPoint),-.999*b,.999*b);
  let swing=mix(end-knee,-forward-right*side*.086,w);
  let direction=normalize(swing-up*dot(up,swing));
  let grounded=pivotPoint+up*dy+direction*sqrt(max(.00001,b*b-dy*dy));
  return Folded(pivotPoint,grounded);
}

// Choose a continuous arc about the local X axis for the hand that
// holds a head strap. A shortest-path blend swaps sides of the skull
// whenever the wrist turns through a half-turn as the head recoils.
fn palmRotation(basis:mat3x3f,frame:mat4x4f,strap:bool)->vec4f{
  let x=basis*normalize(frame[0].xyz);
  let y=basis*normalize(frame[1].xyz);
  let z=basis*normalize(frame[2].xyz);
  if(strap){
    let q=vec4f(1.+x.x-y.y-z.z,x.y+y.x,x.z+z.x,y.z-z.y);
    return -normalize(q);
  }
  return normalize(vec4f(y.z-z.y,z.x-x.z,x.y-y.x,1.+x.x+y.y+z.z));
}
fn palmAxis(q:vec4f,axis:vec3f)->vec3f{
  return axis+2.*cross(q.xyz,cross(q.xyz,axis)+axis*q.w);
}
// Modify the actual previous gesture through one two-link IK solve. The
// history read by motion vectors must stay at the previous display frame.
fn catchHand(m:mat4x4f,chest:mat4x4f,idx:u32,model:u32,first:u32,side:f32,hit:vec4f,r:Recovery,strapGrip:bool){
  let scale=length(m[0].xyz);
  let bind=pivot(model,first+2u);
  let t=hit.y;
  let wing=side*hit.z;
  let wrist=vec4f(bind,1.)*bones[idx+2u].now;
  var goal=vec3f(side*(.583+.091*wing),1.331+.193*wing,.218);
  var fingers=vec3f(side*.64,.446,.32);
  var pole=vec3f(side*.86,-.72,-.28);
  let falling=hit.x==2.||hit.x==3.;
  let street=falling||hit.x==1.||hit.x==7.;
  if(hit.x==7.){
    // The far palm remains on the strap. Leave a clear elbow plane
    // as the other wrist opens just above the departing shoulder.
    let turn=smoothstep(.087,.341,t);
    let fall=smoothstep(.338,.653,t);
    goal=vec3f(side*(.552+.273*turn),1.946-.176*turn-.413*fall,.233-.178*turn+.231*fall);
    fingers=vec3f(side*(.316+.52*turn),.732-.71*turn-.554*fall,.34);
    pole=vec3f(side*.907,-.446,-.61);
  }
  var press=.0;
  var onKnee=.0;
  if(falling){
    let front=hit.x==2.;
    // The struck side checks the fall first. Leave one palm down
    // while the opposite leg swings through, then lift to the knee.
    let lead=select(.0,1.,wing<0.);
    let off=select(1.606-.177*lead,1.937-.571*lead,front);
    press=interval(t,.106+.038*lead,.407+.04*lead,off,off+.438);
    let loaded=model==0u||model==6u||model==7u;
    let basket=loaded&&!front;
    let landing=select(select(-.552,-.376,basket),.558,front);
    let breadth=select(.257,.263,basket);
    let point=vec3f(hit.z*select(.041,.057,basket)+side*breadth,.043*scale/length(m[1].xyz),landing+wing*select(.041,.011,basket));
    let carry=select(vec3f(side*.393,.285,-.124),vec3f(side*.451,.307,.575),front);
    let check=vec3f(side*.457,select(.536,.71,front)+.078*wing,select(.061,.521,front));
    let opening=smoothstep(.47,1.249,t);
    let arcing=interval(t,off,off+.316,off+.452,off+.87);
    let swing=select(vec3f(side*.485,.594+.053*wing,.277),vec3f(side*.404,.368+.053*wing,.619),front);
    let rising=mix(carry,swing,smoothstep(off+.167,off+.88,t));
    let hold=select(1.,lead,front);
    onKnee=smoothstep(off+.358,off+.846,t)*hold;
    goal=mix(mix(check,rising,opening),point,press);
    let turn=smoothstep(.14,.416,t);
    let groundDirection=mix(vec3f(side*.786,-.737,.462),select(vec3f(side*.607,-.025,.531),vec3f(side*.361,-.025,.836),front),turn);
    fingers=mix(groundDirection,vec3f(side*.147,-.851,.37),smoothstep(off,off+.54,t));
    fingers=mix(fingers,vec3f(-side*.413,-.399,.932),onKnee);
    pole=select(vec3f(side*(.264+.387*arcing),-.047-.133*arcing,-.838),
      vec3f(side*(.691+.17*arcing),-.103,-.859),front);
  }
  if(hit.x==5.){
    let near=wing>0.;
    let guardHand=r.instinct.y;
    let quick=r.instinct.w;
    let start=select(.117+.096*quick,.069+.064*r.instinct.x,near);
    let sweep=smoothstep(start,.431+.037*guardHand,t);
    let swim=smoothstep(.462,.819,t);
    let stroke=t*6.742+wing*1.571;
    let handoff=select(.112,0.,near);
    let brace=interval(t,2.109+handoff,2.631+handoff,select(3.447,3.81,near),select(3.937,4.142,near));
    press=brace;
    let release=smoothstep(3.319,3.838,t);
    let entry=vec3f(hit.z*select(1.316,1.984,near),select(.518,-.291,near),wing*.317);
    let pitch=select(1.763,1.158,near)-select(.0,.504,model>=11u);
    let arc=select(.0,interval(t,.004,.087,.171,.349),model>=11u);
    let toss=r.instinct.x;
    let lag=r.instinct.z;
    let loose=interval(t,.033,.109+.052*lag,.239,.422);
    let crossing=sin(7.71*t+.773*lag);
    // The low hand either seeks the rail or goes out flat to slap
    // the water. The free hand swings up, with a loose bent elbow,
    // or checks the face. Vary the path as well as the end point.
    let lift=select(.18*(1.-guardHand)-.526*guardHand,
      -.53+.517*toss,near);
    let outside=select((.41*quick-.07)*crossing,.191*toss-.099,near);
    let advance=select(.153-.402*quick,.23*lag-.123,near);
    let rush=vec3f(side*outside,lift,advance);
    let offset=vec3f(-hit.z*.083*loose,.051*crossing,.154*lag*loose);
    let opening=vec3f(side*(.581+.168*arc)+hit.z*.387,pitch-.168*arc,.357+.366*arc)+rush+offset;
    // Scull outside the ribs, palm pressing down on the water. Turn
    // both elbows away from the face before closing on the gunwale.
    let row=vec3f(hit.z*(1.113+.269*cos(stroke)),-.212+.103*sin(stroke),wing*(.411+.091*sin(stroke)));
    let rail=vec3f(hit.z*(r.rail.x+.051),r.rail.y+.036,wing*.264);
    let step=vec3f(side*.269,.247,.323+.091*side);
    let strokePoint=mix(mix(opening,entry,sweep),row,swim);
    goal=mix(mix(strokePoint,step,release),rail,brace);
    let open=vec3f(side*(.392+.381*quick),select(.581-.337*guardHand,-.374-.261*toss,near),
      .218+.219*lag*crossing);
    let over=vec3f(-hit.z,-.204,.033*wing);
    let water=vec3f(-.699*hit.z,-.527,wing*.317);
    let sit=vec3f(side*.091,-.928,.352);
    fingers=mix(mix(mix(open,water,swim),sit,release),over,brace);
    let scull=vec3f(hit.z,-.642,.0);
    let back=mix(scull,vec3f(.802*hit.z,-.192,.681*wing),smoothstep(2.625,2.89,t));
    let guard=interval(t,.118,.246,.351,.591);
    let fly=mix(vec3f(side*(.657+.218*guardHand),-.693+.215*quick,-.456+.27*lag),back,sweep);
    let spread=mix(fly,vec3f(.183*hit.z,-.517,.889*wing),guard);
    pole=mix(spread,vec3f(side*.762,-.469,-.441),release*(1.-brace));
  }
  var targetPoint=(m*vec4f(goal,1.)).xyz;
  if(onKnee>.0){
    let hip=vec4f(pivot(model,first-3u),1.)*bones[idx-3u].now;
    let knee=vec4f(pivot(model,first-2u),1.)*bones[idx-2u].now;
    // The hand comes up the outside of the leading knee. With the
    // shoulders still low, leave the wrist on the shin. Sliding under
    // the collarbone would send the arm through a folded singularity.
    let shoulder=(chest*vec4f(pivot(model,first),1.)).xyz;
    let up=normalize(m[1].xyz);
    var rest=mix(knee,hip,.197)+(m*vec4f(side*.063,.089,.046,0.)).xyz;
    if(hit.x==2.){
      let slideDown=max(.0,dot(rest-shoulder,up)+.198*scale);
      let shift=smoothstep(.0,.158*scale,slideDown);
      rest+=(m*vec4f(side*.047*shift,.0,.073*shift,.0)).xyz-up*slideDown;
    }
    targetPoint=mix(targetPoint,rest,onKnee);
  }
  if(hit.x==3.){
    let shoulder=(chest*vec4f(pivot(model,first),1.)).xyz;
    targetPoint.y=min(targetPoint.y,shoulder.y-.207*scale);
  }
  if(!street){targetPoint=mix(wrist,targetPoint,r.reach);}
  let a=bones[idx].previous;let b=bones[idx+1u].previous;let c=bones[idx+2u].previous;
  // Preserve the elbow plane and hand orientation of the original
  // gesture as both hands leave and regain the paddle or parcel. A
  // position-only blend can flip the elbow between the two IK solves.
  let held=bones[idx+2u].now;
  let blending=(hit.x==5.||street)&&r.reach<.999;
  var choice=normalize((m*vec4f(pole,0.)).xyz);
  if(blending&&!street){
    let elbow=vec4f(pivot(model,first+1u),1.)*bones[idx+1u].now;
    let root=(chest*vec4f(pivot(model,first),1.)).xyz;
    let line=normalize(wrist-root);
    let lift=elbow-root;
    let across=normalize(lift-line*dot(lift,line));
    choice=normalize(mix(across,choice,r.reach));
  }
  var armFrame=chest;
  var span=scale;
  if(street){
    // At full extension the shoulder girdle yields a little under
    // body weight. The proportions of the arm follow stature.
    span=length(m[1].xyz);
    let upper=pivot(model,first);
    let elbow=pivot(model,first+1u);
    let dir=targetPoint-(chest*vec4f(upper,1.)).xyz;
    let extra=length(dir)-span*(distance(upper,elbow)+distance(elbow,bind)-.009);
    armFrame[3]+=vec4f(normalize(dir)*clamp(extra,.0,.047*span)*press,0.);
  }
  reachHand(m,armFrame,idx,model,first,targetPoint,(m*vec4f(fingers,0.)).xyz,choice,span);
  if(blending&&street){
    // Blend the two *segments* until our palms take weight. A wrist
    // travelling from a head strap to the paving would otherwise pass
    // through the shoulder and reverse the elbow in a single frame.
    let t0=r.reach;
    let shoulder=pivot(model,first);
    let hingeAt=pivot(model,first+1u);
    let root=(chest*vec4f(shoulder,1.)).xyz;
    let begin=vec4f(hingeAt,1.)*bones[idx+1u].previous;
    let end=vec4f(hingeAt,1.)*bones[idx+1u].now;
    let palm=vec4f(bind,1.)*bones[idx+2u].now;
    let arc=4.*t0*(1.-t0);
    let out=(m*vec4f(side*.079,-.051,.016,0.)).xyz;
    let carryArc=select(vec3f(side*.141,.091,.174),vec3f(side*.154,.094,.138),hit.x!=3.);
    let clear=(m*vec4f(select(vec3f(side*.083,-.083,.127),carryArc,strapGrip),0.)).xyz;
    let joint=root+normalize(mix(begin,end,t0)-root+out*arc)*mix(length(begin-root),length(end-root),t0);
    let hand=joint+normalize(mix(wrist-begin,palm-end,t0)+clear*arc)*mix(distance(wrist,begin),distance(palm,end),t0);
    // Preserve the roll of the original shoulder when the catch starts
    // or finishes part-way through a stride. Move its transverse axis
    // through the same arc before turning it to the new bearing.
    let old=bones[idx].previous;
    let initial=transpose(mat4x4f(old[0],old[1],old[2],vec4f(0.,0.,0.,1.)));
    let rest=hingeAt-shoulder;
    let bent=joint-root;
    let opening=bindLimb(initial,shoulder,rest,root,bent);
    let arriving=bindLimb(m,shoulder,rest,root,bent);
    let lateral=mix(opening[0].xyz,arriving[0].xyz,t0);
    emit(idx,alongArm(rest,bent,lateral,root,shoulder,span));
    emit(idx+1u,bindLimb(m,hingeAt,bind-hingeAt,joint,hand-joint));
    let delta=hand-palm;
    bones[idx+2u].now[0].w+=delta.x;
    bones[idx+2u].now[1].w+=delta.y;
    bones[idx+2u].now[2].w+=delta.z;
  }
  if(press>.001){
    // Put the heel of the palm on the paving and open the thumb. The
    // two hands face opposite ways in bind space. Both face down here.
    let pos=vec4f(bind,1.)*bones[idx+2u].now;
    let hand=bones[idx+2u].now;
    let normal=normalize(m[1].xyz);
    let pointing=normalize((m*vec4f(fingers,0.)).xyz);
    let radial=side*normalize(normal-pointing*dot(pointing,normal));
    let across=normalize(cross(pointing,radial));
    // A spread thumb lies forward of the fingertips in the bind pose.
    // Pronation seats all three pads on the same support plane.
    let turn=select(.0,.607*side,falling);
    let x=radial*cos(turn)-across*sin(turn);
    let z=across*cos(turn)+radial*sin(turn);
    let y=normalize(cross(z,x));
    let w=smoothstep(.25,.99,press);
    let old=transpose(mat4x4f(hand[0],hand[1],hand[2],vec4f(0.,0.,0.,1.)));
    let u=normalize(mix(old[0].xyz/scale,x,w));
    let v=mix(old[1].xyz/scale,y,w);
    let n=normalize(cross(u,v));
    let h=cross(n,u);
    let base=pos-scale*(u*bind.x+h*bind.y+n*bind.z);
    emit(idx+2u,mat4x4f(vec4f(u*scale,0.),vec4f(h*scale,0.),vec4f(n*scale,0.),vec4f(base,1.)));
  }
  if(blending){
    let hand=bones[idx+2u].now;
    let pos=vec4f(bind,1.)*hand;
    let pre=transpose(mat4x4f(held[0],held[1],held[2],vec4f(0.,0.,0.,1.)));
    let post=transpose(mat4x4f(hand[0],hand[1],hand[2],vec4f(0.,0.,0.,1.)));
    var up=normalize(mix(pre[1].xyz,post[1].xyz,r.reach));
    var grip=mix(pre[0].xyz,post[0].xyz,r.reach);
    if(street){
      let basis=mat3x3f(normalize(m[0].xyz),normalize(m[1].xyz),normalize(m[2].xyz));
      let inv=transpose(basis);
      let q=palmRotation(inv,pre,strapGrip);
      let v=palmRotation(inv,post,false);
      let arc=acos(clamp(dot(q,v),-.999,.999));
      let blend=normalize(q*sin(arc*(1.-r.reach))+v*sin(arc*r.reach));
      up=basis*palmAxis(blend,vec3f(0.,1.,0.));
      grip=basis*palmAxis(blend,vec3f(1.,0.,0.));
    }
    let normal=normalize(cross(grip,up));
    let edge=cross(up,normal);
    let origin=pos-scale*(edge*bind.x+up*bind.y+normal*bind.z);
    emit(idx+2u,mat4x4f(vec4f(edge*scale,0.),vec4f(up*scale,0.),vec4f(normal*scale,0.),vec4f(origin,1.)));
  }
  bones[idx].previous=a;bones[idx+1u].previous=b;bones[idx+2u].previous=c;
}

fn offerHand(m:mat4x4f,chest:mat4x4f,idx:u32,model:u32,first:u32,side:f32,lead:bool,amount:f32){
  let joint=pivot(model,first+2u);
  let a=bones[idx].previous;let b=bones[idx+1u].previous;let c=bones[idx+2u].previous;
  let wrist=vec4f(joint,1.)*bones[idx+2u].now;
  let point=select(vec3f(side*.413,.836,-.088),vec3f(side*.174,.697,.619),lead);
  let hand=mix(wrist,(m*vec4f(point,1.)).xyz,amount);
  let fingers=select(vec3f(side*.438,-.895,.159),vec3f(-side*.146,.287,.981),lead);
  let pole=vec3f(side*.51,-.234,-.788);
  reachHand(m,chest,idx,model,first,hand,(m*vec4f(fingers,0.)).xyz,normalize((m*vec4f(pole,0.)).xyz),length(m[0].xyz));
  bones[idx].previous=a;bones[idx+1u].previous=b;bones[idx+2u].previous=c;
}
