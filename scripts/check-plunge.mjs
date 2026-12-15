// Vary input and city phase independently of the water solver. This
// includes late dives into traffic and bank approaches. Those can hit.
import {appendFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {field,flights} from './flight-lines.mjs'
import {trackHands} from './check-neighbourhood.mjs'
const {abs,max,min,hypot}=Math
const round=n=>Number(n.toFixed(5))
const out=process.argv[2]
const groups=process.argv.slice(3)
mkdirSync(out,{recursive:true})
const {run,pilot}=field(),hands=trackHands(pilot)
const rates=[24,30,45,50,60,75,90,100,120,144,165,240]
const results={}
function check(name,{start=flights.canal.start,at=3,fps=60,press=0,release=1.67,kick=release,steer=0,turn=1.39,end=1.586,mode=0,hold=false,duration=4.4}={}){
  const frames=max(duration,release+1.68)
  let peak=0,eye=0,below=0,air=0,deep=0,surface=0,changed=0,swimming=false,cropped=0,minArm=1
  let prev,camSpeed=0,passed=false
  const wash=new Map()
  const f=run({start,at,fps,duration:frames,mode,plunge:true,input:t=>({
    plunge:t>=press-1e-7&&(hold||t<release-1e-7),soar:!hold&&kick!==null&&t>=kick-1e-7&&t<kick+.117,
    stoop:press>0,steer:t>=turn-1e-7&&t<end-1e-7?steer:0
  }),after:(s,{pilot,camera})=>{
    if(!Number.isFinite(s.speed+s.tuck+s.p.y+s.bank+camera.position.y))throw Error('invalid '+name)
    const d=s.depth
    for(const b of s.hulls){
      if(!b.hull?.wash)continue
      const k=b.id
      if(!wash.has(k))wash.set(k,{id:k,moored:!!b.moored,kind:b.kind,first:round(s.elapsed),
        count:0,depth:0,heave:0,heel:0,trim:0,alarm:0,crew:0,seen:0})
      const w=wash.get(k)
      w.count=max(w.count,b.hull.waves.length)
      w.depth=max(w.depth,b.hull.waves.filter(e=>e.under).length)
      w.heave=max(w.heave,round(abs(b.tilt.heave)))
      w.heel=max(w.heel,round(abs(b.tilt.roll)*180/Math.PI))
      w.trim=max(w.trim,round(abs(b.tilt.pitch)*180/Math.PI))
      w.alarm=max(w.alarm,round(b.tilt.alarm))
      w.crew=max(w.crew,round(b.disturbance||0))
      if(b.tilt.alarm>.073)w.seen++
    }
    if(d>0){below++;deep=max(deep,d)}
    if(s.breach&&s.p.y>surface)surface=s.p.y
    if(s.waterRun&&s.skim>.01)throw Error('skim during submersion')
    if(!swimming&&d>.01)changed++
    swimming=d>.01
    if(camera.position.y<-.035)eye++
    if(!s.waterRun&&s.lastBreach)air++
    if(prev&&mode!==2)camSpeed=max(camSpeed,hypot(prev.x-camera.position.x,prev.y-camera.position.y,prev.z-camera.position.z)*fps)
    prev={...camera.position}
    if(mode===2)return
    camera.update()
    const {p}=s,rig=pilot.world.rig,m=camera.matrix
    let edge=0
    for(let j=0;j<rig.length;j+=3){
      const x=p.x+rig[j],y=p.y+rig[j+1],z=p.z+rig[j+2]
      const u=x*m[0]+y*m[4]+z*m[8]+m[12],v=x*m[1]+y*m[5]+z*m[9]+m[13],w=x*m[3]+y*m[7]+z*m[11]+m[15]
      edge=max(edge,abs(u/w),abs(v/w),w<0?4:0)
    }
    minArm=min(minArm,s.arm)
    if(edge>=1)cropped++
    peak=max(peak,edge)
  }})
  const events=f.events
  const e=events.find(q=>q.kind==='breach')
  const row={name,start,at:round(at),fps,press,release,kick,steer,end,mode,hold,changed,eye:round(eye/fps),d:round(deep),
    submerged:round(below/fps),air:round(air/fps),peak:round(peak),camSpeed:round(camSpeed),cropped,arm:round(minArm),
    height:round(surface),exit:round(e?.speed||0),incoming:round(e?.incoming||0),metres:round(e?.metres||0),keel:e?.craft,perfect:e?.precise,
    endSpeed:round(f.end),safety:!f.wing&&!f.contacts&&!f.hits,hits:f.hits,people:f.contacts,wing:f.wing,
    later:events.map(x=>[x.kind,round(x.at),x.surface||null]),...hands(),wash:[...wash.values()]}
  passed=row.safety&&air>0&&deep>.78&&cropped===0
  const r=results[name]??={n:0,complete:0,clean:0,visible:0,breaches:0,keels:0,perfect:0,hits:0,people:0,wing:0,wet:0,peak:0,arm:1,maxHand:0,maxCam:0}
  r.n++;r.complete+=Number(passed);r.clean+=Number(row.safety);r.visible+=Number(cropped===0)
  r.breaches+=Number(!!e);r.keels+=Number(e?.craft!=null);r.perfect+=Number(!!e?.precise)
  r.wet+=Number(!!e&&e.deepest>1.2);r.hits+=f.hits;r.people+=f.contacts;r.wing+=f.wing
  r.peak=max(r.peak,row.peak);r.arm=min(r.arm,row.arm);r.maxHand=max(r.maxHand,row.stepPeak);r.maxCam=max(r.maxCam,row.camSpeed)
  appendFileSync(join(out,name+'.jsonl'),JSON.stringify(row)+'\n')
  return row
}
const test=(name,fn)=>{
  if(groups.length&&!groups.includes(name))return
  writeFileSync(join(out,name+'.jsonl'),'')
  fn(o=>check(name,o))
  console.log(name,JSON.stringify(results[name]))
}
test('display',probe=>{for(const fps of rates)probe({fps})})
test('timing',probe=>{for(let i=0;i<=44;i++)probe({release:1.222+i*.037,kick:1.222+i*.037+.037})})
test('traffic',probe=>{for(let i=0;i<47;i++)probe({at:3+i*2.587})})
test('held',probe=>{for(let i=0;i<47;i++)probe({at:3+i*2.587,hold:true,kick:null,duration:6.2})})
test('angles',probe=>{for(const steer of [-1,1])for(const end of [1.44,1.48,1.53,1.58,1.63,1.68])probe({steer,end})})
test('start',probe=>{for(let i=0;i<=31;i++)probe({press:.52+i*.041,release:2.22,kick:2.27})})
test('skims',probe=>{for(const x of [-4.53,-2,0,2,4.33])for(const speed of [15,20,25,32,42])probe({start:[x,.25,271,0,speed],release:.73})})
test('lens',probe=>{for(const mode of [1,2])for(const fps of [24,30,60,120])probe({mode,fps})})
test('surfacing',probe=>{for(const fps of rates)probe({fps,hold:true,kick:null})})
test('late',probe=>{for(const x of [-5,-2.7,2.7,5])for(const yaw of [-.096,0,.096])probe({start:[x,4,271,yaw,19],press:1.43,release:2.21})})
