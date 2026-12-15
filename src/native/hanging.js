// Nine sections share their end points. A strike starts a wave down
// the hanging length. Angle, rather than position, is integrated so the
// lower edge lifts when the cloth sweeps out of the eagle's path.
import {source,writePiece} from './scatter.js'
import {smooth} from './math.js'
const {sin,cos,exp,max,min,sqrt}=Math
export const sections=8
const limit=x=>max(-1,min(1,x))

export function suspend(site,g,hit){
  const {c,s}=site,p=g.pivot
  const across=c*hit.vx-s*hit.vz
  const normal=s*hit.vx+c*hit.vz
  const u=((hit.x-site.x)*c-(hit.z-site.z)*s)/site.w
  const side=limit((u-p.x)/max(.117,g.w))
  const height=max(.01,p.y-(hit.y-site.y)/site.h)
  const strength=(hit.side?.78:1)*(.44+.56*hit.force)
  const phase=(1.8+g.x)*4.721
  const depth=max(.137,site.h*p.length)
  return {kind:g.kind,lo:g.x-g.w,width:2*g.w,phase,
    pitch:-strength*limit(normal*.091),roll:strength*limit(across*.069),side,
    speed:sqrt(9.81/depth),fraction:min(1,height*site.h/depth)}
}

// Peppers and corn hang along one sagging line. Its fixed end knots
// and every moving stem are sampled from the same set of sections.
// Transfer a new impulse to the rest of the line once per crossing,
// without counting secondary motion as another hit or detaching fruit.
export function tension(site,groups,index,hit,at){
  const models=site.form.groups
  const root=models.findIndex(g=>g.kind==='cord')
  if(root<0)return 0
  const anchor=models[root]
  const recent=groups[root]?.line
  const swing=suspend(site,anchor,hit)
  if(index!==root){swing.pitch*=.629;swing.roll*=.476}
  const line=recent&&at-recent.at<.54?recent:{at,swing}
  let bits=0
  for(let i=0;i<models.length;i++){
    const g=models[i],p=g.pivot
    if(g.kind!=='strand'&&i!==root)continue
    bits|=1<<i
    const old=groups[i]
    if(old&&(i===index||!old.relay&&at<old.until)){
      groups[i]={...old,line,until:max(old.until,line.at+2.68)}
      continue
    }
    const range=Math.abs(p.x-anchor.x-.5*swing.width*swing.side)
    const scale=.314*exp(-1.21*range)
    const echo={...line.swing,kind:g.kind,speed:sqrt(9.81/max(.137,site.h*p.length)),
      pitch:scale*line.swing.pitch,roll:scale*line.swing.roll,side:scale*line.swing.side}
    groups[i]={at:line.at+.047*range,until:line.at+2.68,items:old?.items||[],
      pivot:p,base:source(site,p),swing:echo,line,relay:true}
  }
  return bits
}

function response(t,frequency,drag,attack){
  if(t<=0)return 0
  if(t<attack)return sin(1.57079632679*t/attack)
  const age=t-attack
  return cos(age*frequency)*exp(-age*drag)
}
function bow(q,t,f){
  const distance=Math.abs(f-.5-.5*q.side)
  const scale=.77+.23*cos(3.142*(f-q.fraction))
  return scale*(1-smooth(1.917,2.68,t))*sin(f*Math.PI)*response(t-.091*distance,17.39,3.15,.069)
}

export function strandPose(values,j,site,row,time){
  const {swing:q,base,pivot,line}=row,t=max(0,time-row.at)
  const rise=response(t,q.speed,1.483,.092)*(1-smooth(1.99,2.68,t))
  const yaw=sin(t*13.57)*exp(-t*1.981)*q.side*.7*(1-smooth(1.99,2.68,t))
  let across=0,shift=0
  if(line){
    const a=line.swing,u=min(sections,max(0,sections*(pivot.x-a.lo)/a.width))
    const i=min(sections-1,Math.floor(u)),k=u-i
    shift=(1-k)*bow(a,time-line.at,i/sections)+k*bow(a,time-line.at,(i+1)/sections)
    across=.146*shift*(-a.pitch)
  }
  writePiece(values,j,site,pivot,base.px+site.s*across,base.py-.051*shift,
    base.pz+site.c*across,yaw,1.426*q.pitch*rise,1.126*q.roll*rise)
}

export function drape(values,base,site,row,time,offset){
  const p=row.pivot,cord=row.swing.kind==='cord'
  const active=cord&&row.line||row
  const q=active.swing,t=max(0,time-active.at)
  const height=p.length/sections
  const now=row.base,center={x:p.x,y:p.y,z:p.z}
  let x=now.px,y=now.py,z=now.pz
  for(let i=0;i<=sections;i++){
    const j=20*(base+i*2+offset),f=i/sections
    const a=t-.069*Math.abs(f-q.fraction)
    const scale=.77+.23*cos(3.142*(f-q.fraction))
    const force=(1-smooth(1.917,2.68,t))*scale
    if(cord){
      const shift=bow(q,t,f)
      writePiece(values,j,site,p,now.px+site.s*.146*shift*(-q.pitch),now.py-.051*shift,
        now.pz+site.c*.146*shift*(-q.pitch),0,0,0)
      continue
    }
    const drag=response(a,q.speed*1.422,.973,.091+.026*f)
    const hem=response(a,10.73,1.63,.052)
    const wave=.14*hem*sin(q.phase+f*5.3)
    const pinned=smooth(0,.179,f)
    const pitch=q.pitch*force*((1.546-.19*f)*drag+.254*f*hem+wave)*pinned
    const roll=(.81*q.roll*force*drag+.081*wave*q.side*f*force)*pinned
    const turn=q.side*q.pitch*.314*f*force*hem
    center.y=p.y-height*i
    writePiece(values,j,site,center,x,y,z,turn,pitch,roll)
    x-=height*values[j+1]
    y-=height*values[j+5]
    z-=height*values[j+9]
  }
}

export function drapePair(values,j,site,row,time,dt,allocate){
  const block=allocate(2*(sections+1))
  if(!block){values[j+12]=0;values[j+32]=0;return}
  const {swing,pivot}=row
  const cord=swing.kind==='cord'
  for(let k=0;k<2;k++){
    drape(values,block.start,site,row,time-k*dt,k)
    const h=j+k*20
    values[h+12]=cord?3:2
    values[h+13]=block.start+k
    values[h+14]=cord?swing.lo:pivot.y
    values[h+15]=cord?sections/swing.width:-sections/pivot.length
  }
}
