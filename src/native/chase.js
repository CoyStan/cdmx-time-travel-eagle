// Orbit around the moving shoulder. Find an open line behind the bird
// with both the requested boom length and room to turn. A probe by the
// predicted shoulder starts redirecting the lens before it reaches a
// corner. The view itself leads and lags the boom by a few degrees.
import {smooth} from './math.js'
import {windowAngle} from './openings.js'
import {canopy} from './canopy.js'
const {sin,cos,abs,max,min,hypot,atan2,asin,sqrt}=Math
const damp=(x,y,k,t)=>x+(y-x)*(-Math.expm1(-k*t))
const clamp=(x,l,h)=>min(h,max(l,x))
const delta=(x,y)=>atan2(sin(x-y),cos(x-y))
const angles=Array.from({length:16},(_,i)=>[sin(i*.392699),cos(i*.392699)])

// Keep the actual moving tips and wrists inside the lens. Work in
// camera space after banking, with a dead zone for ordinary flight.
// Only the final sight line changes. The clearance-tested camera
// position and the direction of travel are untouched.
export function wingFrame(out,camera,p,rig,margin=.815){
  const {x:pitch,y:yaw,z:bank}=camera.rotation
  const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch),cr=cos(bank),sr=sin(bank)
  const a=p.x-camera.position.x,b=p.y-camera.position.y,c=p.z-camera.position.z
  let left=0,right=0,bottom=0,top=0
  for(let i=0;i<rig.length;i+=3){
    const x=a+rig[i],y=b+rig[i+1],z=c+rig[i+2]
    const u=cy*x-sy*z,w=sy*x+cy*z
    const v=cp*y+sp*w,depth=max(.15,sp*y-cp*w)
    const h=(cr*u+sr*v)/depth,k=(cr*v-sr*u)/depth
    left=min(left,h);right=max(right,h)
    bottom=min(bottom,k);top=max(top,k)
  }
  const span=margin*Math.tan(camera.fov*Math.PI/360)
  const gap=(low,high,scale)=>high-low>2*scale?.5*(Math.atan(high)+Math.atan(low)):
    high>scale?Math.atan(high)-Math.atan(scale):low< -scale?Math.atan(low)+Math.atan(scale):0
  const x=gap(left,right,span*camera.aspect*(1-.058*smooth(1.2,.51,camera.aspect))),y=gap(bottom,top,span)
  out.x=clamp(sr*x+cr*y,-.243,.243)
  out.y=clamp((sr*y-cr*x)/max(.611,cp),-.217,.217)
  return out
}

// A thin rail can clear the head and intersect only the elevated eye.
// Bring the eye down on the approach. Keep it under the rail until
// the full arm, including the lens itself, has gone through.
export function railAngle(list,p,head,length,up){
  if(up<=0)return up
  const x=sin(head),z=cos(head)
  let angle=up
  for(const o of list){
    if(o.kind!=='beam')continue
    const gap=o.lo-p.y
    if(gap<.215||gap>length+1)continue
    const den=x*o.s+z*o.c
    if(abs(den)<.148)continue
    const dx=o.x-p.x,dz=o.z-p.z
    const along=(dx*o.s+dz*o.c)/den
    const edge=abs((dx-along*x)*o.c-(dz-along*z)*o.s)-o.w
    if(edge>.52)continue
    const weight=smooth(-1.32,-.29,along/length)*smooth(1.616,1.071,along/length)*smooth(.52,-.057,edge)
    const goal=asin(clamp(.292*gap/length,0,1))
    angle=min(angle,up+weight*(goal-up))
  }
  return angle
}

