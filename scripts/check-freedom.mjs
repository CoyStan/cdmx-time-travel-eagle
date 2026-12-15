// Open flight stress tests. The launch and all holds are fixed before
// departure. No feedback, correction or retries when the street closes.
import {field} from './flight-lines.mjs'
import {courses,launches} from '../src/native/courses.js'
import {random,V3} from '../src/native/math.js'
import {fileURLToPath} from 'node:url'
import {appendFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {sin,cos,hypot,PI,abs,min,max,sqrt}=Math
const fixed=x=>+x.toFixed(4)

export function starts(world){
  const {walks,canals,markets,bridges}=world.city
  const streets=[]
  for(const [x,z,X,Z] of walks){
    if(!Number.isFinite(X+Z+x+z)||hypot(x,z)>740||hypot(X-x,Z-z)<16)continue
    streets.push([x,3.86,z,Math.atan2(x-X,z-Z),22])
  }
  const sky=[...Object.values(launches),...courses.filter(c=>!c.opening).map(c=>c.start)]
  const water=[]
  for(const [x,z,X,Z] of canals){
    if(!Number.isFinite(x+z+X+Z)||hypot(x,z)>735||hypot(X-x,Z-z)<18)continue
    water.push([x,1.75,z,Math.atan2(x-X,z-Z),23])
  }
  for(const b of bridges){
    const x=b.x+(b.rot?17:0),z=b.z+(b.rot?0:17)
    if(hypot(x,z)<790)water.push([x,1.7,z,b.rot?PI/2:0,24])
  }
  const stalls=markets.filter(([x,z])=>hypot(x,z)<760).map(([x,z])=>[x,4,z,0,19])
  const land=[]
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const x=i*135+35,z=j*135+35
    if(hypot(x,z)<742)land.push([x,9,z,0,25])
  }
  return {streets,water,stalls,sky,land}
}

export function scenario(set,i){
  const rng=random(558215+i*697767)
  const pick=a=>a[Math.floor(rng()*a.length)]
  const target=['streets','sky','water','land','stalls','water','streets','land'][i%8]
  const [x,y,z,yaw,speed=20]=pick(set[target])
  const open=target==='land'||target==='stalls'
  const reverse=rng()<.5&&target==='streets'
  const a=yaw+(open?rng()*PI*2:(reverse?PI:0)+(rng()-.5)*.44)
  const start=[x,y+.65*rng(),z,a,speed+(rng()-.5)*11]
  const at=rng()*312
  const period=.298+rng()*1.15,wait=.057+1.07*rng()
  const duration=4.17+rng()*1.82,sign=rng()<.5?1:-1
  const invert=rng()<.71,tuck=rng()<.36,down=rng()<.49,dive=target==='water'&&rng()<.5
  const brake=rng()<.247,soar=rng()<.34
  const input=t=>{
    const step=Math.floor((t-wait)/period)
    return {stoop:!down||t<.61||t>2.91,vertical:down&&t<2.91?-1:0,
      steer:step<0||t>duration-1.85?0:sign*((invert&&step%2)?-1:1),
      tuck:tuck&&t<duration-1.54,brake:brake&&t>wait&&t<wait+.57,
      soar:soar&&t>duration-1.45,plunge:dive&&t<1.91}
  }
  return {start,duration,at,plunge:true,input,target,i}
}

