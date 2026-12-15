// Only a compressed turn at the waterline squeezes a fan of droplets
// between the masonry and the low hand. Use the saved face, not the
// outgoing heading, so replay and the living wave grid agree.
import {random,smooth} from './math.js'
const {max,min,round}=Math

export function quayFan(air,first,slots,offset,e,time){
  const {nx,nz,tx,tz,run,force}=e
  const load=min(force,1)*smooth(.69,.142,e.y)
  if(!e.wet||load<.021)return 0
  const rng=random(539122+e.id*20381)
  const jet=load>.64
  const sweeping=e.talons&&!e.kick
  const reachTime=sweeping?limit(e):0
  const n=round(27+(e.kick?272:sweeping?277:124)*load)
  const speed=min(37,run)
  // The rooted end peels off first. Adjacent drops share a launch
  // direction and fork as the sheet folds away from the wall.
  let carry,lift,reach,root,width
  for(let j=0;j<n;j++){
    if(j%6===0){
      root=rng()-.53
      carry=.189+.29*rng()
      lift=(1.71+2.42*rng())*(.46+load)
      reach=(.45+2.18*rng())*(.621+load)
      width=.081+.134*rng()
    }
    // Small breakup follows the moving pressure front. The release
    // jet is a shorter, taller fan coming from the fixed foothold.
    const t=sweeping?(j+rng())/n*reachTime:0
    const along=sweeping?run*t+speed*.003*(rng()-.5):speed*(root*.046+.009*rng())
    const out=width+.056*rng()+(e.talons?.184:0)
    const f=(j%6)*.20
    const away=(reach*(.69+.37*f)+.46*rng())*(e.talons?2.51:1)
    const rise=lift*(.53+.47*f)+.21*rng()
    const forward=speed*(carry+(e.talons?.313:0))*(.82+.348*rng())
    let k=first+12*((offset+j)%slots)
    air[k++]=e.x+nx*out+tx*along
    air[k++]=.017+.043*rng()
    air[k++]=e.z+nz*out+tz*along
    air[k++]=time+(sweeping?t+.004*rng():root*.024+.026*rng())
    air[k++]=nx*away+tx*forward
    air[k++]=rise*(e.kick?2.18:sweeping?2.06:1.)
    air[k++]=nz*away+tz*forward
    air[k++]=min(.718,.077+.188*rise)
    air[k++]=.0026+(jet?.0097:.0074)*rng()**2
    air[k++]=.51+.472*rng()
    air[k++]=rng()
    air[k]=0
  }
  // The fastest strokes pull short veils off the stones. The lip
  // shader breaks these surfaces into beads as the film thins.
  let count=n
  const fingers=round(2+(e.kick?23:sweeping?8:14)*load)
  for(let i=0;i<fingers;i++){
    const seed=rng(),w=.071+.093*rng(),k=(i+rng())/fingers-.5
    const height=(2.16+2.38*rng())*(.37+load)*(e.talons?2.07:1.)
    const carry=speed*((e.talons?.429:.2)+.317*rng())
    const offsetX=.125+.113*rng()+(e.talons?.172:0)
    const lift=(.831+1.87*rng())*(.5+load)*(e.talons?2.17:1.)
    const birth=time+(sweeping?(k+.5)*reachTime-.004+.007*rng():-.022+.038*rng())
    for(let band=0;band<7;band++){
      let j=first+12*((offset+count++)%slots)
      air[j++]=e.x+nx*offsetX+tx*(sweeping?(k+.5)*run*reachTime:k*speed*.049)
      air[j++]=.018
      air[j++]=e.z+nz*offsetX+tz*(sweeping?(k+.5)*run*reachTime:k*speed*.049)
      air[j++]=birth
      air[j++]=nx*lift+tx*carry
      air[j++]=height
      air[j++]=nz*lift+tz*carry
      air[j++]=.27
      air[j++]=band
      air[j++]=w
      air[j++]=seed
      air[j]=-4
    }
  }
  if(e.talons){
    // A matrix of fine aerated parcels breaks off in the lee of the
    // crest. Adjacent drops share their slip velocity, then separate.
    const shards=round((e.kick?294:403)*load)
    let t,span,norm,up,kick,drive
    for(let i=0;i<shards;i++){
      if(i%4===0){
        t=sweeping?rng()*reachTime:rng()*.017
        span=sweeping?t*run:(rng()-.59)*.88
        drive=.391+.422*rng()
        norm=(2.23+4.31*rng())*(.56+load)
        up=(2.87+4.1*rng())*(.461+load)
        kick=e.kick?1.383:1
      }
      const along=span+.033*(rng()-.5)
      const out=.271+.137*rng()
      const away=norm*kick*(.54+.646*rng())
      const v=up*kick*(.542+.621*rng())
      const forward=speed*drive*(.841+.318*rng())
      let k=first+12*((offset+count++)%slots)
      air[k++]=e.x+nx*out+tx*along
      air[k++]=.006+.052*rng()
      air[k++]=e.z+nz*out+tz*along
      air[k++]=time+t+.004*rng()
      air[k++]=nx*away+tx*forward
      air[k++]=v
      air[k++]=nz*away+tz*forward
      air[k++]=.154+.076*rng()
      air[k++]=.0037+.0184*rng()**2
      air[k++]=.614+.372*rng()
      air[k++]=rng()
      air[k]=-2
    }
  }
  return count
}

