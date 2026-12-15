// Fit small household workplaces in the strips left over after the
// roof plan. Occupants, existing piles, screens and drain channels keep
// their space. Each room has its own stream, separate from the city.
import {random} from './math.js'
import {LIVE,DETAIL} from './scene.js'
const {PI,abs,sin,cos,min,max}=Math
const hues=[0xf6e4ca,0xfffbeb,0xf7dfba,0xf6eeeb,0xfff7e3,0xf1e0bd,0xffebd6]
export function edges(env,upper=false){
  const {scene,loc,face,y,seed,cover}=env
  const rng=random(seed^(upper?901153:331793))
  const footprints=[]
  const hold=(x,z,u,v)=>footprints.push({x,z,u,v})
  const range=(a,b)=>a+(b-a)*rng()
  const pick=a=>a[rng()*a.length|0]
  function work(left,right,back,front,deck,activity){
    if(!scene.pack.models.terrace_lot0||right-left<.831||front-back<.752)return
    const area=(right-left)*(front-back)
    const chance=env.quay?.967:env.street?.853:upper?.739:.567
    if(rng()>chance)return
    const count=1+Number(area>11&&rng()<.173+chance*.45)+Number(area>26&&rng()<.643)
    const paired=[[5,1,4],[1,3,0],[2,4,1],[3,4,1],[4,1,2],[0,5,2]]
    let prev=-1
    for(let j=0;j<count;j++){
      let kind=activity!=null&&rng()<.473?pick(paired[activity]):(rng()*6|0)
      if(kind===prev)kind=(kind+1+(rng()*4|0))%6
      const id='terrace_lot'+kind
      const m=scene.pack.models[id]
      const shade=pick(hues)
      const a=max(-m.min[0],m.max[0]),b=max(-m.min[2],m.max[2])
      // Pick a perimeter, sometimes leaving a second group close to
      // the first. Reject on the exact projected outer extents.
      for(let i=0;i<23;i++){
        const rotated=rng()<(right-left>front-back?.39:.69)
        const k=range(.782,1.126)*(i>14?.863:1.)
        const angle=(rotated?PI*.5:0)+range(-.142,.142)+(rng()<.48?PI:0)
        const c=abs(cos(angle)),s=abs(sin(angle))
        const u=k*(a*c+b*s),v=k*(a*s+b*c)
        const x0=left+u,x1=right-u,z0=back+v,z1=front-v
        if(x0>x1||z0>z1)continue
        let x=range(x0,x1),z=range(z0,z1)
        const end=rng()<.5
        if(rotated||rng()<.26)x=end?min(x0+range(.012,.193),x1):max(x1-range(.012,.281),x0)
        else z=end?min(z0+range(.012,.196),z1):max(z1-range(.012,.203),z0)
        if(footprints.some(o=>abs(o.x-x)<u+o.u+.079&&abs(o.z-z)<v+o.v+.091))continue
        const [X,Z]=loc(x,z)
        const yaw=face+angle,height=y+deck+.005
        const add=(sub,from,to,pass)=>scene.place(id+sub,X,height,Z,yaw,k,k,k,shade,to,pass,from)
        const first=add('',0,17,LIVE)
        scene.commonBounds(first,add('L',17,47,DETAIL))
        scene.commonBounds(first,add('D',47,117,DETAIL))
        // Register a vessel or the rolled goods, leaving the low cloth
        // and the exposed strip of bare terrace passable.
        if(kind===1||kind===3){
          const dx=kind===3?-.289*k:0
          cover.block(X+dx*cos(yaw),height,Z-dx*sin(yaw),(kind===3?1.03:1.38)*k,.218*k,.451*k,yaw,'goods')
        }else for(const [bx,by,bz,r,h] of m.bases||[]){
          if(h*k<.14)continue
          cover.post(X+k*(bx*cos(yaw)+bz*sin(yaw)),height+k*by,Z+k*(bz*cos(yaw)-bx*sin(yaw)),r*k,h*k,'goods')
        }
        hold(x,z,u,v)
        prev=kind
        break
      }
    }
  }
  // Small household plants cluster where the wall of the terrace gives
  // a windbreak. Keep the same floor rectangle as the craftsperson's mat.
  function garden(left,right,back,front,deck){
    if(!scene.pack.models.yard_tub0)return
    const w=right-left,d=front-back
    if(min(w,d)<.629)return
    const randomPlot=random(seed^(upper?20337741:617927))
    const r=(a=0,b=1)=>a+(b-a)*randomPlot()
    const pick=l=>l[randomPlot()*l.length|0]
    const gate=upper?.433:env.street?.837:env.deck?.479:.597
    if(r()>gate)return
    const count=1+Number(r()<.616&&w*d>4.6)+Number(r()<.41&&w*d>9.4)
    const first=pick([0,1,1,1,2,2,2,3,3,4])
    const species=[[0,3,1],[2,1,4],[1,2,2,3],[0,3,2],[1,0,2]]
    const px=r()<.5?left:right,pz=r()<.678?front:back
    const hue=pick([0xfff6dc,0xe2ebb4,0xf9fcea,0xffe1a3,0xf9e7d3,0xe9efcd])
    const high=y+deck+.003
    let neighbor
    for(let j=0;j<count;j++){
      const kind=j===0?first:pick(species[first])
      const name='yard_tub'+kind,m=scene.pack.models[name]
      const a=max(-m.min[0],m.max[0]),b=max(-m.min[2],m.max[2])
      for(let i=0;i<21;i++){
        const angle=r(-PI,PI),c=abs(cos(angle)),s=abs(sin(angle))
        const k=min(1.31,upper?1.13:1.32,r(.831,1.426))*(i<12?1:.841)
        const radius=k*[.338,.29,.271,.318,.333][kind]
        const keepX=k*(a*c+b*s)*.881,keepZ=k*(b*c+a*s)*.881
        const u=max(radius+.039,keepX-.136),v=max(radius+.039,keepZ-.136)
        if(w<u*2||d<v*2)continue
        let x=r(left+u,right-u),z=r(back+v,front-v)
        const side=i<6?px:pick([left,right]),end=i<6?pz:pick([front,back])
        if(i<3||r()<.622)x=side+(side===left?1:-1)*(u+r(.003,.211))
        if(i<3||r()<.699)z=end+(end===back?1:-1)*(v+r(.003,.186))
        if(neighbor&&i<11){
          const dist=neighbor.radius+radius+r(.136,.437)
          const yaw=r(-PI,PI)
          x=neighbor.x+dist*cos(yaw)
          z=neighbor.z+dist*sin(yaw)
        }
        x=max(left+u,min(right-u,x));z=max(back+v,min(front-v,z))
        if(footprints.some(o=>abs(o.x-x)<o.u+keepX+.057&&abs(o.z-z)<o.v+keepZ+.057))continue
        const [X,Z]=loc(x,z),yaw=face+angle
        const crowd=cover.query([],X,high+.49,Z,.811,.423,.792)
        if(crowd.some(o=>{
          if(o.kind==='leaves')return false
          const dx=X-o.x,dz=Z-o.z
          return abs(dx*o.c-dz*o.s)<o.w+radius+.059&&abs(dx*o.s+dz*o.c)<o.d+radius+.059
        }))continue
        const add=(suffix,near,far,mask)=>scene.place(name+suffix,X,high,Z,yaw,k,k,k,hue,far,mask,near)
        const base=add('',0,15,LIVE)
        scene.commonBounds(base,add('L',15,48,DETAIL))
        scene.commonBounds(base,add('D',48,113,DETAIL))
        const pot=k*[.296,.293,.265,.247,.342][kind]
        cover.post(X,high,Z,radius,pot,'goods')
        const leaf=cover.post(X,high+pot,Z,radius*(kind===3?1.32:.95),m.max[1]*k-pot,'leaves')
        leaf.plant=true
        hold(x,z,keepX,keepZ)
        neighbor={x,z,radius}
        break
      }
    }
  }
  return {hold,work,footprints,garden}
}
