// The swept pressure patch reaches the surface over a short interval.
// Use the direction at the crossing, so steering after it cannot move the
// splash. These are ordinary line segments in the canoe / claw wave grid.
import {random,smooth} from './math.js'

const {max,min,cos,sin,hypot,floor}=Math
// Two small entry sites in world space. Skimming past a fish creates a
// spurt at the tail and another where the pointed head returns to water.
export function finWaves(s,sources,dt){
  if(dt<=0||!s.leaps?.length)return
  for(const e of s.leaps)for(let k=0;k<2;k++){
    if(k&&(e===s.fishCatch?.leap||e===s.releasedFish?.leap))continue
    const t=k*e.flight,age=s.elapsed-e.at-t
    const end=k?.092:.066
    if(age<=0||age-dt>=end)continue
    const a=max(0,age-dt),b=min(age,end)
    const force=(b-a)/dt*(1-smooth(0,end,.5*(a+b)))*(e.length/.35)
    sources.push({kind:'fish',side:0,width:.088+.6*b,
      fromX:e.x+e.vx*(t+.57*a),fromZ:e.z+e.vz*(t+.57*a),
      x:e.x+e.vx*(t+.57*b),z:e.z+e.vz*(t+.57*b),
      amplitude:force*(k?1.317:.961),foam:force*(k?.447:.324)})
  }
}

export function finSpray(air,first,slots,offset,e,at){
  const r=random(24223+e.id*73867+e.i*1993)
  let n=0
  for(let k=0;k<2;k++){
    const t=k*e.flight
    for(let j=0;j<(k?32:24);j++){
      const a=r()*6.2831853,spread=.214+.918*r()
      const delay=.068*r(),crossing=t+(delay-.034)*.83
      const lift=(k?1.36:1.81)*(.327+.739*r())*(e.vy/2.5)
      const carry=(k?.39:.213)*r()
      let i=first+((offset+n++)%slots)*12
      air[i++]=e.x+crossing*e.vx+.054*sin(a)
      air[i++]=.021+.033*r()
      air[i++]=e.z+crossing*e.vz+.054*cos(a)
      air[i++]=at+t+delay-.027
      air[i++]=e.vx*carry+spread*sin(a)
      air[i++]=lift
      air[i++]=e.vz*carry+spread*cos(a)
      air[i++]=lift*.204+.063
      air[i++]=.00193+.00647*r()**2
      air[i++]=.48+.441*r()
      air[i++]=r()
      air[i]=0
    }
  }
  return n
}

export function waterImpulses(s,sources,dt){
  if(!dt||!s.moments?.length)return
  for(let i=s.moments.length-1;i>=0;i--){
    const e=s.moments[i]
    const age=s.elapsed-e.at
    if(age>.51)break
    if(age<0||e.kind!=='plunge'&&e.kind!=='breach')continue
    const entry=e.kind==='plunge',end=entry?.218:.346
    if(age-dt>end)continue
    const k=.59+.41*e.force
    const span=max(.01,hypot(e.vx,e.vz))
    const u=e.vx/span,v=e.vz/span
    const a=max(0,age-dt),b=min(end,age)
    const ahead=t=>span*(entry?.29:.45)*(1-Math.exp(-7*t))/7
    const l=ahead(a),m=ahead(b)
    const force=k*(1-smooth(end*.19,end,b))
    const patch=(w,strength,foam,left,right,side)=>{
      sources.push({kind:e.kind,side,width:w,amplitude:strength*force,foam:foam*force,
        x:e.x+u*m-v*right,z:e.z+v*m+u*right,
        fromX:e.x+u*l-v*left,fromZ:e.z+v*l+u*left})
    }
    patch(.286+.934*b,entry?4.73:5.23,1,0,0,0)
    for(const side of [-1,1]){
      patch(.128+.41*b,entry?2.71:3.52,.76,side*(.179+2.78*a),side*(.179+2.78*b),side*.354)
    }
  }
}

