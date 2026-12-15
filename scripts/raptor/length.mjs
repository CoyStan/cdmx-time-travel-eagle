// Sample the curved centre line of each hand feather in the flight rig.
// Tests path length and tip travel against the undisturbed feather mesh.
import {pinions} from './pennon.mjs'
import {raptor} from '../../src/native/raptor.js'
import {fileURLToPath} from 'node:url'

const {hypot,max,min,abs,round,PI,sin}=Math
const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const length=p=>p.slice(1).reduce((a,b,i)=>a+distance(b,p[i]),0)
const ratio=r=>round(r*1000)/1000
function skin(m,{j,k,t,p}){
  const [x,y,z]=p
  return p.map((_,i)=>{
    const a=j*16+i,b=k*16+i
    const u=m[a]*x+m[a+4]*y+m[a+8]*z+m[a+12]
    const v=m[b]*x+m[b+4]*y+m[b+8]*z+m[b+12]
    return u+(v-u)*t
  })
}
export function gauges(){
  const g=pinions()
  const {position,skinIndex,skinWeight}=g.attributes
  const gauges=[]
  let n=0
  const {grids}=g.userData
  for(let i=0;i<grids.length;i+=2){
    const w=abs(grids[i])+1,h=grids[i+1]+1
    if(w===11&&h===28||w===17&&(h===47||h===55)){
      const points=Array.from({length:h},(_,row)=>{
        const q=n+row*w+(w>>1)
        return {p:[position.getX(q),position.getY(q),position.getZ(q)],
          j:1+skinIndex.getX(q),k:1+skinIndex.getY(q),t:skinWeight.getY(q)}
      })
      gauges.push({points,base:length(points.map(a=>a.p))})
    }
    n+=w*h
  }
  function measure(m){
    return gauges.map(({points,base},i)=>{
      const line=points.map(a=>skin(m,a))
      const ext=line.at(-1)
      const curve=length(line)/base
      const straight=distance(line[0],ext)/base
      const corner=max(...line.slice(1).map((a,j)=>distance(a,line[j])/distance(points[j].p,points[j+1].p)))
      return {i,tip:ext.map(x=>round(1000*x)),curve:ratio(curve),straight:ratio(straight),corner:ratio(corner)}
    })
  }
  measure.shafts=g.userData.shafts
  return measure
}
const state={time:12,speed:21,altitude:54,bank:0,pitch:0,tuck:0,skim:0,manual:true,load:0,phase:0,strokePower:0}
export function tunnel(){
  const measure=gauges()
  function row(label,s){
    const eagle=raptor(measure)
    const cmd={...state,...s}
    for(let t=0;t<=90;t++)eagle.update(1/60,cmd)
    const readings=measure(eagle.palette)
    const hand=readings.slice(0,10)
    const out={label,min:min(...hand.map(a=>a.curve)),max:max(...hand.map(a=>a.curve)),
      corner:max(...hand.map(a=>a.corner)),hand}
    return out
  }
  const folds=Array.from({length:9},(_,i)=>row('fold'+i,{tuck:i/8}))
  const beat=Array.from({length:16},(_,i)=>row('beat'+i,{phase:PI*i/8,strokePower:.944}))
  return {folds,beat}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const report=tunnel()
  if(process.argv.includes('--json'))console.log(JSON.stringify(report))
  else{
    for(const row of [...report.folds,...report.beat])console.log(row.label,row.min,row.max,row.corner,row.hand.map(a=>a.curve).join(' '))
    console.table(report.folds.at(-1).hand)
  }
}

