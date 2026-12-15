// The pressure pulse reaches the basket when the eagle is already
// several metres away. Keep the lens near the basket and pan with the
// centre of the pieces. The same sample works on a backwards seek.
import {shedPetals} from './debris.js'
import {smooth} from './math.js'
import {posePiece} from './scatter.js'
import {dot} from './pieces.js'
const {min,max,expm1}=Math

export function gustAim(e,frame,s){
  if(e.kind!=='petals'&&e.kind!=='herbs')return null
  const age=max(0,s.elapsed-e.at)
  let x=0,y=0,z=0,count=0
  if(e.kind==='petals'){
    // Use the actual seeds, release delays, drag and gravity of
    // weather.wgsl. Leave the flutter and spin out of the camera.
    if(frame.gust!==e){
      frame.spray=new Float32Array(12*e.count)
      shedPetals(frame.spray,0,e.count,0,e,0)
      frame.gust=e
    }
    const a=frame.spray
    for(let i=0;i<a.length;i+=12){
      const t=min(.89,a[i+7],max(0,age-a[i+3]))
      const drag=3.296+1.96*a[i+10],advance=-expm1(-t*drag)/drag
      const drift=t-advance
      x+=a[i]+advance*a[i+4]+.78*drift
      y+=a[i+1]+advance*a[i+5]-9.81*drift/drag
      z+=a[i+2]+advance*a[i+6]+.32*drift
      count++
    }
  }else{
    const rack=s.damage?.get(e.site),group=rack?.groups[e.index]
    if(group){
      const row=frame.piece??=new Float64Array(16)
      for(const piece of group.items){
        if(!piece||piece.start<e.at||piece.start>e.at+.263)continue
        posePiece(row,0,rack.site,piece,s.elapsed)
        if(row[12]<0)continue
        const p=piece.part
        x+=row[3]+dot(row,0,p.x,p.y,p.z)
        y+=row[7]+dot(row,4,p.x,p.y,p.z)
        z+=row[11]+dot(row,8,p.x,p.y,p.z)
        count++
      }
    }
  }
  const q=frame.target??={}
  const weight=count?.69*smooth(.016,.267,age):0
  const scale=weight/max(1,count)
  q.x=e.x*(1-weight)+x*scale
  q.y=(e.y+.068)*(1-weight)+y*scale
  q.z=e.z*(1-weight)+z*scale
  return q
}
