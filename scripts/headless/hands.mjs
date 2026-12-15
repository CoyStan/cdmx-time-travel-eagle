// Exercise the actual pointer, capture cancellation, panel and touch
// button callbacks in the standalone. A simultaneous look turns only
// the display. The route, poses and contacts match the keyboard trial.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {open} from './player.mjs'
import {takes} from './takes.mjs'

const [out,controls,...only]=process.argv.slice(2)
const actions={ShiftLeft:'diveBtn',Space:'flapBtn',KeyE:'tuckBtn',KeyQ:'brakeBtn',KeyB:'lookBtn',KeyZ:'focusBtn',KeyF:'plungeBtn'}
const cases={potters:[6,1.31,1.91],drapes:[6,2.16,2.751],blooms:[7,1.18,1.94],
  bowls:[8,.869,1.839],rolls:[9,.869,1.839],market:[1,.44,1.58],
  capsize:[0,6.54,8.37],crew:[0,2.1,3.82],breach:[0],quay:[4],turn:[0]}
const axes={KeyA:[-1,0],KeyD:[1,0],KeyS:[0,-1],KeyW:[0,1]}
const {max,abs}=Math
const round=v=>+v.toFixed(6)
async function main(){
  mkdirSync(out,{recursive:true})
  const page=await open({file:process.env.STANDALONE,width:1136,height:640,touch:true,buffer:true})
  const {$,s,game,document,draw,validate}=page
  const canvas=$('world')
  let next=0,stick=0,x=0,y=0,live,drag=false,combine=false,slid=0,flap=false
  const wobble=Number(process.env.THUMB_PX||0)
  const held=new Map(),put=game.view.render.bind(game.view)
  game.view.render=(...args)=>{
    live=[...game.camera.position.array(),...game.camera.rotation.array(),game.camera.fov]
    put(...args)
  }
  game.lab.release()
  function point(node,event,id,u=0,v=0,button=0){
    const fn=event==='lostpointercapture'?node.onlostpointercapture:node['onpointer'+event]
    if(wobble&&node===canvas&&event==='move'&&u&&!v&&!button)
      v=wobble/61*Math.sin(s.elapsed*7.2+.723)
    fn.call(node,{currentTarget:node,target:node,pointerId:id,pointerType:'touch',button,
      clientX:173+61*u,clientY:268-61*v,preventDefault(){}})
  }
  function shift(code,on,cancel=false){
    if(held.has(code)===!!on)return
    // A diagonal slide from Brake keeps that button captured while
    // firing Flap. A release of either button can arrive first.
    if(code==='Space'&&held.has('KeyQ')&&(on||held.get(code)===held.get('KeyQ'))){
      const id=held.get('KeyQ')
      if(on)held.set(code,id)
      else held.delete(code)
      point($('brakeBtn'),'move',id,on?.858:0,on?-1.12:0)
      slid=on?id:0
      return
    }
    if(code==='KeyQ'&&!on&&held.get(code)===held.get('Space')){
      held.delete('Space')
      slid=0
    }
    if(code==='Space'&&flap&&held.has('ShiftLeft')){
      const id=held.get('ShiftLeft')
      assert.ok(id)
      if(on)held.set(code,id)
      else held.delete(code)
      point($('diveBtn'),'move',id,on?1.17:.03,.08)
      slid=on?id:0
      return
    }
    if(code==='KeyE'&&combine&&(slid||on&&held.has('ShiftLeft'))){
      const id=slid||held.get('ShiftLeft')
      if(on)held.set(code,id)
      else held.delete(code)
      point($('diveBtn'),'move',id,-.328,on?.89:0)
      slid=on?id:0
      return
    }
    const id=on?++next:held.get(code)
    if(on)held.set(code,id)
    else held.delete(code)
    if(axes[code]){
      const [u,v]=axes[code]
      x+=u*(on?1:-1);y+=v*(on?1:-1)
      if(drag)return
      if(!stick)point(canvas,'down',stick=id)
      if(x||y)point(canvas,'move',stick,x,y)
      else{
        point(canvas,cancel?'cancel':'up',stick)
        stick=0
      }
    }else{
      assert.ok(actions[code],code)
      point($(actions[code]),on?'down':cancel?'cancel':'up',id)
    }
  }
  const result={mode:'Packaged pointer callbacks and validation adapter',runs:[]}
  if(wobble)result.verticalTravel=wobble
  if(existsSync(join(controls,'free-rebound.json')))cases.rebound=[0]
  if(existsSync(join(controls,'free-petals.json')))cases.petals=[7,1.057,1.973]
  if(existsSync(join(controls,'free-herbs.json')))cases.herbs=[9,.71,1.657]
  for(const name of ['sunraid','spin','bowline','underpass','pivot','skip']){
    if(existsSync(join(controls,'free-'+name+'.json')))cases[name]=[takes[name].start]
  }
  for(const [id,c] of game.nav.trials.courses.entries()){
    if(c.opening&&existsSync(join(controls,'course-'+c.key+'.json')))cases[c.key]=[{course:id}]
  }
  const save=()=>writeFileSync(join(out,'pointers.json'),JSON.stringify(result,null,2))
  for(const [key,[id,from,to]] of Object.entries(cases)){
    if(only.length&&!only.includes(key))continue
    const special=id.course!=null
    combine=['quay','drapes','loom','lane'].includes(key)
    flap=['petals','herbs','rebound','sprint','skip'].includes(key)
    const baseline=JSON.parse(readFileSync(join(controls,(special?'course-':'free-')+key+'.json'),'utf8'))
    const fps=Math.round(baseline.run.frames/baseline.timeline.at(-1)[0])
    const run={key,fps,compared:0,drift:0,rear:0,watch:0,largestTurn:0,fingers:0,angles:[]}
    result.runs.push(run)
    let cursor=0,prior=''
    $('pause').click()
    assert.ok(!$('pauseScreen').hidden)
    if(special){
      $('skill').click()
      document.querySelector('[data-route="'+id.course+'"]').click()
      for(let i=0;i<11;i++)draw(1/fps)
      const c=game.nav.trials.run.course
      assert.equal($('range').textContent,c.opening[1])
      drag=!!c.slalom
      if(drag){
        // Keep one continuous grip for all the reversals.
        point(canvas,'down',stick=++next)
        shift('ShiftLeft',true)
        if(c.fold)shift('KeyE',true)
        for(let i=0;i<12;i++)draw(1/fps)
      }
    }else document.querySelector('[data-start="'+id+'"]').click()
    assert.equal(s.elapsed,0)
    assert.ok(!s.damage.size&&!s.hulls.size)
    for(const row of baseline.timeline){
      while(cursor<baseline.keys.length&&baseline.keys[cursor][0]<=s.elapsed+.00001){
        const [,code,on]=baseline.keys[cursor++]
        shift(code,on,!on)
      }
      if(from)shift('KeyB',s.elapsed>=from&&s.elapsed<to)
      if(drag)point(canvas,'move',stick,x,y)
      const pressed=new Set()
      for(const [code,id] of held)pressed.add(axes[code]?stick:id)
      run.fingers=max(run.fingers,pressed.size)
      if(slid)run.sliding=(run.sliding||0)+1
      draw(1/fps)
      const mode=game.status.glance
      if(mode!==prior||mode&&run.compared%15===0){
        run.angles.push([round(s.elapsed),mode,...live.map(round)])
        prior=mode
      }
      const drift=max(...[s.elapsed,...s.p.array(),s.speed,s.skim,s.bestSkim,s.bank,s.tuck,s.checkLeft,s.checkRight,s.wingDip,s.altitude]
        .map((v,i)=>abs(v-row[i])))
      run.drift=max(run.drift,drift)
      assert.ok(drift<.0001,key+' diverged at '+s.elapsed+' by '+drift)
      const displacement=game.camera.position.distanceTo({x:live[0],y:live[1],z:live[2]})
      if(mode){
        run[mode]++
        run.largestTurn=max(run.largestTurn,displacement)
      }else assert.equal(displacement,0)
      assert.ok(live.every(Number.isFinite))
      if(++run.compared%45===0)await validate()
    }
    for(const code of [...held.keys()])shift(code,false)
    assert.equal(slid,0)
    if(combine)assert.ok(run.sliding>30)
    if(['sunraid','spin','bowline','underpass'].includes(key))assert.ok(run.fingers<=2)
    if(flap||key==='pivot'||key==='return'){
      assert.ok(run.sliding>0)
      assert.equal(run.fingers,key==='sprint'||key==='skip'?1:2)
    }
    if(drag){point(canvas,'up',stick);stick=0;drag=false}
    assert.equal(x*x+y*y+stick,0)
    assert.equal(s.shards,baseline.run.shards)
    if(key==='rebound')assert.equal(s.reboundCount,1)
    assert.equal(s.scattered,baseline.run.scattered)
    if(baseline.run.petals!==undefined)assert.equal(s.shedPetals,baseline.run.petals)
    assert.equal(s.capsizes,baseline.run.capsizes)
    assert.equal(s.hitCount,baseline.run.hard)
    assert.deepEqual(s.moments.map(e=>e.kind),baseline.events.map(e=>e.kind))
    if(special){
      const finish=game.nav.trials.run.finish
      assert.equal(finish.medals,7)
      assert.ok(abs(finish.time-baseline.finish.time)<.0001)
      run.finish=round(finish.time)
    }
    if(['capsize','crew','bowls','rolls','herbs','petals'].includes(key))assert.ok(run.watch>.74*fps,key+' watch '+run.watch)
    run.drift=round(run.drift);run.largestTurn=round(run.largestTurn)
    console.error(key,run.compared,run.drift,run.watch,run.rear,run.fingers)
    save()
  }
  // Exercise a partial stick, focus, braking and pointer cancellation.
  $('pause').click();document.querySelector('[data-start="0"]').click()
  point(canvas,'down',++next)
  point(canvas,'move',next,.61,.49)
  const grip=next
  shift('KeyQ',true);shift('KeyZ',true)
  for(let i=0;i<55;i++)draw()
  const roll=s.bank
  assert.ok(s.turn<-.32&&s.brake>.73&&game.status.focus<.45)
  point(canvas,'cancel',grip);shift('KeyQ',false,true);shift('KeyZ',false,true)
  for(let i=0;i<71;i++)draw()
  assert.ok(abs(s.turn)<.05&&s.brake<.02&&game.status.focus>.95)
  result.cancel={roll,bank:s.bank,focus:game.status.focus}
  // One control can be held by two fingers and a keyboard at once.
  // A later lost capture and a released key must each remove only
  // the matching hold. Also test loss of window focus with a grip.
  const wing=$('tuckBtn'),pressed=()=>wing.classList.contains('pressed')
  const skim=$('diveBtn'),finger=++next,other=++next
  page.press('KeyR')
  point(skim,'down',finger)
  point(skim,'move',finger,-.35,.52)
  assert.ok(!pressed())
  point(skim,'move',finger,-.35,.85)
  for(let i=0;i<29;i++)draw()
  assert.ok(pressed()&&s.heldTuck>.97&&skim.classList.contains('pressed'))
  point(skim,'move',finger,-.28,.46)
  assert.ok(pressed())
  point(wing,'down',other)
  point(skim,'move',finger,-.27,.11)
  assert.ok(pressed())
  point(wing,'up',other)
  assert.ok(!pressed()&&skim.classList.contains('pressed'))
  point(skim,'move',finger,-.31,1.03)
  point(skim,'cancel',finger)
  point(skim,'move',finger,-.31,1.03)
  point(skim,'lostpointercapture',finger)
  for(let i=0;i<27;i++)draw()
  assert.ok(!pressed()&&!skim.classList.contains('pressed')&&s.heldTuck<.02)
  result.skimSlide={overlap:true,cancelled:true,released:s.heldTuck}
  page.press('KeyR')
  const brake=$('brakeBtn'),beat=$('flapBtn')
  const isDown=btn=>btn.classList.contains('pressed')
  const thumb=++next,left=++next
  point(canvas,'down',left);point(canvas,'move',left,.77,0)
  point(skim,'down',thumb)
  for(let i=1;i<=13;i++)point(skim,'move',thumb,.032*i,.087*i)
  for(let i=0;i<26;i++)draw()
  assert.ok(isDown(brake)&&isDown(skim)&&s.brake>.83&&s.turn<-.55&&!pressed())
  result.skimTurn={brake:s.brake,roll:s.bank}
  point(brake,'down',other)
  point(skim,'move',thumb,-.47,1.14)
  assert.ok(pressed()&&isDown(brake))
  point(brake,'lostpointercapture',other)
  assert.ok(pressed()&&!isDown(brake))
  point(skim,'move',thumb,.46,1.1)
  assert.ok(isDown(brake)&&!pressed()&&!isDown(beat))
  point(skim,'move',thumb,.59,.49)
  point(skim,'move',thumb,.24,.25)
  point(skim,'move',thumb,0,0)
  assert.ok(!isDown(brake)&&!isDown(beat)&&!s.pending)
  for(const u of [.62,.81,1,.97,.79,.57,.81])point(skim,'move',thumb,u,.04)
  assert.ok(isDown(beat)&&s.pending===1)
  draw()
  assert.ok(s.beating&&!s.pending)
  point(skim,'cancel',thumb)
  point(skim,'move',thumb,1,0)
  point(skim,'lostpointercapture',thumb)
  point(canvas,'up',left)
  assert.ok(!isDown(beat)&&!isDown(skim)&&!s.pending)
  result.skimTurn.stroke=s.beating
  page.press('KeyR')
  const power=++next,turn=++next,extra=++next
  point(canvas,'down',turn)
  point(canvas,'move',turn,-1,.01)
  point(brake,'down',power)
  for(const d of [.11,.37,.49,.56,.74,.85,1,.64,.47,.9])point(brake,'move',power,.86*d,-1.19*d)
  assert.ok(isDown(brake)&&isDown(beat)&&s.pending===1)
  for(let i=0;i<18;i++)draw()
  assert.ok(s.pivot>.94&&s.turn>.97&&s.bank>.83)
  result.powerTurn={pivot:s.pivot,bank:s.bank,beats:s.beats}
  point(beat,'down',extra)
  point(brake,'cancel',power)
  point(brake,'lostpointercapture',power)
  point(brake,'move',power,.92,-1.28)
  assert.ok(!isDown(brake)&&isDown(beat))
  point(beat,'up',extra)
  point(canvas,'cancel',turn)
  for(let i=0;i<17;i++)draw()
  assert.ok(!isDown(beat)&&s.pivot<.004&&Math.abs(s.turn)<.01)
  result.powerTurn.cancelled=true
  const a=++next,b=++next
  page.press('KeyR')
  point(wing,'down',a)
  for(let i=0;i<10;i++)draw()
  point(wing,'down',b)
  point(wing,'up',a)
  page.down('KeyE');page.up('KeyE')
  point(wing,'lostpointercapture',a)
  for(let i=0;i<22;i++)draw()
  assert.ok(pressed()&&s.heldTuck>.99)
  page.down('KeyE')
  point(wing,'cancel',b)
  point(wing,'lostpointercapture',b)
  for(let i=0;i<17;i++)draw()
  assert.ok(!pressed()&&s.heldTuck>.99)
  page.up('KeyE')
  for(let i=0;i<21;i++)draw()
  assert.ok(s.heldTuck<.02)
  point(wing,'down',++next)
  page.down('KeyQ')
  point(canvas,'down',++next)
  point(canvas,'move',next,1,-1)
  for(let i=0;i<11;i++)draw()
  const before=s.elapsed
  assert.ok(s.heldTuck>.9&&s.brake>.7&&s.turn<-.8)
  page.window.dispatchEvent(new page.window.Event('blur'))
  assert.ok(!$('pauseScreen').hidden&&!pressed())
  draw()
  assert.equal(s.elapsed,before)
  $('resume').click()
  for(let i=0;i<45;i++)draw()
  assert.ok(s.heldTuck<.001&&s.brake<.002&&abs(s.turn)<.001)
  result.blur={held:s.heldTuck,brake:s.brake,turn:s.turn}
  const status=await page.close()
  result.html=status.sha256;result.frames=status.frames;result.errors=status.errors
  save()
  console.log(JSON.stringify({cases:result.runs.length,frames:result.frames,errors:result.errors}))
}
main().then(()=>process.exit(0),e=>{console.error(e.stack?.slice(0,1200)||e);process.exit(1)})
