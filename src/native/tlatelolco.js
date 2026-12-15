import {surf as S} from './materials.js'
import {northTemple} from './north-temple.js'
import {greatMarket} from './tianquiz.js'
const {PI}=Math

// The main market is east of the ceremonial area. Merchandise can
// enter from both canals, and the cross street meets the temple quay.
export function tlatelolco(env,{shore,bridge,water,walk,garden,compound,room}){
  const {city,block}=env
  const pier=(l,r,a,b,tint)=>{
    const x=(l+r)*.5,z=(a+b)*.5,w=r-l,d=b-a
    block(x,z,w,d,1.6,S.paving,tint)
    shore(x,b,0,w,true,false)
    if(a!==252.1)shore(x,a,PI,w,true,false)
    shore(l,z,-PI*.5,d,true,false)
    shore(r,z,PI*.5,d,true,false)
  }
  city.civic=[]
  bridge(-628,329,15.31,true)
  bridge(-553,329,15.31,true)
  bridge(-565.056,214.67,12.49,false)
  bridge(-565,291.29,12.536,false)
  bridge(-512.459,281.76,11.662,false)
  pier(-685,-571,186.63,321.6,0xeed9bb)
  pier(-651,-524,336.4,463,0xeedfc7)
  pier(-559,-518,252.1,321.6,0xcbad86)
  water(-694,329,-495,329,7.4)
  water(-695,180,-577,180,6.63)
  water(-565,192,-565,315,5.779)
  water(-512.459,257,-512.459,316,5.518)
  // Import houses occupy narrow parcels on the old bank. The alleys
  // line up with the bridges and a cross street between store rooms.
  compound(-538.336,266.337,32.36,21.24,.962,-1)
  compound(-534.742,294.237,24.208,23.14,.823,1)
  compound(-533.88,313.247,23.427,10.628,.673,2)
  garden(-552.33,262.311,2.486,5.128,1.602)
  garden(-552.14,273.14,2.711,4.24,1.602)
  walk(-557,279.386,-519.933,279.386)
  walk(-550.276,282.18,-550.276,318.247)
  walk(-556.741,282.14,-556.741,313.379)
  walk(-520.17,258.54,-520.17,315.616)
  walk(-554.786,308.379,-520.173,308.379)
  northTemple(env)
  greatMarket(env,{walk,garden,compound,room})
}
