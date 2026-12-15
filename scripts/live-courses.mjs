// Real key transitions in an isolated muted player. The corner probes
// react to the words a player sees in the HUD with a configurable delay.
// No writes to the game state or changes to rAF, physics or the view.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {openPlayer,numbers} from './paired-flight.mjs'
import {observer} from './pilot-meter.mjs'
import {courses} from '../src/native/courses.js'

const [file,out,...selected]=process.argv.slice(2)
const width=Number(process.env.WIDTH)||1280,height=Number(process.env.HEIGHT)||720
const response=Number(process.env.REACTION||.155)
const capture=process.env.PICTURES!=='0'
const measured=!!process.env.MEASURE
const paths=selected.length?selected:courses.map(c=>c.key)
mkdirSync(out,{recursive:true})
const save=(name,x)=>writeFileSync(join(out,name+'.json'),JSON.stringify(x))
const {page,browser,status,errors}=await openPlayer(file,width,height)
const k=page.keyboard
const snapshot=async name=>{if(capture)await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:95})}
const summary={status,response,keys:[],errors,results:{}}
const held=new Set()
async function hold(key,on=true){
  if(held.has(key)===!!on)return
  if(on){await k.down(key);held.add(key)}
  else{await k.up(key);held.delete(key)}
}
async function release(){for(const name of held)await hold(name,false)}
const wait=(test,arg,timeout=14000)=>page.waitForFunction(test,arg,{timeout})
const until=t=>wait(t=>game.pilot.state.elapsed>=t||game.nav.trials.run.behind,t,55000)
const waitCue=async(condition)=>{
  await wait(key=>{
    const r=game.nav.trials.run
    return document.getElementById('steer').dataset.state===key||r.behind||r.finish
  },condition,20000)
  const view=await page.evaluate(()=>{
    const {pilot:{state:s},nav:{trials:{run:r}}}=game
    return {at:s.elapsed,step:r.index,cue:document.getElementById('steer').innerText,heading:s.heading,p:s.p.array(),done:!!r.finish||r.behind}
  })
  if(!view.done)await until(view.at+response)
  return view
}
async function bend(route,commands){
  for(let i=0;i<route.turns.length;i++){
    const go=await waitCue('go')
    if(go.done)break
    commands.push(go)
    await hold('d')
    const level=await waitCue('level')
    commands.push(level)
    await hold('d',false)
    if(level.done)break
  }
}
async function sky(c){
  // Read only the next ring and the velocities. Use fixed keyboard
  // presses, including independent releases of the two turning keys.
  for(let i=0;i<460;i++){
    const s=await page.evaluate(()=>{
      const {pilot:{state:s},nav:{trials:{run:r}}}=game
      const a=r.course.gates[r.index]
      if(r.finish||r.behind||!a||s.elapsed>53)return null
      const dx=a.x-s.p.x,dz=a.z-s.p.z
      const turn=Math.atan2(dx,-dz)-s.heading+.08*s.yawRate
      return {at:s.elapsed,angle:Math.atan2(Math.sin(turn),Math.cos(turn)),d:Math.hypot(dx,dz),speed:s.speed,h:a.y-s.p.y-.299*s.vy}
    })
    if(!s)break
    const edge=Math.max(.92,s.d*.041)
    await hold('a',s.angle<-.094)
    await hold('d',s.angle>.094)
    await hold('w',s.h>edge)
    await hold('s',s.h< -edge)
    await hold('Space',s.h>-.8||s.speed<18.2)
    await until(s.at+.108)
  }
}

async function fly(route,id){
  const tag=route.key
  const commands=[]
  await release()
  if(tag==='bows')await k.press('t')
  else if(tag==='quay'&&await page.evaluate(()=>game.nav.trials.run?.finish&&game.nav.trials.next===1))await k.press('n')
  else{
    await k.press('Tab')
    await wait(()=>game.status.paused||!document.getElementById('pauseScreen').hidden)
    if(id%2===0)await page.click('[data-route="'+id+'"]')
    else await k.press(String((id+1)%10))
  }
  assert.equal(await page.evaluate(()=>game.nav.trials.run?.course.key),tag)
  if(tag!=='sky')await hold('Shift')
  if(tag==='quay')await hold('e')
  await k.press('r')
  if(tag==='bows'){
    await wait(()=>document.getElementById('cue').classList.contains('lit')&&!document.getElementById('cue').hidden)
    const at=await page.evaluate(()=>game.pilot.state.elapsed)
    await until(at+.155)
    await hold('Space')
    await until(at+.225)
    await hold('Space',false)
  }
  if(route.turns)await bend(route,commands)
  if(tag==='sky')await sky(route)
  if(tag==='twin'){
    const climb=await waitCue('go')
    commands.push(climb)
    await hold('w');await hold('Space')
    await wait(()=>document.getElementById('range').textContent.includes('Shift')||game.nav.trials.run.behind)
    const at=await page.evaluate(()=>game.pilot.state.elapsed)
    await until(at+.145)
    await hold('w',false);await hold('Space',false)
  }
  await wait(t=>{const r=game.nav.trials.run;return !!r.finish||r.behind||game.pilot.state.elapsed>t},route.par+9,(route.par+12)*1000)
  const raw=await page.evaluate(()=>{
    const {nav:{trials:{run:r}}}=game
    return {...window.readRun(),passes:r.passes,finish:r.finish,behind:r.behind,centres:r.centres}
  })
  raw.commands=commands
  save(tag,raw)
  const {samples,passes,hard,wing,contacts,brush,finish,timings}=raw
  const report={
    hard,wing,contacts,brush,medals:finish?.medals||0,time:finish?.time,passed:passes.length,
    cropped:samples.filter(q=>q[16]>=1).length,frames:samples.length,extent:numbers(samples.map(q=>q[16])),
    interval:numbers(samples.slice(1).map(q=>q[1])),gpu:timings.length?numbers(timings.map(x=>x.total)):null
  }
  summary.results[tag]=report
  save('summary',summary)
  console.log(tag,report.time?.toFixed(3),report.medals,report.passed,hard,wing,contacts,report.frames,report.cropped,report.interval.max)
  await snapshot(tag)
  await release()
  assert.deepEqual(errors,[]);assert.deepEqual(raw.errors,[])
}

try{
  await page.evaluate(observer)
  await k.press('Tab')
  await snapshot('guide')
  await k.press('ArrowDown')
  await k.press('Enter')
  await wait(()=>game.nav.trials.run?.course.key==='bows')
  for(const name of paths){
    const id=courses.findIndex(c=>c.key===name)
    assert.ok(id>=0)
    await fly(courses[id],id)
  }
  await k.press('Tab')
  await snapshot('records')
  summary.collected=await page.textContent('#collected')
  save('summary',summary)
  console.log(summary.collected)
  if(!measured){
    for(const [tag,r] of Object.entries(summary.results)){
      assert.ok(r.medals===7,tag+' finish with all three')
      assert.equal(r.hard+r.wing+r.contacts+r.cropped,0,tag+' clean flight')
    }
  }
}finally{await browser.close()}
