import {wristRig} from './wrist.js'
import {gaze} from './gaze.js'
import {primaries} from './shaft.js'
import {feet,birdBones} from './digits.js'
import {mat4} from 'gl-matrix'
import {V3,smooth} from './math.js'
import {damp,clamp} from '../flight.js'

const {sin,cos,abs,min,max,PI,exp}=Math
const nearGround=(alt,skim)=>smooth(.753,.284,alt)*(1-skim)
const blend=(a,b,t)=>a+(b-a)*t
// Place the feet one ahead of the other along the wall. Solve for
// the knee and hock with the actual two bone lengths. The claws
// remain at the same angle while the knees take the load.
function braceFeet(frame,rail,side,age){
  const {nx,ny,nz}=rail
  const dot=i=>frame[i]*nx+frame[i+1]*ny+frame[i+2]*nz
  const impact=blend(smooth(0,.094,age)*smooth(.398,.139,age),
    1.46*smooth(0,.064,age)*smooth(.132,.069,age),rail.flex||0)
  const stagger=-rail.side*side*(.041+.008*impact)
  const tilt=(.056*side*dot(0)+stagger*dot(8))/max(.81,dot(4))
  const depth=clamp(.174-.034*impact+tilt,.119,.184)
  const length=Math.hypot(stagger,depth)
  const aim=Math.atan2(depth,stagger)
  const upper=.110218,lower=.082,rest=.200953
  const angle=Math.acos(clamp((length*length-upper*upper-lower*lower)/(2*upper*lower),-1,1))
  const hip=aim-Math.atan2(lower*sin(angle),upper+lower*cos(angle))-rest
  const hock=rest+angle
  return [hip,hock,3.013-hip-hock]
}
const span=.058,segment=.077
const translate=(m,x,y,z)=>mat4.translate(m,m,[x,y,z])
const rotate=(m,x,y,z)=>{
  mat4.rotateY(m,m,y);mat4.rotateX(m,m,x);mat4.rotateZ(m,m,z);return m
}
const rotateWing=(m,x,y,z)=>{
  mat4.rotateY(m,m,y);mat4.rotateZ(m,m,z);mat4.rotateX(m,m,x)
}
const pivot=(m,x,y,z,rx,ry,rz)=>{
  translate(m,x,y,z);rotate(m,rx,ry,rz);translate(m,-x,-y,-z)
}

