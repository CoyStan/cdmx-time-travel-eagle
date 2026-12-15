// A length of cotton folded over a timber, or a stiffer reed mat.
// The two hems can travel independently. Each impulse lives with the
// recorded contact so a replay can approach a line from either side.
import {smooth} from './math.js'
const {abs,cos,exp,hypot,max,min,sign,sin,sqrt}=Math
const clamp=(x,lo,hi)=>max(lo,min(hi,x))
const lifetime=2.43

// Each piece starts at the near mesh, followed by its distance model.
// Parapet folds share a support but the wall separates their two tails.
export function hangPanel(o,id,kind,style='screen',height=o.hi-o.lo,key=id){
  o.rack={id,key,kind,style,height,layers:2}
}
export function clothName({style,reed}){
  if(!style)return 'Clothesline'
  if(style==='blind')return 'Rolled shade'
  if(style==='door'||style==='screen')return reed?'Reed screen':'Curtain sweep'
  return 'Roof cloth'
}

// The knotted variant narrows and shifts sideways at the waist.
// Distances are in the actual hanging plane of this particular piece.
export function catchCloth(s,o,side,x,y,z){
  const {id,key,kind,height,style,layers}=o.rack
  const radius=side?.081:.217
  const f=clamp((o.hi-y)/height,0,1)
  const knot=kind===3?.5*sin(Math.PI*f)**2:0
  const half=o.w*(kind===3?max(.07,.94-1.68*knot):1)
  const u=(x-o.x)*o.c-(z-o.z)*o.s-.9*o.w*knot
  if(abs(u)>half+radius||y+radius<o.lo||y-radius>o.hi)return null
  const across=s.vx*o.c-s.vz*o.s,normal=s.vx*o.s+s.vz*o.c
  const reed=kind===2
  const edge=clamp(u/half,-1,1)
  const edgeLoad=1-.62*smooth(.82*half,half+radius,abs(u))
  const velocity=hypot(normal,.244*across,.18*s.vy)
  const force=clamp((.14+.86*smooth(.39,18.1,velocity))*edgeLoad,.051,1)
  // A skimming tip gives the near hem a flick. A strike closer to the
  // middle drives both ends. A reed mat twists much less than cotton.
  const push=sign(normal||1)*min(1,abs(normal)/14.9)*(.59+.41*edgeLoad)
  const rollUp=style==='blind',backed=style==='door'||style==='ledge'||style==='fold'
  // A bound roll carries a stiff lower edge. At a wall a wing travelling
  // along the stone can still scoop the nearest loose corner outwards.
  const flick=backed?min(.58,abs(across)*.033+max(0,s.vy)*.029)*(.47+.53*abs(edge)):0
  const pitch=(push+flick)*(reed?1.29:1.82)*(side?.94:1)*(rollUp?.39:backed?.67:1)
  const roll=clamp(edge*.57+.23*across/17,-.73,.73)*(reed?.27:1)*(rollUp?.18:1)
  return {id,key,at:s.elapsed,force,reed,edge,fraction:f,pitch,roll,height,style,layers}
}