// One shared clock per burst. A dense meniscus pulls apart into two
// wind-sheared jets. Large drops carry much further than fine spray.
export function burst(air,first,slots,offset,e,when){
  const r=random(1943+e.id*63193)
  let n=0
  const push=(x,y,z,birth,vx,vy,vz,life,width,alpha,seed,kind)=>{
    let j=first+((offset+n++)%slots)*12
    air[j++]=x;air[j++]=y;air[j++]=z;air[j++]=when+birth
    air[j++]=vx;air[j++]=vy;air[j++]=vz;air[j++]=life
    air[j++]=width;air[j++]=alpha;air[j++]=seed;air[j]=kind
  }
  const entry=e.kind==='plunge'
  const speed=max(.1,hypot(e.vx,e.vz))
  const u=e.vx/speed,v=e.vz/speed
  const k=.641+.359*e.force
  const salt=r()
  for(let band=0;band<3;band++)for(let arc=0;arc<72;arc++){
    push(e.x,.005,e.z,-.027,u,k*(entry?1.056:1.543),v,.62,arc,band,salt,-3)
  }
  // Break the lip into unequal fingers. Their individual drops
  // begin on the same patch with correlated velocity. A sheared
  // filament comes apart from its fast end, not as a solid cone.
  const total=entry?796:1316
  let i=0
  const lip=entry?0:min(1,max(0,e.vy)*.081)
  // The running edges of water pulled out on either side of the breast.
  // Each has seven joined patches and a fast crest which fragments first.
  const strands=entry?22:42
  for(let j=0;j<strands;j++){
    const side=j%2?1:-1
    const q=r(),depth=r(),h=r(),seed=r()
    const along=.393*depth-.191
    const away=side*(.056+.154*q)
    const x=e.x+u*along-v*away,z=e.z+v*along+u*away
    const outward=side*(.819+4.147*q)
    const carry=speed*(entry?.04+.209*depth:.14+.473*depth)
    const lift=k*(entry?1.6+4.23*h:2.58+(2.19+5.21*lip)*h)
    const birth=(entry?-.019:-.032)+.028*r()+.053*r()**4
    const width=.042+.084*r()**1.14
    for(let band=0;band<7;band++,i++){
      push(x,.019,z,birth,u*carry-v*outward,lift,v*carry+u*outward,
        .278,band,width,seed,-4)
    }
    // Beads pull away from the free edge.
    for(let b=0;b<7;b++,i++){
      const pull=.917+.317*r()
      push(x+width*(r()-.5),.018,z+width*(r()-.5),birth+.012*(r()-.5),
        (u*carry-v*outward)*pull+.817*(r()-.5),lift*pull+.643*(r()-.5),
        (v*carry+u*outward)*pull+.817*(r()-.5),min(1.23,lift*.216+.104),
        .00131+.00337*r()**2,.764+.221*r(),r(),0)
    }
  }
  while(i<total){
    const count=min(total-i,4+floor(r()*15))
    const side=r()>.5?1:-1
    const s=r()
    const a=side*(.094+.198*s)
    const near=r()
    const along=.453*near-.268
    const neck=r()
    const ripple=.57*sin(19.67*s+salt)+.43*cos(13.71*along+4.38*side+salt)
    const flight=speed*(entry?.043+.287*near:.096+.842*near**1.34)
    const lateral=side*(1.14+4.69*s+.319*r()+.537*ripple)
    const upward=k*(entry?1.31+4.37*neck**1.71:2.08+(.78+.229*ripple)*neck*(3.35+5.27*lip))
    const scatter=r()*.134+.031
    const stamp=.021*r()-.031+.084*r()**3
    const water=.362+.638*r()
    for(let j=0;j<count;j++,i++){
      const h=(j+.336+.387*r())/count
      const fan=scatter*(.381+h)
      const w=a+fan*(r()-.5)
      const reach=along+.029*h+(r()-.5)*fan
      const x=e.x+u*reach-v*w
      const z=e.z+v*reach+u*w
      const yaw=lateral*(.37+.818*h)+.77*(r()-.5)
      const carry=flight*(.691+.491*h)+.947*(r()-.5)
      const vy=upward*(.417+.832*h)+.91*(r()-.5)
      const t=stamp+.029*(1.-h)+.013*(r()-.5)
      const mist=i%8===0&&vy<7.7
      const radius=mist?.039+.086*r():.00106+(.00263+.00493*water)*r()**2.36
      const alpha=mist?.089+.051*water:.586+.391*r()
      const life=mist?.247:min(1.23,vy*.196+.139)
      push(x,.013+.034*r(),z,t,u*carry-v*yaw,vy,v*carry+u*yaw,life,radius,alpha,r(),mist?-2:0)
    }
  }
  // Air drawn down behind the breast in the first pocket of white water.
  if(entry)for(let i=0;i<327;i++){
    const angle=r()*6.2831853
    const rad=.054+.384*r()
    const travel=2.6+6.38*r()
    const forward=1.17+speed*.61*r()
    const lateral=(r()-.5)*4.1
    push(e.x+rad*sin(angle),-.025-r()*.21,e.z+rad*cos(angle),r()*.099-.012,
      u*forward-v*lateral,-travel,v*forward+u*lateral,.396+r()*.487,.002+.022*r()**3,.429+.517*r(),r(),7)
  }
  return n
}

