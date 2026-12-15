// Follow individual skin supports once per force step. Each row is
// taken after joint rotation and compliance. Only the test wraps flex.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const {field,flights}=await import(pathToFileURL(resolve(process.env.BASE||'.','scripts/flight-lines.mjs')))
const {abs,cos,sin,hypot,max,min}=Math
const {run,pilot,eagle}=field()
const world=pilot.world,apply=world.flex,rig=world.rig
const last=rig.slice(),fmt=x=>typeof x==='number'?Math.round(1000*x)/1000:x
for(const spec of process.argv.slice(2)){
  const [name,extra=0,alt=0,from=0,to=4,fps=60,at=3,side=0,off=0,yaw=0]=spec.split(',').map((x,i)=>i?+x:x)
  const f=flights[name],start=[...f.start],seen=new Set()
  start[4]+=extra;start[1]+=alt;start[0]+=off*cos(start[3]);start[2]-=off*sin(start[3]);start[3]+=yaw
  console.log(spec)
  let caption=true
  world.flex=(s,dt)=>{
    apply(s,dt)
    if(s.elapsed>=from&&s.elapsed<=to){
      const {p}=s
      let reach=-2,far=0,peak=0,pos=0,tall=-2
      for(let i=0;i<rig.length;i+=3){
        const hand=i<rig.length/2?-1:1
        if(side&&hand!==side)continue
        const d=hand*(rig[i]*cos(s.yaw)-rig[i+2]*sin(s.yaw))
        if(d>reach){reach=d;far=i}
        tall=max(tall,rig[i+1])
        const v=hypot(last[i]-rig[i],last[i+1]-rig[i+1],last[i+2]-rig[i+2])/dt
        if(v>peak){peak=v;pos=i}
      }
      const obstacles=[]
      for(const o of world.list){
        if(o.lo>p.y+1.36||o.hi<p.y-1.36||o.x0>p.x+1.5||o.x1<p.x-1.5||o.z0>p.z+1.5||o.z1<p.z-1.5)continue
        const label=[o.kind,o.actor?.id??o.passenger?.id??o.craft?.id??[fmt(o.x),fmt(o.z)].join('/')].join('-')
        if(seen.has(label))continue
        seen.add(label)
        obstacles.push([label,o.lo,o.hi,o.x0,o.x1,o.z0,o.z1,+(o.yielding||0)].map(fmt).join(' '))
      }
      const id=i=>(i<rig.length/2?'L':'R')+((i%(rig.length/2))/3)
      const row={t:s.elapsed,x:p.x,y:p.y,z:p.z,vy:s.vy,tuck:s.tuck,goal:s.groundLine,cl:s.liftG,pow:s.strokePower,
        L:s.checkLeft,R:s.checkRight,span:reach,far:id(far),height:tall,peak,fast:id(pos),
        u:rig[pos],v:rig[pos+1],w:rig[pos+2],hit:s.wingHits}
      if(caption)console.log(Object.keys(row).join(' '))
      caption=false
      for(const x of obstacles)console.log('  ',x)
      console.log(Object.values(row).map(fmt).join(' '))
    }
    last.set(rig)
  }
  const r=run({start,input:f.input,at,duration:to+.019,fps,plunge:true})
  console.log(r.events.filter(e=>e.at>=from).map(e=>[e.kind,fmt(e.at),e.actor??e.surface??e.side].join('/')).join(' '))
}
world.flex=apply
