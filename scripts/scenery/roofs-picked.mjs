// Measure real built geometry. Heights and orientations are read from
// rendered placements, including alternate terrace and service openings.
import {course} from '../flight-bench.mjs'
const {abs,hypot,atan2}=Math
export function roofAnchors(){
 const {city,stage,pack}=course({cast:true})
 const {values:v,bounds:b}=stage
 const names=Object.keys(pack.models)
 const parapets=[],decks=[],goods=[],lips=[]
 for(let k=0;k<stage.count;k++){
  const a=20*k,j=8*k
  if(!(b[j+7]&1)||b[j+4]>0||v[a+7]<3.91)continue
  const name=names[b[j+6]],mode=v[a+15]
  const x=v[a+3],y=v[a+7],z=v[a+11]
  const w=hypot(v[a],v[a+8]),h=v[a+5],d=hypot(v[a+2],v[a+10]),yaw=atan2(v[a+2],v[a+10])
  const point={x,y,z,w,h,d,yaw,k}
  if(name.startsWith('yard_coping')&&mode===129)parapets.push(point)
  else if(name.startsWith('yard_cap'))lips.push(point)
  else if((mode===126||mode===127)&&name==='box'&&h<.085&&Math.min(w,d)>1.834)decks.push(point)
  else if(name.startsWith('yard_tub')||name.startsWith('terrace_lot')||name.startsWith('terrace_mat')||name.startsWith('yard_rug')||name.startsWith('trade_mat')||name.startsWith('terrace_air')||name.startsWith('terrace_print'))goods.push([x,y,z])
 }
 return {parapets,decks,goods,lips,walls:city.elevations,people:city.standing.filter(p=>p[1]>3.91).map(p=>p.slice(0,3))}
}
