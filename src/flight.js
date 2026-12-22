import {resetCarve,loadCarve,carveSeat} from './native/carve.js'
import {wallTap} from './native/wall-flight.js'
import {slidePose} from './native/slide.js'
import {strokeClearance,shoulderRoom} from './native/leading.js'
import {boatFloor,deckOffset,passages} from './native/passages.js'
import {airAt,wingbeat} from './native/air.js'
import {V3,smooth} from './native/math.js'
import {resetAirframe,requestStroke} from './native/soaring.js'
import {pitchAxis} from './native/thumb.js'
import {cover} from './native/clearance.js'
import {contact} from './native/contact.js'
import {flick} from './native/instinct.js'
import {kick} from './native/plunge.js'
import {chase} from './native/chase.js'
import {avoidStandards} from './native/obstacles.js'

export const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(x,h))
export const damp=(a,b,k,t)=>a+(b-a)*(-Math.expm1(-k*t))
const {sin,cos,abs,atan2,hypot}=Math
const diff=(a,b)=>atan2(sin(a-b),cos(a-b))

// A compact horizontal grid for predictive clearance tests. Heights include the island terrain.
export function heights() {
  const sectors=new Map(),space=cover()
  const cell=(x,z)=>Math.floor(x/16)+Math.floor(z/16)*1024
  function add(x1,z1,x2,z2,y,crown=null,solid=true){
    if(!crown&&solid)space.bounds(x1,z1,x2,z2,y)
    const rect=[x1-.41,z1-.41,x2+.41,z2+.41,y,0,crown]
    for(let i=Math.floor(rect[0]/16);i<=Math.floor(rect[2]/16);i++)
      for(let j=Math.floor(rect[1]/16);j<=Math.floor(rect[3]/16);j++){
        const id=i+j*1024
        if(!sectors.has(id))sectors.set(id,[])
        sectors.get(id).push(rect)
      }
  }
  function plant(x,y,z,h,r,detail){
    space.tree(x,y,z,h,r,detail)
    add(x-r,z-r,x+r,z+r,y+h,[x,z,h,r])
  }
  function at(x,z,crowns=false){
    let top=0
    const list=sectors.get(cell(x,z))
    if(list)for(const o of list)if(x>=o[0]&&z>=o[1]&&x<=o[2]&&z<=o[3]){
      if(o[6]){
        if(!crowns)continue
        const [a,b,h,r]=o[6]
        const u=((x-a)**2+(z-b)**2)/(r*r)
        top=Math.max(top,o[4]-h*u)
      }else top=Math.max(top,o[4])
    }
    return top
  }
  // Sweep a horizontal capsule over the actual box faces. The narrow
  // segments follow the beginning of a bank. Beyond the reaction interval
  // the look-ahead follows the tangent, so sudden reversals stay possible.
  const spans=[3.1,6.9,11.8,19.3,30,47,72]
  let sweepID=0
  function approach(x,z,y,yaw,yawRate,speed,bank,span,lead,base){
    let floor=base
    let a=0
    for(const b of spans){
      const mid=(a+b)*.5
      const angle=yaw+yawRate*Math.min(.416,mid/Math.max(9,speed))
      const dx=-sin(angle),dz=-cos(angle)
      const len=b-a
      const x1=x+dx*len,z1=z+dz*len
      const w=span*(1+.094*Math.min(1,mid/9))
      const rx=abs(dz)*w,rz=abs(dx)*w
      const left=Math.floor((Math.min(x,x1)-rx)/16),right=Math.floor((Math.max(x,x1)+rx)/16)
      const near=Math.floor((Math.min(z,z1)-rz)/16),far=Math.floor((Math.max(z,z1)+rz)/16)
      const ux=abs(dx)<1e-7?1e8:1/dx,uz=abs(dz)<1e-7?1e8:1/dz
      const pass=++sweepID
      for(let i=left;i<=right;i++)for(let j=near;j<=far;j++){
        const list=sectors.get(i+j*1024)
        if(!list)continue
        for(const o of list){
          if(o[5]===pass)continue
          o[5]=pass
          const h=o[4]
          if(h+2.37<=floor||h+3.2<y-mid*1.68-speed*.28)continue
          if(o[6]){
            // Thin tips can brush the feathers. The bole and dense inner
            // crown form a paraboloid that guides the eagle up and over.
            const [cx,cz,height,r]=o[6]
            const u=cx-x,v=cz-z
            const foot=clamp(dx*u+dz*v,0,len)
            const k=((u-foot*dx)**2+(v-foot*dz)**2)/((r+.716)**2)
            if(k>=1.18)continue
            const d=Math.max(0,a+foot-lead-.71)
            floor=Math.max(floor,h+.9-height*k*k-.705*d*d/(d+2.56))
            continue
          }
          const x0=(o[0]-rx-x)*ux,x2=(o[2]+rx-x)*ux
          const z0=(o[1]-rz-z)*uz,z2=(o[3]+rz-z)*uz
          const entry=Math.max(0,Math.min(x0,x2),Math.min(z0,z2))
          const exit=Math.min(len,Math.max(x0,x2),Math.max(z0,z2))
          if(exit<entry)continue
          const d=Math.max(0,a+entry-lead)
          const slope=h>19?1.073:h>8?.88:h>2?.704:.584
          const crest=h+(h===1.6?1.99:h<1.1?1.34:1.032+.37*abs(bank))
          const goal=crest-slope*d*d/(d+1.81)
          floor=Math.max(floor,goal)
        }
      }
      a=b;x=x1;z=z1
    }
    return floor
  }
  return {add,plant,at,approach,cover:space}
}