export function quayWater(s,out,dt){
  if(dt<=0)return
  const moments=s.moments
  for(let i=(moments?.length||0)-1;i>=0;i--){
    const e=moments[i],age=s.elapsed-e.at
    if(age-dt>.119)break
    if(age<=0||!e.wet||e.kind!=='scuff')continue
    const {nx,nz,tx,tz,force,run}=e
    const a=max(0,age-dt),b=min(.118,age)
    const power=force*smooth(.71,.143,e.y)*(1-smooth(.016,.119,b))*(b-a)/dt
    // Only the pressure strip travels at foot speed. Its wake peels
    // off more slowly, leaving a trough in front of the reflected wall.
    if(runs(e)&&!e.kick){
      const c=min(limit(e),b)
      if(c>a){
        const height=(c-a)/dt*smooth(.69,.143,e.y)*(.616+.384*force)
        out.push({kind:'quay',side:0,width:.162,
          fromX:e.x+nx*.314+tx*a*run,fromZ:e.z+nz*.314+tz*a*run,
          x:e.x+nx*.314+tx*c*run,z:e.z+nz*.314+tz*c*run,
          amplitude:3.96*height,foam:1.83*height})
      }
    }
    if(power<.001)continue
    const along=.481*min(run,37)
    const away=1.32+2.13*force
    out.push({kind:'quay',side:0,width:.113+.83*b,
      fromX:e.x+nx*(.213+a*away)+tx*a*along,
      fromZ:e.z+nz*(.213+a*away)+tz*a*along,
      x:e.x+nx*(.213+b*away)+tx*b*along,z:e.z+nz*(.213+b*away)+tz*b*along,
      amplitude:(e.kick?6.61:e.talons?2.16:3.87)*power,foam:(e.kick?2.23:1.24)*power})
  }
}

// The contact solver saves one pressure mark approximately every 67 ms.
// Sweep along the recorded face between these marks. Nothing accumulates
// in simulation state. A paused or rewound shot yields the same water.
export const quaySlots=256
const cadence=1/15
const runs=e=>e.wet&&e.kind==='scuff'&&e.talons&&e.y<.613&&e.run>1
const limit=e=>e.kick?.019:Math.min(cadence,Math.max(0,e.ahead??5)/e.run)

export function quaySheet(state,clock,records){
  const history=state.moments
  let next=null,count=0
  for(let i=(history?.length??0)-1;i>=0;i--){
    const e=history[i],age=state.elapsed-e.at
    if(age>.29)break
    if(age<0)continue
    if(e.kind!=='scuff'){
      if(e.kind==='strike')next=e
      continue
    }
    const later=next
    next=e
    if(!runs(e))continue
    const {x,z,tx,tz,nx,nz,run,force}=e
    const load=smooth(.691,.153,e.y)*(.55+.45*force)
    if(load<.087)continue
    // Never drag a sheet across a doorway. At release the pressure fans
    // out from the last planted foot, rather than following the bird.
    const span=Math.min(limit(e),later?later.at-e.at:cadence)
    if(span<.001||age>span+.194)continue
    const speed=e.kick?Math.min(24,run):run
    const samples=Math.ceil(span*speed/.109)
    const side=nx*tz-nz*tx<0?1:-1
    const step=span/samples
    const born=clock-age
    const ox=x+nx*.314,oz=z+nz*.314
    const foot=t=>e.kick?speed*(t-.014):speed*t
    const pressure=t=>load*(e.kick?1.33-.38*(t/span):1.-.055*(t/span))
    const lead=Math.min(samples,Math.ceil(age/step))
    for(let j=0;j<lead;j++){
      if(count>=quaySlots)return count
      const a=step*j,b=step*(j+1)
      if(age-b>.194)continue
      let k=count++*12
      const l=foot(a),r=foot(b)
      records[k++]=ox+tx*l
      records[k++]=-.008
      records[k++]=oz+tz*l
      records[k++]=born+a
      records[k++]=ox+tx*r
      records[k++]=-.008
      records[k++]=oz+tz*r
      records[k++]=born+b
      records[k++]=side
      records[k++]=pressure(a)
      records[k++]=pressure(b)
      records[k]=e.kick?-2:-1
    }
  }
  return count
}