// A quick catch followed by a weighted return about the pole. Evaluating
// the arc from its start time keeps it repeatable on slow motion and seek.
export function hemAngle(hit,time,side){
  const t=time-hit.at
  if(t<0||t>=lifetime)return 0
  if(t===0)return hit.carry?.[side>0?1:0].angle||0
  const fade=1-smooth(1.79,lifetime,t)
  const rate=sqrt(14.715/max(.18,hit.height))
  const sideLoad=side*hit.roll
  const age=max(0,t-.017*abs(min(0,sideLoad)))
  const attack=1-exp(-age*(hit.reed?23:36))
  const swing=cos(max(0,age-.093)*rate)*exp(-max(0,age-.138)*(hit.reed?1.89:1.48))
  const twist=sideLoad*exp(-2.83*t)*cos(max(0,t-.061)*12.7)
  const load=1-.33*abs(hit.roll)*exp(-4.17*t)+.752*twist
  const angle=hit.pitch*fade*attack*swing*load
  const carry=hit.carry?.[side>0?1:0]
  const incoming=carry?(carry.angle+(carry.speed+9*carry.angle)*t)*exp(-9*t)*fade:0
  if(hit.style==='blind')return clamp(angle*exp(-1.31*t)+incoming,-.68,.68)
  if(hit.style==='door'||hit.style==='ledge'||hit.style==='fold'){
    // Yield to the backing, then kick out as the compressed folds open.
    const slack=(hit.style==='door'?.102:.047)/max(.2,hit.height)
    const kick=hit.pitch<0?-hit.pitch*smooth(.039,.144,t)*exp(-max(0,t-.144)*5.58)*.48*fade:0
    return clamp(angle*(hit.pitch<0&&angle<0?.21:1)+kick+incoming,-slack,1.42)
  }
  return clamp(angle+incoming,-1.815,1.815)
}

// A sheet may still be curling from the last wingbeat when a primary
// catches it. Keep the actual angles and angular rates at that instant,
// but no chain of references to older impulses or to city objects.
export function drivePanel(s,piece){
  const recent=(s.panels||[]).filter(e=>s.elapsed-e.at<lifetime+.05)
  const prior=recent.findLast(e=>e.id===piece.id&&e.at<piece.at&&e.at<=s.elapsed)
  if(prior)piece.carry=[-1,1].map(side=>{
    const angle=hemAngle(prior,piece.at,side)
    const last=hemAngle(prior,piece.at-.003,side)
    return {angle,speed:clamp((angle-last)/.003,-6,6)}
  })
  // An actual catch supersedes air still travelling to this panel.
  s.panels=recent.filter(e=>e.id!==piece.id||e.at<piece.at)
  s.panels.push(piece)
}

// The near and distant meshes of the laundry's shorter return face the
// other way, reversing both width and axis.
// Only touched objects get uploads. Clear them on restart or replay seek.
export function washline(){
  const shown=new Map(),wanted=new Map()
  function write(data,dirty,id,piece,now,dt){
    const left=piece?hemAngle(piece,now,-1):0,right=piece?hemAngle(piece,now,1):0
    const beforeL=piece?hemAngle(piece,now-dt,-1):0,beforeR=piece?hemAngle(piece,now-dt,1):0
    const item=shown.get(id)||{id,layers:piece.layers??4}
    if(piece)shown.set(id,item)
    else shown.delete(id)
    for(let layer=0;layer<item.layers;layer++){
      const back=layer>1,k=(id+layer)*20+16
      if(!piece){
        data.fill(0,k,k+4)
        continue
      }
      data[k]=16+(back?-.89*right:left)
      data[k+1]=back?-.89*left:right
      data[k+2]=back?-.89*beforeR:beforeL
      data[k+3]=back?-.89*beforeL:beforeR
    }
    dirty.add(item)
  }
  return function update(data,dirty,s,dt){
    const now=s.elapsed,events=s.moments
    wanted.clear()
    // The list on the flight also includes unscored impulses from the
    // air. Contact tags alone can still drive a standalone replay.
    if(s.panels?.length){
      for(let j=s.panels.length-1;j>=0;j--){
        const hit=s.panels[j],age=now-hit.at
        if(age>=0&&age<lifetime&&!wanted.has(hit.id))wanted.set(hit.id,hit)
      }
    }else for(let j=(events?.length||0)-1;j>=0;j--){
      const e=events[j]
      if(now-e.at>lifetime+.241)break
      if(!e.drapes)continue
      for(const hit of e.drapes){
        const age=now-hit.at
        if(age>=0&&age<lifetime&&!wanted.has(hit.id))wanted.set(hit.id,hit)
      }
    }
    for(const id of shown.keys())if(!wanted.has(id))write(data,dirty,id,null,now,dt)
    for(const [id,piece] of wanted)write(data,dirty,id,piece,now,dt)
  }
}
