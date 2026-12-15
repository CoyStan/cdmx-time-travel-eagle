// Fixed input across refresh rates in a straight canal, including both
// banks and a boat far enough ahead of the opening splash to dive.
import {glide} from './glide.mjs'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const {PI,abs,min,max,atan2}=Math
export function bend({side=-1,x=5.03,y=8.8,r=11.73,speed=24,fps=60,
  begin=1.366,end=2.14,kick=2.22,tuck=false,boat=null,flip=0,hold=true,angle=.019}={}){
  let fired=false
  const report=glide({duration:3.63,start:[-side*x,y,271,-side*angle,speed],fps,instinct:true,layout(g,c){
    if(r)for(const sign of [-1,1])g.cover.block(sign*(r+5),-5,225,10,7,500)
    if(boat)c.boats.push({id:34,x:boat.x,z:boat.z,a:0,kind:3,size:1,speed:0,risk:.2,courage:.45})
  },controls(t,p){
    if(!fired&&t>=kick-1e-7){fired=true;p.beat()}
    return {steer:t>=begin-1e-7&&t<end-1e-7?side*(flip&&t>=flip?-1:1):0,
      plunge:hold&&t<kick-1e-7,tuck,soar:t>=kick-1e-7&&t<kick+.079}
  }})
  const {s,trace,summary}=report,b=s.lastBreach
  const summary2={side,fps,begin,end,kick,speed,r,x,y,tuck,flip,hit:s.hitCount,wing:s.wingHits,
    start:s.lastPlunge?.at,finish:b?.at,precise:b?.precise,clean:b?.clean,keel:b?.craft,
    finalX:b?.x,finalZ:b?.z,metres:b?.metres,depth:s.deepest,
    bank:max(...trace.filter(q=>q.y<-.1).map(q=>abs(q.bank)))*180/PI,
    heading:b?-side*atan2(-b.vx,-b.vz)*180/PI:null,angle:b?.turn?abs(b.turn)*180/PI:null,
    exit:b?.speed,final:summary.speed,arm:min(...trace.map(q=>q.arm)),energy:summary.error}
  return {details:summary2,...report}
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  const [file,begin='1.366',end='2.14',kick='2.22',sizes='24,30,48,60,75,90,120,144,165,240']=process.argv.slice(2)
  const rows=[]
  for(const fps of sizes.split(',').map(Number))for(const side of [-1,1])for(const tuck of [false,true]){
    const {details:r}=bend({fps,side,tuck,begin:+begin,end:+end,kick:+kick})
    rows.push(r)
    if(!tuck&&side===-1)console.log('fps, entry, exit, x, z, angle, heading, depth, exit speed, arm, hit',
      [fps,r.start,r.finish,r.finalX,r.finalZ,r.angle,r.heading,r.depth,r.exit,r.arm,r.hit].map(n=>n?+n.toFixed(2):n))
  }
  writeFileSync(file,JSON.stringify(rows,(k,v)=>typeof v==='number'?+v.toFixed(7):v,2)+'\n',{flag:'wx'})
  console.log('Total',rows.length,'clean',rows.filter(q=>q.clean).length,'largest residual',max(...rows.map(q=>q.energy)))
  assert.ok(rows.every(q=>Number.isFinite(q.energy)&&q.energy<1e-5))
}
