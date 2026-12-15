// One lightweight screen at the measured mouth of selected workshops.
// Loose bindings are scenery. Only the existing jambs and sill are solid.
// At a crossing, timestamp the breast's contact with the weave, including
// the few frames the breast leads the controller's centre of mass.
import {moment} from './encounters.js'
const {min,max,sin,cos,abs,hypot,sign,exp,expm1,sqrt}=Math
const locations=new Map([['maize',1],['netmakers',-1],['dyers',1],['jade',-1],['cacao',1],['baskets',1],['paper',-1]])
const mesh=['courts_lath0','courts_lath1','courts_lath2','courts_tie']
const tones=[0xf7ce91,0xf3d9a9,0xffdfab,0xffedc8,0xdaab74,0xe9c187]
const live=19,reach=59
const clamp=(x,a,b)=>max(a,min(b,x))
export function partReeds(s,r,v,step,t,dx,dy,dz){
  const side=locations.get(r.id)
  if(!side||!s.manual||!s.caneScreens||s.caneScreens.has(r.id)||!(t>0&&t<=.125)||abs(step)<.0001)return
  const gap=side>0?r.front:r.back,dir=sign(step)
  const plane=side*(r.half-.104)
  const fraction=(v+dir*.475-plane)/step
  if(fraction<0||fraction>=1)return
  const du=dx*r.c-dz*r.s
  const u=(s.p.x-r.x)*r.c-(s.p.z-r.z)*r.s-fraction*du-gap.u
  const y=s.p.y+.024-dy*fraction
  if(abs(u)>gap.width*.5-.036||y<=r.y+gap.sill+.022||y>=r.y+gap.head-.033)return
  const x=r.x+r.c*(gap.u+u)+r.s*plane,z=r.z-r.s*(gap.u+u)+r.c*plane
  const hit=moment(s,'shutter',x,y,z,{room:r.id,side,direction:dir,u,seed:r.seed,force:min(36,abs(step/t)),
    closing:step/t,up:dy/t,across:du/t,weave:true})
  if(hit)s.caneScreens.set(r.id,hit)
  return hit
}