// The rising crown and wrists can be above the surface for several
// frames before the whole body is clear. Sample the same three points
// as the pressure solver. Interpolate the crossing in world space, so
// neither camera motion nor the next wing beat can drag the spray.
const riseSites=[[57,0,.083,-.297],[6,-.444,.034,-.141],[31,.444,.034,-.141]]
export function risingLip(){
  const last=new Float64Array(9)
  let previous=-1,stamp=-1
  return function emerge(air,first,slots,offset,s,now,dt,m){
    if(!m||dt<=0||dt>.117||!s.plunge||s.vy<1.42||s.p.y< -1.24||s.p.y>.81){
      if(dt!==0)previous=-1
      return 0
    }
    const step=now-previous
    const prior=previous>=0&&step>.0&&step<.131&&Math.abs(s.elapsed-stamp-step)<.008
    previous=now;stamp=s.elapsed
    let n=0
    for(let j=0;j<3;j++){
      const [joint,px,py,pz]=riseSites[j],k=joint*16
      const x=m[k]*px+m[k+4]*py+m[k+8]*pz+m[k+12]
      const y=m[k+1]*px+m[k+5]*py+m[k+9]*pz+m[k+13]
      const z=m[k+2]*px+m[k+6]*py+m[k+10]*pz+m[k+14]
      const ax=last[3*j],ay=last[3*j+1],az=last[3*j+2]
      last[3*j]=x;last[3*j+1]=y;last[3*j+2]=z
      const edge=-.021
      if(!prior||ay>=edge||y<edge||y-ay<.001||y-ay>2.9)continue
      const h=(y-edge)/(y-ay)
      const vx=(x-ax)/step,vy=(y-ay)/step,vz=(z-az)/step
      const speed=hypot(vx,vz)
      if(vy<1.32||speed>51||speed<.413)continue
      let origin=s.lastPlunge
      if(!origin&&s.moments){
        for(let k=s.moments.length-1;k>=0;k--){
          if(s.moments[k].kind==='plunge'){origin=s.moments[k];break}
        }
      }
      const patch={x:x+(ax-x)*h,z:z+(az-z)*h,when:now-step*h,
        vx,vy:min(17,vy),vz,side:j===0?0:j===1?-1:1,id:origin?.id||0}
      n+=peelLip(air,first,slots,offset+n,patch)
    }
    return n
  }
}
function peelLip(air,first,slots,offset,patch){
  const {x,z,when,vx,vy,vz,side,id}=patch
  const dice=random(73397+id*78729+17449*side)
  const forward=hypot(vx,vz)
  const u=vx/forward,v=vz/forward
  const amount=min(1,vy*.104)
  let n=0
  function record(x,z,t,a,b,c,life,w,s,seed,kind){
    let k=first+((offset+n++)%slots)*12
    air[k++]=x;air[k++]=.013;air[k++]=z;air[k++]=when+t
    air[k++]=u*a-v*b;air[k++]=c;air[k++]=v*a+u*b;air[k++]=life
    air[k++]=w;air[k++]=s;air[k++]=seed;air[k]=kind
  }
  const fingers=side?15:11
  for(let j=0;j<fingers;j++){
    const sign=side||(j%2===0?-1:1)
    const phase=dice()
    const along=side?(dice()-.467)*.151:.007+.107*dice()
    const across=side?sign*(phase-.46)*.324:sign*(.036+.081*phase)
    const a=x+along*u-across*v,b=z+along*v+across*u
    const speed=(side?.268+.511*dice():.58+.321*dice())*forward
    const out=sign*(1.03+phase*4.28)*(.38+.619*amount)
    const lift=(.236+.323*dice())*vy
    const birth=-.011+.023*dice()**2
    const w=.037+.067*dice(),salt=dice()
    for(let strip=0;strip<7;strip++)
      record(a,b,birth,speed,out,lift,.266,strip,w,salt,-4)
    for(let i=0;i<10;i++){
      const fast=.657+.691*dice(),mist=i===0
      const radius=mist?.039+.061*dice():.00127+.00486*dice()**2.51
      const alpha=mist?.123:.617+.379*dice()
      record(a+(dice()-.5)*w,b+(dice()-.5)*w,birth-.006+.019*dice(),
        speed*fast+1.17*(dice()-.5),out*fast+1.12*(dice()-.5),lift*fast+.76*(dice()-.5),
        mist?.169:min(.746,.163+.166*lift),radius,alpha*amount,dice(),mist?-2:0)
    }
  }
  return n
}

