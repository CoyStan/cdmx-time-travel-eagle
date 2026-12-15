// Replay the keys (or the same holds through the pointer endpoints) in
// the packaged player. Cut a course from each new recording. Leave that
// start at rest, fly it manually again, check splits, and try a new bank.
import assert from 'node:assert/strict'
import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {open} from './player.mjs'

const [out,controls,...only]=process.argv.slice(2)
const touch=process.env.COARSE==='1'
const numbers={market:1,street:1,quay:4,tree:5,potters:6,drapes:6,blooms:7,petals:7,
  bowls:8,bowlsHigh:8,rolls:9,rollsHigh:9,herbs:9,sunraid:10,spin:11,bowline:11,underpass:11}
const buttons={ShiftLeft:'diveBtn',KeyE:'tuckBtn',KeyQ:'brakeBtn',KeyF:'plungeBtn',Space:'flapBtn'}
const axes={KeyD:[1,0],KeyA:[-1,0],KeyS:[0,-1],KeyW:[0,1]}
const {abs,max,round}=Math
const result={touch,runs:[],failed:[]}
mkdirSync(out,{recursive:true})
const save=()=>writeFileSync(join(out,'races.json'),JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toFixed(7):v,2))

async function main(){
  const page=await open({file:process.env.STANDALONE,touch,width:1136,height:640})
  const {game,s,draw,$,press,down,up,document,saves}=page
  game.lab.release()
  const held=new Map(),canvas=$('world'),trials=game.nav.trials
  let id=0,stick=0,x=0,y=0
  function point(el,action,n,u=0,v=0){
    el['onpointer'+action]({currentTarget:el,target:el,pointerType:'touch',pointerId:n,button:0,
      clientX:200+61*u,clientY:245-61*v,preventDefault(){}})
  }
  function key(code,on){
    if(held.has(code)===!!on)return
    const n=on?++id:held.get(code)
    if(on)held.set(code,n)
    else held.delete(code)
    if(!touch){(on?down:up)(code);return}
    const a=axes[code]
    if(a){
      x+=a[0]*(on?1:-1);y+=a[1]*(on?1:-1)
      if(!stick)point(canvas,'down',stick=n)
      if(x||y)point(canvas,'move',stick,x,y)
      else{point(canvas,'up',stick);stick=0}
    }else point($(buttons[code]),on?'down':'up',n)
  }
  const release=()=>{for(const k of held.keys())key(k,false)}
  const files=readdirSync(controls).filter(f=>/^(free|course)-.*\.json$/.test(f))
  for(const file of files){
    const label=file.split('.')[0],name=label.split('-')[1]
    if(only.length&&!only.includes(name)&&!only.includes(label))continue
    const {keys,timeline}=JSON.parse(readFileSync(join(controls,file)))
    const fps=round(1/timeline[0][0]),step=()=>draw(1/fps)
    const inputs=keys.map(([t,k,on])=>[round(t*fps),k,on])
    const poses=[],position=()=>[s.p.x,s.p.y,s.p.z]
    const e={label,fps}
    result.runs.push(e)
    function fly(first,visit){
      let j=0
      const pre=new Set()
      while(j<inputs.length&&inputs[j][0]<first){
        const [,code,on]=inputs[j++]
        if(on)pre.add(code)
        else pre.delete(code)
      }
      for(const k of pre)key(k,true)
      if(!pre.size&&first>0){
        if(touch){point(canvas,'down',++id);point(canvas,'up',id)}
        else press('Enter')
      }
      for(let i=first;i<timeline.length;i++){
        while(j<inputs.length&&inputs[j][0]===i){
          const [,code,on]=inputs[j++]
          key(code,on)
        }
        step()
        visit(i+1)
      }
      release()
    }
    $('pause').click()
    if(label.startsWith('course-')){
      const i=trials.courses.findIndex(c=>c.key===name)
      assert.ok(i>=0)
      if(trials.courses[i].opening)$('skill').click()
      else $('classic').click()
      document.querySelector('[data-route="'+i+'"]').click()
    }else document.querySelector('[data-start="'+(numbers[name]||0)+'"]').click()
    press('KeyR')
    fly(0,i=>{
      poses[i]=position()
      if(i===round(.34*fps)&&name==='canal'&&!label.startsWith('course-')){
        press('KeyX');step()
        assert.ok($('raceLine').hidden)
        press('KeyR');assert.ok(game.replay.active)
        press('KeyX')
      }
    })
    e.time=s.elapsed
    const original=[...saves]
    if(touch){assert.equal($('recall').hidden,false);$('recall').click()}
    else press('KeyX')
    step()
    assert.ok(game.replay.active&&!$('raceLine').hidden,label)
    if(touch)$('raceLine').click()
    else press('KeyR')
    const wait=()=>{
      const at=position(),run=trials.run
      assert.ok(run&&run.course.key==='line'&&!game.replay.active&&s.manual)
      for(let i=0;i<8;i++)step()
      assert.deepEqual(at,position())
      assert.equal(s.elapsed,0)
      assert.equal(run.index,0)
      assert.ok(!s.moments.length&&!s.line.best&&!s.hulls.size&&!s.damage.size&&!s.freight.size)
      assert.equal($('steer').dataset.state,'start')
      assert.match($('range').textContent,/^Beat /)
      assert.equal($('raceClock').textContent,'0.00 s')
      assert.equal($('trialName').textContent,'Your line')
      assert.ok(!$('trial').hidden&&$('finish').hidden&&$('retry').hidden)
      assert.equal($('repeatFlight').hidden,!touch)
      return run
    }
    const run=wait(),course=run.course
    const first=e.first=round(s.airStart*fps)
    e.gates=course.gates.length
    e.water=course.gates.filter(g=>g.y<-.43).length
    e.par=course.par
    const at=position(),before=course.reference
    assert.ok(poses[first]&&at.every((n,i)=>abs(n-poses[first][i])<1e-6))
    let drift=0,missed=0
    fly(first,i=>{
      const p=poses[i]
      drift=max(drift,Math.hypot(s.p.x-p[0],s.p.y-p[1],s.p.z-p[2]))
      if(run.behind)missed++
    })
    Object.assign(e,{passed:run.index,drift,missed,finish:run.finish,
      score:$('finishTop').textContent,hint:$('finishHint').textContent})
    if(!run.finish||$('finish').hidden||missed)result.failed.push(label)
    if(run.finish){
      assert.ok(abs(course.reference.time-Math.min(before.time,run.finish.time))<1e-7)
      e.worstSplit=max(...run.finish.splits.map((t,i)=>abs(t-before.splits[i])))
    }
    assert.deepEqual([...saves],original)
    if(touch)$('repeatFlight').click()
    else press('KeyR')
    const retry=wait()
    assert.deepEqual(at,position())
    assert.equal(retry.course,course)
    if(name==='pivot'||name==='lane'){
      key('KeyD',true)
      for(let i=0;i<round(fps*1.1);i++)step()
      release()
      const p=poses[first+round(fps*1.1)]
      e.deviation=Math.hypot(s.p.x-p[0],s.p.z-p[2])
      assert.ok(e.deviation>4&&retry.index<2)
    }
    await page.validate()
    console.error(label,first,e.passed+'/'+e.gates,drift,missed,e.finish?.medals,e.worstSplit)
    save()
  }
  assert.ok(result.runs.length)
  $('pause').click()
  document.querySelector('[data-start="0"]').click()
  assert.equal(trials.run,null)
  assert.ok($('trial').hidden&&$('repeatFlight').hidden)
  draw()
  assert.ok(s.elapsed>0)
  const status=await page.close()
  result.frames=status.frames;result.sha256=status.sha256;result.errors=status.errors
  save()
  console.log(JSON.stringify({frames:result.frames,runs:result.runs.length,failures:result.failed,errors:result.errors}))
  assert.deepEqual(result.failed,[])
}
main().then(()=>process.exit(0),err=>{save();console.error(err);process.exit(1)})