// Lay out the actual poles once. Keep knots in the same place on the
// unbroken screen and the moving pieces at age zero.
export function layout(r){
  const side=locations.get(r.id)
  if(!side||!r.front||!r.back)return
  const gap=side>0?r.front:r.back
  const c=cos(r.face),s=sin(r.face),plane=side*(r.depth*.5-.104)
  const x=r.x+gap.u*c+s*plane,z=r.z-gap.u*s+c*plane
  const top=r.y+gap.head,bottom=r.y+gap.sill,h=top-bottom,w=gap.width*.5-.035
  if(!(w>.39&&h>.74&&Number.isFinite(x+z+top)))return
  const seed=(r.seed%593)*.64721
  const rows=[],knots=[-w,-w*.624,-w*.236+.031*sin(seed),w*.228+.013*cos(seed),w*.643,w]
  for(let j=0;j<15;j++){
    // Leave more light near eye height. The outside turns of the blind
    // are denser and bound with coloured thread from the same workshop.
    const t=(j+.5)/15
    const b=t-.051*sin(t*6.2831853)+.005*sin(seed+8.76*j)
    const y=bottom+b*h
    const thick=(j===1||j===13||j===4||j===10)?1:j%3===0||j===7?2:0
    const hue=j===1||j===13?r.band:j===5||j===9?r.fringe?.[0]??r.band:
      tones[((r.seed>>>2)+j*5)%tones.length]
    const z0=.0042*sin(j*1.758+seed)
    rows.push({thick,hue,y,z:z0})
  }
  return {r,c,s,x,z,side,w,h,top,bottom,rows,knots,seed}
}
// Hit propagation is fastest along the cane. A snapped centre moves
// into the room, unties, spins and drops. Short end pieces remain hung
// on the lateral ties. No accumulated integration state on replay.
export function pose(q,j,k,hit,t){
  const {r,rows,knots,seed,top,bottom,w}=q
  const row=rows[j],a=knots[k],b=knots[k+1],len=b-a,mid=.5*(a+b)
  const rest=()=>[mid,row.y,row.z,1,0,0,len]
  if(!hit||t<=0)return rest()
  const f=seed+j*3.694+k*13.618
  const distance=hypot((mid-hit.u)*.69,row.y-hit.y)
  const dt=t-.031*distance-.003*(1+cos(f))
  if(dt<=0)return rest()
  const energy=clamp(sqrt(hit.force/21),.41,1.38)
  const strength=energy*exp(-distance*.43)
  const dir=hit.direction
  if(k===0||k===4){
    // Bend around a retained knot near the wall. Rotate about the
    // actual outside end, so no tie can detach from the jamb.
    const left=k===0?1:-1
    const phase=dt*(13.1+sin(f))
    const yaw=left*dir*(1.181+.361*strength)*(1-exp(-10.6*dt)*cos(phase))
    const pitch=left*(1-exp(-4.6*dt)*cos(10.6*dt))*(-.34+.126*sin(f*3.61))*sin(j*.215+.071)
    const l=cos(yaw)*cos(pitch),v=sin(yaw)*cos(pitch),u=sin(pitch)
    return [(left>0?a:b)+left*.5*len*l,row.y+left*.5*len*u,row.z+left*.5*len*v,l,u,v,len]
  }
  // The flight corridor is less than two metres tall. Give the initial
  // displacement to the eye-normal. Tangential speed builds only after
  // clearing the narrow reveal. Drag is higher broadside than edge-on.
  const coast=-expm1(-3.39*dt)/3.39
  const drift=-expm1(-3.94*dt)/3.94
  const along=(mid-hit.u)*1.36+1.652*sin(f*1.53)+clamp(hit.across*.153,-.74,.74)
  const outward=dir*(4.72+5.77*strength+2.353*cos(f*3.93))
  const up=clamp((row.y-hit.y)*1.81+.96*sin(f)+clamp(hit.up*.15,-.73,.73),-2.86,2.21)
  const ang=coast*(13.48+5.43*sin(f*1.57))*dir*sign(mid-hit.u+.001)
  const end=r.y+.037+.023*(1+sin(f*.579))
  const floor=hit.direction===-q.side?end:max(.069,end-.876)
  const height=row.y+up*drift-4.905*dt*dt
  const lift=max(0,height-floor)
  const roll=clamp(lift/(.541*len),0,1)*sin(drift*17.33+sin(f)*drift*7.63)*(.69+.376*sin(f))
  const u=clamp(mid+along*drift,-w+.5*len,w-.5*len)
  const y=floor+lift
  const size=clamp(1.62-dt,0,.5)*2
  // A fragment that would fall back on the sill slides along the bottom
  // of the opening until it has cleared the reveal.
  return [u,abs(outward*coast)<r.wall+.13?clamp(y,bottom+.039,top-.039):y,row.z+outward*coast,
    cos(roll)*cos(ang),sin(roll),cos(roll)*sin(ang),len*size]
}
export function reeds(scene,city){
  if(!scene.pack.models[mesh[0]])return ()=>{}
  const screens=(city.flyThroughs||[]).map(layout).filter(Boolean)
  if(!screens.length)return ()=>{}
  // Reserve against all fitted rooms. Only visible apertures submit.
  for(let k=0;k<mesh.length;k++){
    scene.pack.models[mesh[k]].passMask|=live
    const n=screens.reduce((total,q)=>total+(k===3?6*16:q.rows.filter(v=>v.thick===k).length*5),0)
    scene.reserve(mesh[k],n)
  }
  const {place,align}=scene
  // Use right-handed affine bases even with the cords almost vertical.
  function rod(q,kind,u,y,v,dx,dy,dz,len,tint,twist=0){
    if(len<.001)return
    const {x,z,c,s}=q
    const px=x+c*u+s*v,pz=z-s*u+c*v
    const a=c*dx+s*dz,b=-s*dx+c*dz
    const n=hypot(a,b)
    const h=n<.00001?c:a/n,m=n<.00001?-s:b/n
    const f=cos(twist),g=sin(twist)
    const j=place(mesh[kind],px-a*len*.5,y-dy*len*.5,pz-b*len*.5,0,1,1,1,tint,reach,live)
    align(j,a*len,dy*len,b*len,-h*dy*f-m*g,n*f,-m*dy*f+h*g,
      h*dy*g-m*f,-n*g,m*dy*g+h*f)
  }
  return (state,camera)=>{
    const eye=camera.position??camera
    if(!state.manual&&!state.replay)return
    for(const q of screens){
      const {r,knots,rows,x,z,top,bottom,seed,w}=q
      if((eye.x-x)**2+(eye.z-z)**2+(eye.y-top)**2>(reach+2)**2)continue
      const hit=state.caneScreens?.get(r.id)
      const t=hit?state.elapsed-hit.at:-1
      for(let j=0;j<rows.length;j++){
        const {thick,hue}=rows[j]
        for(let k=0;k<5;k++){
          const [u,y,v,dx,dy,dz,len]=pose(q,j,k,hit,t)
          rod(q,thick,u,y,v,dx,dy,dz,len,hue,k&&k!==4&&t>0?sin(k+j)*min(19,27*t):0)
        }
      }
      for(let k=0;k<knots.length;k++){
        const a=knots[k],outer=k===0||k===5,sgn=sign(a)
        const dye=outer?r.band:0xd3ac7c
        let u=a,y=top+.013,v=.013
        for(let j=15;j>=0;j--){
          const row=rows[j-1],taut=outer||!hit||t<=0
          const dt=max(0,t-.019-.038*(15-j)/15)
          const dy=row?y-row.y:y-bottom+.013
          const phase=seed+k*8.13+j*1.233
          const kick=taut?0:hit.direction*(.91+.27*sin(k*3.1))*(1-cos(dt*11.1)*exp(-4.91*dt))+
            .093*sin(dt*21+phase)*min(1,24*dt)*exp(-3.16*dt)
          const slip=taut?0:sgn*(.14+.23*(w-abs(a))/w)*(1-cos(dt*9.1)*exp(-4.12*dt))
          const h0=j===15?top+.013:rows[j].y
          const drop=taut?dy:h0-(row?row.y:bottom-.013)
          const du=drop*sin(slip),dv=drop*sin(kick)*cos(slip)
          const dh=-drop*cos(kick)*cos(slip)
          const span=hypot(du,dv,dh)
          rod(q,3,u+.5*du,y+.5*dh,v+.5*dv,du/span,dh/span,dv/span,span*1.04,dye)
          u+=du;y+=dh;v+=dv
        }
      }
    }
  }
}