// Preserve the previous handling as a reference controller for the
// WebGL edition. The native free pilot uses the physical solver below.
export function assistedFlight(city,ground,camera,eagle){
  return flight(city,ground,camera,eagle,{assisted:true})
}
export function flight(city,ground,camera,eagle,{assisted=false,wind,instinct=false}={}) {
  const p=new V3()
  const state={p,instinct,realistic:false}
  const gates=passages(city)
  const world=contact(city,ground,eagle)
  const arm=chase(world)
  let camYaw,camPitch,camBank,viewPitch=null,relief=0,compress=0,orbit=0,look=0,near=0,remaining=0
  function reset(x=0,y=30,z=245,yaw=0,speed=18){
    const base=ground.at(x,z,true)
    y=Math.max(y,base+(base===1.6?1.96:base?.91:.236))
    if(!instinct&&y<3.2&&city.boats)y=Math.max(y,boatFloor(city.boats,x,z,speed,-sin(yaw),-cos(yaw)))
    Object.assign(state,{yaw,pitch:0,brake:0,bank:0,flap:0,tuck:0,skim:0,speed,altitude:y-base,turn:0,
      yawRate:0,glide:0,near:0,market:0,distance:0,elapsed:0,raceTime:undefined,
      bestSkim:0,under:0,skimLength:0,dive:0,phase:.206,strokePower:0,pressure:0,beats:0,
      draft:0,gust:0,shear:0,load:0,wind:0,slip:0,slope:0,arm:1})
    p.set(x,y,z)
    state.directed=false
    resetAirframe(state)
    resetCarve(state)
    eagle.reset?.()
    world.reset(state)
    arm.reset()
    state.resumeEye=state.chaseMotion=null
    remaining=0;gates.reset();camYaw=yaw;camPitch=-.193;camBank=orbit=look=near=relief=compress=0;viewPitch=null
    camera.fov=52
  }
  reset()
  function direct(t,controls){
    let {yaw,pitch,bank,speed,flap}=state
    const {steer,vertical,soar,brake,stoop}=controls
    state.elapsed+=t
    let turn=-steer
    // Guide back toward the island on reaching the outer lake.
    const radius=hypot(p.x,p.z)
    const boundary=city.flightRadius??835
    if(radius>boundary){
      const home=atan2(p.x,p.z)
      const angle=diff(home,yaw)
      const f=clamp((radius-boundary)/66)
      turn=turn*(1-f)+clamp(3*angle,-1,1)*f
    }
    airAt(state,p.x,p.y,p.z,state.elapsed)
    const height=ground.at(p.x,p.z)
    const air=p.y-height
    const low=clamp((3.5-air)*.34)
    const diving=stoop&&vertical<=0
    const down=diving||vertical<-.05
    remaining=Math.max(0,remaining-t)
    const power=(soar||remaining>0)&&!down
    const v=diving?-1:vertical
    const target=v*(v<0?(diving?1.12:.858):.79)+(power?.245:0)
    const lift=clamp((vertical*.75+.16)*(16-speed)*.33)
    const droop=clamp((17-speed)/8)*.26
    const angle=clamp(target-(power?0:.022+droop*.25),-1.12,1.04)
    const desiredFlap=power?1:down?0:Math.max(lift,clamp((13.4-speed)*.31))
    state.flap=flap=damp(flap,desiredFlap,7.6,t)
    const pressure=wingbeat(state,t)
    const stroke=state.strokePower*(pressure-.91)
    const catchAir=(1-state.dive)*(1-state.flap*.64)*(1-.53*abs(v))
    const rise=(state.draft+state.gust)*catchAir
    state.wind=damp(state.wind,rise,5.79,t)
    const attitude=angle+atan2(state.wind,speed)+stroke*.043
    pitch=damp(pitch,attitude,down?5.8:8.21,t)
    const rate=(brake?2.44:1.62)*clamp(23/speed,.69,1.21)
    state.turn=damp(state.turn,turn,abs(turn)>.03?8.4:10.5,t)
    state.yawRate=state.turn*rate
    yaw+=state.yawRate*t
    const standardFloor=city.standards?avoidStandards(city.standards,state,yaw,t):0
    const targetBank=clamp((1.10-low*.39)*state.turn*(1-.56*state.skim)+state.slip*.969,-1.13,1.13)
    bank=damp(bank,targetBank,11,t)
    const drag=(speed*speed-17.9**2)*.0098+abs(state.turn)*1.74
    // Gravitational acceleration along the path and speed-dependent drag.
    const force=-18.6*(sin(state.glide)-state.wind/speed)+flap*(power?14.51:11.4)*(.38+.65*pressure)
      -drag-(brake?1.72*(speed-7):0)
    speed=clamp(speed+t*(force+(diving?12.75:0)),brake?7:10.65,54)
    const heading=yaw+state.slip
    const vx=-sin(heading),vz=-cos(heading)
    const yMin=.236+.027*abs(bank)
    const banks=city.bridges
    // Sight along the leading edges, not just the breast. A curved crest
    // eases vertical speed at a landing and preserves momentum into the turn.
    const lead=Math.max(.97,speed*.047+.351)
    const span=1.466-.133*abs(bank)-.082*state.tuck
    let floor=ground.approach(p.x,p.z,p.y,heading,state.yawRate,speed,bank,span,lead,Math.max(yMin,standardFloor))
    let inBridge=false, overBridge=false
    state.under=0
    for(const b of banks){
      if(abs(p.x-b.x)>26||abs(p.z-b.z)>26)continue
      const target=gates.assess(b,p,vx,vz,state.yawRate,speed,lead,height,state.glide)
      if(target<0){
        inBridge=true
        if(target< -1)state.under=1
      }else if(target>0){
        floor=Math.max(floor,target)
        overBridge=true
      }
    }
    if(city.boats&&p.y<5)floor=Math.max(floor,boatFloor(city.boats,p.x,p.z,speed,vx,vz))
    const gap=p.y-floor
    const clearance=clamp(gap/(speed*.157+.173))
    const sinking=pitch<0
    const desired=sinking?pitch*Math.sqrt(clearance):pitch
    // Rotate the velocity vector up the available corridor. Speed stays
    // continuous, even at the edge of a steep stair or an unexpected wall.
    const reserve=atan2(floor-p.y,lead)
    let actual=Math.max(desired,reserve)
    // After clearing a wall, the bird must roll over the crest. Releasing
    // all the lift on the trailing edge instantly put the lens inside the
    // wall as the eagle dived again. Limit the negative pitch rate, leaving
    // the positive rate free for a collision-avoiding pull-up.
    const rollOver=clamp(87/speed,2.14,5.94)
    actual=Math.max(actual,state.slope-t*rollOver)
    if(inBridge&&!overBridge)actual=Math.min(actual,atan2(2.18-p.y,lead))
    if(gap<1.94&&sinking)pitch=Math.max(pitch,-.51)
    const step=speed*t
    let travel=step*cos(actual)
    let verticalStep=step*sin(actual)
    let nextX=p.x+vx*travel,nextZ=p.z+vz*travel
    let newH=ground.at(nextX,nextZ)
    if(p.y+verticalStep<newH+.407&&newH>0){
      travel=0;verticalStep=step
      actual=1.40;nextX=p.x;nextZ=p.z
      newH=ground.at(p.x,p.z)
    }
    p.x=nextX;p.z=nextZ
    p.y=Math.max(p.y+verticalStep,newH+(newH?.384:yMin))
    if(inBridge&&!overBridge)p.y=Math.min(p.y,2.25)
    p.y=Math.min(264,p.y)
    if(p.y>227&&pitch>0)pitch*=1-clamp((p.y-227)/38)*.108
    state.brake=damp(state.brake,brake?1:0,7.9,t)
    state.skim=damp(state.skim,newH===0?clamp((.54-p.y)/.25):0,22,t)
    state.altitude=p.y-newH
    state.dive=damp(state.dive,clamp(-actual*1.2),10,t)
    state.tuck=damp(state.tuck,clamp((state.dive-.24)*1.2+(diving?.12:0)),8,t)
    if(state.skim>.43){
      state.skimLength+=travel
      state.bestSkim=Math.max(state.bestSkim,state.skimLength)
    }else if(state.altitude>1)state.skimLength=0
    state.distance+=travel
    state.yaw=yaw;state.bank=bank;state.pitch=pitch;state.speed=speed
    state.slope=actual
    const acceleration=(actual-state.glide)*speed
    const strain=clamp(.278*abs(state.yawRate)*speed/23+.038*acceleration+.226*stroke,-.73,1.03)
    state.load=damp(state.load,strain,8.56,t)
    state.glide=damp(state.glide,clamp(actual,-1.09,1.04),actual>0?8.9:13.8,t)
    near=damp(near,clamp((9-air)/8),3.6,t)
    state.near=near
    state.market=0
    for(const [x,z] of city.markets)state.market=Math.max(state.market,clamp((46-hypot(x-p.x,z-p.z,p.y-2))/22))
  }
  const above=[0,0]
  let wristRoom=Infinity
  function pose(dt,time,flying,guided){
    const {yaw,bank,glide,speed,skim}=state
    if(flying&&!guided&&state.instinct&&dt>0)loadCarve(state,dt,world.list)
    const bob=(flying?(guided?.025:.006):.108)*(1-skim)*sin(time*1.55)
    eagle.root.position.copy(p);eagle.root.position.y+=bob
    eagle.root.rotation.set(glide+.023*sin(time*2.1)*(1-skim),yaw+state.slip,bank+.013*sin(time*1.65)+.031*state.shear*(1-state.tuck),'YXZ')
    // Keep the breast on the measured line and let the head lead
    // the tail around a hard catch. Only the posed joints are rotated.
    if(flying&&!guided&&state.instinct){
      eagle.root.rotation.y+=state.carveYaw
      eagle.root.rotation.z+=state.carveBend+state.stoneSwing+state.lathBank
      eagle.root.rotation.x+=.114*Math.abs(state.carveKick)-.092*Math.abs(state.carveJolt)-.39*state.stoneCheck+.137*state.stoneFan
        +.109*(state.windowView||0)*(state.heldTuck||0)-.145*state.lathHit+.052*state.lathReturn
    }
    if(flying&&!guided&&state.instinct&&dt>0)slidePose(state,eagle.root,dt)
    // The first opening stroke starts while the wrists are still wet.
    // Don't snap both hands above a new floor when the breast clears it.
    const base=Math.min(wristRoom,state.altitude)
    const altitude=state.waterRun?1.98:state.breach&&state.floor===0?
      Math.max(base,1.98*clamp((state.breach-.48)/.52)):base
    eagle.update(dt,{...state,pitch:glide,time,altitude,above})
    if(state.manual&&!guided)world.flex(state,dt)
  }
  function update(dt,time,controls,flying,mode,rift=null){
    const safe=rift?.safe
    const guided=assisted||state.directed
    state.directed=false
    // The next contact sweep needs the posed wrist at the last force
    // step. A whole display frame of lag can miss a branch at speed.
    const stepPose=!safe&&flying&&!guided&&state.instinct&&dt>0
    wristRoom=Infinity
    above.fill(0)
    if(flying){
      if(!guided){
        if(instinct&&controls.vertical){
          const vertical=pitchAxis(controls,state.firstDive)
          if(vertical!==controls.vertical)controls={...controls,vertical}
        }
        if(!safe)world.gather(state,dt,time)
        // Crowd positions advance once a frame. Relative ground speed
        // and wrist height can change more rapidly over a parapet.
        if(state.manual&&!safe){
          if(!stepPose)wristRoom=strokeClearance(state,world.list)
          if(instinct&&!(controls.vertical<-.56))shoulderRoom(above,state,world.list,dt)
        }
      }
      // A keyboard turn may begin or end between two displays. Split
      // its force samples without advancing the moving city twice.
      // A committed stroke takes the current hand for the whole beat.
      const banks=stepPose&&(!controls.soar||controls.focusEdges)?controls.banks:null
      let remain=dt,index=0,until=0,command=controls
      while(remain>1e-10){
        if(banks&&dt-remain>=until-1e-10){
          const part=banks[index++]
          until=part?dt*part.end:dt
          command=part?{...controls,steer:part.steer,focus:part.focus??controls.focus}:controls
        }
        const step=Math.min(1/120,banks?until-dt+remain:remain)
        if(guided)direct(step,controls)
        else if(safe)rift.fly(step,command,wind)
        else world.fly(state,step,command,wind)
        remain-=step
        if(stepPose){
          if(state.manual)wristRoom=strokeClearance(state,world.list)
          pose(step,time-remain,true,false)
        }
      }
    }
    if(!stepPose)pose(dt,time,flying,guided||safe)
    const {yaw,bank,glide,speed,skim}=state
    const wide=mode===1,first=mode===2
    eagle.root.visible=!first
    const fast=clamp((speed-17)/28)
    const aspect=camera.aspect
    if(state.resumeEye){
      const q=state.resumeEye
      state.resumeEye=null
      if(q.mode===mode&&Math.abs(q.aspect-aspect)<.008){
        camPitch=q.camPitch;camYaw=q.camYaw;camBank=q.camBank
        orbit=q.orbit;look=q.look
        camera.fov=q.fov
        state.arm=q.arm
        arm.restore(q)
      }
    }
    const launch=state.breach||0
    // The boom may have to come all the way in at a return wall. Allow
    // space for a downstroke, then settle back to the normal lens.
    const tight=instinct&&state.manual&&!guided&&!first?smooth(.79,.423,state.arm):0
    // Pulling straight back on portrait screens can put the lens a
    // whole street away. Keep the boom near the bird and use more of
    // the vertical field instead.
    const portrait=instinct&&state.manual&&!guided&&!first
    const tall=16*Math.max(0,1.4-aspect)+(portrait?(wide?9:15)*smooth(1.09,.5,aspect):0)
    const surge=state.exitRush||0
    const seat=portrait&&!wide?carveSeat(state,aspect):null
    // Keep the horizon steady on the canal. As the eagle clears the city,
    // widen the view with altitude, so slowing in a climb won't zoom in.
    const soaring=state.realistic&&portrait
    const reveal=soaring?smooth(9,94,p.y):0
    const lens=soaring?fast*5+(wide?15:26)*reveal:fast*15
    const fov=(seat?.fov||0)+surge*9.15+(wide?61:first?77:47)+lens+tall+launch*8.4+tight*9.3+5.7*(state.windowView||0)+2.7*(state.wallView||0)+10.6*(state.wallRush||0)
    camera.fov=damp(camera.fov,Math.min(104,fov),(soaring?1.9:3.3)+10.3*(seat?.snap||0)+surge*8.85+launch*11.6+tight*6.4+8.91*(state.wallRush||0)**3,dt)
    camera.updateProjectionMatrix()
    const hidePitch=clamp((p.y-1)/4)
    const pitchOffset=(wide?.262:.145)*(.47+.53*hidePitch)+clamp((p.y-43)/175)*.44
    // Follow the long arc of a pull-up instead of nodding on each stroke.
    const follow=soaring?(glide>0?.54:.77):(glide>0?.74:.90)
    const camTarget=glide*follow-(first?.065:pitchOffset)-.14*reveal
    camPitch=damp(camPitch,camTarget,soaring?4.8:9.5,dt)
    const tracking=state.manual&&!guided&&instinct
    const turn=tracking?state.focusTurn:0
    const yawResponse=tracking?(soaring?9:21)+18*turn:11.9
    camYaw+=diff(yaw+state.slip*.7+turn*.042*state.yawRate,camYaw)*(-Math.expm1(-dt*yawResponse))
    camBank=damp(camBank,bank*(first?.50:soaring?.115:.175),soaring?4.9:7.6,dt)
    orbit=damp(orbit,controls.look||0,10,dt)
    look=damp(look,controls.tilt||0,10,dt)
    const head=camYaw+orbit+.0025*sin(time*1.78)+.0014*sin(time*3.12)
    const dip=clamp(camPitch+look+.0015*cos(time*2.76),-1.48,1.2)
    const distance=(wide?6.65:soaring?3.96+.52*reveal:4.48)*(portrait?1+clamp(.58*(1.52-aspect),0,.62):Math.max(1,1.52/aspect))
    const offset=(wide?.132:.139)+.017*fast
    state.heading=-yaw
    if(!safe&&state.manual&&!guided){
      arm.aim(dt,camera,state,head,dip,camBank,distance,offset,first,wide,time,seat)
      if(instinct){
        const q=state.chaseMotion??={}
        q.mode=mode;q.aspect=aspect;q.camPitch=camPitch;q.camYaw=camYaw;q.camBank=camBank
        q.orbit=orbit;q.look=look;q.fov=camera.fov
        arm.remember(q)
      }
      return
    }
    const a=clamp(dip-offset,-1.538,1.538)
    let x=p.x+sin(head)*cos(a)*distance, z=p.z+cos(head)*cos(a)*distance
    let y=Math.max(p.y-sin(a)*distance,.62)
    const surfaceAt=safe?rift.height:ground.at
    // Work along the entire camera boom. An intervening ledge pushes up
    // the lens. Release the excess lift progressively after clearing it.
    const dx=x-p.x,dz=z-p.z
    let wanted=0
    if(!first){
      for(const t of [.23,.47,.69,.84,1,1.13]){
        const surface=surfaceAt(p.x+dx*t,p.z+dz*t,true)
        if(!surface)continue
        const raise=p.y+(surface+.361-p.y)/t-y
        wanted=Math.max(wanted,Math.min(distance*.95,raise))
      }
    }
    relief=Math.max(wanted,damp(relief,wanted,6.16,dt))
    y+=relief
    // Remain under the deck until both the pilot and lens have passed it.
    // Keep the chase lens on the same side of a bridge deck as the eagle.
    let cut=0
    if(!safe&&y<10){
      for(const b of city.bridges){
        const u=x-b.x,v=z-b.z
        if(abs(b.rot?v:u)>b.span*.5)continue
        const along=b.rot?u:v
        const d=Math.max(0,abs(along)-deckOffset(b,along))
        if(d>8.6)continue
        if(gates.under(p,b)||p.y<2.58&&surfaceAt(x,z)===0){
          const ceiling=2.396+.143*Math.max(0,d-1.84)**2
          // Soft cap the rising boom, preserving a constant world height
          // when the eagle starts to pull out over the far embankment.
          const gap=y-ceiling
          cut=Math.max(cut,gap+.316*Math.max(0,1-abs(gap)/1.264)**2)
        }else y=Math.max(y,(b.spout?4.39:4.03)-.38*Math.max(0,d-2.1)**2)
      }
    }
    compress=Math.max(cut,damp(compress,cut,8.35,dt))
    // A previous low ceiling must not push the escaping camera through
    // the intervening parapet on the far side.
    const cleared=relief>.001?Math.max(0,relief-wanted):compress
    y=Math.max(.562,surfaceAt(x,z)+.279,y-Math.max(cut,Math.min(compress,cleared)))
    if(first){
      camera.position.set(p.x,p.y+.144,p.z)
      camera.rotation.set(dip,head,camBank,'YXZ')
    }else{
      camera.position.set(x,y,z)
      // Allow the subject to lead a steep pull-up within frame. Avoid
      // converting very short vertical clearance corrections into cuts.
      const aim=atan2(p.y-y,hypot(p.x-x,p.z-z))+offset
      viewPitch=viewPitch===null?aim:clamp(damp(viewPitch,aim,15.6,dt),aim-.227,aim+.15)
      camera.rotation.set(viewPitch,head,camBank,'YXZ')
    }
  }
  function show(dt,time){
    eagle.root.visible=true
    camYaw=state.yaw;camPitch=state.glide-.22;camBank=state.bank*.2
    pose(dt,time,true,true)
  }
  return {state,reset,update,world,show,beat(){
    if(assisted)remaining=.53
    else if(!kick(state)){
      if(!instinct||!wallTap(state))flick(state)
      requestStroke(state)
    }
  }}
}
