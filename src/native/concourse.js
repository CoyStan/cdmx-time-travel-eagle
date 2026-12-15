// At walking distance, use the regular gaze, contact and clothing solvers.
// The positions and dyes come from the packed Cycles crowd. Four additional
// circuits on each flight of steps turn at the physical landings.
import {arrivals} from './pilgrims.js'
import {circle} from './ronda.js'
import {ascend} from './procession.js'

export function concourse(person){
  const reference=3.2166667
  for(const [x,y,z,yaw,size,kind,paint,center,pitch,goods,signal] of [...arrivals,...circle]){
    const p=person(x,y,z,yaw,center?7:3)
    p.court=true
    p.size=size
    p.width*=size
    p.kind=kind
    p.paint=paint
    p.ritual=goods
    if(signal)p.standard=true
    if(center){
      const pace=1.18+.174*Math.cos(center*1.183)
      p.procession={center,phase:pitch-pace*reference,pace,type:kind}
      ascend(p,0)
    }
  }
}
