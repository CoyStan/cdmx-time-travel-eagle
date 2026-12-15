// Event geometry, evaluated only on a new capsize or on a scrub to it.
// Sample the dugout at 85 stations. The rail, bilge and upper lip on
// the returning side meet the water at different times. Follow the
// shared hull pose, including pitch and heave, to find those instants.
import {random,smooth} from './math.js'
const {abs,min,max,sin,cos,exp}=Math
export const segments=84,sections=3,count=sections*(segments+1)
const drops=count*6
export const railRecords=count+drops
export function railFilm(out,event,stamp,readHull){
  const q=event
  const randomIn=random(52937+q.id*41+(q.craft||0))
  const size=q.size,sign=q.side,width=q.width
  const pose={}
  let site=0,beads=12*count
  const release=(z,x,y,t)=>{
    const {pitch,roll,heave}=readHull(q,q.at+t,pose)
    const coast=(1-exp(-2.41*t))/2.41
    const a=q.heading+q.spin*coast
    const v=x*sin(roll)+y*cos(roll)
    const across=size*(x*cos(roll)-y*sin(roll))
    const along=q.cruise*coast+size*(sin(pitch)*v+cos(pitch)*z)
    return {x:q.x+cos(a)*across+sin(a)*along,z:q.z+cos(a)*along-sin(a)*across,
      y:size*(heave+v*cos(pitch)-z*sin(pitch)),a}
  }
  for(let row=0;row<sections;row++){
    // Outer sheer on entry, underside breaking free and the opposite
    // rail hitting as the craft goes over. Index is also the GPU layer.
    const lift=row===1,late=row===2
    const side=lift?-sign:sign
    const seed=6.28*randomIn()
    for(let j=0;j<=segments;j++){
      const u=2*j/segments-1
      const z=u*(lift?2.191:2.483)
      const d=z/3
      const w=width*(1-.116*d*d-.069*d**4-.218*smooth(2.17,3.21,abs(z)))
      const x=(row===0?sign:-sign)*w*(lift?.88:.996)
      const y=lift?-.147+.03*d*d:.243+.053*d*d+.029*abs(d)**6
      let a=q.period*(late?.446:0),b=q.period*(late?1:lift?.38:.479)
      for(let i=0;i<14;i++){
        const t=.5*(a+b)
        if((release(z,x,y,t).y<0)===lift)a=t
        else b=t
      }
      const t=(a+b)*.5
      const p=release(z,x,y,t)
      const prev=release(z,x,y,t-.0021)
      const impact=abs(p.y-prev.y)/.0021
      const full=max(0,1-Math.abs(u)**3)
      // Uneven patches of the rail hold together. Compression of a
      // flute changes both its height and the spacing to the next.
      const path=z+.065*sin(5.317*z+seed)+.019*cos(13.23*z+seed*1.86)
      const flute=.882+.147*sin(3.764*path+seed)+.114*cos(8.47*path-1.77*seed)
        +.109*sin(13.182*path+seed*1.97)+.066*sin(32.36*z+seed*4.97)
      const speed=min(4.97,impact*(lift?1.536:1.503)+.109)
      const strength=min(1.23,flute*(.61+.49*full))*smooth(.013,.31,full)
      const launch=speed*strength
      const cork=side*(lift?.039:.066)
      const tx=sin(p.a),tz=cos(p.a)
      const along=(p.x-prev.x)*tx+(p.z-prev.z)*tz
      const slide=along/.0021*.678
      const v=side*(lift?.256+.376*launch:.437+.61*launch)
      const sx=p.x+cork*tz,sz=p.z-cork*tx
      const vx=tx*slide+tz*v,vz=tz*slide-tx*v
      // A single launch stamp also anchors the previous shutter sample.
      out.set([sx,p.y,sz,stamp+t,vx,launch,vz,strength,slide*tx,slide*tz,z,row],site)
      site+=12
      const random=randomIn
      for(let n=0;n<6;n++){
        const mist=n===5
        const r=random(),spread=(random()-.5)*(mist?1.08:2.14)
        const slip=.55+random()*.732
        const size=mist?.064+.131*random():.00257+.00791*random()**2.14
        const start=.003+random()**1.48*(lift?.188:.177)
        const peak=launch*(mist?.389:.537+.992*r)
        const f=slide+spread,across=v*slip+side*(.084+.482*r)
        const s=(random()-.5)*.092
        const x=sx+tx*s+tz*v*start*.18
        const z=sz+tz*s-tx*v*start*.18
        out.set([x,.009+random()*.018,z,stamp+t+start,
          tx*f+tz*across,peak,tz*f-tx*across,min(.792,.118+.209*peak),
          size,strength*(mist?.191:.719+.277*random()),random(),mist?-2:0],beads)
        beads+=12
      }
    }
  }
  return {count,beads:drops}
}
// Bubbles captured as the pile of water detaches from the keel.
// The rolling pressure pair already supplies the vertical impulse.
// These passive tracers follow both sides while the vertical timber
// passes through the surface and feed the existing foam advection.
export function entrainKeel(sources,state,dt){
  const events=state.moments
  if(!(dt>0)||!events)return
  for(let i=events.length-1;i>=0;i--){
    const event=events[i]
    const age=state.elapsed-event.at
    if(age>1.27)break
    if(event.kind!=='capsize'||age<0||!event.flip)continue
    const {heading,spin,cruise,size,width,period,side,force}=event
    const f=age/period
    const start=smooth(.059,.193,f)
    const settle=1-smooth(.941,1.19,f)
    const speed=start*settle*(.636+.364*force)
    if(speed<.009)continue
    const coast=(1-exp(-2.41*age))/2.41
    const yaw=heading+spin*coast
    const a=sin(yaw),c=cos(yaw)
    const x=event.x+cruise*coast*a,z=event.z+cruise*coast*c
    const peak=sin(Math.PI*min(1,f))**2
    const entry=1-smooth(.26,.53,f)
    const landing=smooth(.377,.712,f)
    for(const which of [-1,1]){
      const d=which*side*size*(width+.081+.139*peak)
      const centreX=x+d*c,centreZ=z-d*a
      const end=size*(2.01+.207*peak)
      const edge=which>0?entry:landing
      const air=speed*(.662+.543*edge+.43*peak)
      sources.push({kind:'rail',side:0,roll:0,amplitude:0,foam:air,
        width:size*(.171+.139*peak+.041*edge),
        fromX:centreX-end*a,fromZ:centreZ-end*c,x:centreX+end*a,z:centreZ+end*c})
    }
    return
  }
}
export function railSpray(gpu,stream,first){
  const sheets=new Float32Array(12*railRecords)
  let recent=null,birth=-1,visible=false
  function update(state,now,readHull){
    visible=false
    const events=state?.moments
    if(!events?.length||!readHull)return
    for(let i=events.length-1;i>=0;i--){
      const e=events[i]
      const age=state.elapsed-e.at
      if(age>1.91)break
      if(age<0||e.kind!=='capsize'||!e.flip)continue
      const start=now-age
      if(e!==recent||Math.abs(start-birth)>.001){
        railFilm(sheets,e,start,readHull)
        gpu.write(stream,sheets,first*48)
        recent=e;birth=start
      }
      visible=true
      return
    }
  }
  function render(pass,mist,thin){
    if(!visible)return
    pass.setPipeline(thin)
    pass.draw(30,sections*segments,0,first)
    pass.setPipeline(mist)
    pass.draw(6,drops,0,first+count)
  }
  return {update,render,reset(){recent=null;visible=false}}
}
