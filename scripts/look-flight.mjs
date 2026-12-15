// Physical input path at normal frame cadence in a local, muted WebGPU
// process. The observer never calls the inspector or changes the lens.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {openPlayer,numbers} from './paired-flight.mjs'

const [file,out]=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const {browser,page,status,errors}=await openPlayer(file,Number(process.env.WIDTH)||1280,Number(process.env.HEIGHT)||720)
const k=page.keyboard
const record={status,errors,rows:[]}
const wait=(test,arg)=>page.waitForFunction(test,arg,{timeout:11000})
const to=t=>wait(t=>game.pilot.state.elapsed>=t,t)
const watch=()=>wait(()=>game.status.glance==='watch')
const forward=()=>wait(()=>game.status.glance==='')
const touch=()=>wait(()=>game.pilot.state.touches>0)
async function snap(tag){
  await page.screenshot({path:join(out,tag+'.jpg'),type:'jpeg',quality:96})
}
async function sample(tag){
  const row=await page.evaluate(()=>{
    const {pilot:{state:s},status,info}=game
    return {...status,at:s.elapsed,race:s.raceTime,p:s.p.array(),speed:s.speed,touches:s.touches,
      wing:s.wingHits,hard:s.hitCount,events:s.moments.map(e=>[e.kind,e.at,e.actor,!!e.load]),
      actors:game.life.stats,errors:flightErrors,ms:info.ms?.total}
  })
  record.rows.push({tag,...row})
  console.log(tag,row.at.toFixed(3),row.race.toFixed(3),row.focus.toFixed(3),row.glance||'chase',row.hard,row.touches)
  assert.deepEqual(errors,[])
  assert.deepEqual(row.errors,[])
  assert.equal(row.hard,0)
  await snap(tag)
  return row
}
async function takeoff(id,down=true){
  await k.press('Tab')
  await page.click('[data-start="'+id+'"]')
  if(down)await k.down('s')
  await k.down('Shift')
  await k.press('r')
}
try{
  await page.evaluate(()=>{
    const {pilot:{state:s}}=game
    window.framesObserved=[]
    function read(ts){
      if(game.status.flying&&framesObserved.at(-1)?.at!==s.elapsed){
        framesObserved.push({ts,at:s.elapsed,race:s.raceTime,time:game.status.time,
          k:game.status.focus,look:game.status.glance,hit:s.hitCount,speed:s.speed})
      }
      requestAnimationFrame(read)
    }
    requestAnimationFrame(read)
  })
  await k.press('Space')
  await to(.38)
  await k.down('b')
  await wait(()=>game.status.glance==='rear')
  await to(.7)
  await sample('rear')
  await k.up('b')
  await forward()
  await to(1.47)
  await sample('bow')
  await takeoff(0)
  await to(1.666)
  await k.down('z')
  await touch()
  const f=await sample('focus')
  assert.ok(f.focus<.26)
  await k.down('b')
  await watch()
  await k.press('h')
  await to(f.events[0][1]+.147)
  await sample('crew')
  await to(f.events[0][1]+.518)
  await sample('splash')
  await to(f.events[0][1]+.976)
  await sample('surface')
  await k.up('z')
  await to(f.events[0][1]+2.25)
  const v=await sample('pull')
  assert.equal(v.glance,'watch')
  assert.ok(v.focus>.999)
  await to(f.events[0][1]+3.66)
  await sample('boarding')
  await k.up('b')
  await forward()
  const a=await sample('back')
  assert.ok(a.events.some(([name])=>name==='clamber'))
  await k.up('s')
  await k.up('Shift')
  await takeoff(1)
  await k.down('z')
  await touch()
  const first=await page.evaluate(()=>game.pilot.state.lastTouch)
  assert.ok(first.load)
  await k.down('b')
  await watch()
  await to(first.at+.233)
  await sample('fall')
  await to(first.at+.96)
  await sample('market')
  await k.down('d')
  await forward()
  await k.up('d')
  await to(first.at+1.065)
  const cut=await sample('return')
  assert.equal(cut.glance,'')
  await k.up('z')
  await k.up('b')
  await k.up('s')
  await k.up('Shift')
  await k.press('h')
  await k.press('r')
  await to(.2)
  const reset=await sample('reset')
  assert.equal(reset.focus,1)
  assert.ok(Math.abs(reset.race-reset.at)<1e-5)
  const data=await page.evaluate(()=>framesObserved)
  const periods=[]
  for(let i=1;i<data.length;i++){
    const t=data[i-1],p=data[i]
    if(t.k<.25001&&p.k<.25001&&p.at>t.at)periods.push((p.at-t.at)/(p.race-t.race))
  }
  record.slow=numbers(periods)
  record.observed=data.length
  assert.equal(record.slow.median,.25)
  writeFileSync(join(out,'frames.json'),JSON.stringify(data))
  console.log(data.length,record.slow)
}finally{
  writeFileSync(join(out,'summary.json'),JSON.stringify(record,null,2))
  await browser.close()
}
