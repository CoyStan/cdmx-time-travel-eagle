import {reeds} from './cane.js'
import {flotsam} from './flotsam.js'
import {windowDraught} from './window-draught.js'
// The flowers are visible before a lock. A cane remains on the canoe
// after the transfer. Animate directly from flight time so paused, slow
// and rewound shots agree with the gesture and individual toes.
import {smooth} from './math.js'
import {sprig} from './sprigs.js'
import {trailing,petal} from './flower-skip.js'
const {sin,cos,hypot,max,min,PI}=Math
const LIVE=19
const blooms='courts_plucked_flowers',pole='courts_plucked_reed',cloth='courts_plucked_sash',flake='courts_plucked_petal'
const red=0xf64e21,fringe=0xffc950
const colors=[0xff7b19,0xffdab1,0xd73e11,0xffcc22,0xff9510,0xffe567]
const mix=(a,b,t)=>a+(b-a)*t
export function favours(scene,city,eagle){
  const debris=flotsam(scene)
  if(!scene.pack.models[blooms])return debris
  for(const [name,n] of [[blooms,164],[pole,164],[cloth,48],[flake,416]]){
    scene.pack.models[name].passMask|=LIVE
    scene.reserve(name,n)
  }
  const {place,align}=scene,point={}
  const drape=windowDraught(scene,city)
  const screens=reeds(scene,city)
  function rotate(tag,x,y,z,yaw,pitch,roll,size,color){
    const i=place(tag,x,y,z,0,size,size,size,color,67,LIVE)
    const c=cos(yaw),s=sin(yaw),u=sin(pitch),v=cos(pitch),a=cos(roll)*size,b=sin(roll)*size
    align(i,c*a+s*u*b,v*b,-s*a+c*u*b,-c*b+s*u*a,v*a,s*b+c*u*a,s*v*size,-u*size,c*v*size)
  }
  function sash(x,y,z,yaw,time,swing,width,length,color){
    const c=cos(yaw),s=sin(yaw)
    const ox=x,oy=y,oz=z
    for(let j=1;j<=8;j++){
      const f=j/8,a=f*8-time*31
      const u=f*length,v=u*(.083*sin(a)+.149*swing)
      const p=ox+c*v+u*s,d=oz-s*v+u*c,h=oy-u*(.034+.102*(1-f)+.128*sin(a*.697))
      const dx=p-x,dy=h-y,dz=d-z
      const roll=1.36*sin(a*.407)+.48*swing
      const w=width*(1-.24*f*f)
      const ax=c*cos(roll),ay=sin(roll),az=-s*cos(roll)
      const l=1/max(.01,hypot(dx,dy,dz))
      const i=place(cloth,x,y,z,0,1,1,1,j<3?fringe:color,25,LIVE)
      align(i,ax*w,ay*w,az*w,(dy*az-dz*ay)*l,(dz*ax-dx*az)*l,(dx*ay-dy*ax)*l,dx*1.083,dy*1.083,dz*1.083)
      x=p;y=h;z=d
    }
  }
  function carried(s,e){
    const f=eagle.talons[e.foot],age=s.elapsed-e.at
    const a=smooth(-.007,.041,age)
    const x=mix(e.x,f.x,a),y=mix(e.y,f.y-.014,a),z=mix(e.z,f.z,a)
    const {bank,tilt,t,water}=trailing(s,e,f)
    rotate(blooms,x,y,z,s.yaw,tilt,bank,e.size,0xffffff)
    if(t>.045)for(const side of [-1,1]){
      sash(x,y-.017+water*.082,z,s.yaw,age,side,.049*e.size*t,t*e.size*(.67+.19*side),side>0?red:fringe)
    }
  }
  function scatter(s,e,drop){
    const age=s.elapsed-e.at
    if(age<0||age>1.73)return
    for(let i=0;i<(drop?39:27);i++){
      const p=(e.id??e.seed)*.386+2.4*i
      const begin=.023*(1+sin(6.016*p))
      const t=age-begin
      if(t<0||t>1.41+.267*sin(p))continue
      const drag=2.19+sin(p*4.78)
      const k=-Math.expm1(-drag*t)/drag
      const carry=drop?.876+.094*sin(p*7):.37+.276*sin(p*3.)
      const turn=1.33+1.83*cos(p*5)
      const x=e.x+cos(p)*(.072+k*turn)+k*e.vx*carry
      const z=e.z+sin(p)*(.072+k*turn)+k*e.vz*carry
      const y=e.y+.02+k*(2.3+2.57*sin(5.21*p)+carry*e.vy)-1.99*t*t
      if(y<.038)continue
      const size=e.size*(1.45+.481*sin(p*2))*smooth(1.61,.94,t)
      if(size<.074)continue
      rotate(flake,x,y,z,p+5.11*k,5.64*p+8*t,11.26*k-p,size,colors[i%colors.length])
    }
  }
  return function draw(s,camera){
    drape(s,camera)
    screens(s,camera)
    debris(s,camera)
    const eye=camera.position,focus=s.target
    const taken=s.taken
    let n=0
    const fleet=s.replay?.boats??city.boats
    if(fleet)for(const b of fleet){
      if(b.wreck)continue
      if((b.x-eye.x)**2+(b.z-eye.z)**2+(eye.y-1.6)**2>61*61&&b!==focus?.owner)continue
      const q=sprig(b,true,point)
      if(!q)continue
      const {x,y,z,a,size}=q
      const length=max(.18,y-(b.deck??(.32*size))+.036)
      const base=b.sprig?.pole??length
      if(base)place(pole,x,y-.08,z,a,size,base,size,0xffffff,68,LIVE)
      if(!taken?.has(b.id))place(blooms,x,y,z,a,size,size,size,0xffffff,68,LIVE)
      if(++n>=94)break
    }
    const near=city.sighted??city.nearby
    if(near)for(const p of near){
      if(taken?.has(p.id)||s.parcels?.has(p.id))continue
      const q=sprig(p,false,point)
      if(!q)continue
      const {x,y,z,a,size}=q
      // The tie is 226 mm above the top of the load. The cut stems
      // stop 154 mm below the tie. Sink a short, bound reed into the
      // centre of the load and overlap the stems inside the binding.
      // The reed comes out with the bunch. This keeps the surviving
      // load and the flinching shoulders free of loose poles.
      const sleeve=p.kind===0?.479:.607
      place(pole,x,y-.071*size,z,a,size*1.12,sleeve*size,size*1.12,0xbcb977,52,LIVE)
      place(blooms,x,y,z,a,size,size*1.07,size,0xffffff,52,LIVE)
      if(++n>=162)break
    }
    if(s.carry)carried(s,s.carry)
    if(s.loose)for(const e of s.loose)if(!e.release)scatter(s,e,true)
    if(s.petals){
      let count=0
      for(let j=s.petals.length-1;j>=0&&count<200;j--){
        const e=s.petals[j]
        if(s.elapsed-e.at>1.81)break
        for(let i=0;i<(e.release?68:5)&&count<200;i++){
          if(!petal(e,i,s.elapsed,point))continue
          const {x,y,z,yaw,pitch,roll,size}=point
          rotate(flake,x,y,z,yaw,pitch,roll,size,colors[(e.seed+i)%colors.length])
          count++
        }
      }
    }
    if(s.moments)for(let i=s.moments.length-1,count=0;i>=0;i--){
      const e=s.moments[i]
      if(s.elapsed-e.at>1.73)break
      if(e.kind==='snatch'){
        scatter(s,e,false)
        if(++count===3)break
      }
    }
  }
}
