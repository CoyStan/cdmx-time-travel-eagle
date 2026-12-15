// A race uses only the flight in the replay buffer. Once the course
// is cut, the recording slots can all be reused by the next attempt.
import {passage} from './courses.js'

const {min,max,hypot,atan2,abs,round}=Math
const distance=(a,b)=>hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const clamp=(x,a,b)=>min(b,max(a,x))

// Estimate the direction through a gate over a few metres on each
// side. A chord between widely spaced gates can face backwards near
// the apex of a very tight turn.
function gate(path,i){
  const p=path[i]
  let a=i,b=i
  while(a>0&&p.d-path[a].d<3.1)a--
  while(b<path.length-1&&path[b].d-p.d<3.1)b++
  const from=path[a],to=path[b]
  const dx=to.x-from.x,dz=to.z-from.z,n=hypot(dx,dz)
  if(n<.48*(to.d-from.d)||n<.1)return
  const nx=dx/n,nz=dz/n
  const into=(p.x-from.x)*nx+(p.z-from.z)*nz
  if(into<=.07||into>=n-.07)return
  const u=path[i-1],v=path[i+1]
  if((v.x-p.x)*nx+(v.z-p.z)*nz<=.001||(p.x-u.x)*nx+(p.z-u.z)*nz<=.001)return
  const speed=(to.d-from.d)/(to.t-from.t)
  const radius=p.y<-.43?clamp(-p.y+.06,1.27,2.38):
    clamp(2.18+.056*(speed-12)+.126*max(0,p.y-2),2.21,4.32)
  return {x:p.x,y:p.y,z:p.z,nx,nz,heading:atan2(nx,-nz),radius}
}

// Even spacing by distance keeps a braking turn from filling with
// hoops. Within each stretch favour the swing out, crest or plunge.
function pick(path,aim,span,after,last){
  let best,score=-Infinity
  for(let i=after+1;i<path.length-1;i++){
    const p=path[i],error=abs(p.d-aim)/span
    if(p.d<path[after].d+.45*span||error>(last?.24:.382))continue
    const g=gate(path,i)
    if(!g)continue
    let a=i,b=i
    while(a&&p.d-path[a].d<.43*span)a--
    while(b<path.length-1&&path[b].d-p.d<.43*span)b++
    const u=path[a],v=path[b]
    const side=abs((v.x+u.x-2*p.x)*g.nz-(v.z+u.z-2*p.z)*g.nx)
    const dip=max(0,-p.y)
    const crest=abs(v.y+u.y-2*p.y)
    const worth=last?-error:p.hit?-.83-error:
      min(.56,.11*side+.088*crest)+min(.83,.37*dip)-error
    if(worth>score){
      score=worth
      best={i,g}
    }
  }
  return best
}

export function raceLine(rows){
  const first=rows.findIndex(q=>q.canFly)
  if(first<0||rows.at(-1).elapsed-rows[first].elapsed<1.88)return null
  const path=[]
  const initial=rows[first]
  let d=0,prior
  for(let j=first;j<rows.length;j++){
    const row=rows[j]
    if(prior&&row.elapsed<=prior.t)continue
    const [x,y,z]=row.transforms
    const t=row.elapsed,clock=(row.raceTime??t)-(initial.raceTime??initial.elapsed)
    const q={x,y,z,t,clock,hit:row.impact>.23}
    if(!Number.isFinite(x+y+z+clock)||prior&&clock<=prior.clock)return null
    if(prior)d+=distance(prior,q)
    q.d=d
    path.push(q)
    prior=q
  }
  if(d<34||path.length<12)return null
  // Leave enough room after the line for a crossing at another refresh
  // rate. Keep the last gate near the end even when the take is long.
  const length=d-min(1.9,d*.043)
  const count=clamp(round(length/19.6),3,19),span=length/count
  const gates=[],splits=[]
  let after=0
  for(let k=1;k<=count;k++){
    const result=pick(path,span*k,span,after,k===count)
    if(!result)continue
    const {i,g}=result
    // A folded line can cross the same plane twice. Time exactly the
    // passage a racer following the original samples will be scored on.
    for(let j=after+1;j<=i;j++){
      const a=path[j-1],b=path[j],pass=passage(g,a,b)
      if(!pass?.hit)continue
      const time=a.clock+(b.clock-a.clock)*pass.fraction
      if(time-(splits.at(-1)||0)<.21)break
      gates.push(g)
      splits.push(time)
      after=j
      break
    }
  }
  if(gates.length<3||path[after].d<.83*length)return null
  const time=splits.at(-1)
  const course={key:'line',title:'Your line',feat:'line',start:[path[0].x,path[0].y,path[0].z],
    gates,par:time,skill:'Centre half the gates',reference:{time,splits}}
  return {course,first:initial.elapsed}
}
