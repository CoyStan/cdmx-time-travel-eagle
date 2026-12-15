import {flightPath,smooth} from './native/math.js'
import {clamp} from './flight.js'

export const launch=[-2.8,15.5,262,-.018]
const {sin,cos,hypot,atan2}=Math
// The director has its own clearance assistance. Sample by distance so
// gusts and course
// corrections around canoes don't push us ahead of the camera.
export function director(){
  const keyframes=[
    launch,[-2.4,15,249],[-1.1,11.1,232],[1.9,1.9,210],[1.7,.25,195],
    [-1.85,.23,168],[-.2,.23,145],[.1,3.65,128],[1.7,4.2,101],
    [-6.5,4.2,69],[-5.4,5.8,46],[2.3,13.4,23],[3.2,33,-6],[1.2,57,-36],
    [0,69,-58],[8,73,-88],[34,78,-119],[77,84,-113],[108,80,-83],
    [117,62,-15],[90,40,38],[60,27,72],[20,19,85],[-25,13,84],[-80,20,94],
    [-129,24,142],[-180,16,180],[-235,10,180],[-288,8,180],[-359,20,186],
    [-414,42,234],[-475,37,243],[-540,18,212],[-579,8,167],[-605,9,110],
    [-574,26,44],[-503,49,0],[-382,69,0],[-236,61,0],[-132,51,-9],[-62,70,-27]
  ]
  const samples=flightPath(keyframes)
  let index=0, power=false
  return (state,input)=>{
    const {p,speed,yaw,glide}=state
    let best=Infinity,step=index
    for(let j=index;j<Math.min(index+32,samples.length);j++){
      const a=samples[j]
      const d=hypot(p.x-a.x,p.z-a.z)
      if(d<best){best=d;step=j}
    }
    index=step
    if(index>=samples.length-32)return false
    state.directed=true
    const flight=samples[index+Math.round(clamp(speed*.57,10,28))]
    const heading=atan2(p.x-flight.x,p.z-flight.z)
    const error=atan2(sin(yaw-heading),cos(yaw-heading))
    input.steer=clamp(error*2.61,-.88,.88)
    const ahead=samples[index+Math.round(clamp(speed*.39,6,20))]
    let target=atan2(ahead.y-p.y,hypot(ahead.x-p.x,ahead.z-p.z))
    if(index<158&&p.z>141&&p.z<170)target=Math.min(.034,target)
    const drop=ahead.y<.55&&p.z>143&&p.z<222&&Math.abs(p.x)<8
    input.stoop=drop
    if(target>.28&&speed<29||speed<17.8&&target>.07)power=true
    if(target<.055||speed>33)power=false
    input.soar=power
    const drive=target+(power?-.245:.021)-Math.atan2(state.wind||0,speed)
    input.vertical=drop?0:clamp(drive/(drive<0?.858:.79),power?0:-.96,.98)
    // Hold the horizon in frame on pull-ups. Swing toward the temples as
    // the eagle circles the precinct.
    const window=(a,b,c,d)=>smooth(a,b,index)*(1-smooth(c,d,index))
    input.look=.1*window(0,22,33,71)-.057*window(90,132,166,221)-.56*window(291,362,398,500)
      -.25*window(518,555,593,635)+.21*window(877,930,1030,1120)
    input.tilt=-Math.max(0,glide)*.23+.097*window(182,250,281,316)-.30*window(307,380,419,471)
      -.11*window(1030,1105,1300,1530)
    return true
  }
}
