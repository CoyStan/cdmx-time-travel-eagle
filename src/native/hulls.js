// Boat impact in local axes. x points across the log, z toward its
// bow. A shove across a high gunwale and a dive onto the outboard edge
// both roll the boat. A centred hit on an end mainly pitches it.
import {beam} from './stroke.js'
import {smooth} from './math.js'
import {readWash} from './keel-wash.js'
const {sin,cos,exp,min,max,abs,hypot,sqrt,PI}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v))

export function transfer(b,x,y,z,vx,vy,vz,closing,wing=0){
  const a=b.a,c=cos(a),s=sin(a),k=b.size||1
  const width=beam[b.kind]??.483
  const across=vx*c-vz*s,along=vx*s+vz*c,speed=hypot(across,along,vy)
  // Clamp the point of application to the rail, including when the
  // centre of the bird is still beyond it at first contact.
  const u=clamp(((x-b.x)*c-(z-b.z)*s)/k,-width,width)
  const v=clamp(((x-b.x)*s+(z-b.z)*c)/k,-3,3)
  const h=clamp(y/k,-.276,.736)
  const incidence=clamp(closing/max(.001,speed))
  const impulse=wing?.152:.074+.926*incidence
  const lift=clamp(h+.178,.186,.786)
  const torque=(across*lift-vy*u)*impulse
  const trim=(along*lift-vy*v)*impulse
  // The two painters resist rotation. A longer, wider and loaded
  // canoe has more righting moment. The tapered ends bury instead.
  // A high rack of flowers is top-heavy. A bed of low, lashed reeds
  // is more stable even on the narrower log.
  const load=b.kind===3?.861:b.kind===2?1.074:1
  const limit=8.43*(.816+.184*k)*sqrt(width/.471)*(b.rider?1.06:1)*load
  const roll=abs(torque)/limit*(1-.407*smooth(1.42,3.05,abs(v)))
  const force=clamp((wing?.167*speed:closing)/20.1,.036,1)
  const side=abs(torque)>.118?Math.sign(torque):abs(u)>.029?Math.sign(u):wing||1
  const flip=!wing&&!b.moored&&roll>1&&closing>11.8
  const t=clamp(roll+(wing?.056:.089*force))
  const kick=(.061+.94*t)*(b.moored?.493:1)
  const pitch=clamp(trim*.0096,-.136,.136)*(b.moored?.6:1)
  const down=clamp(force*.061-vy*impulse*.0056,-.068,.157)
  const moving=b.moored?0:(b.moving??1)*(1-(b.drift||0))
  const cruise=(b.speed||0)*moving,spin=(b.spin||0)*moving
  return {craft:b.id,heading:a,size:k,side,force,wing,vx,vy,vz,speed,closing,u,v,h,cruise,spin,width,
    pitch,down,kick,roll,flip,period:clamp(.956-.194*(roll-1),.641,.959)}
}

// A take can be paused during the tumble and scrubbed backwards. The
// impulse parameters and the clock alone determine all three axes.
export function readHull(q,time,out={}){
  const t=max(0,time-q.at)
  out.alarm=0
  if(q.wash){
    out.age=t
    out.hold=out.turn=out.heel=out.extra=out.roll=out.pitch=out.heave=0
    return readWash(q,time,out)
  }
  const {kick,side,flip,period}=q
  const fade=1-smooth(flip?4.19:2.06,flip?4.79:2.76,t)
  let heel=-side*kick*1.04*sin(8.86*t)*exp(-2.53*t)
  let heave=-q.down*sin(12.13*t)*exp(-3.1*t)
  let angle=0,extra=0,hold=0,turn=0
  if(flip){
    // Initial angular velocity, a running rail, then a short roll
    // past the balance point and a floating inverted hull. The hands
    // of the swimmers pull it back over before they clamber aboard.
    const u=clamp(t/period)
    const enter=u*(1.145+u*(.71-.855*u))
    const splash=max(0,t-period)
    const right=smooth(2.362,3.456,t)
    const bounce=max(0,t-3.456)
    turn=enter*(1-right)
    angle=-side*(PI*turn+.232*sin(9.634*splash)*exp(-2.9*splash)
      -.278*sin(9.13*bounce)*exp(-2.97*bounce))
    const away=smooth(.041,.247,t)*(1-smooth(3.111,3.478,t))
    extra=angle*away
    heel=angle-extra
    // As the rail goes through vertical, the centre is pushed up.
    heave+=.119*abs(sin(angle))-.056*turn
    hold=smooth(.016,.462,t)*(1-smooth(3.438,4.467,t))
  }
  out.age=t;out.turn=turn;out.hold=hold
  out.heel=heel*fade
  out.extra=extra*fade
  out.roll=out.heel+out.extra
  out.pitch=q.pitch*sin(7.3*t)*exp(-1.98*t)*fade
  out.heave=heave*fade
  out.done=fade<=0
  if(q.waves&&t<.154)readWash(q,time,out,1-smooth(.021,.154,t))
  return out
}

export function clearHulls(s){
  if(s.hulls)for(const b of s.hulls){
    b.hull=b.tilt=null
    if(b.moored)b.sweep?.fill(0,8,11)
  }
  s.hulls=new Set()
  s.capsizes=0;s.rocks=0;s.washed=0;s.lastHull=null
}

export function updateHulls(s){
  if(!s.hulls?.size)return
  for(const b of s.hulls){
    const p=b.tilt=readHull(b.hull,s.elapsed,b.tilt||{})
    if(p.alarm>.061&&!s.replay&&!b.moored){
      b.alarm=max(b.alarm||0,p.alarm)
      s.involved?.add(b)
      if(b.rider){
        b.rider.alarm=max(b.rider.alarm||0,p.alarm*.81)
        s.involved?.add(b.rider)
      }
    }
    if(p.done){
      b.hull=b.tilt=null
      s.hulls.delete(b)
      if(b.moored)b.sweep?.fill(0,8,11)
    }
  }
}

// The two long sides of the hull push in opposite directions. Use a
// swept segment along the sinking side to drive the existing local lake.
export function hullWaves(s,sources,dt){
  if(dt<=0||!s.hulls?.size)return
  for(const b of s.hulls){
    const p=b.tilt,q=b.hull
    if(!p||!q)continue
    const c=cos(b.a),a=sin(b.a),k=b.size||1
    const before=readHull(q,s.elapsed-dt)
    const spin=(p.roll-before.roll)/dt
    const rise=(p.heave-before.heave)/dt
    for(const side of [-1,1]){
      const push=-side*spin*(beam[b.kind]||.47)-rise
      if(abs(push)<.083)continue
      const r=k*((beam[b.kind]||.47)+.02)*side
      const x=b.x+c*r,z=b.z-a*r,d=1.69*k
      sources.push({kind:'rail',fromX:x-a*d,fromZ:z-c*d,x:x+a*d,z:z+c*d,
        width:k*(.142+.032*min(3,abs(push))),side:0,roll:p.roll,
        amplitude:clamp(push*1.77,-2.7,4.34),foam:clamp(.224*abs(push),0,.762)})
    }
  }
}
