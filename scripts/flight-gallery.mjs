// Capture gameplay only. The game has no camera override on these keys.
// High quality live stills use page capture and are separate from timing.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {openPlayer} from './paired-flight.mjs'
const [file,out,...list]=process.argv.slice(2)
const lines={
  canal:{frames:[.67,1.02,1.37,1.52,1.66,1.78,1.93,2.32,2.89,3.31,3.71,4.67,5.04,5.34,5.58,5.878]},
  turn:{frames:[2.5,2.87,3.17,3.39,3.57,3.82,4.07,4.46,4.92,5.28,5.78]},
  market:{id:1,frames:[.32,.53,.86,1.06,1.28,1.53,1.82,2.15,2.56,3.1]},
  tree:{id:5,frames:[.43,.69,.79,.96,1.22,1.51,1.73,1.861,1.98,2.2,2.66,3.25]},
  quay:{id:4,extra:'e',frames:[.15,.51,1.12,1.22,1.41,1.62,1.91,2.54,3.38,4.04,4.33,4.65,5.12,5.36]},
  rear:{extra:'b',frames:[.68,.93,1.21,1.58,1.92,2.13,2.44,2.84,3.13,3.46,3.88,4.61]},
  dive:{id:2,extra:'s',frames:[.54,1.15,1.68,2.34,2.83,3.31,3.75,4.16,4.65]}
}
const {browser,page,status,errors}=await openPlayer(file,Number(process.env.WIDTH)||1920,Number(process.env.HEIGHT)||1080)
const k=page.keyboard
const wait=(test,a)=>page.waitForFunction(test,a,{timeout:20000})
const t=deadline=>wait(n=>game.pilot.state.elapsed>=n,deadline)
const result={status,errors,lines:{}}
const sample=()=>page.evaluate(()=>{
  const {pilot:{state:s},status}=game
  return {at:s.elapsed,x:s.p.x,y:s.p.y,z:s.p.z,speed:s.speed,heading:s.heading,bank:s.bank,
    hard:s.hitCount,wing:s.wingHits,touches:s.touches,score:s.line.best,scale:status.focus,view:status.glance,errors:flightErrors}
})
mkdirSync(out,{recursive:true})
try{
  await k.press('Space')
  await k.press('h')
  await t(.525)
  for(const name of list.length?list:Object.keys(lines)){
    const {id=0,extra,frames}=lines[name]
    await k.press('Tab')
    await page.click('[data-start="'+id+'"]')
    await k.down('Shift')
    if(extra)await k.down(extra)
    await k.press('r')
    const rows=result.lines[name]=[]
    const slow=process.env.SLOW==='1'
    if(slow)await k.down('z')
    let turn=0
    for(const [i,at] of frames.entries()){
      if(name==='turn'){
        if(at>=3&&!turn){await wait(()=>game.p.z<202);await k.down('d');turn=1}
        if(at>4.28&&turn===1){await wait(()=>game.pilot.state.yaw< -1.437);await k.up('d');turn=2}
      }
      await t(at)
      const path=name+'-'+String(i+1).padStart(2,'0')+'.jpg'
      const before=await sample()
      await page.screenshot({type:'jpeg',quality:97,path:join(out,path)})
      const after=await sample()
      rows.push({path,before,after})
      assert.deepEqual(after.errors,[])
      assert.deepEqual(errors,[])
    }
    if(slow)await k.up('z')
    await k.up('Shift')
    if(extra)await k.up(extra)
    const last=rows.at(-1).after
    console.log(name,frames.length,last.at.toFixed(3),last.speed.toFixed(3),last.hard,last.wing,last.touches)
    writeFileSync(join(out,'summary.json'),JSON.stringify(result,null,2))
  }
}finally{await browser.close()}
