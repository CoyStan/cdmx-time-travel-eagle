// Run normal key presses in the standalone game at the display cadence.
// The observer only reads state. No inspector ticks, camera edits or
// changes to the city clock. Never connect to another browser session.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {openPlayer,numbers} from './paired-flight.mjs'

import {observer} from './pilot-meter.mjs'

const cases={
  canal:{seconds:12},
  vault:{seconds:5,stroke:true},
  crew:{seconds:7,keys:['s']},
  turn:{seconds:7.5,turn:true},
  market:{start:1,seconds:4,keys:['s']},
  street:{start:1,seconds:5},
  tree:{start:5,seconds:4},
  quay:{start:4,seconds:7,keys:['e']},
}
const [file,out,...selected]=process.argv.slice(2)
if(!file||!out)throw Error('Specify a standalone HTML file and a results folder.')
const paths=selected.length?selected:Object.keys(cases)
if(!paths.every(p=>cases[p]))throw Error('Select a supported manual flight.')
const width=Number(process.env.WIDTH??1280),height=Number(process.env.HEIGHT??720)
mkdirSync(out,{recursive:true})
const save=(k,x)=>writeFileSync(join(out,k+'.json'),JSON.stringify(x))
const {page,browser,errors,status}=await openPlayer(file,width,height)
const key=page.keyboard
const settle=(test,param=null)=>page.waitForFunction(test,param,{timeout:32000,polling:'raf'})
const round=v=>Number(v.toFixed(3))
try{
  console.log('Ready',JSON.stringify(status))
  const summary={status,errors,flights:{}}
  await page.evaluate(observer)
  await key.press('Space')
  await settle(()=>game.pilot.state.elapsed>.45)
  for(const name of paths){
    const {start=0,seconds,keys=[],stroke,turn}=cases[name]
    await key.press('Tab')
    await page.click('[data-start="'+start+'"]')
    for(const k of ['Shift',...keys])await key.down(k)
    await key.press('r')
    if(stroke){
      await settle(()=>game.pilot.state.boatLine&&game.pilot.state.boatETA<.43)
      await key.press('Space',{delay:65})
    }
    if(turn){
      await settle(()=>game.pilot.state.p.z<202)
      await key.down('d')
      await settle(()=>game.pilot.state.yaw< -1.437)
      await key.up('d')
    }
    await settle(n=>game.pilot.state.elapsed>=n,seconds)
    const rec=await page.evaluate(()=>window.readRun())
    for(const k of [...keys,'Shift'])await key.up(k)
    save(name,rec)
    const a=rec.samples,dt=a.slice(1).map(q=>q[1]),end=a.at(-1)
    const interval=numbers(dt)
    const q=summary.flights[name]={frames:a.length,elapsed:round(end[0]),
      hz:round(dt.length*1000/dt.reduce((s,v)=>s+v,0)),intervalMs:interval,
      over25:dt.filter(v=>v>25).length,over50:dt.filter(v=>v>50).length,
      speed:round(rec.speed),yaw:round(rec.yaw),hard:rec.hard,wing:rec.wing,people:rec.contacts,
      brush:rec.brush,skim:round(rec.skim),score:rec.score,
      events:rec.events.map(e=>e.kind+(e.precise?'*':'')+'@'+e.at.toFixed(2)),
      gpuMs:numbers(rec.timings.map(t=>t.total)),cropped:a.filter(q=>q[16]>1).length,
      yawDeg:numbers(a.map(q=>Math.abs(q[14])*180/Math.PI)),
      pitchDeg:numbers(a.map(q=>Math.abs(q[15])*180/Math.PI))}
    console.log(name,q.hz,q.intervalMs.p95,q.over25,q.speed,q.hard,q.wing,q.cropped,q.score,q.events.join(' '))
    save('summary',summary)
    if(errors.length||rec.errors.length)throw Error(JSON.stringify([...errors,...rec.errors]))
  }
}finally{await browser.close()}
