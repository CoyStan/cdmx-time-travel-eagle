// A carrier can get the head *below* the maize as the spine folds.
// The basket, carrying rack or bolt of cloth turns with the rib cage.
// Keep a rounded cap over the packed goods. The open area above the
// shoulders and the air under the basket stay available to a wingtip.
import {smooth} from './math.js'
const {cos,sin,abs,max}=Math

// Upper supports in the bind space of chest joint 2. Fronds above the
// rim are soft. The paired uprights on the other racks are narrower.
const grain=[[-.165,1.519,-.46],[-.097,1.507,-.609],[.159,1.54,-.523],[.18,1.496,-.573]]
const pottery=[[-.208,1.666,-.186],[.208,1.666,-.186],[-.112,1.525,-.442],[.112,1.525,-.442]]
const cloth=[[-.208,1.672,-.186],[.208,1.672,-.186],[-.295,1.496,-.412],[.273,1.506,-.402]]

export function burden(p){
  const kind=p.kind
  if(!p.walker||!p.lane||kind!==0&&kind!==6&&kind!==7||p.response&&!p.response.glancing)return
  // Follow the pre-contact turn in actors.wgsl, without a GPU fence.
  // Vary the bend with the person's willingness to duck and the stroke
  // of the planted foot. For a hard flinch the hips lead the shoulders.
  const f=p.flinch,check=abs(f),step=1-p.stop
  const duck=p.disturbance*(.21+.79*smooth(.21,.64,p.behavior))
  const phase=p.motion[2]+.42
  const bob=-.063*step*cos(phase)**2-.181*duck-.016
  const hip=(kind===7?.901:.895)-.086*check+bob
  const pitch=.203+.056*step+.39*duck+.16*check
  const roll=-.297*f-.023*sin(phase)*step
  const turn=-.36*f-.051*cos(phase)*step
  const cx=cos(pitch),sx=sin(pitch),cz=cos(roll),sz=sin(roll),cy=cos(turn),sy=sin(turn)
  const supports=kind===0?grain:kind===6?pottery:cloth
  let upper=0
  for(const [x,y,z] of supports)upper=max(upper,cx*(sz*x+cz*(y-.896))-sx*z)
  const height=(hip+upper-.023)*p.size
  const reach=kind===0?-.371:-.332
  const raised=.394
  const across=-sz*raised
  const fore=sx*cz*raised+cx*reach
  const side=(cy*across+sy*fore+.069*f+.05*step*sin(phase))*p.width
  const offset=(-sy*across+cy*fore-.023*check)*p.size
  const x=p.drawX+cos(p.drawA)*side+sin(p.drawA)*offset
  const z=p.drawZ-sin(p.drawA)*side+cos(p.drawA)*offset
  return {x,z,high:p.y+height,width:(kind===7?.265:.242)*p.width,depth:.223*p.size,angle:p.drawA+turn,
    pitch,roll,hip:p.y+hip*p.size,reach}
}