// Closed spar measured in the bird's body frame. The elbow folds aft,
// the wrist returns almost to the leading edge and the primaries trail
// behind. The last three numbers describe how the feather chord slides
// across the next vane. This is distinct from the tangent of the spar.
const tucked=[
  // lateral, height, aft, spar yaw, elevation, chord x/y/z
  [.058, .000,-.092, .73, .11,  .00, .00,.848],
  [.088, .009,-.037,1.11, .12, -.031,-.019,.874],
  [.115, .019, .027,1.17, .13, -.062,-.017,.892],
  [.136, .029, .086,1.09, .10, -.087,-.015,.835],
  [.157, .038, .128, .62, .04, -.118,-.022,.818],
  [.183, .042, .097,-.54,-.06, -.142,-.019,.946],
  [.209, .034, .044,-.92,-.11, -.191,-.023,.975],
  [.235, .016,-.011,-.73,-.18, -.221,-.061,.986],
  [.258,-.001,-.053, .11,-.22, -.242,-.086,.935],
  [.273,-.015,-.008,1.17,-.17, -.275,-.088,.888],
  [.276,-.021, .059,1.51,-.08, -.284,-.043,.758],
  [.266,-.022, .134,1.65, .01, -.289,-.012,.553],
  [.252,-.020, .208,1.74, .03, -.278, .021,.221],
  [.239,-.017, .282,1.74, .03, -.264, .022,.149],
  [.226,-.014, .356,1.74, .03, -.256, .027,.106],
  [.213,-.011, .430,1.74, .03, -.248, .029,.078],
  [.200,-.008, .504,1.74, .03, -.242, .035,.051],
  [.187,-.005, .578,1.74, .03, -.237, .039,.037]
]
// A stoop has a prominent elbow and a bowed carpus. It is not the
// narrow posture of the perched bird. The hand rotates below the elbow
// as it draws aft. The long feathers then lie below the folded arm,
// stacked underneath the tail. The web rolls almost to vertical.
const stowed=[
  [.058, .000,-.092, .61, .19, -.021,-.028,.888],
  [.102, .017,-.054, .84, .23, -.076,-.025,.853],
  [.137, .033,-.001,1.01, .21, -.119,-.013,.785],
  [.164, .044, .056, .89, .19, -.163, .016,.761],
  [.193, .056, .085, .27, .19, -.204, .009,.815],
  [.224, .069, .067,-.52, .16, -.255,-.006,.895],
  [.251, .074, .022,-.91, .08, -.311,-.053,.948],
  [.279, .084,-.031,-.77, .04, -.361,-.137,.939],
  [.302, .086,-.072,-.16,-.09, -.409,-.208,.853],
  [.324, .057,-.049,1.24,-.51, -.425,-.269,.683],
  [.326, .023, .016,1.52,-.61, -.446,-.261,.524],
  [.313,-.022, .076,1.72,-.49, -.457,-.141,.379],
  [.294,-.053, .148,1.94,-.34, -.396, .037,.196],
  [.268,-.078, .217,1.94,-.31, -.391, .086,.139],
  [.241,-.095, .284,1.94,-.27, -.383, .126,.073],
  [.217,-.106, .356,1.94,-.19, -.378, .143,.047],
  [.194,-.115, .429,1.94,-.17, -.373, .169,.009],
  [.167,-.123, .495,1.94,-.14, -.369, .181,-.043]
]
function retract(m,sign,i,fold,twist,el,heading,stoop,steering,buffet,stream,gather,draw,lean,streamline){
  const q=tucked[i],r=stowed[i]
  const x=blend(q[0],r[0],stoop),y=blend(q[1],r[1],stoop),z=blend(q[2],r[2],stoop)
  const sweep=blend(q[3],r[3],stoop),bend=blend(q[4],r[4],stoop)
  const cx=blend(q[5],r[5],stoop),cy=blend(q[6],r[6],stoop),cz=blend(q[7],r[7],stoop)
  const arc=sin(PI*fold)
  const hand=smooth(7,16,i),wrist=smooth(1,8,i)*(1-hand)
  const h=arc*i/17
  // The wrist lifts and travels forward before the arm closes over
  // the hand. Keep some opposing wrist twist throughout the turn.
  const lift=stoop*arc
  const check=fold*stoop*(steering+buffet)
  const u=blend(m[12],sign*x,fold)+sign*(.213*h+lift*(.018*wrist-.208*hand))
  const v=blend(m[13],y,fold)-.053*h+lift*(.096*wrist-.128*hand)-check*(.26*wrist+.71*hand)
  const w=blend(m[14],z,fold)+.263*h-lift*.19*wrist
  mat4.identity(m)
  const dip=blend(el,bend,fold)-draw*.069*smooth(.67,.974,fold)*hand+lift*(.114*wrist-.329*hand)-check*.61
  rotateWing(m,blend(twist,.096+check,fold),-sign*blend(heading,sweep,fold),sign*dip)
  // In a fast narrow opening the elbow carries the oncoming stream.
  // Lower the wrist to uncover the nape, then let the long vanes
  // flex alongside the tail while the fingers recover in the draft.
  const brace=stream*smooth(.6,.98,fold)*smooth(0,8,i)
  m[12]=u+sign*brace*(.046+.054*gather-.065*hand)
  m[13]=v+brace*(-.103+.026*hand+.059*gather+.63*buffet-.21*steering)
  m[14]=w-brace*(.058*wrist-.048*hand+.018*gather)
  const close=draw*smooth(.69,.974,fold)
  const elbow=smooth(0,5,i),bendBack=smooth(4,8,i)
  const flex=close*elbow
  m[12]+=sign*flex*(.053+.069*bendBack-.134*hand+.031*lean)
  m[13]+=flex*(.037-.033*bendBack-.057*hand+.074*lean*(1-1.42*hand))
  m[14]+=flex*(-.043+.194*bendBack-.029*hand-.023*lean)
  // In a deliberate tuck the wrist rotates into the air and
  // the long primaries stream down either side of the tail.
  // The folded span stays the same. A low ceiling or a compressed
  // body returns both hands to the compact crossing pose.
  const edge=streamline*smooth(.69,.956,fold)
  const bow=.039*elbow+.023*bendBack+.051*hand
  m[13]-=edge*bow
  m[14]-=edge*(.024*hand+.018*wrist)
  const flatten=smooth(.127,1,fold)
  m[8]=blend(m[8],sign*cx,flatten)-sign*flex*(.136-.096*bendBack)
  m[9]=blend(m[9],cy,flatten)+flex*(.079*bendBack-.037*(1-bendBack)-.043*lean)
  m[10]=blend(m[10],cz,flatten)
  m[9]+=edge*(.056*hand-.052*bendBack)
}
// Bone 0 is the mantle. A segmented spar winds out from each shoulder.
// The terminal primaries branch from spar 12. Six bones articulate the
// legs, one stabilizes the skull, and 12 control individual rectrices.
// The remaining sixteen are pairs of hinges, one pair per digit.
const nails=feet.map(list=>list.map(q=>[.148,.329,.506,.693,.849,1].map(u=>q.claw(u).map(x=>x*.001))))
function knuckle(m,from,center,axis,curl,spread=0){
  const x=.001*center[0],y=.001*center[1],z=.001*center[2]
  mat4.copy(m,from)
  translate(m,x,y,z)
  if(spread)mat4.rotateY(m,m,spread)
  mat4.rotate(m,m,-curl,axis)
  translate(m,-x,-y,-z)
}
function lowest(point,m,arc){
  for(const [x,y,z] of arc){
    const h=m[1]*x+m[5]*y+m[9]*z+m[13]
    if(h<point.y)point.set(m[0]*x+m[4]*y+m[8]*z+m[12],h,m[2]*x+m[6]*y+m[10]*z+m[14])
  }
}
// Clearance of the heel under the anterior third of the rectrices.
// The envelope of the claws is 17 cm behind the tail hinge, 9 cm
// from centre. Measure these points along the normal of the banked
// tail, in the body frame, before applying the usual contact pose.
export function footPressure(pitch,yaw,roll,fold,drop){
  const x=-cos(yaw)*sin(roll)+sin(yaw)*sin(pitch)*cos(roll)
  const y=cos(pitch)*cos(roll)
  const z=sin(yaw)*sin(roll)+cos(yaw)*sin(pitch)*cos(roll)
  const along=.161*max(0,z)+.105*min(0,z)
  const back=along+(.041*fold-.017-.141*drop)*y
  const under=sign=>max(0,back+max(sign*x*.097,sign*x*.029))/.211
  const left=under(-1),right=under(1)
  return {left,right,worst:max(left,right)}
}
export function raptor(wingData){
  const watch=gaze(),againstStone=wristRig()
  const shaft=primaries(wingData?.shafts)
  const root={position:new V3(),rotation:new V3(),visible:true}
  const palette=new Float32Array(birdBones*16)
  const bone=Array.from({length:birdBones},(_,i)=>palette.subarray(i*16,i*16+16))
  const frame=bone[0],arm=mat4.create(),rudder=mat4.create(),hand=mat4.create()
  let phase=.21,power=0,fold=0,roll=0,lift=0,extend=0,tailLead=0
  let prevPitch=0,prevBank=0,sensePitch=0,senseRoll=0
  const spring=new Float32Array(14),velocity=new Float32Array(14)
  // A support edge can change reported height by metres in one tick.
  // The wing keeps its clearance while the shoulder unloads. Integrate
  // the critically damped release analytically, independently of refresh.
  let cadenceHz=2.77
  let relief=0,rateRelief=0,flare=0,stoopRoom=0,lastTime=-Infinity
  const deflect=[0,0],highStroke=[0,0],outside=[0,0]
  const talons=[new V3(),new V3()]
  let reacquire=false
  // A picture of the wing cannot pick up a downstroke. Preserve the
  // phase, shoulder and finger springs in each reusable free-flight
  // sample. The head acquires the traffic in the fresh attempt.
  function remember(out=new Float64Array(51)){
    out[0]=phase;out[1]=power;out[2]=fold;out[3]=roll;out[4]=lift
    out[5]=extend;out[6]=tailLead;out[7]=prevPitch;out[8]=prevBank
    out[9]=sensePitch;out[10]=senseRoll;out[11]=cadenceHz
    out[12]=relief;out[13]=rateRelief;out[14]=flare;out[15]=stoopRoom;out[16]=lastTime
    out.set(spring,17);out.set(velocity,31);out.set(deflect,45);out.set(highStroke,47)
    out.set(outside,49)
    return out
  }
  function restore(saved){
    [phase,power,fold,roll,lift,extend,tailLead,prevPitch,prevBank,sensePitch,senseRoll,
      cadenceHz,relief,rateRelief,flare,stoopRoom,lastTime]=saved
    spring.set(saved.subarray(17,31));velocity.set(saved.subarray(31,45))
    deflect[0]=saved[45];deflect[1]=saved[46]
    highStroke[0]=saved[47];highStroke[1]=saved[48]
    outside[0]=saved[49]||0;outside[1]=saved[50]||0
    reacquire=true
  }
  function reset(){
    reacquire=false
    cadenceHz=2.77;lastTime=-Infinity
    relief=rateRelief=flare=stoopRoom=0
    phase=.21
    power=fold=roll=lift=extend=tailLead=0
    prevPitch=prevBank=sensePitch=senseRoll=0
    spring.fill(0);velocity.fill(0);deflect.fill(0);highStroke.fill(0);outside.fill(0)
  }
  function update(dt,{time,speed,bank,pitch,tuck,skim,brake=0,yawRate=0,altitude,phase:clock,strokePower,cadence=0,load:stress=0,shear=0,gust:breeze=0,
    manual=false,above,alpha=.047,incidence=0,fan:spread=0,tailLoad=0,armLift=0,turn=0,stall=0,liftG=1,plunge=0,pivot:pivoting=0,
    gapLeft=9,gapRight=9,focusTurn=0,windowFold=0,ceiling=Infinity,
    wallPalm,lastPush,turnSeat=0,turnLead=0,carveSide=0,carveDraw=0,kickSpan=0,carveKick=0,carveJolt=0,stoneCheck=0,stoneFan=0,stoneSwing=0,hitSide=0,
    lathHit=0,lathReturn=0,lathBank=0,windowView=0,
    impact=0,brush=0,brushSide=0,checkLeft=0,checkRight=0,perch=0,heldTuck=0,compress=0,unfurl=0,boatLine=false,boatETA=Infinity,vault=null,slip=0,reach=0,grip:grasp=0,
    swoopArc=0,swoopSide=0,lastSnatch,elapsed=0,slide,lastSlide,wallChoice,skate=0,heel=0,eave=0}){
    const air=manual?1:0
    // Both feet carry a square plant. Fold the wrists *out* from
    // the masonry as the hocks absorb the impact. The solver below
    // uses the real contact normal, just as for a sideways carve.
    const grip=wallChoice
    if(grip){
      const age=elapsed-grip.at
      skate=grip.linked?1:smooth(-min(.048,grip.lead||0),.095,age)
      slide={...grip,side:0,ny:0,flex:1,turnLip:false}
    }
    const pivotingOnFoot=slide?.wheel
    if(pivotingOnFoot){
      // The inside wing changes sides at the vertical, while the
      // body is still rotating about the two loaded claws.
      const before=elapsed-pivotingOnFoot.at<.1015
      if(before)slide={...slide,side:pivotingOnFoot.side}
    }
    const landing=air*perch
    const landingPose=max(smooth(.037,.951,landing),heel)
    dt=clamp(dt,0,.08)
    const fast=smooth(16,53,speed)
    const demand=smooth(1.47,.31,altitude)
    const room=smooth(1.57,4.78,altitude)
    const flareDemand=nearGround(altitude,skim)
    const seek=time<lastTime||time-lastTime>.36
    if(seek){
      relief=demand;rateRelief=0;stoopRoom=room;flare=flareDemand
    }else if(dt>0){
      // New obstacles still receive the full clearance angle immediately.
      if(demand>=relief){relief=demand;rateRelief=0}
      else{
        const w=14.7,a=relief-demand,b=rateRelief+w*a,f=exp(-w*dt)
        relief=demand+(a+b*dt)*f
        rateRelief=(rateRelief-b*w*dt)*f
        if(relief<=demand){relief=demand;rateRelief=0}
      }
      flare=max(flareDemand,damp(flare,flareDemand,12.74,dt))
      stoopRoom=damp(stoopRoom,room,room<stoopRoom?31.2:9.61,dt)
    }
    lastTime=time
    // Hand closure has a mechanical stop. Let a deliberate squeeze
    // reach it just ahead of the torso, then pay out the arm in stages.
    const urgent=max(heldTuck,compress)*(1-.73*unfurl-armLift)
    const wrist=urgent>.1?max(tuck,min(.974,urgent*.99)*(1-.83*(strokePower||0))*(1-.73*brake)):tuck
    fold=damp(fold,clamp(wrist),wrist>fold?(urgent>.1?29:12):12.7,dt)
    // The force integrator may end a held stroke while the hand is still
    // below the body. Let the primaries return on the same phase clock,
    // independent of the thrust envelope. A rapid second press catches
    // up to the new phase without teleporting the wrist.
    const strength=strokePower??0
    const command=clock??0
    if(cadence>.25)cadenceHz=cadence
    if(seek||!manual){
      power=strength;phase=command
    }else if(dt>0){
      const predicted=phase+dt*cadenceHz*2*PI
      const gap=Math.atan2(sin(command-predicted),cos(command-predicted))
      if(power<.019)phase=command
      else if(strength<.001&&cadence===0)phase=predicted
      else phase=predicted+clamp(gap,-dt*13.1,dt*14.2)
      if(cadence===0&&strength>.001)phase=command
      // Follow changes in muscle drive, including the soft start of a
      // single beat. Bound angular travel when releasing at any phase.
      const delta=(strength-power)*(-Math.expm1(-37.4*dt))
      power+=clamp(delta,-8.31*dt,11.46*dt)
      if(power<.0001)power=0
    }
    roll=damp(roll,bank,9.5,dt)
    lift=damp(lift,pitch,7.6,dt)
    extend=damp(extend,clamp(max(skim,landing,reach)),15,dt)
    tailLead=damp(tailLead,air*turn*(1-fold),18,dt)
    const rate=max(.005,dt)
    sensePitch=damp(sensePitch,clamp((pitch-prevPitch)/rate,-2.45,2.45),6.5,dt)
    senseRoll=damp(senseRoll,clamp((bank-prevBank)/rate,-3.2,3.2),9.1,dt)
    prevPitch=pitch;prevBank=bank
    const gust=.046*breeze+.024*sin(time*1.82+root.position.x*.077)+.014*sin(time*4.05+root.position.z*.073)+.006*sin(8.73*time)
    const load=clamp(.26*abs(roll)+.47*max(lift,0)+.237*max(sensePitch,0)+.36*brake+.437*stress,-.49,1.118)
    const {x,y,z}=root.position
    mat4.fromTranslation(frame,[x,y,z])
    rotate(frame,...root.rotation.array())
    translate(frame,0,.045*carveDraw-.051*power*sin(phase-.61)+.004*sin(time*2.53),-.015*power*cos(phase))
    mat4.rotateX(frame,frame,.077*carveDraw+.049*power*sin(phase-1.08)+.008*sin(time*2.23)+.047*load+.115*brake+.041*impact-.061*landing)
    // A braking tail drops over the folded feet. Estimate clearance
    // of the two upper toe pads under the leading part of the fan.
    // Split the response between the base of the tail and the hocks,
    // with greater travel in the leg under the lower half of a bank.
    // Gather the hands as the toes open. On a catch pull hard through
    // the air once, the near wing leading the weight of the parcel.
    // A low wrist, powered stroke or a deliberate tuck takes precedence.
    const caught=lastSnatch?elapsed-lastSnatch.at:9
    const snatch=swoopArc*air*(1-fold)*(1-power)
    const gather=snatch*reach*(1-grasp)
    const weight=snatch*smooth(.016,.167,caught)*smooth(.383,.178,caught)
    const twistBack=turnSeat*smooth(.21,1.89,abs(turnLead))
    const tailPitch=.19*abs(twistBack)+.147*windowView-.184*gather+.13*weight+.11*lathHit-.157*lathReturn
      +.206*stoneCheck-.131*stoneFan+.06-.133*carveDraw-.089*fold+.15*lift*(1-.91*fold)+.106*sensePitch*(1-.6*fold)-.162*extend+.097*power*sin(phase-.96)+.024*sin(time*1.91)+.16*brake+.117*spread+.08*abs(tailLead)-.483*landing-.25*flare*(1-landing)*clamp(.41*power+.49*spread+.74*brake+.52*load)
    const tailYaw=-.391*twistBack+.456*lathBank+.228*stoneSwing+(.181+.194*carveDraw)*carveSide-.319*carveKick+.144*roll+.037*senseRoll+.047*tailLead+.021*sin(time*1.32)
    const tailBank=.158*carveDraw*carveSide+(.269*roll+.071*senseRoll+.125*tailLead)*(1-.74*extend)*(1-.83*fold)
    const drop=max(heel,smooth(.02,.82,extend))
    const tucking=(1-smooth(.053,.32,drop))*(1-landingPose)
    const pressure=footPressure(tailPitch,tailYaw,tailBank,fold,drop)
    const give=.21*pressure.worst*tucking
    mat4.copy(rudder,frame)
    // Lift the tail fan off the plaster and expose the trailing foot
    // as the hip takes the load. The roof pose stays symmetrical.
    const plantSide=slide?.side||0
    const rail=slide||lastSlide
    const legLoad=grip?skate:rail?.side?skate*smooth(.38,.92,skate):0
    // Across a corner one claw grips the riser while the other
    // rolls over the top. Keep the hock extended through the roll.
    const lip=slide?.rim||(slide?.rolling?slide:null)
    const level=lip&&(slide.rim?slide.plane:slide.hi)
    const toeGap=lip?(x,y,z)=>{
      const outward=x*lip.nx+z*lip.nz-lip.plane,height=y-level
      return outward>0&&height>0?Math.hypot(outward,height):max(outward,height)
    }:null
    const rotation=lip?clamp((lip.hand||lip.side)*root.rotation.z,0,PI*.5):0
    const flex=lip?smooth(.091,.997,rotation):0
    const soleLoad=slide?.rim?skate*flex:legLoad
    const stanceFace=flex?{side:lip.hand||lip.side,ny:cos(rotation),
      nx:lip.nx*sin(rotation),nz:lip.nz*sin(rotation)}:rail
    // The high primaries take the air as the ankle loads, then
    // stream back with the growing line speed. Retain the last
    // stroke for a few frames past take-off so the wing can follow.
    const onStone=grip||rail?.side?elapsed-rail.at:0
    const flexion=smooth(.009,.108,onStone)*smooth(.353,.128,onStone)
    const slipstream=smooth(.137,.431,onStone)*smooth(10,29,speed)
    pivot(rudder,0,-.014,.17,tailPitch-give-(.432+.097*flexion+0.122*legLoad)*heel,tailYaw+(.243+.086*slipstream)*plantSide*heel,tailBank)
    for(const sign of [-1,1]){
      const start=sign<0?1:26
      mat4.fromTranslation(arm,[sign*span,0,-.092])
      const k=sign<0?0:1
      const contact=k?checkRight:checkLeft
      // An obstruction can enter the swept reference span on one
      // tick of a hard bank. The elbow has inertia even in a reflex.
      const driving=sign*carveKick>0&&contact<.43
      const want=damp(deflect[k],contact,contact>deflect[k]?42:driving?31:13,dt)
      deflect[k]=min(want,deflect[k]+dt*7.35)
      const shock=deflect[k]
      const drag=brushSide===sign?brush:0
      // Row with the outside wing. Bring the low wrist in on the
      // return stroke so its primaries skim clear of a parapet.
      const low=pivoting*smooth(.12,.93,-sign*bank)
      // At full lock the outer carpus rows against the air. Keep the
      // lower hand tucked, and wind both wrists in ahead of the sill.
      const high=smooth(.23,.86,sign*bank)*smooth(.16,.93,focusTurn)*heldTuck
      const clearance=smooth(.86,1.75,k?gapRight:gapLeft)*smooth(.59,1.46,ceiling-root.position.y)
      // Pull the elbow on the wall side in and trail the tips along
      // the surface. On the clear side flare a full fan to carry the
      // turn, then drive it through a single loaded stroke on release.
      const planted=max(0,sign*carveSide)
      const free=max(0,-sign*carveSide)
      const pump=max(0,-sign*carveKick)
      // A loaded hand peels away after the body. Extend its primaries
      // as soon as the shoulder has room. The free wing is already
      // descending, so this fan checks the roll on the way out.
      const age=lastPush?elapsed-lastPush.at:9
      const peel=max(0,sign*carveKick)*smooth(.193,.952,lastPush?.metres||0)*
        smooth(.028,.104,age)*smooth(.357,.187,age)*(1-smooth(.167,.758,shock))
      const brace=sign===-hitSide?stoneFan:0
      // A high carpus rows against the turn, even during a tuck.
      // Only in open air. A room, a wall or another loaded turn
      // winds the fingers in while the forearm is still banking.
      // Gather ahead of a squeeze. Pressure on this wing can build
      // before both wrists are close enough to compress the chest.
      const elbowRoom=smooth(1.39,4.66,k?gapRight:gapLeft)
      const airTuck=elbowRoom*heldTuck*smooth(8,20,speed)*(1-windowView)*(1-planted)*
        smooth(.9,.08,relief)*smooth(.234,.006,compress)*smooth(.72,.15,focusTurn)
      const row=airTuck*smooth(.263,.893,sign*roll)*smooth(.3,2.67,k?gapRight:gapLeft)*
        (.118+.081*smooth(.1,2.42,sign*senseRoll))
      const open=max(row,.966*brace,.48*high,(.884+.081*carveDraw)*free,.96*pump,.978*peel)*clearance*(1-windowFold)
      const flick=sign*carveKick>0?kickSpan*(1-windowFold):0
      const liftHand=max(open,flick)
      outside[k]=damp(outside[k],liftHand,liftHand>outside[k]?14.6+29*flick:27.5,dt)
      const basic=max(fold*(1-outside[k]),clamp(shock*1.025)*(1-.896*flick),.982*landing,low*(.321+.081*cos(phase)))
      // On a deliberate tuck, curl the free carpus against the
      // ribs when the outer quills begin to load. Leave the riding
      // wrist on its own support and keep the same lift and course.
      const draw=heldTuck*(1-.995*flick)*(1-planted)*smooth(.94,.47,k?gapRight:gapLeft)*
        smooth(.37,.89,fold)*smooth(.063,.46,shock)
      const close=max(basic-.136*lathReturn,.836*planted)
      const ankle=rail?.side?sign*rail.side:0
      // On the wall one hand is almost directly below the breast.
      // Gather it over a sill or the water, leaving the high wing
      // free to drive. Keep the tuck through the last part of a roll.
      const under=smooth(.11,.71,-sign*root.rotation.z)*smooth(1.02,.29,altitude)
      // Roll the wrist outside a projecting cornice. Once the
      // knuckles clear the stone the feathers can fan out above it.
      const underEave=eave*smooth(.014,.594,sign*root.rotation.z)
      // A measured joist above the shoulder needs the whole wrist
      // tucked, even when the feet are already carrying the load.
      const highHand=smooth(.014,.594,sign*root.rotation.z)
      const overhead=max(underEave*(1-.731*smooth(.711,1,skate)),(slide?.joist||0)*highHand)
      // Coming off a ridge the feet can be down before the body
      // is on its side. Open the high wrist with the actual roll.
      const tipping=rail?.turnLip&&rail.side===sign&&(slide||elapsed-rail.last<.085)
      const wrap=tipping?1-smooth(.96,1.44,sign*root.rotation.z):0
      // Let the outside hand follow the body out of a loaded
      // turn. It cannot vanish into a full tuck on the launch tick.
      const follow=rail?.side&&!slide&&lastPush?.foot&&lastPush.at>=rail.last?
        smooth(.112,.026,age)*smooth(.47,1.213,rail.side*root.rotation.z):0
      // Hold the uphill wrist above the tiles. A lean into the
      // roof folds its primaries further while the other arm opens.
      const tiles=rail?.rim?.hand===sign?skate*(.52+.48*max(0,sign*(rail.lean||0))):0
      const ledge=rail?.rim?.hand===sign?(rail.parapet||0)*skate:0
      const stretch=grip?.up?smooth(0,.147,elapsed-grip.up):0
      const drawIn=grip?max(smooth(.963,.474,sign<0?gapLeft:gapRight),stretch):0
      const braceAngle=grip?.55+.332*drawIn-.151*flexion:rail?.roof?.55+.196*tiles+(.342-.109*tiles)*ledge:ankle>0?
        0.244+(0.454-0.244)*slipstream-.132*flexion:0.655-.147*flexion+.081*slipstream
      // When crossing down under an eave, keep the receiving
      // wrist alongside the tail until the shoulder has rolled.
      const cradle=rail?.receive&&rail.side===sign?smooth(.247,.117,elapsed-rail.at):0
      const mantle=max(under,overhead,.976*cradle,slide?braceAngle:blend(max(close,.957*heldTuck),braceAngle,follow))
      const wheelFold=pivotingOnFoot?.727*smooth(0,.065,onStone)*smooth(.202,.142,onStone):0
      const closed=max(wrap,wheelFold,blend(clamp(close+draw*max(0,.974-close)+.172*stoneCheck+.197*lathHit),mantle,skate))
      // Differential incidence starts a roll, then reverses to check
      // it. The inside primary is free to flatten independently.
      const steering=sign*(.026*senseRoll+.041*roll+.024*shear+.085*incidence)
      // A pitched stoop bows the wrist into the airflow. For a
      // deliberate narrow crossing use the compact elbow even at roof
      // height. Do not trade away the last centimetres at the carpus.
      const crossing=max(heldTuck,compress)*(1-.68*smooth(.26,.893,-pitch))
      const stoop=(1-landingPose)*(1-flare)*stoopRoom*smooth(.023,.416,fold)*(1-shock)*(1-.98*crossing)
      const alula=air*smooth(.12,.286,alpha)*(1-closed)
      // A water turn loads the torso before it transmits through the
      // wrist. Use supported load as the wet vanes peel out in sequence.
      const torque=blend(clamp(liftG-1,-1.6,2.71),2.37*stress,plunge)*air
      const liftOver=above?.[k]||0
      highStroke[k]=damp(highStroke[k],liftOver,liftOver>highStroke[k]?28:10.5,dt)
      const near=max(relief,highStroke[k])
      // When the player holds a tuck over a shoulder, shorten the low
      // part of the free wing's kick stroke. The high wrist still rows
      // through the turn without moving the beak or the riding hand.
      const shortStroke=pump*heldTuck*highStroke[k]
      // Unload the leading edge on the low side of a hard, low turn.
      // On land the wrist stays up. Over water the primaries can draw a
      // shallow track, then climb as they meet resistance (flex.js).
      const trail=air*smooth(.39,.975,skim)*smooth(.224,.66,-sign*bank)*(1-.87*power)*(1-closed)
      const stream=windowView*heldTuck*(1-planted)*(1-.93*draw)
      const lean=sign*(.782*roll+.092*senseRoll)+.18*sin(time*6.18+sign)+.114*sin(time*15.4+sign)
      const streamline=heldTuck*(1-windowView)*(1-max(planted,free,shock,near,brake,focusTurn,compress,landing,stoneCheck))*
        smooth(.56,1.56,altitude)*smooth(8.6,15,speed)*smooth(.862,.24,abs(roll))*smooth(.871,1.46,ceiling-root.position.y)
      const supported=skate<.174&&againstStone.begin(frame,wallPalm,planted,sign,span,sin(time*9.71),carveJolt*sign)
      for(let i=0;i<=17;i++){
        const f=i/17
        const elbow=smooth(.072,.37,f),wrist=smooth(.326,.653,f),tip=smooth(.53,.963,f)
        const theta=phase-.19*elbow-.927*wrist-.397*tip+.049*sign*roll
        const recovering=smooth(-.36,.67,cos(phase-.267-.319*wrist))
        // Loading a feather bends it up. In recovery the wrist breaks and
        // partly closes while the shoulder is already starting the return.
        const drive=.146+.956*sin(theta)+.074*sin(2*theta+.43)
        const camber=.249-.278*elbow+.081*wrist+.171*tip
        const liftWind=gust+.023*sin(2.48*time+f*2.2+sign)+.017*sin(time*7.9-f*4+sign)*tip
        const inside=max(0,-sign*bank)
        const clear=min(1,near*1.38)*inside*(1.229-.144*tip)*(1-trail*(.558+.189*tip-.063*elbow+.095*wrist))
        const gustBend=torque*(.037+.042*tip)+alula*(.116*elbow-.197*wrist+.091*tip)
        const rattled=.129*drag*tip*sin(32.6*time-5.8*f)+.057*stall*sin(24.1*time+sign+f*4.7)
        const glide=camber+liftWind+(.117*load+.064*extend)*(1-elbow+.56*tip)-steering*(1.1-wrist)+gustBend
        const beat=drive-.476*wrist*recovering+.057*tip+.101*load*wrist
        // A low stroke is taken across the top half of the envelope.
        // Preserve wrist travel when the feet are still in the water.
        const shallow=max(-.047,beat*.618+.451)
        const stroke=blend(beat,shallow,near)
        const windup=(.693+.136*sign*swoopSide)*gather
        const pluck=(.701-.142*sign*swoopSide)*weight*(1-.93*near)
        const clutch=(windup-pluck)*(.79+.24*elbow-.49*tip)
        const driveOff=max(peel,flick)*(.365-.613*smooth(.117,.238,age))*(.94+.295*elbow-.736*tip)
        const recoil=clutch+driveOff+free*(.123+.119*wrist-carveDraw*(.454-.145*wrist+.098*tip))+pump*(-.087-.361*tip)+shortStroke*(.39+.25*elbow+.17*tip)+planted*(.245-.394*wrist)
          +lathReturn*(.36*elbow-.645*tip)+.196*carveJolt*sign*tip+.71*stoneCheck*elbow+brace*(.216*elbow-.57*tip)
        const toss=legLoad*(.233*flexion-.086*slipstream)*(1+.14*ankle-.627*tip)
        const haul=grip?.142+.315*flexion+.151*stretch:0
        const highAngle=.34+haul+toss+tiles*(.34+.151*elbow)+underEave*(.35-.127*tip)+.283*elbow-.393*tip+.059*sin(time*17-1.92*f)
        const elevation=blend(clamp(blend(glide,stroke,power)+recoil+clear+.285*shock*elbow+rattled,-1.182,1.438),highAngle,skate)
        const sweep0=peel*(-.181*elbow+.278*tip)+gather*(.253*wrist-.132*elbow)-.171*weight*elbow+free*(.082-.269*carveDraw)*elbow+planted*(.24+.38*wrist)+.387*stoneCheck*wrist-.082*brace*tip+.117*fast*wrist+.047*load*tip+.607*power*recovering*wrist
          -steering*1.33*f+.026*sin(time*1.83+2*f)*tip-.068*brake+.46*shock*wrist+.167*drag*tip-.071*alula
        const cant=legLoad*(.27*slipstream-.193*flexion)*(.336+.346*elbow+.497*wrist)
        const sweep=blend(sweep0,cant+.075+.21*elbow+.242*wrist+.083*sin(14*time-2*f),skate)
        const twist=.008+.163*gather*wrist-.11*weight*tip+.195*free*carveDraw*wrist+.075*tip+.052*fast+.048*load+steering*1.78*elbow
          +power*(.332*wrist*cos(theta)+.089*sin(theta))+.17*brake*wrist+.256*drag*tip+.19*alula*wrist
        const mat=bone[start+i]
        mat4.copy(mat,arm)
        rotateWing(mat,twist,-sign*sweep,sign*elevation)
        arm[12]+=sign*segment*mat[0];arm[13]+=sign*segment*mat[1];arm[14]+=sign*segment*mat[2]
        if(closed>.0001){
          retract(mat,sign,i,closed,twist,elevation,sweep,stoop,steering,.417*gust+.013*sin(17.31*time+sign),stream,lathReturn-lathHit,airTuck,lean,streamline)
          const settle=near*closed
          const heel=max(0,mat[14]+.03)
          mat[13]+=settle*(heel*max(0,pitch)*.718+.083*f+.191*inside*f)
        }
        if(supported)againstStone.bind(mat,i,segment)
        if(i===12)mat4.copy(hand,mat)
        translate(mat,-sign*(span+segment*i),0,.092)
        mat4.multiply(mat,frame,mat)
      }
      for(let j=0;j<7;j++){
        const index=j+(sign===1?7:0),t=j/6
        const mat=bone[start+18+j]
        mat4.copy(mat,hand)
        const air=sin(time*(9.2+t*1.9)+j*.82+sign*.79)+.47*sin(time*23+j+sign*2)
        const flex=.121*lathHit-.093*lathReturn+.058*lathBank*sign
          +(.075*(1-t)+.032*air*(.74+fast)+.146*carveDraw*free*(.35+t)+.143*power*cos(phase-t*.57)+.044*sensePitch+.056*stress+.027*torque+.146*drag*cos(time*29-t)+.083*alula)*(1-.65*closed)
        // Damped flexural modes with different natural frequencies by length.
        const count=Math.max(1,Math.ceil(dt*120)),h=dt/count,k=28+11*t
        for(let s=0;s<count;s++){
          velocity[index]+=h*((flex-spring[index])*k*k-velocity[index]*k*.92)
          spring[index]+=h*velocity[index]
        }
        mat4.rotateZ(mat,mat,sign*spring[index])
        mat4.rotateY(mat,mat,sign*((t-.5)*(.031*closed+(.095*fast-.123*load-.056*alula)*(1-closed))+.016*sin(time*4.1+j)))
        translate(mat,-sign*(span+segment*12),0,.092)
        mat4.multiply(mat,frame,mat)
        shaft?.(mat,sign<0?0:1,j,bone)
      }
      if(shaft){
        for(let i=7;i<11;i++)shaft(bone[start+24-i],k,i,bone)
      }
      const hipIndex=sign<0?51:54
      const hip=bone[hipIndex],hock=bone[hipIndex+1],foot=bone[hipIndex+2]
      const tuckLeg=tucking*max(0.,(k?pressure.right:pressure.left)-.52*give)
      const stance=soleLoad?braceFeet(frame,stanceFace,sign,elapsed-rail.at):null
      const pose=(a,i)=>soleLoad?blend(a,stance[i],soleLoad):a
      mat4.copy(hip,frame)
      pivot(hip,.053*sign,-.048,.068,0,0,.352*sign*drop*(1-.688*landingPose))
      pivot(hip,.053*sign,-.048,.068,blend((.61+.032*sin(time*4.7+sign)-.24*sign*roll)*drop-.176*fold+.686*tuckLeg,pose(1.126-pitch+.014*sign,0),landingPose),.137*sign*drop*(1-.661*landingPose),0)
      mat4.copy(hock,hip);pivot(hock,.053*sign,-.070,.176,blend(.84*drop+.432*tuckLeg,pose(.754,1),landingPose),0,0)
      mat4.copy(foot,hock);pivot(foot,.053*sign,-.070,.258,blend(1.22-.38*drop-.556*tuckLeg,pose(1.11,2),landingPose),.05*sign*drop,0)
      // The opposing hallux closes first on recovery. In a skim the
      // middle digit trails low, and the short outer digit splays.
      const point=talons[k]
      point.y=Infinity
      for(const q of feet[k]){
        const {joint,id}=q
        const thumb=id===0
        const clampToStem=grasp*smooth(.09*id,.42+.09*id,grasp)
        const work=smooth(.057*id,.91,drop)*(1-.86*clampToStem)
        const yieldToLoad=.057*impact+.084*landing+.036*brake
        const tremor=.026*sin(5.9*time+.873*id+sign)
        const open=(thumb?.119:-.034)+tremor+yieldToLoad
        const bend=blend(blend(thumb?.978:.581+id*.027,open,work),thumb?-.943:id===1?-.251:id===2?-.075:-.013,landingPose)
        const grip=blend(blend(thumb?.389:.842-.047*id,.013+yieldToLoad+tremor,work),thumb?-.395:id===1?-.337:id===2?-.103:-.093,landingPose)
        const spread=sign*(thumb?.141:(id-2)*-.203)*(1-work-.71*landingPose)
        knuckle(bone[joint],foot,q.attach,q.axis,bend,spread)
        knuckle(bone[joint+1],bone[joint],q.knuckle,q.axis,grip)
        if(slide&&skate>.44){
          const m=bone[joint+1],{nx,ny,nz}=slide
          for(const [u,v,w]of nails[k][id]){
            const a=m[0]*u+m[4]*v+m[8]*w+m[12],b=m[1]*u+m[5]*v+m[9]*w+m[13],c=m[2]*u+m[6]*v+m[10]*w+m[14]
            if(point.y===Infinity||(lip?toeGap(a,b,c)<toeGap(point.x,point.y,point.z):
               a*nx+b*ny+c*nz<point.x*nx+point.y*ny+point.z*nz))point.set(a,b,c)
          }
        }else lowest(point,bone[joint+1],nails[k][id])
      }
    }
    const attention=boatLine&&vault?smooth(.06,.32,boatETA)*smooth(.89,.66,boatETA):0
    let target=0
    if(attention){
      const dx=vault.x-x,dz=vault.z-z,yaw=root.rotation.y-slip
      const ahead=-dx*sin(yaw)-dz*cos(yaw)
      target=clamp(Math.atan2(-dx*cos(yaw)+dz*sin(yaw),max(2,ahead)),-.244,.244)
    }
    const turnHead=plantSide&&!attention?smooth(.024,.14,elapsed-slide.at):0
    const gazeAt=turnHead?plantSide*.422:target
    watch(bone[57],frame,root.rotation.y,time,dt,seek||reacquire,bank,pitch,yawRate,turn,senseRoll,landing,brake,fold,skim,impact,max(attention,turnHead),gazeAt,slip)
    reacquire=false
    const fan=clamp(.396*abs(twistBack)+.109*windowView+.374*lathHit+.104*lathReturn
      +.473*stoneCheck+.297*stoneFan+.342+.185*abs(carveSide)+.222*abs(carveKick)-.196*fast+.248*load+.064*power+.045*extend+.018*sin(2*time)-.319*fold+.178*brake+.25*spread+.16*tailLoad+.073*abs(tailLead)-.418*landing,.048,.629)
    for(let i=0;i<12;i++){
      const u=i/5.5-1,mat=bone[58+i]
      mat4.copy(mat,rudder)
      pivot(mat,.033*u,-.014,.156,.021*sin(time*5.7+u*1.72),fan*u+.009*sin(2.14*time+i*.52),.045*u)
    }
    // Close the final handspan of the capsule along the surface
    // normal. Both toes move with the breast and all other joints.
    if(slide&&skate>.44){
      const {nx,ny,nz,plane}=slide
      const dist=q=>q.x*nx+q.y*ny+q.z*nz-plane
      // If a ridge ends right beside a wall, the feet are already
      // extended before the body has rolled. Weight the new plane
      // with the sole, never with the sideways span of the wing.
      const sole=slide.side&&slide.turnLip?smooth(.69,1.275,slide.side*root.rotation.z):1
      const snap=clamp(.003-min(dist(talons[0]),dist(talons[1])),-.296,.194)*smooth(.44,.86,skate)*sole
      const lay=grip?max(-.172,snap):snap
      let a=lay*nx,b=lay*ny,c=lay*nz
      if(lip){
        // Project onto the nearest finite face. The old infinite
        // top plane left both feet suspended outside the corner.
        const gap=q=>toeGap(q.x,q.y,q.z)
        const p=gap(talons[0])<gap(talons[1])?talons[0]:talons[1]
        const outward=p.x*lip.nx+p.z*lip.nz-lip.plane,height=p.y-level
        const amount=smooth(.44,.86,skate)
        const across=outward>0||outward>height?clamp(.003-outward,-.216,.112)*amount:0
        a=across*lip.nx;c=across*lip.nz
        b=height>0||height>=outward?clamp(.003-height,-.212,.137)*amount:0
      }
      for(const m of bone){m[12]+=a;m[13]+=b;m[14]+=c}
      for(const p of talons){p.x+=a;p.y+=b;p.z+=c}
    }
  }
  return {root,update,reset,remember,restore,palette,talons,wingData,get phase(){return phase},get strokePower(){return power}}
}
