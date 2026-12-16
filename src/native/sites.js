import {starts} from '../navigation.js'
import {launches} from './courses.js'

// Take a straight line just left of centre for an unpowered skim.
// The regular canal departure is lined up with a boat to vault.
export const glideDeparture=[-2,8.8,271,0,24]

// A departure chooses an initial pose and phase of the working city.
// The people and boats still move freely, including on the return leg.
export const freeSites=[
  {start:launches.canal},{start:launches.market},{start:starts[2],glide:true},{start:starts[3],glide:true},
  {start:launches.alley},{start:launches.tree},{start:launches.potters},{start:launches.flowers},
  {start:launches.bowls},{start:launches.rolls},
  {start:[-112,11.39,210.57,-Math.PI/2,14.8],at:361.2,glide:true},
  {start:[.45,3.61,196,0,21.75],at:369.7},
  {start:[69.45,3.72,618,0,16],glide:true},
  {start:[-180.84,.362,13.5,-Math.PI,22],at:69,glide:true},
  {start:[272.5,.362,-106,-Math.PI,22],glide:true},
  {start:[-101.51,3.8,-8.833325386,0,22],glide:true},
  {start:[-655.4224,.362,14.1,-Math.PI*.5,23],glide:true},
  {start:[-92.61,3.8025,-182.2813,Math.PI,22.65],glide:true},
  {start:[398.5,3.4,95.21,Math.PI,21],glide:true},
  {start:[513.18,3.54,-117.36,0,21],glide:true},
  {start:[206.76,3.26,361.36,0,21],glide:true},
  {start:[-506.91,3.477,14.1,Math.PI*.5,21],glide:true},
  {start:[-101.08,3.795,-182.2813,Math.PI,22.65],glide:true},
  // Same workshops as Lake exit. Repeating from this point asks
  // for the whole line, right through to the boat on the lake.
  {start:[-506.91,3.477,14.1,Math.PI*.5,21],glide:true},
  {start:[-71.15,5.766,-9.1,0,24.5],at:7.1,glide:true},
  {start:[-892.5,1.63,18.56,-Math.PI*.5+.016,23.8],at:36.65,glide:true},
  {start:[-177.51,.413,71,-Math.PI,26],at:46,glide:true},
  {start:[-2.44928673,3.49,182.13,Math.PI*.5,22.8],glide:true},
  {start:[-753.35,1.75,48,-Math.PI*.5,24.12],glide:true},
  {start:[-85.946,12.65,-58,-Math.PI*.5,24.62],glide:true},
  {start:[-753.35,.362,48,-Math.PI*.5,24.12],glide:true},
  {start:[-400.59271,7.18534,143.93472,Math.PI*.5,16.37],glide:true},
  {start:[-244.19,1.628,-326.701,-Math.PI*.5,17.66],glide:true},
  {start:[-244.19,1.628,-324.813,-Math.PI*.5,17.66],glide:true},
  {start:[-244.19,1.319,-335.271,-Math.PI*.5,17.66],glide:true},
  {start:[-234.2,98.63,159.6,-.83488,23.81],at:3.2166667,glide:true},
  {start:[-1.11,3.77,86.523,0,22.77],at:3.2166667,glide:true},
  {start:[-11.924,46.27,-45.51,Math.PI,18.72],at:3.2166667,glide:true}
]
