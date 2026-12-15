// A pass is earned by overtaking a particular bird from behind. Work
// in the eagle's frame at two adjacent samples. A crosswind, a flyby
// in the opposite direction or a static proximity check cannot earn it.
import {award} from './lines.js'
import {smooth} from './math.js'
const {hypot,sin,cos,min,max}=Math
const following=new WeakMap()
export function overtake(s,q,alarm){
  if(!s.line||s.replay||!s.manual||s.resting||s.waterRun||s.impact>.06||s.speed<13)return
  const t=s.elapsed,age=t-alarm.at
  if(age<0||age>3.7)return
  let pack=following.get(alarm)
  if(!pack){pack={birds:[]};following.set(alarm,pack)}
  if(pack.scored)return
  const h=max(1,hypot(s.vx,s.vz)),u=s.vx/h,w=s.vz/h
  const align=-u*sin(q.yaw)-w*cos(q.yaw)
  const dx=q.x-s.p.x,dz=q.z-s.p.z
  const fore=dx*u+dz*w,side=dx*w-dz*u,up=q.y-s.p.y
  const prev=pack.birds[q.order]
  if(align<.62||h<q.motion[3]*q.size+1.6||hypot(side,up)>6.72){
    pack.birds[q.order]=null
    return
  }
  const live=prev&&t>prev.t&&t-prev.t<.14
  const start=live?prev.start:t,lead=live?prev.lead:fore
  pack.birds[q.order]={t,fore,side,up,start,lead}
  if(!live||fore>0||prev.fore<=0||t-start<.19||lead<2.38)return
  const f=prev.fore/(prev.fore-fore)
  const gap=hypot(prev.side+f*(side-prev.side),prev.up+f*(up-prev.up))
  if(gap>2.44)return
  pack.scored=award(s,'pursuit','Wing to wing',gap<1.02?305:215,'flight.'+q.group,
    {group:q.group,order:q.order,gap,lead,run:t-start,approach:alarm.id})
}
// The overtaken wader throws its shoulders up and clears the eagle's
// trailing wing. A dated event drives the same movement in reverse seek.
export function breakAway(q,s,alarm){
  for(let i=s.moments.length-1;i>=0;i--){
    const e=s.moments[i],age=s.elapsed-e.at
    if(age>1.53||e.at<alarm.at)return
    if(age<0||e.kind!=='pursuit'||e.approach!==alarm.id||e.order!==q.order)continue
    const surge=smooth(0,.39,age)*smooth(1.53,.39,age)
    q.y+=surge*.86
    q.motion[2]+=(q.order%2?-1:1)*sin(min(1,age/.56)*Math.PI)*.428
    return
  }
}
