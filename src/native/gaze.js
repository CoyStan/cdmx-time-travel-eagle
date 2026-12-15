// Stabilise the skull in the valley frame. The compass bearing is held
// between brief changes of fixation. Banking anticipates a new bearing
// before the path has curved, while the eyes stay level through a stroke.
import {mat4} from 'gl-matrix'
import {smooth} from './math.js'
const {sin,cos,abs,atan2,min,max,expm1}=Math
const limit=(v,x)=>max(-x,min(v,x))
const angle=d=>atan2(sin(d),cos(d))
const nod=[0,.017,-.213],reverse=[0,-.017,.213]
export function gaze(){
  let fixation=0,heading=0,next=0,incline=0,side=0
  return function point(head,body,yaw,time,dt,reset,bank,pitch,rate,turn,rollSpeed,landing,brake,fold,skim,impact,fix=0,target=0,slip=0){
    // Broad scans on a straight glide shrink to quick checks in a bank.
    // A stooping bird and one reaching for the water look down the line.
    const scan=sin(time*.817-1.22)+.42*sin(time*2.11+.52)
    const attention=(1-smooth(.087,.61,abs(turn)+abs(rate)*.39+impact))*
      (1-.87*fold)*(1-.78*skim)
    const aside=smooth(.876,1.232,abs(scan))*Math.sign(scan)
    const glance=(aside*(.25+.39*landing)+.038*sin(time*1.088))*attention
    const anticipate=(.097*bank+.179*turn+.103*rate+.021*rollSpeed)*(1-.81*landing)
    const desired=yaw+limit(anticipate+glance*(1-fix)+target*fix-.74*slip,.458+.205*landing)
    const look=.661*pitch-.323*landing-.051*brake-.036*skim-.049*attention*abs(aside)-.067*fix
    // Keep a little of the wing line in a steep turn to avoid winding
    // the throat past the shoulder. This does not steer the body.
    const tilt=.084*bank+.427*limit(bank- limit(bank,.819),.577)
    if(reset||abs(angle(yaw-heading))>1.024){
      next=time+.092;heading=fixation=desired;incline=look;side=tilt
    }else if(dt>0){
      const gap=angle(desired-fixation)
      const seeking=abs(gap)>.108+.029*cos(3.71*time)
      if((time>=next&&seeking)||abs(gap)>.324){
        fixation+=gap+limit(.045*rate,.081)
        next=time+.118+.022*sin(time*5.11)
      }else{
        // Small corrections between larger glances remove slow drift.
        fixation-=gap*expm1(-dt*(1.67+1.37*abs(rate)))
      }
      const travel=angle(fixation-heading)
      heading+=limit(-expm1(-dt*28.1)*travel,dt*4.59)
      incline-=expm1(-dt*14.8)*(look-incline)
      side-=expm1(-dt*17.6)*(tilt-side)
    }
    const azimuth=yaw+limit(angle(heading-yaw),.538+.19*landing)
    // Preserve the joint centre exactly. The motion palette can then
    // resolve physical contact downstream without changing this aim.
    mat4.identity(head)
    mat4.rotateY(head,head,azimuth)
    mat4.rotateX(head,head,incline)
    mat4.rotateZ(head,head,side)
    for(let i=0;i<3;i++){
      head[12+i]=body[12+i]+body[4+i]*nod[1]+body[8+i]*nod[2]
    }
    mat4.translate(head,head,reverse)
  }
}
