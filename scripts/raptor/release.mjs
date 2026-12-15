// Release at 24 different points of a sustained beat. Inspect both hands
// in the body frame so flight speed does not hide a break at the wrist.
import {raptor} from '../../src/native/raptor.js'
import {pinions} from './pennon.mjs'
import {fileURLToPath} from 'node:url'
const {max,PI,hypot,round}=Math
const r=v=>round(v*1000)/1000
export function recover(create=raptor,gear=pinions().userData){
  const tip=gear.shafts.map((q,i)=>{
    const n=i%11,k=(i>=11?26:1)+(n<7?18+n:24-n)
    const [x,y,z]=q.slice(4,7)
    const j=16*k
    return (m,p)=>{
      for(let a=0;a<3;a++)p[a]=m[j+a]*x+m[j+a+4]*y+m[j+a+8]*z+m[j+a+12]
    }
  })
  const report=[]
  for(const hz of [30,60,120]){
    const rows=[]
    for(let k=0;k<24;k++){
      const eagle=create(gear),dt=1/hz,frequency=2.73
      const last=tip.map(()=>[0,0,0]),out=[0,0,0]
      const a={manual:true,altitude:19,speed:13.14,bank:-.033,pitch:.201,tuck:0,skim:0}
      let peak=0,baseline=0,at=0
      for(let n=-Math.ceil(.36*hz);n<=.35*hz;n++){
        const time=4+n*dt
        const u=k/24+n*dt*frequency
        const phase=(u-Math.floor(u))*2*PI
        eagle.update(dt,{...a,time,phase:n>0?0:phase,strokePower:n>0?0:.957,cadence:n>0?0:frequency})
        for(let j=0;j<tip.length;j++){
          tip[j](eagle.palette,out)
          const pos=last[j]
          const v=hypot(out[0]-pos[0],out[1]-pos[1],out[2]-pos[2])*hz
          if(n>0&&v>peak){peak=v;at=n}
          else if(n>-.32*hz&&n<=0)baseline=max(baseline,v)
          pos[0]=out[0];pos[1]=out[1];pos[2]=out[2]
        }
      }
      rows.push({fraction:r(k/24),peak:r(peak),frame:at,active:r(baseline)})
    }
    report.push({hz,peak:max(...rows.map(s=>s.peak)),active:max(...rows.map(s=>s.active)),rows})
  }
  return report
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify(recover()))
