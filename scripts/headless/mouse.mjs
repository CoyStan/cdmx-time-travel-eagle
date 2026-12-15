// Replay the recorded key times. Supply the steering axis with the
// canvas drag instead, including a small, unrelated vertical component.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {open} from './player.mjs'

const [out,controls,...paths]=process.argv.slice(2)
const {abs,max,sin}=Math
const round=x=>+x.toFixed(6)
async function test(){
  const page=await open({file:process.env.STANDALONE,buffer:true})
  const {game,document,draw,down,up,press,validate,s,$}=page
  const canvas=$('world'),held=new Set()
  let id=0
  function point(action,x=0,y=0){
    canvas['onpointer'+action]({pointerId:id,pointerType:'mouse',target:canvas,currentTarget:canvas,
      button:0,clientX:386+x,clientY:325-y,preventDefault(){}})
  }
  const results=[]
  game.lab.release()
  for(const label of paths){
    const base=JSON.parse(readFileSync(join(controls,label+'.json'),'utf8'))
    const fps=Math.round(base.timeline.length/base.timeline.at(-1)[0])
    const race=label.startsWith('course-')
    for(const px of (process.env.TRAVEL||'1,9,-9').split(',').map(Number)){
      press('Tab')
      if(race){
        const index=game.nav.trials.courses.findIndex(c=>c.key===label.slice(7))
        $('skill').click()
        document.querySelector('[data-route="'+index+'"]').click()
        for(let i=0;i<11;i++)draw(1/fps)
      }else document.querySelector('[data-start="0"]').click()
      id++
      assert.equal(s.elapsed,0)
      point('down')
      let cursor=0,drift=0,vertical=0,first,armed=0,matched=0
      for(const [i,row] of base.timeline.entries()){
        while(cursor<base.keys.length&&base.keys[cursor][0]<=i/fps+.00001){
          const [,key,on]=base.keys[cursor++]
          if(on)held.add(key)
          else held.delete(key)
          if(key!=='KeyD'&&key!=='KeyA')(on?down:up)(key)
        }
        const steer=+held.has('KeyD')-held.has('KeyA')
        const engaged=held.has('ShiftLeft')||held.has('KeyF')||held.has('KeyQ')
        const dy=engaged?(abs(px)>1?px*sin(7.93*i/fps+.81):px):0
        vertical=max(vertical,abs(dy))
        if(dy)armed++
        point('move',116*steer,dy)
        draw(1/fps)
        const sample=[s.elapsed,...s.p.array(),s.speed,s.skim,s.bestSkim,s.bank,s.tuck,
          s.checkLeft,s.checkRight,s.wingDip,s.altitude]
        const offset=max(...sample.map((x,j)=>abs(x-row[j])))
        assert.ok(Number.isFinite(offset))
        if(offset>.0001)first??=i+1
        else matched++
        drift=max(drift,offset)
        if(i%45===0)await validate()
      }
      point('cancel')
      for(const key of held)if(key!=='KeyD'&&key!=='KeyA')up(key)
      held.clear()
      const attempt={label,fps,px,armed,vertical:round(vertical),frames:base.timeline.length,
        matched,drift:round(drift),first,medals:game.nav.trials.run?.finish?.medals,
        hits:s.hitCount,wing:s.wingHits,touch:s.touches,skips:s.line.counts.skip||0,
        breach:s.lastBreach?.precise}
      results.push(attempt)
      console.error(label,px,attempt.drift,first||'match')
    }
  }
  const report=await page.close()
  const failures=results.filter(r=>!r.armed||r.first||r.label.startsWith('course-')&&r.medals!==7)
  const summary={sha256:report.sha256,frames:report.frames,errors:report.errors,failed:failures.length}
  writeFileSync(out,JSON.stringify({...summary,results},null,2),{flag:'wx'})
  console.log(JSON.stringify(summary))
  assert.ok(results.length)
  if(!process.env.MEASURE)assert.deepEqual(failures,[])
}
test().then(()=>process.exit(0),e=>{console.error(e.stack?.slice(0,1260)||e);process.exit(1)})
