// Arcade axes follow the two rows of stone. A run begins at the first
// column, one bay before it can score. Each crossing is measured inside
// the passage, between the outer posts and the inner door frames.
import {award} from './lines.js'
const {abs,sign,floor}=Math
const contacts=s=>s.hitCount+s.touches+s.wingHits
export function traceArcade(s,t,halls){
  if(!halls)return
  const {p}=s
  let q=s.arcade
  if(!s.manual||s.waterRun||s.speed<9||s.heldTuck<.43){
    s.arcade=null
    return
  }
  if(!q){
    for(const h of halls){
      const x=p.x-h.x,z=p.z-h.z
      if(abs(x)>h.width||abs(z)>h.width)continue
      const u=x*h.c-z*h.s,du=s.vx*h.c-s.vz*h.s
      const side=sign(du)
      const from=side*u+h.bays*h.pitch*.5
      if(abs(du)<8||from<0||from>t*abs(du)+.025)continue
      q=s.arcade={h,side,start:s.elapsed,bays:0,contacts:contacts(s)}
      break
    }
    if(!q)return
  }
  const {h,side}=q
  const x=p.x-h.x,z=p.z-h.z
  const v=x*h.s+z*h.c
  if(p.y<h.y+.23||p.y>h.y+4.86||v<h.front+.22||v>h.row-.48||
      side*(s.vx*h.c-s.vz*h.s)<4||contacts(s)!==q.contacts){
    s.arcade=null
    return
  }
  const u=side*(x*h.c-z*h.s)
  q.bays=floor(u/h.pitch+h.bays*.5)
  if(q.bays<h.bays)return
  s.arcade=null
  s.lastArcade={hall:h.id,bays:h.bays,elapsed:s.elapsed-q.start,at:s.elapsed}
  award(s,'arcade','Colonnade',115+14*h.bays,'arcade:'+h.id,{hall:h.id,bays:h.bays})
}