// An awning can run along the flight path as well as across it. Bring
// the boom under its lip before the projected shoulder reaches it.
// Otherwise the search can alternate between passing beside a narrow
// edge and passing below it on consecutive frames.
export function shadeAngle(list,s,head,length,up){
  const {p}=s,x=sin(head),z=cos(head)
  const horizon=clamp(s.speed*.37,3.5,8.5),clear=.36*length+.193
  let angle=up
  for(const o of list){
    if(o.kind!=='shade'&&!o.lintel)continue
    const gap=o.lo-p.y
    if(gap<.09||gap>clear+1)continue
    const u=abs(x*o.c-z*o.s),v=abs(x*o.s+z*o.c)
    const dx=o.x-p.x,dz=o.z-p.z
    const along=dx*x+dz*z,r=u*o.w+v*o.d
    const edge=abs(dx*z-dz*x)-v*o.w-u*o.d
    if(edge>.8||along+r< -horizon-2.35||along-r>length+3.36)continue
    const enter=smooth(-horizon-2.35,-horizon*.59,along+r)
    const exit=smooth(length+3.36,length-.17,along-r)
    const weight=enter*exit*smooth(.8,.03,edge)*smooth(.09,.35,gap)*smooth(clear+1,clear-.21,gap)
    angle=min(angle,up-weight*(up+.084))
  }
  return angle
}

// A leaning boom can reach around a branch and catch a post on its
// way back. Work out how far to swing on this side of the post at the
// bird, at the near probe and at the far probe. Test that curved motion
// against the whole street below, including the post itself.
export function postGuide(out,list,s,head,tilt,length,branch,fore){
  out.yaw=out.lead=out.ahead=0
  if(abs(branch)<.043)return
  const {p,vx,vy,vz}=s,speed=hypot(vx,vz),flat=length*cos(tilt)
  if(speed<4||flat<1.5)return
  const x=-vx/speed,z=-vz/speed,lean=delta(head,atan2(x,z))
  if(abs(lean)<.055||abs(lean)>1.42||lean*branch<=0)return
  const range=min(flat,.071*speed),advance=speed*fore,slope=Math.tan(tilt)
  const far=flat+1.06,spare=.225*abs(branch),open=abs(lean)+spare
  let now=2,near=2,next=2,space=0
  for(const o of list){
    if(o.kind!=='post'||o.w>.37)continue
    const dx=o.x-p.x,dz=o.z-p.z
    const along=dx*x+dz*z,side=dx*z-dz*x
    if(side*branch<=0||abs(side)<.35||abs(side)>flat+.35||along< -5.3||along>flat+3.9)continue
    const hi=min(p.y-o.lo,o.hi-p.y)
    if(hi<-.4)continue
    space=max(space,smooth(-5.3,-.34,along)*smooth(flat+3.9,flat,along)*smooth(-.4,.14,hi))
    if(along+advance< -range||along>far)continue
    const clearance=abs(side)-o.w-.242
    function limit(d){
      const here=along+d
      if(here< -range||here>far)return 2
      const reach=clamp(here+range,.45,flat)
      const height=p.y+vy*(d+max(0,reach-here))/speed+reach*slope
      const safe=asin(clamp(clearance/reach,.02,1))
      const fade=smooth(-range,0,here)*smooth(far,flat-.02,here)*smooth(-.4,.12,min(height-o.lo,o.hi-height))
      return open+min(0,safe-open)*fade
    }
    now=min(now,limit(0))
    near=min(near,limit(.43*advance))
    next=min(next,limit(advance))
  }
  // Use a little more of the opening while we have it. That gives
  // the branch a head start across the frame before the boom returns.
  const want=abs(lean)+spare*space
  const turn=Math.sign(lean),yaw=min(want,now)
  out.yaw=turn*(yaw-abs(lean))
  out.lead=turn*(min(want,near)-yaw)
  out.ahead=turn*(min(want,next)-yaw)
}

