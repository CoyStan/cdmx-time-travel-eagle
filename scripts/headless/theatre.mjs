// Exercise the replay UI of the standalone. Recreate a real approach
// through keyboard events, let X choose the subject and verify backwards
// seeking, both views and return to the live flight. Optional individual
// software renders are sampling evidence, never continuous video.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {open} from './player.mjs'
import {takes} from './takes.mjs'
import {save} from './capture.mjs'
import {software} from './dawn.mjs'
import {fishery,swimPose} from '../../src/native/shoals.js'
import {feedingPose} from '../../src/native/surface-fish.js'

// Look up the same seeded fish in the recorded burst on either side
// of a seek. Ignore the next subframe event until its own start time.
function shoals(game,r){
  if(!r.shoals?.length)return []
  const fish=[]
  const v=new Float64Array(12)
  fishery(game.city).nearby(r.p.x,r.p.z,18,q=>{
    const e=r.shoals.findLast(p=>p.id===q.id&&p.at<=r.elapsed)
    if(!e)return
    swimPose(v,0,q,q.fish[0],e,r.elapsed)
    fish.push([q.id,...v.slice(0,3),v[8]])
  })
  return fish
}

const {min,max,abs}=Math
const fixed=x=>+x.toFixed(6)
const markers={
  strike:[-.421,-.173,-.081,-.034,-.01,.006,.023,.068,.135,.243,.39,.52,.774],
  branch:[-.233,-.113,-.054,-.013,.011,.029,.058,.095,.166,.251,.422,.683,.858],
  hairpin:[-1.47,-1.31,-1.14,-1.061,-.988,-.86,-.71,-.566,-.4,-.257,-.16,-.086,.004,.124,.271,.44,.73],
  petals:[-.137,-.038,.041,.097,.139,.204,.291,.416,.487,.779,1.06,1.41],
  herbs:[-.133,-.038,.039,.094,.158,.244,.361,.49,.632,.943,1.28,1.6],
  capsize:[-.107,.12,.311,.526,.92,1.53,2.51,3.106,3.66,4.35],
  shatter:[-.123,-.052,.016,.083,.187,.316,.521,.773,1.17,1.67],
  cloth:[-.162,-.044,.046,.121,.202,.347,.659,1.1,1.38],
  skip:[-.784,-.59,-.42,-.348,-.31,-.283,-.267,-.245,-.218,-.134,-.03,.072,.21,.43,.61,.845],
  overboard:[-.118,.21,.54,1.18,3.57,4.22],breach:[-.846,-.491,-.19,-.05,-.037,-.032,-.026,-.02,-.014,-.008,.014,.153,.34,.66]
}
const launch={market:1,street:1,tree:5,quay:4,potters:6,drapes:6,blooms:7,bowls:8,rolls:9,petals:7,herbs:9}
const [out,controls,...paths]=process.argv.slice(2)
const output={mode:software?'Selected software replay frames':'Standalone replay and live state validation',runs:[]}
const initial=Date.now()
function stock(s){
  return [...s.damage].map(([id,q])=>[id,q.at,q.mask,q.empty,
    q.groups.map(g=>g&&[g.at,g.items.filter(Boolean).length,g.swing?.kind||null])])
}
function inventory(s){
  return [...s.parcels??[]].map(([id,q])=>[id,q.at,q.mask,
    q.items.filter(Boolean).map(e=>[fixed(e.body.start),fixed(e.body.end.time),
      e.fragment&&s.elapsed>=e.fragment.flight.start?1:0])])
}
function snap(s,game){
  return {time:s.elapsed,p:s.p.array(),vel:[s.vx,s.vy,s.vz],yaw:s.yaw,bank:s.bank,
    actors:[...s.responders].map(b=>[b.id,b.response.age]),events:s.moments.map(e=>[e.id,e.at,e.kind]),
    goods:stock(s),parcels:inventory(s),shards:s.shards,scattered:s.scattered,
    onlookers:[...s.involved].map(p=>[p.id,p.notice,p.stoppage,p.watchTurn,p.concern,p.audience]),
    boats:game.life.boats.map(b=>[b.x,b.z,b.delay,b.drift,b.tilt?.roll,b.hull?.id,b.cargo?.id]),
    camera:game.camera.position.array(),rotation:game.camera.rotation.array(),fov:game.camera.fov,
    skin:game.eagle.palette.slice()}
}
async function run(){
  mkdirSync(out,{recursive:true})
  const page=await open({file:process.env.STANDALONE,width:+(process.env.WIDTH||960),height:+(process.env.HEIGHT||540),buffer:true})
  const {s,game,down,up,press,draw,document,$}=page
  const dump=()=>writeFileSync(join(out,'replay.json'),JSON.stringify(output,null,2))
  output.report=page.report
  output.boot=(Date.now()-initial)/1000
  const {view,replay}=game,paint=view.render.bind(view)
  let drawPixels=false
  view.render=(...args)=>{if(!software||drawPixels)paint(...args)}
  game.lab.release()
  for(const name of paths.length?paths:['capsize','breach','crew']){
    const record=JSON.parse(readFileSync(join(controls,'free-'+name+'.json'),'utf8'))
    const row={name,samples:[],maxDrift:0}
    output.runs.push(row)
    const fps=Math.round(record.run.frames/record.timeline.at(-1)[0])
    let cursor=0
    const held=new Set()
    function keys(){
      while(cursor<record.keys.length&&record.keys[cursor][0]<=s.elapsed+.00001){
        const [,key,on]=record.keys[cursor++]
        if(on){held.add(key);down(key)}
        else{held.delete(key);up(key)}
      }
    }
    press('Tab')
    document.querySelector('[data-start="'+(launch[name]??takes[name]?.start??0)+'"]').click()
    keys()
    press('KeyR')
    for(const point of record.timeline){
      keys()
      draw(1/fps)
      const drift=max(...[s.elapsed,...s.p.array(),s.speed].map((x,j)=>abs(x-point[j])))
      row.maxDrift=max(row.maxDrift,drift)
      assert.ok(drift<.0001,'input drift on '+name+' at '+s.elapsed+' s')
      if(cursor%13===1&&!software)await page.validate()
    }
    for(const key of held)up(key)
    const live=snap(s,game)
    press('KeyX')
    assert.ok(replay.active)
    const event=replay.shot
    const expected={crew:'overboard',breach:'breach',capsize:'capsize',duck:'breach',potters:'shatter',drapes:'cloth',blooms:'shatter',petals:'petals',herbs:'herbs'}[name]
    if(expected)assert.equal(event?.kind,expected)
    if(['spin','sunraid'].includes(name))assert.equal(event?.kind,'capsize')
    if(name==='underpass')assert.equal(event?.kind,'breach')
    if(name==='pivot')assert.equal(event?.kind,'hairpin')
    if(name==='skip')assert.equal(event?.kind,'skip')
    if(name==='rebound'){
      assert.equal(event?.kind,'strike')
      assert.equal(event.grade,'hard')
    }
    if(name==='tree'||name==='street')assert.equal(event?.kind,'branch')
    if(name==='bowls'||name==='rolls'){
      assert.equal(event?.carry,name==='bowls'?'pottery':'cloth')
      assert.equal(event.dropped,1)
      assert.ok(event.wing)
    }
    if(name==='market')assert.equal(event?.carry,'maize')
    row.event=event
    row.label=$('replayName').textContent
    const slider=$('seek'),from=+slider.min,to=+slider.max
    row.range=[from,to]
    const marks=process.env.MARKS?.split(',').map(Number)??(event.carry?
      [-.124,-.058,.021,.085,.22,.4,.53,.571,.66,.84,1.1,1.39]:markers[event.kind]??[-.12,.11,.43,.74,1.16])
    const selected=marks.map(x=>event.at+x).filter(t=>t>=from&&t<=to).sort((a,b)=>a-b)
    console.error(name,'live frames',record.run.frames,'focus',event.kind,'at',event.at,'range',from,to)
    let previous=-Infinity
    for(let i=0;i<2400&&replay.active&&selected.length;i++){
      const target=selected[0],now=replay.cursor
      const lead=max(.005,min(.017,abs(now-previous)))*(+(process.env.WARMUP||2)+.991)
      if(!drawPixels&&target-now<lead)view.resetHistory()
      drawPixels=target-now<lead
      previous=now
      draw(1/60)
      if(drawPixels||i%88===0)await page.validate()
      if(!replay.active||replay.cursor+1e-8<target)continue
      const r=replay.state,b=r.replay.actors[event.craft]
      const frame={target:fixed(target-event.at),time:fixed(r.elapsed),age:fixed(r.elapsed-event.at),
        p:r.p.array(),speed:r.speed,cam:game.camera.position.array(),fov:game.camera.fov,
        tilt:b?.tilt&&{...b.tilt},boat:b&&[b.x,b.z,b.a,b.drift],crew:b?.response&&[b.response.type,b.response.age,b.response.unseat],
        actors:r.responders.size,breach:r.breach,depth:r.depth,shoals:shoals(game,r),
        stock:stock(r),parcels:inventory(r),witnesses:r.replay.actors.filter(p=>p?.audience>.05).length,
        goods:b?.cargo?.items.filter(p=>p&&r.elapsed>=p.start&&r.elapsed<=p.start+p.life).length||0}
      if(event.kind==='capsize'&&frame.age>.41&&frame.age<3.62)assert.equal(frame.goods,117)
      if(event.carry&&Math.abs(frame.age)>.04){
        const q=r.parcels.get(event.actor)
        assert.equal(!!q,frame.age>0)
        if(q&&name==='bowls'){
          const impact=record.events.find(e=>e.kind==='bowl'&&e.actor===event.actor)
          assert.ok(impact&&impact.at>event.at+.3)
          assert.equal(q.items.filter(e=>e?.fragment&&r.elapsed>=e.fragment.flight.start).length,
            r.elapsed>=impact.at?impact.shards:0)
          assert.equal(r.moments.some(e=>e.kind==='bowl'),r.elapsed>=impact.at)
        }
      }
      if(event.site!==undefined&&frame.age>.014){
        const group=r.damage.get(event.site)?.groups[event.index]
        assert.ok(group,'Market movement at '+frame.age)
        if(event.kind==='shatter')assert.ok(group.gone&&group.items.filter(Boolean).length>=event.shards)
        if(event.kind==='cloth')assert.equal(group.swing.kind,'curtain')
      }
      assert.ok(frame.cam.every(Number.isFinite))
      if(event.kind==='breach'&&abs(frame.p[1])<.33&&!process.env.LEGACY_LENS){
        assert.ok(frame.p[1]*frame.cam[1]>=0,'Lens crossed the surface before the bird')
        assert.ok(abs(frame.p[1]-frame.cam[1])<.037,'Surface lens separation')
      }
      if(event.kind==='capsize'&&frame.age>.7&&frame.age<2.43)assert.ok(abs(frame.tilt.roll)>2.47)
      if(software){
        assert.ok(drawPixels)
        frame.path=name+'-'+String(row.samples.length).padStart(2,'0')+'.png'
        frame.png=await save(page,join(out,frame.path))
      }
      console.error(name,frame.age,frame.tilt?.roll,frame.depth,frame.path||'')
      row.samples.push(frame)
      selected.shift()
      dump()
    }
    assert.ok(replay.active&&!selected.length&&row.samples.length)
    drawPixels=false
    const seek=t=>{slider.value=t;slider.oninput();draw();return replay.state}
    // Seek directly across a surface jump, including cases whose alarm
    // and launch were separated by several frames. The clock survives
    // while the submerged school and falling water take their own paths.
    if(record.leaps?.length){
      row.leaps=[]
      for(const e of record.leaps){
        const t=e.at+.5*e.flight
        if(t<=from+.08||t>=to-.06)continue
        let school
        fishery(game.city).nearby(e.x,e.z,3,q=>{if(e.id===q.id)school=q})
        assert.ok(school)
        const sample=()=>{
          const r=seek(t),out=new Float64Array(12)
          const jump=r.leaps.find(q=>q.id===e.id&&q.i===e.i&&abs(q.at-e.at)<.00001)
          assert.ok(jump)
          feedingPose(out,0,school,school.feeders[e.i],null,jump,r.elapsed)
          assert.ok(abs(out[1]-e.vy**2/19.62)<.0001)
          return [...out].map(fixed)
        }
        seek(t+.05)
        const a=sample()
        seek(max(from,e.t-.064))
        assert.deepEqual(sample(),a)
        row.leaps.push({at:fixed(t),apex:a})
      }
    }
    const target=row.samples[Math.floor(row.samples.length/2)]
    seek(to-.01)
    const prior=seek(event.at-.111)
    if(event.site!==undefined)assert.ok(!prior.damage.get(event.site)?.groups[event.index])
    if(event.carry)assert.ok(!prior.parcels.has(event.actor))
    if(event.kind==='capsize'){
      const b=prior.replay.actors[event.craft]
      assert.ok(!b.tilt&&!b.cargo&&!prior.freight.size)
    }
    const again=seek(target.time)
    assert.deepEqual(stock(again),target.stock)
    assert.deepEqual(inventory(again),target.parcels)
    if(target.shoals.length){
      const fish=shoals(game,again)
      assert.equal(fish.length,target.shoals.length)
      for(const [i,row] of fish.entries())assert.ok(row.every((x,k)=>abs(x-target.shoals[i][k])<.00002))
    }
    if(event.kind==='breach'&&again.shoals){
      assert.ok(row.samples.some(q=>q.shoals.some(f=>f[4]>.1)))
    }
    if(event.site!==undefined)assert.ok(row.samples.some(q=>q.witnesses>0))
    if(target.tilt)for(const axis of ['roll','pitch','heave']){
      assert.ok(abs(again.replay.actors[event.craft].tilt[axis]-target.tilt[axis])<.00001)
    }
    if(event.kind==='breach'&&event.craft!=null&&row.samples.some(q=>q.tilt?.alarm!==undefined)){
      assert.ok(row.samples.some(q=>q.tilt?.alarm>.015&&abs(q.tilt.heave)>.002))
    }
    assert.ok(abs(again.depth-target.depth)<.0001)
    press('ArrowLeft');draw()
    assert.ok(replay.cursor<target.time)
    press('ArrowRight');press('KeyC');draw()
    assert.equal($('replayView').textContent,'Chase')
    press('KeyC');draw()
    row.moments=[]
    for(let i=0;i<=record.events.length+1;i++){
      if(i%2)press('ArrowDown')
      else $('later').click()
      draw()
      assert.ok(replay.active&&game.camera.position.array().every(Number.isFinite))
      assert.ok(game.camera.rotation.array().every(Number.isFinite))
      assert.equal($('replayPlay').textContent,'Play')
      row.moments.push([$('replayName').textContent,replay.shot?.id||0])
      if(!replay.shot){
        assert.ok($('replayView').hidden)
        press('Home');draw()
        assert.ok(abs(replay.cursor-Number(slider.min))<.0001)
        press('End');draw()
        assert.ok(abs(replay.cursor-live.time)<.0001)
      }
      if(replay.shot===event)break
    }
    assert.equal(replay.shot,event)
    assert.ok(row.moments.some(([title])=>title==='Full pass'))
    if(name==='blooms')assert.ok(row.moments.some(([title])=>title==='Through the water'))
    if(name==='blooms')assert.ok(row.moments.some(([title])=>title==='Clothesline'))
    if(name==='tree')assert.ok(row.moments.some(([title])=>title==='Fishing net'))
    if(name==='potters')assert.ok(row.moments.some(([title])=>title==='Through the cloth'))
    $('earlier').click();draw()
    assert.notEqual(replay.shot,event)
    press('BracketRight');draw()
    assert.equal(replay.shot,event)
    press('KeyX')
    assert.ok(!replay.active)
    assert.deepEqual(snap(s,game),live)
    row.restored=true
    draw()
    await page.validate()
    assert.ok(s.elapsed>live.time)
    press('KeyR')
    assert.ok(!s.hulls.size&&!s.moments.length&&!s.lostGoods&&!s.freight.size)
    assert.ok(!s.damage.size&&!s.shards&&!s.scattered&&!s.broken)
    assert.ok(!s.parcels.size&&!s.dropped&&!s.packShards&&!s.falling.size)
    assert.ok(game.life.boats.every(b=>!b.tilt&&!b.hull&&!b.cargo))
    row.restarted=true
    dump()
  }
  await page.close()
  dump()
  console.log(JSON.stringify(output.runs.map(q=>[q.name,q.label,q.samples.length,q.restored,q.restarted])))
}
run().then(()=>process.exit(0),e=>{console.error(e.stack?.slice(0,1800)||e);process.exit(1)})
