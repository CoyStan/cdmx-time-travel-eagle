// Use independently recorded keyboard samples from the packaged player.
// Check both shot and subject access against the full city's hard shapes.
import {strict as assert} from 'node:assert'
import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {field} from './flight-lines.mjs'
import {starts,scenario} from './check-freedom.mjs'
import {impactValue,impactName,impactAngle,impactView} from '../src/native/impact-view.js'
import {Camera,V3} from '../src/native/math.js'
import {intersect} from '../src/native/clearance.js'

const [folder,output,count=0,seed=0]=process.argv.slice(2)
const world=field(),{ground}=world
const {abs,hypot,max,min}=Math
const rows=[],camera=new Camera(),near=[],look=new V3(),old=new V3()
function clip(m,p){
  const {x,y,z}=p
  const w=m[3]*x+m[7]*y+m[11]*z+m[15]
  const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13]
  return w<=.01?99:max(abs(u),abs(v))/w
}
function check(file,{events,timeline}){
  const rate=1/timeline[0][0]
  const point=t=>{
    const j=min(timeline.length-1,max(0,t*Math.round(rate)-1))
    const i=Math.floor(j),a=timeline[i],b=timeline[i+1]||a
    const coord=k=>a[k]+(b[k]-a[k])*(j-i)
    return {x:coord(1),y:coord(2),z:coord(3)}
  }
  for(const e of events.filter(impactValue)){
    const frame=impactAngle(e,ground,point)
    let wall=0,blocked=0,closest=100,extent=0,target=0,step=0,spin=0,obstructions=0
    const last=new V3()
    for(const orbit of [0,-.62,.62,-2.16,2.16]){
      let first=true
      for(let j=-32;j<=55;j++){
        const elapsed=e.at+j/60
        if(elapsed<0||elapsed>timeline.at(-1)[0])continue
        const p=point(elapsed)
        camera.aspect=16/9
        impactView(e,frame,camera,{p,elapsed},orbit)
        camera.update()
        const eye=camera.position
        assert.ok(eye.array().every(Number.isFinite)&&camera.rotation.array().every(Number.isFinite))
        const dx=p.x-eye.x,dy=p.y-eye.y,dz=p.z-eye.z
        ground.cover.query(near,eye.x,eye.y,eye.z,1)
        for(const o of near){
          if(o.kind==='cloth'||o.kind==='leaves')continue
          if(intersect({at:1},o,eye.x,eye.y,eye.z,0,0,0,.081,.081))wall++
        }
        if(orbit)continue
        camera.getWorldDirection(look)
        if(!first){
          step=max(step,eye.distanceTo(last))
          spin=max(spin,look.distanceTo(old))
        }
        first=false;last.copy(eye);old.copy(look)
        if(abs(j)>7)continue
        closest=min(closest,hypot(dx,dy,dz))
        extent=max(extent,clip(camera.matrix,p))
        if(abs(j)<=1)target=max(target,clip(camera.matrix,e))
        for(const o of frame.objects){
          if(o.kind==='cloth'||o.kind==='leaves')continue
          const ray={at:1}
          if(intersect(ray,o,eye.x,eye.y,eye.z,dx,dy,dz,.04,.04)&&ray.at<.975){
            obstructions++
            if(abs(j)<=1)blocked++
            break
          }
        }
      }
    }
    rows.push({file,at:e.at,type:impactName(e),wall,blocked,obstructions,closest,extent,target,step,spin,arm:frame.distance})
  }
}
if(folder!=='-')for(const file of readdirSync(folder).filter(n=>/^(free-|course-).*\.json$/.test(n))){
  check(file,JSON.parse(readFileSync(join(folder,file))))
}
if(+count){
  const cases=starts(world)
  for(let i=0;i<+count;i++){
    const id=i+Number(seed),timeline=[]
    const {events}=world.run({...scenario(cases,id),fps:30,after(s){
      timeline.push([s.elapsed,s.p.x,s.p.y,s.p.z])
    }})
    check('city-'+id,{events,timeline})
  }
}
if(output)writeFileSync(output,JSON.stringify(rows,(k,v)=>typeof v==='number'?+v.toFixed(5):v,2)+'\n',{flag:'wx'})
const total=k=>rows.reduce((s,r)=>s+r[k],0),worst=k=>max(...rows.map(r=>r[k]))
console.log(rows.length,'shots,',total('wall'),'inside,',total('blocked'),'occluded at contact,',total('obstructions'),'blocked in 0.23 s')
console.log('Minimum range',min(...rows.map(r=>r.closest)),'arm',min(...rows.map(r=>r.arm)),'peak projected body and contact',
  worst('extent'),worst('target'),'dolly step',worst('step'),'rotation step',worst('spin'))
for(const r of rows)if(r.wall||r.blocked||r.extent>.9||r.target>.9||r.closest<1.2||r.spin>.17)
  console.log(r.file,r.at,r.type,r.wall,r.blocked,r.extent,r.target,r.closest,r.spin)
assert.ok(rows.length>0)
assert.equal(total('wall'),0)
assert.equal(total('blocked'),0)
assert.ok(worst('target')<1)
