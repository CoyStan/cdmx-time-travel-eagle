import {overtake,breakAway} from './pursuit.js'
// Analytic paths for small formations over the lake. Each line gives a
// point of lowest passage, tangent, signed radius, ascent and timing.
// The same time and flight produce the same formation even on a seek.
import {random} from './math.js'
import {westernFlight,approach,disperse,calling} from './flush.js'
const {abs,cos,sin,atan2,sqrt,PI}=Math
const groups=[
  [ 2,10.94,240,-1.043, -71,16.83,3.68,10.21,5,0],
  [-46,17.8,178,-1.21, 82,7.8,6.,11.4,6,1],
  [  8,23.7,108,1.62,-132,5.7,5.1,12.6,7,0],
  [ 88,27.3,260,1.06, 162,11.,12.,11.4,9,1],
  [ 69,43.2,211,2.12, 170,18.2,12.,10.9,8,0],
  [-189,23.,148,-.91,-97,14.1,1.,9.7,4,0],
  [ 212,34.,-84,-1.36,87,18.,3.,12.1,7,1],
  [-316,47.,-128,.23,149,21.,7.,9.4,8,0],
  [ 109,22.,-282,2.61,-92,14.,17.,10.2,9,1],
  [-33,27.,380,2.83,151,19.,0.,11.3,8,0],
  [ 319,19.,163,.117,93,12.,10.,9.8,4,0],
  [-362,24.,307,-.78,-127,15.,7.1,10.,7,1],
  [ 181,39.,-390,2.47,-147,13.,7.6,11.,10,0]
]
// The outermost parties alternate between the open shallows and the
// outer shore. Their low pass stays outside the built island.
for(let i=0;i<17;i++){
  const a=i*2.39996+.136,r=894+63*sin(4.811*i)
  groups.push([r*cos(a),1.62+.7*cos(i*.87)+(i===11?5:0),r*sin(a),a+PI,-74-8*sin(i*4),32,7.88*i,10.5,5+i%8,i%2])
}
groups.push(westernFlight)
export function formation(lines=groups){
  const rng=random(951453)
  const fleet=[]
  for(const [x,y,z,dir,rise,ramp,time,speed,n,id] of lines){
    const radius=abs(rise)
    const sign=Math.sign(rise)
    const rate=speed/rise
    const cx=x-cos(dir)*rise,cz=z+sin(dir)*rise
    for(let j=0;j<n;j++){
      const rank=(j+1)>>1
      const across=rank*(1.413+rng()*.72)*(j%2?1:-1)
      const back=rank*(1.926+rng()*.912)+rng()*1.147
      const size=(.934+rng()*.171)*(id?.927:1.092)
      const seed=rng()*6.283
      const tint=.847+.23*rng()
      const motion=[0,0,0,0]
      const r=rise+across
      const h=y+rank*.296+.446*rng()
      const q={cx,cz,r,rise,rate,id,dir,ramp,radius,size,speed,motion,seed,height:h,order:j,shore:y>5,
        time:time+back/speed,roll:sign*atan2(speed*speed,9.81*radius),
        tint:[tint,tint,.997*tint],tag:'bank_flight'+id,group:fleet.length-j}
      fleet.push(q)
    }
  }
  return fleet
}
export function pathAt(q,t){
  const a=q.rate*(t-q.time)
  const cd=cos(q.dir+a),sd=sin(q.dir+a)
  const breeze=q.seed+.923*t
  const r=q.r+.63*sin(breeze*.576)+.417*sin(breeze*.377)
  q.x=q.cx+cd*r
  q.z=q.cz-sd*r
  q.y=q.height+q.ramp*(1.-cos(a))+.148*sin(breeze)+.136*sin(1.83*breeze)
  q.yaw=q.dir+a
  const m=q.motion
  // Integrate once per flying bird. Do not recompute the trigonometry
  // for every vertex in each depth, mirror and lighting pass.
  const frequency=16.83+2.34*sin(q.seed*3.88)
  const phase=t*frequency+q.seed*5.41
  let flap=Math.min(1,Math.max(0,(sin(t*1.344+q.seed)+.41*sin(.674*t+3*q.seed)+.69)/.83))
  flap=flap*flap*(3.-2.*flap)
  const beat=sin(phase),recover=cos(phase)
  m[0]=.137+flap*(.781*beat-.027)
  q.y-=.019*flap*sin(phase-.62)
  q.tint[0]=.781*frequency*flap*recover
  m[1]=-.128+flap*(.698*sin(phase-.691)-.661*beat-.333*recover-.031)
  m[2]=q.roll+.056*cos(.983*breeze)
  m[3]=r*q.rate/q.size
  return q
}
export function crossings(scene,mask,lines){
  if(!scene.pack.models.bank_flight0)return ()=>0
  const flock=formation(lines)
  for(const id of [0,1]){
    const name='bank_flight'+id
    scene.reserve(name,flock.filter(q=>q.id===id).length)
    // LOD bins inherit the master's mask even with no fixed placements.
    scene.pack.models[name].passMask|=mask
  }
  return (t,eye,state,active=false)=>{
    let shown=0,group=-1,alarm
    for(const q of flock){
      const x=q.cx-eye.x,z=q.cz-eye.z,range=q.radius+522
      if(x*x+z*z>range*range)continue
      pathAt(q,t)
      const range2=(q.x-eye.x)**2+(q.y-eye.y)**2+(q.z-eye.z)**2
      if(range2>455*455)continue
      if(state?.moments&&range2<240*240){
        if(group!==q.group){
          group=q.group
          alarm=calling(state,group)
        }
        if(active&&!alarm)alarm=approach(state,q,t)
        if(alarm){
          disperse(q,alarm,state.elapsed)
          if(active)overtake(state,q,alarm)
          breakAway(q,state,alarm)
        }
      }
      const {x:u,y,z:v,yaw,size}=q
      scene.place(q.tag,u,y,v,yaw,size,size,size,q.tint,450,mask,0,q.motion)
      shown++
    }
    return shown
  }
}
