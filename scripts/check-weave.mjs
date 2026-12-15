// Fly candidate alleys using ordinary held controls, with a fixed delay
// after each visible reversal cue. No changes to flight or population.
import {field} from './flight-lines.mjs'
import {trial} from './check-skills.mjs'
import {course} from '../src/native/courses.js'
import {appendFileSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const {sin,cos,min,max}=Math
export function layout(proposal,reverse,speed=26,fold=true,radius=2.42,height=3.51){
  const [x,z,yaw]=reverse?proposal.reverse:proposal.start
  const {period,banks,half}=proposal
  const side=proposal.side*(reverse&&banks%2===0?-1:1)
  const gates=[]
  const axis=-yaw
  for(let i=1;i<=banks;i++){
    const d=i*period,s=i%2?side*2*half:0
    gates.push([x+d*sin(axis)+s*cos(axis),height,z-d*cos(axis)+s*sin(axis),radius])
  }
  return course({key:'lane',start:[x,height+.178,z,yaw,speed],par:banks*period/(speed-4)+.33,
    opening:['D','Right'],plunge:true,slalom:side,gates,feat:'weave',fold,axis})
}
export function score(row){
  const weave=row.events.filter(e=>e[0]==='weave').length
  const thread=row.events.filter(e=>e[0]==='thread').length
  const close=row.events.filter(e=>e[0]==='graze').length
  const miss=max(0,...row.passes.map(p=>p[2]))
  const clear=!row.hits&&!row.contacts&&!row.wing&&row.blocked===0
  const quality=(clear?3:0)+row.passes.length+.73*weave+1.6*thread+.031*row.low-.8*miss+.25*min(2,close)
  return {quality:+quality.toFixed(3),weave,thread,close,clear,miss}
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  const [input,out,count='32',...choose]=process.argv.slice(2)
  const {run}=field()
  const all=JSON.parse(readFileSync(input,'utf8'))
  const byStreet=new Map()
  for(const p of all){
    if(p.period<+(process.env.MIN||16))continue
    const k=p.id+'-'+p.period
    if(choose.length&&!choose.includes(k))continue
    byStreet.set(k,p)
  }
  const speed=+(process.env.SPEED||26),fold=process.env.FOLD!=='0'
  const fps=+(process.env.FPS||30),delay=+(process.env.DELAY||155)
  const radius=+(process.env.RADIUS||2.42),height=+(process.env.HEIGHT||3.51)
  writeFileSync(out,'',{flag:'wx'})
  let n=0
  for(const [key,proposal] of [...byStreet].slice(0,+count)){
    for(const reverse of [false,true]){
      const data=layout(proposal,reverse,speed,fold,radius,height)
      const row=trial(run,data,fps,[delay])
      const rank=score(row)
      appendFileSync(out,JSON.stringify({key,reverse,speed,fold,rank,row})+'\n')
      if(++n%10===0)console.error(n,'approaches')
    }
  }
}