// Bubbles peel from the moving tips and the tail. The bird outruns
// the trail while the two rows slowly diverge and rise under buoyancy.
// Use a fixed birth clock for soft particles and beads in slow motion.
export function airTrail(air,first,slots,offset,s,now,dt,tips){
  if(dt<=0||dt>.17||!s.plunge&&!s.breach)return 0
  const epoch=90
  const last=floor(s.elapsed*epoch+1e-6)
  const start=floor((s.elapsed-dt)*epoch+1e-6)
  let n=0
  const h=max(.1,hypot(s.vx,s.vz))
  const u=s.vx/h,v=s.vz/h
  const bubbles=s.depth>.033
  const strength=s.breach||0
  const count=bubbles?11:strength>.079?Math.ceil(8*strength*strength):0
  if(!count)return 0
  for(let tick=start+1;tick<=last;tick++){
    const r=random(28921+tick*211)
    for(let j=0;j<count;j++){
      const side=j%2?1:-1
      const age=max(0,s.elapsed-tick/epoch+r()/epoch)
      const drop=(s.elapsed-age)*7
      const dense=bubbles&&j===0
      const tip=tips?.[j%2]
      const span=side*(.118+.252*r())
      const across=side*(.53+2.43*r())
      const carry=bubbles?.14+.26*r():.43+.514*r()
      const tipWeight=tip&&!bubbles?.756+.233*r():0
      const px=s.p.x-u*(.146+.259*r())-v*span
      const pz=s.p.z-v*(.146+.259*r())+u*span
      let x=px,y=s.p.y+(r()-.5)*.142,z=pz
      if(tipWeight){
        x+=(tip.x-x)*tipWeight
        y+=(tip.y-y)*tipWeight
        z+=(tip.z-z)*tipWeight
      }
      let k=first+((offset+n++)%slots)*12
      air[k++]=x-s.vx*age
      air[k++]=y-s.vy*age
      air[k++]=z-s.vz*age
      air[k++]=now-age
      air[k++]=s.vx*carry-v*across
      air[k++]=s.vy*carry+(bubbles?.31+r()*.75:-1.27+2.13*r()+.74*sin(drop))
      air[k++]=s.vz*carry+u*across
      air[k++]=bubbles?.336+.41*r():.29+.537*r()
      air[k++]=dense?.016+.033*r():.00167+(bubbles?.0124:.0062)*r()**2
      air[k++]=dense?.285:.43+.496*r()
      air[k++]=r()
      air[k]=bubbles?7:0
    }
  }
  return n
}