export function chase(world){
  let arm=1,theta=0,phi=0,gaze=null,heading=null,omega=0,rise=0
  let dive=0,squeeze=0,descent=0,centre=0,overhead=0
  const lead={},ahead={},wood=canopy(),frame={},window={},post={}
  let railRoll=null,railEnd=-1
  let heightBias=0,tiltBias=0,leadLook=0,stretch=1
  let shoulder=0,vertical=0,horizontal=0,branchYaw=0,branchLift=0,panSpeed=0
  function reset(){
    heightBias=tiltBias=leadLook=0;stretch=1
    railRoll=null;railEnd=-1;arm=1;gaze=heading=null;omega=rise=dive=squeeze=descent=centre=shoulder=vertical=horizontal=branchYaw=branchLift=overhead=panSpeed=0
  }
  function aim(dt,camera,s,head,pitch,bank,length,offset,first,wide=false,time=s.elapsed,seat=null){
    const p=s.p
    if(first){
      camera.position.set(p.x,p.y+.129,p.z)
      camera.rotation.set(pitch,head,bank,'YXZ')
      s.arm=1
      reset()
      return
    }
    // Keep the compressed wings readable in a high stoop. Approach
    // along the same tested boom and retreat before the low flare.
    const closing=smooth(.271,.97,s.tuck)*smooth(5.4,17.6,s.altitude)*smooth(.38,.847,-s.slope)
    dive=damp(dive,closing,closing>dive?8.14:10.34,dt)
    // Keep a voluntary tuck large enough to read between posts. Ease
    // along the existing arm and keep the wide survey view unchanged.
    const close=s.instinct&&!wide?smooth(.23,.87,s.heldTuck)*(.62+.38*s.tuck):0
    squeeze=damp(squeeze,close,close>squeeze?5.23:7.64,dt)
    const wetPass=s.plunge?s.plunge*smooth(4.8,.5,p.y):0
    length*=1.-max(.358*dive,.277*squeeze,(wide?.267:.336)*wetPass)
    // On an untucked transfer the long boom can spring above a
    // low shop awning before the next bank. Follow the feet across
    // the street at shoulder height until the far hand releases.
    const foot=s.slide||s.lastSlide
    const transfer=seat&&foot?.side&&foot.hits===s.hitCount+s.wingHits+s.touches&&s.elapsed>=foot.at?
      (1-smooth(.23,.55,s.elapsed-foot.last))*smooth(0,.14,s.elapsed-foot.at)*
      (1-squeeze)*(1-(s.windowView||0))*(1-smooth(3.2,7,s.altitude))*(1-(s.stoneHit||0)):0
    // A switchback can choose either half of the circle. The outside
    // arc crosses the free shoulder. The inside arc runs straight
    // through the wall and can pin the arm against it for a second.
    const planted=seat&&foot?.side&&!foot.anchor&&!s.knock&&!s.wallChoice&&
      foot.hits===s.hitCount+s.wingHits+s.touches
    // A second foothold can replace the first one halfway around
    // a corner. Keep the swing while the new foot has the same job.
    const catchUp=planted?smooth(.74,1.61,abs(delta(s.track,theta))):0
    const cut=planted?max(foot.cut||0,catchUp)*(1-smooth(.195,.51,s.elapsed-foot.at)):0
    let around=0
    if(seat){
      head+=seat.yaw
      if(cut&&heading!==null){
        const line=delta(s.track,theta)
        around=line
        if(foot.side&&line*foot.side < -1.79)around+=foot.side*2*Math.PI
        const speed=smooth(.17,.93,abs(around))
        const turn=clamp(around,-1.32,1.32)
        head+=delta(theta+turn,head)*smooth(.04,.811,cut)*speed
      }
      bank+=seat.roll
      // Move the requested seat before testing clearance. A new
      // surface can change the entire pose in one step, but a
      // seam must not pump the lens in and out. The hard length
      // limit at the current pose still applies on this very frame.
      const snap=max(seat.room,seat.hard,s.focusTurn||0)
      const k=13.4+9.6*snap+3.1*seat.snap
      const open=heading==null
      heightBias=open?seat.offset:damp(heightBias,seat.offset,k,dt)
      tiltBias=open?seat.pitch:damp(tiltBias,seat.pitch,k,dt)
      leadLook=open?seat.look:damp(leadLook,seat.look,23+7*snap,dt)
      stretch=open?seat.distance:damp(stretch,seat.distance,17.2+9*snap,dt)
      offset+=heightBias
      pitch+=tiltBias
      length*=stretch*(1-.112*transfer)
    }else{
      heightBias=tiltBias=leadLook=0;stretch=1
      if(s.wallView&&!wide)length*=1-.094*s.wallView
    }
    if(s.swoopView&&!wide){
      const view=s.swoopView*smooth(.31,.73,s.arm)
      head+=.327*view*s.swoopSide
      offset-=.144*view
      pitch-=.248*view
      length*=1+.057*view
    }
    pitch-=.036*squeeze
    offset+=.028*dive
    pitch-=.069*dive
    // Follow the arc into clear water. Follow the bird's pitch less
    // near the surface so the lens does not bob above every small wave.
    pitch+=wetPass*(.027-.611*pitch)
    offset-=.058*wetPass
    const submerged=smooth(.52,2.31,s.depth||0)
    head+=.186*wetPass
    pitch-=.309*submerged
    // A clear dive looks into the depths. As a keel closes overhead,
    // move down behind the shoulders and watch the rail pass above.
    // Let the exit stroke bring the view back up with the bird.
    const bow=s.waterRun?smooth(.443,.32,s.waterRun.keelETA??1)*smooth(.29,1.68,s.depth):0
    overhead=damp(overhead,bow,bow>overhead?14:6.47,dt)
    pitch+=.482*overhead
    length*=1+.097*overhead
    // On a glancing hit the torso takes time to follow the new track.
    // Start looking for a clear line on the exit side immediately.
    if(s.impact>0&&!s.knock&&hypot(s.vx,s.vz)>.44){
      const deflection=delta(atan2(-s.vx,-s.vz),s.yaw)
      head+=clamp(deflection,-.91,.91)*min(1,s.impact*1.81)*(1-.285*(seat?.lag||0))
    }
    const low=s.waterRun||s.entryPitch?-3.72:.46-4.18*wetPass
    const limit=asin(clamp((low-p.y)/length,-.978,.978))
    const lift=offset-pitch+.27*s.perch+.14*s.impact
    const level=lift+transfer*(clamp(lift,-.149,.077)-lift)
    // Begin levelling before the talons reach a roof. The body is
    // still pointing straight up when the line across the tiles opens.
    // Carry the view over stepped courses even in the slow choice.
    let lip=0
    if(seat&&!s.slide&&!s.windowPass&&!s.knock){
      const wall=s.wallChoice
      if(wall?.up&&s.vy>0){
        const runway=clamp(wall.speed*.465,8.14,14.21)
        lip=smooth(runway,.24,wall.hi-p.y)*smooth(0,.14,s.elapsed-wall.at)
      }
      const age=s.elapsed-s.crestAt
      if(s.crestFoot&&age>=0&&age<.34)lip=max(lip,smooth(.34,.17,age))
    }
    const leadUp=level+max(0,.312-level)*lip
    const normal=windowAngle(s,length,clamp(leadUp,limit,1.424))
    let up=s.instinct?max(limit,railAngle(world.list,p,head,length,normal)):normal
    if(s.instinct){
      up=max(limit,shadeAngle(world.list,s,head,length,up))
      wood.gather(world.list,s,time,min(11,length+3.1))
      const target=wood.clearance(s,head,up,length,world.rig)
      shoulder=damp(shoulder,target,abs(target)>abs(shoulder)?(wide?26:21):6.8,dt)
      head+=shoulder
      wood.opening(window,s,head,up,length,world.ray,branchYaw,branchLift,up<normal-.006?up:1.38)
      const move=(v,to)=>damp(v,to,abs(to)>abs(v)?19.1:5.1,dt)
      branchYaw=move(branchYaw,window.side)
      branchLift=move(branchLift,window.high)
      up=clamp(up+branchLift,limit,1.424)
      head+=branchYaw
    }
    // The eyes stay much nearer level than the wings. A held turn
    // keeps a few degrees of cant. Give the shoulder a little more
    // room on real contact, then carry it gently out of the launch.
    if(seat&&(s.skate>.014||s.knock||s.wallChoice))railEnd=s.elapsed+.48
    const weight=seat?smooth(-.02,.27,railEnd-s.elapsed):0
    if(seat){
      const target=clamp(bank*(.225+.152*weight),-.224,.224)
      const speed=(.865+.61*weight)*dt
      bank=railRoll==null?target:
        railRoll+clamp(damp(0,target-railRoll,15.6+4*weight,dt),-speed,speed)
    }
    railRoll=bank
    const opening=heading===null
    if(opening){
      theta=head;phi=up
      heading=head;gaze=offset-up
    }
    head=theta+delta(head,theta)
    // At a departure there is no previous view to protect. A wall right
    // behind the bird can leave less than a wing length for the lens.
    // Start above its lip, then lower the boom as the bird clears it.
    if(opening){
      const flat=length*cos(up)
      if(world.ray(p,sin(head)*flat,sin(up)*length,cos(head)*flat,.184)<.62){
        let best=-Infinity
        const halfWidth=Math.tan(camera.fov*Math.PI/360)*camera.aspect
        const extent=1.36/max(.25,halfWidth)
        for(const turn of [0,-.27,.27,-.54,.54]){
          for(let j=0;j<=13;j++){
            const a=up+(1.425-up)*j/13
            const d=length*cos(a)
            const reach=world.ray(p,sin(head+turn)*d,length*sin(a),cos(head+turn)*d,.177)
            // A shortened arm can still frame the moving primaries.
            // Prefer looking down the lane over a bird's-eye view of
            // the very first stone. Keep searching for the full boom
            // where it fits below the roofline.
            const room=min(length*reach,2.22)
            const high=max(0,a-.488)
            // If a shorter arm clips even an outstretched primary,
            // give the frame priority and go above the obstruction.
            const clip=max(0,extent-length*reach)
            const value=.48*reach+room-abs(turn)*1.43-abs(a-up)-high*2.09-3.76*clip
            if(value>best){best=value;theta=head+turn;phi=a}
            if(reach>=1)break
          }
        }
        heading=theta;gaze=offset-phi
        descent=max(0,phi-up)
      }
    }
    // The roof opening starts high. Let the gaze settle before the
    // first reach into the market, with less than a full turn response.
    descent=min(descent,max(0,phi-up))
    const fore=min(.292,6.5/(s.speed+.1))
    world.forecast(lead,s,fore*.43)
    world.forecast(ahead,s,fore)
    postGuide(post,world.list,s,head,up,length,branchYaw,fore)
    head+=post.yaw
    const predicted=world.ray(lead,sin(theta+post.lead)*cos(phi)*length,sin(phi)*length,cos(theta+post.lead)*cos(phi)*length,.138)
    const closingWall=s.instinct?smooth(3.45,1.87,length*min(arm,predicted)):0
    // The shoulder should carry a fast catch as one curve, even
    // if a shutter splits the wall under the feet. A short arm
    // can still dodge real masonry. Do not move the flight path.
    const leg=foot?.side&&s.instinct&&!wide&&foot.hits===s.hitCount+s.wingHits+s.touches&&
      !s.knock&&!s.rushFace&&!s.wallChoice?
      smooth(18,31,s.speed)*(1-smooth(.186,.501,s.elapsed-foot.last))*(1-smooth(.29,.68,s.focusTurn||0)):0
    const shoulderRate=(wide?2.89:3.617)-1.17*smooth(.051,.36,descent)+.562*s.impact+1.65*closingWall+4.72*(seat?.snap||0)+4.72*(s.focusTurn||0)+6.21*(seat?.pivot||0)
    // After a square strike, the actual track can rotate more than
    // a hundred degrees in one step. If the boom outruns the pan the
    // wing framing correction has to snap it back across the image.
    const capRate=seat?.hard>0?6.37+3.37*(s.focusTurn||0):Infinity
    const legRate=3.59+1.28*closingWall
    // On a hard cut let the camera cross the corner in one sweep.
    // Look far enough ahead to hold a reversal. Keep a separate
    // reserve for a short boom or the player's Focus turn.
    const reversal=seat?smooth(.83,2.31,abs(delta(s.track,theta))):0
    const hurry=seat?min(1,max(seat.hard,s.focusTurn||0)):0
    const railRate=seat?3.59+1.07*closingWall+1.81*reversal+5*hurry:Infinity
    // A second decision can arrive while the first turn is still
    // crossing the screen. Give the eye some of the real time back.
    // Only a committed change of tangent gets this response.
    const spanTime=min(.068,dt/clamp(s.focusRate||1,.25,1))
    // The physical boom follows the collision sweep above. The viewer
    // sees one pan per displayed frame, even at a hard change in pace.
    const display=clamp(s.viewInterval||spanTime,dt,4*dt)
    const swing=cut?smooth(.04,.694,cut)*smooth(.211,.77,abs(around)):0
    const glance=dt+(spanTime-dt)*swing
    const followRate=min(railRate,shoulderRate,capRate,shoulderRate+leg*(legRate-shoulderRate))
    const sweep=3.76+.95*reversal+.49*cut*smooth(.97,1.81,abs(around))
    const travel=(followRate+(sweep-followRate)*swing)*glance
    // A wide search for the next useful aperture. There is a penalty
    // for changing sides. Never ask for a jump across the nearest post.
    let best=-1e6,yaw=head,tilt=up,free=0
    function aperture(h,a){
      a=clamp(a,limit-.02,1.395)
      const d=length*cos(a),x=sin(h)*d,y=sin(a)*length,z=cos(h)*d
      const now=world.ray(p,x,y,z,.184)
      const then=world.ray(lead,post.lead?sin(h+post.lead)*d:x,y,post.lead?cos(h+post.lead)*d:z,.187)
      const later=world.ray(ahead,post.ahead?sin(h+post.ahead)*d:x,y,post.ahead?cos(h+post.ahead)*d:z,.19)
      const cost=hypot((head-h)*1.13,up-a)+.38*hypot(h-theta-omega*.053,a-phi-rise*.053)
      const merit=1.12*min(now,then,later)+1.17*min(now,then)+.73*now+.32*then+.21*later-cost
      if(merit>best){
        best=merit
        yaw=h;tilt=a;free=min(now,then,later)
      }
    }
    aperture(head,up)
    if(free<1){
      aperture(theta,phi)
      for(const r of [.223,.492,.886,1.294]){
        for(let j=0;j<angles.length;j+=r<.25?2:1){
          const [u,v]=angles[j]
          aperture(theta+r*u,phi+r*v)
        }
        if(free>.94)break
      }
    }
    const distance=hypot(yaw-theta,tilt-phi)
    const scale=min(travel/max(.001,distance),damp(0,1,s.instinct?18.3:13.9,glance))
    const dh=scale*(yaw-theta),da=scale*(tilt-phi)
    let nextYaw=theta,nextTilt=phi,safe=1,future=1
    best=-1e6
    function consider(xh,xa){
      const h=theta+xh,a=clamp(phi+xa,-1.32,1.427)
      const d=length*cos(a),x=sin(h)*d,y=sin(a)*length,z=cos(h)*d
      const hard=world.ray(p,x,y,z,.117,arm>.78&&s.speed>5.3?.34:0)
      const wet=y<0?clamp((p.y-low+.142)/-y,0,1):1
      const room=min(hard,wet)
      // Behind a narrow pillar it is less expensive to slide around it
      // than to fly the whole length of the arm in one displayed frame.
      const cost=.88*hypot(xh-dh,xa-da)+.22*hypot(xh-omega*dt,xa-rise*dt)
         +.321*hypot(yaw-h,tilt-a)+2.3*max(0,hypot(xh,xa)-travel)
      const value=min(room,.61)*3.92+min(room,arm)*(wide?3.25:1.69)+.263*room-cost
      const advance=.39+1.37*closingWall+.8*cut
      if(value+advance<best)return
      const soon=world.ray(lead,post.lead?sin(h+post.lead)*d:x,y,post.lead?cos(h+post.lead)*d:z,.138)
      const obstacle=world.ray(p,x,y,z,.108)
      const score=value+advance*min(soon,max(.61,arm))-.31*max(0,room-obstacle)
      if(score<=best)return
      best=score;nextYaw=h;nextTilt=a;safe=room;future=soon
    }
    consider(dh,da)
    if(safe<1||future<1){
      if(wide&&safe<arm){
        consider(dh*.69,da*.69)
        consider(dh*.36,da*.36)
      }
      consider(0,0)
      for(const [h,a] of angles)consider(h*travel,a*travel)
      for(const f of [1.47,2.43,3.97]){
        if(safe>=max(.56,arm-.094))break
        const size=min(.242,travel*f)
        for(const [h,a] of angles)consider(h*size,a*size)
      }
      if(safe<.44){
        for(const h of [0,-.19,.19,-.37,.37,-.51,.51,-.68,.68]){
          for(const a of [0,.19,-.19,.37,-.37,.54,-.54,.71,-.71]){
            consider(h,a)
            if(safe>.78)break
          }
        }
      }
    }
    omega=damp(omega,(nextYaw-theta)/max(.001,dt),9.63,dt)
    rise=damp(rise,(nextTilt-phi)/max(.001,dt),9.63,dt)
    theta=nextYaw;phi=nextTilt
    const cap=safe<1?max(.024,safe-.007):1
    const reserve=min(cap,max(future+.109,.554*cap))
    arm=min(cap,damp(arm,reserve,reserve<arm?9.93:5.87,dt))
    const flat=cos(phi)*length*arm
    camera.position.set(p.x+sin(theta)*flat,p.y+sin(phi)*length*arm,p.z+cos(theta)*flat)
    // In portrait orientation a wall just behind the start can
    // shorten even a vertical boom. Reserve both hands on the very
    // first frame. The lens then settles at its ordinary follow rate.
    if(opening&&s.instinct&&!wide&&arm<1&&camera.aspect<1.6){
      const clear=length*arm*camera.aspect
      const lens=360/Math.PI*Math.atan2(1.526,clear)
      if(lens>camera.fov){
        camera.fov=min(104,lens)
        camera.updateProjectionMatrix()
      }
    }
    // At full bank the low hand can sweep below the ordinary chase
    // frame on a downstroke. Ease the bird toward the centre of the
    // image as it rolls. Do not chase the individual wingbeats.
    const hold=s.instinct&&!wide?.073*smooth(.29,1.09,abs(s.bank))*(1-.63*s.tuck):0
    centre=damp(centre,hold,hold>centre?10.6:6.71,dt)
    const inside=max(seat?.room||0,.95*(seat?.lowLoad||0))*smooth(.57,.985,min(arm,predicted))
    const follow=offset*(1-.782*closingWall*(1-inside))-phi-centre
    gaze=clamp(damp(gaze,follow,16.8,dt),follow-.228,follow+.253)
    // Look into the turn before the whole camera clears the corner.
    // Keep the eagle in view when the boom is deflected by a wall.
    // A key edge can reverse the rudder in one frame. Look through
    // the actual arc instead, keeping the gap ahead of the breast.
    const trend=seat?clamp(s.yawRate,-1.82,1.82)*(.042+.011*(1-leg)*(1-cut)):(.048+.041*s.brake)*s.rudder
    const line=seat?clamp(around,-.514,.514):0
    const look=(seat?leadLook:0)+(s.instinct?clamp(.7*delta(head,theta)+trend,-.164,.164):0)
    const leadYaw=look+smooth(0,.957,cut)*(line-look)*.941
    // Let the seat move around a post ahead of the gaze. A wider
    // display can carry the bird toward the edge during that short
    // move. The framing test below reserves space for the outer wing.
    const urgent=s.instinct?smooth(.303,.787,abs(delta(theta,heading))):0
    const pan=s.instinct?4.12+1.55*(seat?.snap||0)+2.27*(seat?.arc||0)+1.35*urgent+4.33*s.focusTurn+6.57*(seat?.pivot||0):3.51
    const error=delta(theta+leadYaw,heading)
    const gain=-Math.expm1(-glance*(seat?24-3*leg:s.instinct?32:26))
    const limitPan=seat?3.38+1.09*urgent+1.97*reversal+5*hurry:Infinity
    const top=min(limitPan,pan+leg*(min(pan,3.39+1.31*urgent)-pan))
    const speedLimit=top+(sweep+.28-top)*swing
    const rate=clamp(error*gain/max(.001,glance),-speedLimit,speedLimit)
    if(seat){
      // The bird and the wall share a game clock. The eye has real
      // inertia even while that clock changes gear. Preserve the pan
      // velocity on the display, including at the instant of release.
      const gap=smooth(.071,.445,abs(error))
      const precision=.716+.284*gap
      // Bring the pan up to speed before the eagle reaches the edge
      // of the available frame. A hard clamp is the last resort.
      const drift=abs(delta(theta,heading))
      const catchRate=smooth(.185,.69,drift)*(1-smooth(.883,.991,arm))
      const topRate=speedLimit+2.63*catchRate
      const target=clamp(error*precision*gain/max(.001,glance),-topRate,topRate)*glance/max(.001,display)
      const brake=panSpeed*target<0||abs(target)<abs(panSpeed)
      const k=(brake?24:15)+12*urgent+7*(s.focusTurn||0)+9*cut
      // Limit how hard the pilot's sudden input can pull the horizon.
      const accel=34+23*urgent+33*gap+23*cut+10*catchRate
      panSpeed+=clamp(damp(panSpeed,target,k,display)-panSpeed,-accel*display,accel*display)
      heading+=panSpeed*display
    }else{
      panSpeed=rate
      heading+=clamp(rate*glance,min(0,error),max(0,error))
    }
    const field=Math.atan(.73*Math.tan(camera.fov*Math.PI/360)*camera.aspect)
    const span=s.instinct?max(clamp(.322*camera.aspect,.276,.611),seat?min(.73,field)*smooth(.24,.864,s.tuck):0):.303
    heading=theta+clamp(delta(heading,theta),-span,span)
    camera.rotation.set(gaze,heading,bank,'YXZ')
    if(s.instinct){
      wingFrame(frame,camera,p,world.rig)
      // An arriving carpus can cover a tenth of the screen in one
      // frame. React to that opening faster than the quiet wingbeat.
      // Settle at the old rate once the tip is inside again.
      const adjust=(prior,goal)=>{
        const loading=abs(goal)>abs(prior)
        const fast=smooth(.021,.113,abs(goal-prior))
        return opening?goal:damp(prior,goal,loading?27.3+44*fast:9.7,dt)
      }
      vertical=adjust(vertical,frame.x)
      const followHand=adjust(horizontal,frame.y)
      // Use the framing margin for a sudden wing extension. A single
      // wrist should not whip the whole street sideways. Keep the
      // original correction available if the feather would leave frame.
      const room=1.07*display
      if(seat&&!opening&&abs(followHand-horizontal)>room){
        const dir=Math.sign(followHand-horizontal)
        const eased=horizontal+dir*room
        camera.rotation.set(gaze+vertical,heading+eased,bank,'YXZ')
        wingFrame(frame,camera,p,world.rig,.936)
        horizontal=eased+dir*clamp(dir*frame.y,0,abs(followHand-eased))
      }else horizontal=followHand
      camera.rotation.set(gaze+vertical,heading+horizontal,bank,'YXZ')
    }
    s.arm=arm
  }
  // Keep spring positions and velocities at the flight sample. No
  // geometry references or old obstruction decisions cross a restart.
  function remember(q){
    q.railRoll=railRoll;q.railEnd=railEnd
    q.heightBias=heightBias;q.tiltBias=tiltBias;q.leadLook=leadLook;q.stretch=stretch
    q.arm=arm;q.theta=theta;q.phi=phi;q.gaze=gaze;q.heading=heading
    q.omega=omega;q.rise=rise;q.dive=dive;q.squeeze=squeeze;q.descent=descent;q.panSpeed=panSpeed
    q.centre=centre;q.overhead=overhead;q.shoulder=shoulder
    q.vertical=vertical;q.horizontal=horizontal;q.branchYaw=branchYaw;q.branchLift=branchLift
  }
  function restore(q){
    railRoll=q.railRoll??null;railEnd=q.railEnd??-1
    heightBias=q.heightBias||0;tiltBias=q.tiltBias||0;leadLook=q.leadLook||0;stretch=q.stretch??1
    arm=q.arm;theta=q.theta;phi=q.phi;gaze=q.gaze;heading=q.heading
    omega=q.omega;rise=q.rise;dive=q.dive;squeeze=q.squeeze;descent=q.descent;panSpeed=q.panSpeed||0
    centre=q.centre;overhead=q.overhead;shoulder=q.shoulder
    vertical=q.vertical;horizontal=q.horizontal;branchYaw=q.branchYaw;branchLift=q.branchLift
  }
  return {aim,reset,remember,restore}
}
