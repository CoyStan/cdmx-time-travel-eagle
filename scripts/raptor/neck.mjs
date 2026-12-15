// Raised cervical column. Distances in mm, s increasing toward the bill.
// The mantle and the portrait share a transition across the shoulder, so
// rolling the skull does not split the skin or tear the throat strands.
import {smooth} from '../../src/native/math.js'
const from=69,to=263,rise=32.8,ahead=13.6
// The two flight branches use the same joints with a different bind
// pose. Fit the shoulder, skull and four outer shafts before baking
// normals and visibility. This flag exists only in the authoring tool.
export const jointFit=typeof process!=='undefined'&&process.argv.includes('--fit-joint')
const jointRise=[28,18,10,4]
export const upturn=i=>jointFit?(jointRise[i]??0):0
export function cervical(s){
  if(jointFit)return {lift:0,reach:s,slope:0,stretch:1}
  const u=Math.max(0,Math.min(1,(s-from)/(to-from)))
  const g=u*u*(3-2*u),d=6*u*(1-u)/(to-from)
  return {lift:rise*g,reach:s+ahead*g,slope:d*rise,stretch:1+d*ahead}
}
export const collar=s=>jointFit?smooth(187,253,s):smooth(154,261,s)
