// Numerical integration of a captured keyboard schedule. Uses no page,
// media or display. Match each logged body position before using the
// trace to diagnose a camera edge case.
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {field} from './flight-lines.mjs'
import {courses} from '../src/native/courses.js'

const w=field()
for(const filename of process.argv.slice(2)){
  const {samples,calls}=JSON.parse(readFileSync(filename))
  const name=filename.split('/').at(-1).split('.')[0]
  const course=courses.find(c=>c.key===name)
  const {camera,pilot,life,s}=w
  let time=3
  life.restart()
  life.update(time,0,camera,s,true)
  pilot.reset(...course.start)
  s.firstDive=!!course.plunge
  pilot.update(.016,time,{},false,0)
  life.update(time,0,camera,s)
  const keys=new Set(name==='sky'?[]:name==='quay'?['KeyE']:[])
  if(name!=='sky')keys.add('ShiftLeft')
  const p=s.p,rig=pilot.world.rig
  let index=0,peak=0,delta=0,prev,angle=0,clip=0,worst=0,side=0,up=0
  const heading=x=>Math.atan2(Math.sin(x),Math.cos(x))
  const records=[]
  for(const q of samples){
    const dt=q[2]
    while(index<calls.length&&calls[index][2]<s.elapsed+1e-7){
      const [key,action]=calls[index++]
      if(action==='down'){keys.add(key);if(key==='Space')pilot.beat()}
      else keys.delete(key)
    }
    const ctrl={steer:+keys.has('KeyD')-keys.has('KeyA'),vertical:+keys.has('KeyW')-keys.has('KeyS'),
      stoop:keys.has('ShiftLeft'),soar:keys.has('Space'),tuck:keys.has('KeyE')}
    time+=dt;pilot.update(dt,time,ctrl,true,0)
    life.update(time,dt,camera,s)
    delta=Math.max(delta,Math.hypot(p.x-q[3],p.y-q[4],p.z-q[5]))
    camera.update()
    const m=camera.matrix
    let left=1,right=-1,top=-1,bottom=1
    for(let i=0;i<rig.length;i+=3){
      const x=p.x+rig[i],y=p.y+rig[i+1],z=p.z+rig[i+2]
      const w=m[3]*x+m[7]*y+m[11]*z+m[15]
      const a=(m[0]*x+m[4]*y+m[8]*z+m[12])/w
      const b=(m[1]*x+m[5]*y+m[9]*z+m[13])/w
      left=Math.min(left,a);right=Math.max(right,a);top=Math.max(top,b);bottom=Math.min(bottom,b)
    }
    const ext=Math.max(-left,right,top,-bottom)
    if(ext>peak){peak=ext;worst=s.elapsed}
    side=Math.max(side,-left,right);up=Math.max(up,top,-bottom)
    if(ext>1)clip++
    if(prev){
      const rate=Math.abs(camera.rotation.x-prev.pitch)/dt
      angle=Math.max(angle,rate)

    }else prev={}
    prev.pitch=camera.rotation.x
    if(ext>.75||process.env.TRACE&&Math.abs(s.elapsed-Number(process.env.TRACE))<.25)
      records.push([s.elapsed,left,right,bottom,top,s.bank,s.glide,camera.rotation.x,s.arm,ext,q[16]])
  }
  console.log(filename,'max edge, t, x, y, cuts, pitch rad/s, position error',+peak.toFixed(4),+worst.toFixed(3),+side.toFixed(3),+up.toFixed(3),clip,+angle.toFixed(2),delta)
  if(process.env.TRACE)for(const x of records.filter(x=>Math.abs(x[0]-Number(process.env.TRACE))<.20))console.log(x.map(v=>+v.toFixed(3)).join(' '))
  if(!process.env.MEASURE){
    assert.ok(delta<.002,'body positions changed')
    assert.equal(clip,0,'wing support outside image')
  }
}