// Distances inside a hard volume at breast or lens. Use the uninflated
// dimensions, independently of the sweep's margin and entry tests.
function penetration(o,p){
  const v=p.y-o.lo,h=o.hi-p.y
  if(v<=0||h<=0)return 0
  const x=p.x-o.x,z=p.z-o.z,u=abs(x*o.c-z*o.s),w=abs(x*o.s+z*o.c)
  if(o.round)return min(v,h,(1-hypot(u/o.w,w/o.d))*min(o.w,o.d))
  return min(v,h,o.w-u-(o.leanX||0)*v,o.d-w-(o.leanZ||0)*v)
}
export function measure(world,spec,fps=30,detail){
  const {camera,pilot}=world
  const prev=new V3(),dir=new V3(),old=new V3()
  let frames=0,blocked=0,slow=0,snag=0,cropped=0,penetrated=0,view=0,velocity=0,turn=0,unsafe=0
  let low=0,dist=0,hits=0,wing=0,minArm=1,depth=0,viewDepth=0
  let stuck=0,unseen=0
  const body=[],wings=[]
  const tr=world.run({...spec,fps,after(s){
    const p=s.p,eye=camera.position
    const h=hypot(s.vx,s.vz)
    camera.update();camera.getWorldDirection(dir)
    if(frames>0){
      velocity=max(velocity,prev.distanceTo(eye)*fps)
      turn=max(turn,dir.distanceTo(old)*fps)
    }
    prev.copy(eye);old.copy(dir)
    if(s.arm<.5)blocked++
    minArm=min(minArm,s.arm)
    let skin=0,lens=0,extent=0
    for(const o of pilot.world.list){
      if(o.kind==='leaves'||o.kind==='cloth'||o.kind==='paddler'||o.kind==='crowd')continue
      skin=max(skin,penetration(o,p))
      lens=max(lens,penetration(o,eye))
    }
    const rig=pilot.world.rig,m=camera.matrix
    for(let i=0;i<rig.length;i+=3){
      const x=p.x+rig[i],y=p.y+rig[i+1],z=p.z+rig[i+2]
      const w=m[3]*x+m[7]*y+m[11]*z+m[15]
      const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13]
      extent=max(extent,w<=.01?99:max(abs(u),abs(v))/w)
    }
    if(extent>1)cropped++
    if(skin>.004)penetrated++
    if(lens>.004)view++
    depth=max(depth,skin);viewDepth=max(viewDepth,lens)
    if(s.hitCount!==hits){
      hits=s.hitCount
      const b=s.lastHit
      body.push({at:fixed(b.at),kind:b.kind,angle:fixed(b.closing/b.speed),loss:fixed(1-b.after/b.speed),
        before:fixed(b.speed),after:fixed(b.after)})
    }
    if(s.wingHits!==wing){
      wing=s.wingHits
      const b=s.lastWing
      wings.push({at:fixed(b.at),kind:b.kind,force:b.force,loss:b.loss})
    }
    for(const e of body)if(e.later==null&&s.elapsed-e.at>=1.5)e.later=fixed(h)
    if(s.speed<8)slow++
    stuck=h<6.4?stuck+1:0;snag=max(snag,stuck)
    unseen=extent>1||lens>.01?unseen+1:0;unsafe=max(unsafe,unseen)
    if(s.altitude<2.6&&h>14)low++
    frames++
    dist+=h/fps
    assert.ok(Number.isFinite(dist+extent+velocity+s.speed+s.p.y+turn))
    detail?.({s,eye,skin,lens,extent})
  }})
  return {i:spec.i,place:spec.target,fps,start:spec.start.map(fixed),at:fixed(spec.at),frames,low,dist:fixed(dist),
    end:fixed(tr.end),slow,snag:fixed(snag/fps),blocked,minArm:fixed(minArm),cropped,unsafe:fixed(unsafe/fps),
    penetrated,depth:fixed(depth),view,viewDepth:fixed(viewDepth),velocity:fixed(velocity),turn:fixed(turn),hits,wing,
    people:tr.contacts,brush:tr.brush,body,wings}
}
export function stats(a){
  const sum=k=>a.reduce((n,q)=>n+q[k],0)
  const count=k=>a.filter(q=>q[k]>0).length
  const peak=k=>fixed(max(...a.map(q=>q[k])))
  const hard=a.flatMap(q=>q.body).filter(q=>q.angle>.74&&q.later!=null)
  return {n:a.length,frames:sum('frames'),speed:fixed(sum('dist')/a.reduce((z,v)=>z+v.frames/v.fps,0)),
    low:fixed(sum('low')/sum('frames')),body:sum('hits'),wings:sum('wing'),people:sum('people'),brush:sum('brush'),
    collisions:count('hits'),multiple:a.filter(q=>q.hits>1).length,slow:sum('slow'),stuck:peak('snag'),
    hard:hard.length,slowAfter:hard.filter(q=>q.later<10).length,
    penetrated:[count('penetrated'),sum('penetrated'),peak('depth')],lens:[count('view'),sum('view'),peak('viewDepth')],
    cropped:[count('cropped'),sum('cropped')],maxBlind:peak('unsafe'),fastestEye:peak('velocity'),spin:peak('turn')}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [file,n='120',seed='0',rate='30']=process.argv.slice(2)
  if(n==='stats'){
    const all=readFileSync(file,'utf8').trim().split('\n').map(s=>JSON.parse(s))
    console.log(stats(all))
  }else{
    const w=field(),set=starts(w),all=[]
    console.log(Object.fromEntries(Object.entries(set).map(([k,v])=>[k,v.length])))
    const ids=seed.includes(',')?seed.split(',').map(Number):Array.from({length:Number(n)},(_,i)=>i+Number(seed))
    for(const id of ids){
      const q=measure(w,scenario(set,id),Number(rate))
      appendFileSync(file,JSON.stringify(q)+'\n',{flag:all.length?'a':'wx'})
      all.push(q)
      if(all.length%32===0)console.log(all.length+'/'+ids.length)
    }
    console.log(stats(all))
  }
}
