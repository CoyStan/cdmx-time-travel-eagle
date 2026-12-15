// Read the time remaining to a walker, the moving load and the actual
// body/wrist clearances on a normal departure. Coordinates are metres.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const folder=process.env.BASE||'.'
const lib=path=>import(pathToFileURL(resolve(folder,path)))
const {field,flights}=await lib('scripts/flight-lines.mjs')
const {burden}=await lib('src/native/loads.js')
const {stature}=await lib('src/native/clearance.js')
const {sin,cos,hypot,min,max}=Math
const world=field()
const n=x=>typeof x==='number'?Math.round(1000*x)/1000:x
for(const spec of process.argv.slice(2)){
  const [name,at=3,person=-1,begin=0,end=3,every=3,offset=0,yaw=0,boost=0,alt=0,rate=60]=spec.split(',').map((v,i)=>i?Number(v):v)
  const f=flights[name],start=[...f.start]
  start[0]+=cos(start[3])*offset;start[2]-=sin(start[3])*offset;start[1]+=alt;start[3]+=yaw;start[4]+=boost
  const a=[...world.life.people,...world.life.riders,...world.life.boats].find(p=>p?.id===person)
  if(a)console.log(spec,'actor',a.kind,a.job,'size',n(a.size),n(a.width),a.lane?.bridge?'bridge':'walker')
  else console.log(spec)
  let j=0
  const result=world.run({start,plunge:true,input:f.input,at,fps:rate,duration:end,after(s,{pilot,city}){
    if(s.elapsed<begin||j++%every)return
    const p=s.p
    const {vx,vy,vz,elapsed:t}=s
    const v=max(1,hypot(vx,vz))
    const row={t,x:p.x,y:p.y,z:p.z,s:s.speed,vy,goal:s.groundLine,pull:s.pull,cl:s.liftG,
      ceiling:s.ceiling<100?s.ceiling:0,area:s.wingArea,stroke:s.strokePower,tuck:s.tuck,L:s.gapLeft,R:s.gapRight,wing:s.wingHits}
    if(process.env.YAW){
      for(const k of Object.keys(row))if(!['t','x','y','z','s','tuck'].includes(k))delete row[k]
      const track=Math.atan2(-s.vx,-s.vz)
      Object.assign(row,{head:s.yaw,track,spin:s.yawRate,turn:s.turn,brace:s.braceTurn,thread:s.threadTurn,
        roll:s.bank,L:s.gapLeft,R:s.gapRight,post:s.hitCount})
    }
    if(process.env.POST){
      row.compress=s.compress
      const posts=[]
      for(const o of pilot.world.list){
        if(o.kind!=='post'&&o.kind!=='trunk')continue
        const x=o.x-p.x,z=o.z-p.z,when=(x*vx+z*vz)/(v*v)
        const side=(z*vx-x*vz)/v
        if(when<-.13||when>.76||Math.abs(side)>1.95)continue
        const gap=Math.abs(side)-max(o.w,o.d)
        posts.push([o.kind[0],o.x,o.z,o.lo,o.hi,when,side,gap].map(n).join('/'))
      }
      row.near=posts.join(' ')
    }
    if(a){
      const dx=a.drawX-p.x,dz=a.drawZ-p.z
      const x=vx-a.flowX,z=vz-a.flowZ,ts=(dx*x+dz*z)/(x*x+z*z)
      const side=(dz*x-dx*z)/hypot(x,z)
      const b=burden(a),hi=a.y+stature(a),load=b?.high??0
      const away=(dz*vx-dx*vz)/v
      const dy=p.y-hi
      Object.assign(row,{active:+city.nearby.includes(a),ts,side,away,hi,load,dy,over:load?p.y-load:0,dist:a.disturbance,flow:a.flowX,svx:a.svx})
    }
    if(process.env.RIG){
      const rig=pilot.world.rig
      let l=9,r=9,lo=9,hi=-9
      for(let i=0;i<rig.length;i+=3){
        const v=rig[i]*cos(s.yaw)-rig[i+2]*sin(s.yaw)
        lo=min(lo,v);hi=max(hi,v)
        if(i<rig.length/2)l=min(l,p.y+rig[i+1])
        else r=min(r,p.y+rig[i+1])
      }
      Object.assign(row,{lo,outer:hi,l,r,ckL:s.checkLeft,ckR:s.checkRight,wingDip:s.wingDip})
    }
    if(j===1)console.log(Object.keys(row).join(' '))
    console.log(Object.values(row).map(n).join(' '))
  }})
  console.log(result.events.map(e=>[e.kind,e.actor??e.surface??'',e.load?'load':'',n(e.at),e.side??'',n(e.x),n(e.y),n(e.z)].join(' ')).join('\n'))
}
