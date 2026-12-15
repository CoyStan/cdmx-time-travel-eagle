// Launch from a real moment in the standalone. The branch must wait for
// player input, repeat from the same point and accept different controls.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {open} from './player.mjs'
import {takes,schedule} from './takes.mjs'

const [out,...wanted]=process.argv.slice(2)
const fps=Number(process.env.FPS||60)
const coarse=process.env.COARSE!=='0'
const {abs,max,hypot}=Math
const f=n=>+n.toFixed(7)
const result={fps,coarse,runs:[]}
mkdirSync(out,{recursive:true})
const save=()=>writeFileSync(join(out,'practice.json'),JSON.stringify(result,null,2))

async function main(){
  const page=await open({file:process.env.STANDALONE,touch:coarse})
  const {game,s,down,up,press,$,draw,document,validate}=page
  const replay=game.replay
  game.lab.release()
  const at=()=>[...s.p.array(),s.vx,s.vy,s.vz,s.speed,s.bank,s.tuck,s.yawRate,s.heldTuck]
  const pose=()=>[...game.eagle.remember()]
  const diff=(a,b)=>max(...a.map((n,i)=>abs(n-b[i])))
  const held=new Set()
  function change(k,on){
    if(held.has(k)===on)return
    if(on){held.add(k);down(k)}else{held.delete(k);up(k)}
  }
  function release(){for(const k of held)change(k,false)}
  const step=()=>draw(1/fps)
  const button=(id,on,n=56)=>{
    const node=$(id)
    const body={target:node,currentTarget:node,pointerType:'touch',pointerId:n,
      button:0,clientX:60,clientY:110,preventDefault(){}}
    if(on)node.onpointerdown(body)
    else node.onpointerup(body)
  }
  const run=(inputs,first,end,visit)=>{
    let k=0
    const pre=new Set()
    while(k<inputs.length&&inputs[k][0]<first){
      const [,code,on]=inputs[k++]
      if(on)pre.add(code)
      else pre.delete(code)
    }
    for(const code of pre)change(code,true)
    if(!pre.size&&first>0)press('Enter')
    for(let i=first;i<end;i++){
      while(k<inputs.length&&inputs[k][0]===i){
        const [,code,on]=inputs[k++]
        change(code,on)
      }
      step()
      visit(i+1)
    }
    release()
  }
  function report(){
    return {x:at().map(f),events:s.moments.map(e=>[e.kind,f(e.at),e.craft]),cargo:s.lostGoods,
      capsizes:s.capsizes,shards:s.shards,scattered:s.scattered,impacts:s.hitCount,
      touches:s.touches,score:s.line.best,depth:s.lastBreach?.deepest}
  }
  function clean(){
    assert.equal(s.elapsed,0)
    assert.ok(s.manual&&!replay.active&&!game.nav.trials.run)
    assert.ok(!s.moments.length&&!s.line.best&&!s.hulls.size&&!s.damage.size&&!s.freight.size)
    assert.ok(!s.hitCount&&!s.wingHits&&!s.spills&&!s.parcels.size&&!s.lostGoods&&!s.responders.size)
    assert.ok(!s.waterRun&&!s.rebound&&!s.lastHit&&!s.lastTouch)
    assert.ok(game.life.boats.every(b=>!b.hull&&!b.cargo&&!b.tilt))
    assert.equal($('repeatFlight').hidden,!coarse)
  }
  function wait(){
    const p=at(),wing=pose()
    for(let i=0;i<15;i++)step()
    clean()
    assert.deepEqual(at(),p)
    assert.deepEqual(pose(),wing)
    assert.ok($('notice').classList.contains('show'))
    return game.status.time
  }
  for(const name of wanted.length?wanted:['spin','potters','underpass','sunraid','lane']){
    const plan=takes[name],inputs=schedule(plan,fps)
    const end=Math.round(fps*plan.duration)
    press('Tab')
    if(plan.course){
      const i=game.nav.trials.courses.findIndex(c=>c.key===plan.course)
      $('skill').click()
      document.querySelector('[data-route="'+i+'"]').click()
    }else document.querySelector('[data-start="'+plan.start+'"]').click()
    assert.ok($('repeatFlight').hidden)
    const samples=[]
    run(inputs,0,end,i=>{
      assert.ok(abs(s.elapsed-i/fps)<1e-5)
      samples[i]={p:at(),wing:pose(),time:game.status.time}
    })
    await validate()
    const entry={name,original:report()}
    result.runs.push(entry)
    press('KeyX');step()
    assert.ok(replay.active)
    if(name==='underpass'||name==='lane'||name==='sunraid'||name==='stones'){
      for(let i=0;i<=96&&replay.shot;i++)press('ArrowUp')
      assert.ok(!replay.shot)
      const slider=$('seek')
      slider.value=name==='underpass'?1.6:name==='lane'?1.11:name==='stones'?2.86:9.7
      slider.oninput()
      step()
      assert.equal($('replayPlay').textContent,'Play')
      if(name==='underpass')assert.ok(replay.state.depth>1)
    }
    entry.cursor=f(replay.cursor)
    entry.button=$('practise').firstChild.textContent
    assert.ok(!$('practise').hidden)
    if(name==='spin'||name==='lane')press('KeyY')
    else $('practise').click()
    clean()
    const time=wait()
    const first=Math.round(s.airStart*fps)
    const saved=samples[first]
    assert.ok(saved&&abs(s.airStart-first/fps)<1e-5&&abs(time-saved.time)<1e-5)
    entry.first=first
    entry.point=f(s.airStart)
    entry.drift=f(diff(at(),saved.p))
    entry.wingDrift=f(diff(pose(),saved.wing))
    assert.ok(entry.drift<1e-6)
    assert.ok(entry.wingDrift<1e-6)
    if(name==='lane')assert.ok(s.heldTuck>.97&&s.tuck>.61)
    if(name==='underpass')assert.ok(s.p.y>0&&s.airStart<1)
    if(name==='stones'){
      assert.ok(s.waterDrive?.spent>0&&s.waterDrive.spent<63.5&&s.waterDrive.dirty)
      entry.remaining=63.5-s.waterDrive.spent
    }
    const reference=[]
    let maximum=0
    const repeat=()=>{
      let drift=0,arm=1
      run(inputs,first,end,i=>{
        const p=samples[i].p
        drift=max(drift,hypot(s.p.x-p[0],s.p.y-p[1],s.p.z-p[2]))
        arm=Math.min(arm,s.arm)
        const actual=at().concat(s.depth||0)
        if(reference[i])maximum=max(maximum,diff(actual,reference[i]))
        else reference[i]=actual
        assert.ok(Number.isFinite(s.speed+drift+game.camera.position.y))
      })
      return {...report(),drift:f(drift),arm:f(arm)}
    }
    entry.attempt=repeat()
    save()
    assert.ok(entry.attempt.arm>.5)
    assert.equal(entry.attempt.cargo,entry.original.cargo)
    assert.equal(entry.attempt.shards,entry.original.shards)
    if(name==='pivot'||name==='round'){
      assert.ok(entry.attempt.drift<1e-5)
      assert.equal(entry.attempt.score,entry.original.score)
      const sequence=[['vault',12147],['vault',12142],['hairpin',undefined]]
      // The longer challenge take reaches the next boat after the
      // sixth gate. The shorter free-flight take ends before that bow.
      if(name==='round')sequence.push(['vault',12141])
      assert.deepEqual(entry.attempt.events.map(([kind,,craft])=>[kind,craft]),sequence)
    }
    if(name==='underpass')assert.ok(entry.attempt.depth>2.2&&entry.attempt.events.some(([e])=>e==='keel'))
    if(name==='stones'){
      assert.ok(entry.attempt.drift<1e-5)
      assert.equal(entry.attempt.events.filter(([e])=>e==='skip').length,2)
      assert.ok(entry.attempt.events.some(([e])=>e==='breach'))
    }
    if(coarse)$('repeatFlight').click()
    else press('KeyR')
    assert.equal(wait(),time)
    const retry=repeat()
    // Identical controls at the same display cadence must produce the
    // same motion on every frame, including deep water and turn recovery.
    entry.maxRepeatDifference=maximum
    assert.equal(maximum,0)
    assert.deepEqual(retry,entry.attempt)
    entry.repeat=true
    if(name==='spin'){
      assert.equal(entry.attempt.capsizes,1)
      assert.equal(entry.attempt.cargo,117)
      press('KeyR')
      assert.equal(wait(),time)
      if(coarse)button('diveBtn',true)
      else down('ShiftLeft')
      let bow
      for(let i=0;i<fps*2.6;i++){
        step()
        if(!bow&&s.vault&&s.boatLine&&s.boatETA<.413)bow={t:s.elapsed,id:s.vault.id,eta:s.boatETA}
      }
      if(coarse)button('diveBtn',false)
      else up('ShiftLeft')
      entry.vault=report()
      assert.ok(!s.hitCount&&!s.lostGoods&&s.moments.some(e=>e.kind==='vault'))
      // Move the same practice point closer. A flap on the very first
      // frame must see the new boat, with no event from the old line.
      assert.ok(bow)
      press('KeyX')
      for(let i=0;i<=96&&replay.shot;i++)press('ArrowUp')
      assert.ok(!replay.shot)
      $('seek').value=bow.t
      $('seek').oninput()
      step()
      $('practise').click()
      wait()
      assert.ok(s.boatLine&&s.vault?.id===bow.id&&abs(s.boatETA-bow.eta)<1e-6)
      if(coarse){button('flapBtn',true);button('flapBtn',false)}
      else press('Space')
      assert.ok(s.pending===1&&s.timedCraft===s.vault&&s.snap>1)
      for(let i=0;i<fps*1.1;i++)step()
      entry.firstBeat=report()
      const perfect=s.moments.find(e=>e.kind==='vault')
      entry.precise=perfect?.precise
      save()
      assert.ok(!s.hitCount&&perfect?.precise)
    }
    await validate()
    console.error(name,first,entry.button,entry.wingDrift,entry.attempt.drift,entry.attempt.arm,entry.attempt.cargo,entry.attempt.shards)
    save()
  }
  press('Tab')
  document.querySelector('[data-start="0"]').click()
  assert.ok($('repeatFlight').hidden)
  step()
  assert.ok(s.elapsed>0&&s.airStart===0)
  const status=await page.close()
  result.html=status.sha256;result.frames=status.frames;result.errors=status.errors
  save()
  console.log(JSON.stringify({cases:result.runs.length,frames:result.frames,errors:result.errors}))
}
main().then(()=>process.exit(0),e=>{save();console.error(e);process.exit(1)})
