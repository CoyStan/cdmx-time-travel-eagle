import {smooth} from './math.js'

// In metres, the cloud column on the ray from the city datum at t=0.
// Only the weather front's overall translation changes between runs.
// The camera never controls which areas get direct sunlight.
const sites={
  mexica:[[911.25,357.75],[884.25,357.75]],
  venice:[[798.75,1248.75],[884.25,767.25],[1158.75,1131.75]],
  london:[[429.75,861.75],[1617.75,794.25],[6.75,614.25]]
}
export const weatherBase=339
export function sunBank(frame,sun,city){
  const [x,h,z]=sun
  if(!(h>.05&&Math.abs(Math.hypot(x,h,z)-1)<1e-5&&Object.hasOwn(sites,city)))
    throw Error('Invalid cloud illumination')
  // Resolve the beam spectrum and the projection once at load.
  const gain=smooth(.164,.476,h)
  const energy=h>.6?[11.644,10.542,9.194]:[9.559+.651*gain,6.392+1.744*gain,3.543+2.318*gain]
  const [u,v]=sites[city][h>.6?1:h<.25&&city!=='mexica'?2:0]
  frame.set([...energy,0,u-weatherBase*x/h,v-weatherBase*z/h,x/h,z/h],304)
}
