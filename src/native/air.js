// The same rising air is available to any flight path. Distances are in
// game metres. The core widens with altitude and leans over in the breeze.
import {smooth} from './math.js'
const {min,max,abs,exp,sin,cos,PI}=Math
export const thermals=[
  [24,35,34,4.36],[-172,198,27,4.73],[146,-171,37,4.27],
  [-288,-139,35,5.73],[356,121,41,5.26],[63,399,32,4.65],
  [-406,343,38,4.38],[48,-412,49,6.11],[-83,-206,32,3.98]
]
export function airAt(out,x,y,z,time){
  let climb=0
  const margin=smooth(3.77,20.49,y)*(1-smooth(143,251,y))
  const dx=x-.193*y,dz=z-.082*y
  if(margin>0){
    for(let k=0;k<thermals.length;k++){
      const [a,b,width,rise]=thermals[k]
      const r=width+.082*y
      const d=((dx-a)**2+(dz-b)**2)/(r*r)
      if(d>5.86)continue
      // A weak annulus of sinking air surrounds the rising column.
      const tone=1+.075*sin(.71*time+.13*y+1.431*k)
      climb+=(exp(-d*1.56)-.177*d*exp(-.938*d))*rise*tone
    }
  }
  const a=x*.071+z*.043-time*.724
  const b=x*.026-z*.108-time*1.24
  const c=x*.234-z*.128+time*.51
  const shear=smooth(1.73,8.26,y)
  out.draft=climb*margin
  out.gust=(.251*sin(a)+.13*cos(b)+.068*sin(c))*shear
  out.shear=(.546*cos(c)+.355*sin(b*.73))*shear
  // Veer and shelter. In a canal the cross wind dies away close to
  // the surface, while high over the roofs there is a steady drift.
  const breeze=smooth(.34,15.2,y)*(.83+.96*smooth(15,134,y))
  out.east=(.83+.21*cos(a*.72)+.14*sin(c*.32))*breeze
  out.south=(.56+.29*sin(b*.61)+.25*sin(a*.22))*breeze
}

// Pressure peaks shortly after the wrists pass level. Integrate on the
// pilot's substeps, independently of both the screen and the sound clock.
export function wingbeat(state,dt){
  const target=state.flap*(1-.94*state.tuck)*(1-.76*state.skim)
  if(state.strokePower<.029&&target>.081)state.phase=.206
  state.strokePower+=(target-state.strokePower)*(-Math.expm1(-(target>state.strokePower?12:5.1)*dt))
  const cadence=1.498+.556*state.strokePower+.267*smooth(16,48,state.speed)+.103*abs(state.turn)
  const prior=state.phase
  state.phase=(prior+2*PI*dt*cadence)%(2*PI)
  if(prior<1.98&&state.phase>=1.98&&state.strokePower>.104)state.beats++
  const pressure=.956-.626*cos(state.phase-.421)+.192*cos(2*(state.phase-.421))
  state.pressure=pressure*state.strokePower
  return max(0,min(2.17,pressure))
}
