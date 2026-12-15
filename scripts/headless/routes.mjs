// Dispatch keys and button clicks to the *packaged* listeners. Advance
// requestAnimationFrame at controlled intervals. These are functional DOM
// and Dawn validation runs, not a browser, a pixel capture or an FPS test.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {open} from './player.mjs'
import {takes,schedule} from './takes.mjs'

const flights={
  canal:{seconds:12},vault:{seconds:5,stroke:true},crew:{seconds:7,low:true},
  capsize:{seconds:11.7,low:true,rail:5.5},
  turn:{seconds:7.5,turn:true},market:{seconds:4,low:true,id:1},street:{seconds:5,id:1},
  tree:{seconds:4,id:5},quay:{seconds:7,id:4,tuck:true},
  potters:{seconds:4.2,id:6,low:true,shelf:1.4,shards:44},
  drapes:{seconds:4.2,id:6,low:true,shelf:1.4,tuck:true,shards:0},
  blooms:{seconds:5.8,id:7,low:true,shelf:1.4,shards:56},
  bowls:{seconds:4,id:8,low:true,carry:'pottery'},rolls:{seconds:4,id:9,low:true,carry:'cloth'},
  bowlsHigh:{seconds:4,id:8},rollsHigh:{seconds:4,id:9},
  petals:{seconds:3.2,id:7,flap:.75},herbs:{seconds:3.2,id:9,flap:.4},
  ...Object.fromEntries(['sunraid','spin','bowline','underpass','pivot','skip'].map(name=>{
    const take=takes[name]
    return [name,{seconds:take.duration,id:take.start,take}]
  })),
  rebound:{seconds:4.4,recover:true},
  plunge:{seconds:5,dip:3.6},breach:{seconds:5,dip:1.67,kick:true},duck:{seconds:5,dip:2.02,duck:1.26,kick:true}
}
const fixed=x=>+x.toFixed(5)
const {abs,max,min,hypot}=Math
function extent(game){
  const r=game.pilot.world.rig,m=game.camera.matrix,p=game.p
  let edge=0
  for(let i=0;i<r.length;i+=3){
    const x=p.x+r[i],y=p.y+r[i+1],z=p.z+r[i+2]
    const w=m[3]*x+m[7]*y+m[11]*z+m[15]
    if(w<=0)return Infinity
    const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13]
    edge=max(edge,abs(u/w),abs(v/w))
  }
  return edge
}
async function run(){
  const [out,...paths]=process.argv.slice(2)
  const fps=Number(process.env.FPS||60)
  const delay=Number(process.env.REACTION||.155)
  const quiet=process.env.MEASURE!=='1'
  mkdirSync(out,{recursive:true})
  const save=(name,data)=>writeFileSync(join(out,name+'.json'),JSON.stringify(data,null,2))
  const page=await open({file:process.env.STANDALONE})
  const {game,s,document,$,draw,press,validate,saves}=page
  const rows=game.nav.trials.courses
  const result={mode:'fixed-step DOM events with Dawn null',fps,responseSeconds:delay,routes:{},failures:[]}
  const {routes,failures}=result
  const held=new Set()
  let keys=[]
  function key(code,on=true){
    if(held.has(code)===!!on)return
    if(on){held.add(code);page.down(code)}else{held.delete(code);page.up(code)}
    keys.push([fixed(s.elapsed),code,Number(on)])
  }
  function release(){for(const k of held)key(k,false)}
  function start(id){
    press('Tab')
    assert.ok(!$('pauseScreen').hidden)
    document.querySelector('[data-start="'+id+'"]').click()
    assert.ok($('pauseScreen').hidden)
  }
  function course(c,i){
    if(i===0)press('KeyT')
    else if([1,11].includes(i)&&game.nav.trials.run?.finish&&game.nav.trials.next===i)press('KeyN')
    else{
      press('Tab')
      if(i>=10){
        if(i===10){
          press('ArrowRight')
          assert.equal($('skill').getAttribute('aria-pressed'),'true')
          press('ArrowDown');press('ArrowUp')
          press('Digit0')
          assert.ok(!$('pauseScreen').hidden)
        }else $('skill').click()
      }
      const row=document.querySelector('[data-route="'+i+'"]')
      assert.ok(!row.hidden,c.key+' hidden')
      if(i===10||i%2)press('Digit'+((i+1)%10))
      else row.click()
    }
    assert.equal(game.nav.trials.run.course.key,c.key)
    assert.ok(!$('trial').hidden)
    if(c.opening){
      for(let k=0;k<17;k++)draw(1/fps)
      assert.equal(s.elapsed,0)
      assert.equal(s.raceTime,0)
      assert.equal(game.status.time,3)
      assert.equal($('steer').dataset.state,'start')
      assert.equal($('range').textContent,c.opening[0])
      assert.equal($('raceClock').textContent,'0.00 s')
    }
  }
  async function route(name,c,i){
    const label=(c?'course-':'free-')+name
    const f=c?null:flights[name]
    release()
    if(c)course(c,i)
    else start(f.id||0)
    keys=[]
    if(!f?.take&&name!=='sky'&&name!=='under'&&name!=='curl'&&(!f?.dip||f.duck))key('ShiftLeft')
    if(name==='under'||name==='curl')key('KeyF')
    if(c?.slalom)key(c.slalom>0?'KeyD':'KeyA')
    if(f?.low||name==='loom'||name==='baskets')key('KeyS')
    if(f?.tuck||c?.key==='quay'||c?.fold||name==='loom')key('KeyE')
    press('KeyR')
    assert.equal(s.elapsed,0)
    const r=game.nav.trials.run
    const commands=[],timeline=[],leaps=new Set()
    const scheduled=f?.take?schedule(f.take,fps):[]
    let frames=0,cropped=0,peak=0,low=0,minSpeed=Infinity,top=0,arm=1
    let tapped=false,banked=false,turned=false,phase='',goAt=0,releaseAt=0,space=0
    let special
    for(let j=0;j<Math.round(fps*(c?c.par+9:f.seconds));j++){
      const t=s.elapsed
      while(scheduled[0]?.[0]===j){
        const [,code,on]=scheduled.shift()
        key(code,on)
      }
      if(f?.recover){
        key('KeyA',t<1.2-1e-8)
        if(!commands.length&&!$('cue').hidden&&$('maneuver').textContent==='Recover'&&$('cue').classList.contains('lit'))
          commands.push([fixed(t),'Recover'])
        if(!tapped&&commands.length&&t+1e-5>=commands[0][0]+delay){
          key('Space');space=t+.085;tapped=true
        }
      }
      if(f?.carry)key('KeyS',t<.82-1e-8)
      if(f?.shelf){
        key('KeyS',t<f.shelf-1e-8)
        if(f.tuck)key('KeyE',t<f.shelf-1e-8)
        if(f.id===7)key('KeyF',t>=2-1e-8&&t<3.2-1e-8)
      }
      if(f?.rail){
        key('ShiftLeft',t<f.rail-1e-8||t>=6.5-1e-8)
        key('KeyS',t<6.5-1e-8)
      }
      if(f?.dip){
        const diving=t+1e-8>=(f.duck||0)&&t<f.dip-1e-8
        key('KeyF',diving)
        if(f.kick&&t>=f.dip-1e-8&&!tapped){key('Space');space=t+.10;tapped=true}
        if(!tapped&&!$('cue').hidden&&$('maneuver').textContent==='Breach'&&$('cue').classList.contains('lit')&&!commands.length)
          commands.push([fixed(t),'Breach'])
      }
      if(f?.turn){
        if(!banked&&s.p.z<202){banked=true;key('KeyD')}
        if(banked&&!turned&&s.yaw< -1.437){turned=true;key('KeyD',false)}
      }
      const mode=$('steer').dataset.state,value=$('range').textContent
      if(c?.opening&&mode!==phase){
        phase=mode
        if(mode==='level'||mode==='go'||c.slalom&&(mode==='left'&&!held.has('KeyA')||mode==='right'&&!held.has('KeyD'))){
          commands.push([fixed(t),value])
          special={when:t+delay,mode,value}
        }
      }
      if(special&&t>=special.when-1e-8){
        if(name==='curl'){
          if(special.mode==='level'){
            key('KeyA',false);key('KeyF',false);key('Space');space=t+.093
          }else if(s.lastBreach)key('ShiftLeft')
          else key('KeyA')
        }
        if(name==='sprint'){
          if(special.mode==='level'){
            key('ShiftLeft',false);key('KeyF')
          }else{
            key('KeyF',false);key('Space');space=t+.093
          }
        }
        if(name==='return'){
          const enter=special.mode==='go'
          if(enter)key('ShiftLeft',false)
          key('KeyQ',enter);key('KeyA',enter);key('Space',enter)
          if(!enter)key('ShiftLeft')
        }
        if(c.slalom){
          key('KeyA',special.mode==='left')
          key('KeyD',special.mode==='right')
        }
        if(c.crossing&&special.mode==='go'){
          key('ShiftLeft',false)
          key('KeyF',!s.lastBreach)
          key('KeyE',!!s.lastBreach)
        }
        if(c.crossing&&special.mode==='level'&&held.has('KeyF')){
          key('KeyF',false);key('Space');space=t+.11
        }
        if(name==='under'&&special.mode==='go'){
          key('KeyF',false);key('Space');space=t+.111
        }
        if(name==='loom'){key('KeyS',false);key('KeyE',false)}
        if(name==='baskets'){
          if(special.mode==='go')key('KeyF')
          else if(special.value.startsWith('Release S'))key('KeyS',false)
          else key('KeyF',false)
        }
        special=null
      }
      if(f?.stroke&&s.boatLine&&s.boatETA<.43&&!tapped){space=t+.067;key('Space');tapped=true}
      if(f?.flap&&t+1e-8>=f.flap&&!tapped){space=t+.073;key('Space');tapped=true}
      if(c?.key==='bows'&&!tapped&&!$('cue').hidden&&$('maneuver').textContent==='Vault'&&$('cue').classList.contains('lit')){
        tapped=true;goAt=t+delay;commands.push([fixed(t),'Vault'])
      }
      if(c?.turns&&phase!==mode){
        phase=mode
        if(mode==='go'||mode==='level'){
          commands.push([fixed(t),value])
          if(mode==='go')goAt=t+delay
          else releaseAt=t+delay
        }
      }
      if(name==='twin'){
        if(!phase&&mode==='go'){phase='up';goAt=t+delay;commands.push([fixed(t),value])}
        if(phase==='up'&&value.includes('Shift')){phase='down';releaseAt=t+delay;commands.push([fixed(t),value])}
      }
      if(name!=='sky'&&goAt&&t>=goAt-1e-8){
        if(c.key==='bows'){space=t+.07;key('Space')}
        else if(name==='twin'){key('KeyW');key('Space')}
        else key('KeyD')
        goAt=0
      }
      if(space&&t>=space){key('Space',false);space=0}
      if(releaseAt&&t>=releaseAt-1e-8){
        if(name==='twin'){key('KeyW',false);key('Space',false)}
        else key('KeyD',false)
        releaseAt=0
      }
      if(name==='sky'&&t>=goAt){
        const a=c.gates[r.index],x=a.x-s.p.x,z=a.z-s.p.z,turn=Math.atan2(x,-z)-s.heading+.08*s.yawRate
        const angle=Math.atan2(Math.sin(turn),Math.cos(turn))
        const h=a.y-s.p.y-.299*s.vy,edge=max(.92,hypot(x,z)*.041)
        key('KeyA',angle<-.094);key('KeyD',angle>.094)
        key('KeyW',h>edge);key('KeyS',h< -edge)
        key('Space',h>-.8||s.speed<18.2)
        goAt=t+.108
      }
      draw(1/fps);frames++
      for(const e of s.leaps||[])leaps.add(e)
      const edge=extent(game)
      peak=max(peak,edge)
      if(edge>=1)cropped++
      if(s.altitude<2.2&&s.speed>14)low++
      minSpeed=min(minSpeed,s.speed);top=max(top,s.speed);arm=min(arm,s.arm)
      if(!Number.isFinite(edge+s.speed+s.altitude)||!game.eagle.palette.every(Number.isFinite))throw Error(name+' invalid at '+frames)
      timeline.push([s.elapsed,...s.p.array(),s.speed,s.skim,s.bestSkim,s.bank,s.tuck,s.checkLeft,s.checkRight,s.wingDip,s.altitude,edge,
        s.plunge,s.depth,s.wet,s.breach,game.camera.position.y].map(fixed))
      if(frames%30===0)await validate()
      if(r&&(r.finish||r.behind))break
    }
    await validate()
    const run=routes[label]={frames,cropped,edge:fixed(peak),minArm:fixed(arm),lowFrames:low,minSpeed:fixed(minSpeed),speed:fixed(s.speed),
      peakSpeed:fixed(top),skim:fixed(s.bestSkim),hard:s.hitCount,wing:s.wingHits,people:s.touches,falls:s.falls,
      spills:s.spills,capsizes:s.capsizes,rocks:s.rocks,lostGoods:s.lostGoods,brush:s.brushCount,branches:s.branchCount,recoveries:s.reboundCount,
      shards:s.shards,scattered:s.scattered,petals:s.shedPetals,broken:s.broken,witnesses:[...s.involved].length,score:s.line.best,events:s.moments.map(e=>e.kind+(e.precise?'*':'')+'@'+fixed(e.at)),
      finish:r?.finish?.time,medals:r?.finish?.medals,passed:r?.index,behind:r?.behind}
    save(label,{run,keys,commands,events:s.moments,leaps:[...leaps],passes:r?.passes,finish:r?.finish,
      columns:'elapsed x y z speed skim bestSkim bank tuck checkLeft checkRight wingDip altitude edge plunge depth wet breach eyeY'.split(' '),timeline})
    const intended=name==='crew'||f?.rail||f?.carry?1:name==='market'?3:0
    if(!c){
      const leaves=s.moments.filter(e=>e.kind==='leaves')
      if(f.recover){
        const wall=s.lastHit
        const exit=timeline.find(row=>row[0]>=(wall?.at??Infinity)+.935)?.[4]
        if(!tapped||commands.length!==1||s.reboundCount!==1||wall?.kind!=='wall'||wall.grade!=='hard'||
           wall.after>wall.speed*.718||!(exit>wall.after+3.4)||!leaves.length||!s.line.counts.vault)
          failures.push('Missing timed recovery, brush or vault')
      }
      if(name==='market'&&leaves.length)failures.push('False market brush')
      if(f.carry){
        const q=s.lastTouch
        if(!q?.load||q.carry!==f.carry||q.dropped!==1||s.dropped!==1||s.parcels.size!==1||
           s.falls||s.packShards!==(f.id===8?6:0)||s.speed<17)failures.push('Load graze '+name)
      }
      if(name==='market'&&(!s.parcels.size||s.dropped<5))failures.push('Missing maize')
      if(f.flap){
        const gust=s.moments.filter(e=>e.kind===name)
        if(!tapped||s.shards||s.broken||s.brushCount||s.damage.size!==1||gust.length!==1||!gust[0].score||
          (name==='petals'?s.shedPetals<2||s.scattered:s.scattered<1||s.shedPetals))failures.push('Wind impulse '+name)
      }
      if((f.id===8||f.id===9)&&!f.carry&&s.dropped)failures.push('Load moved before contact '+name)
      if(f.take){
        const event=k=>s.moments.find(e=>e.kind===k)
        const clean=s.lastBreach?.clean&&s.lastBreach.precise&&s.depth===0
        assert.equal(scheduled.length,0)
        if(name==='skip'){
          const strokes=s.moments.filter(e=>e.kind==='skip')
          if(!event('span')||strokes.length!==2||!strokes.every(e=>e.precise&&e.outgoing>e.incoming+1.5))
            failures.push('Two timed skips around a bridge')
        }
        if(name==='pivot'){
          const turn=event('hairpin')
          if(!turn||turn.width>12.6||turn.incoming<20||turn.outgoing<14||
            turn.bank<1.02||Math.abs(Math.PI-turn.turn)>.28||s.vz<17||s.p.x< -8||s.p.x> -1)
            failures.push('Missed the powered return')
        }
        if(name==='sunraid'||name==='spin'){
          const bow=event('capsize')??event('rock')
          if(!bow||!(s.lostGoods>0)||event('spill')?.craft!==bow.craft||s.lastHit?.grade!=='rail')
            failures.push('Canoe strike '+name)
          if(name==='spin'&&(!event('capsize')||!event('clamber')||s.lostGoods!==117||s.speed<19||s.vz<18))
            failures.push('Failed to turn back up the channel')
          if(name==='sunraid'&&(!clean||!event('span')||!event('vault')||s.lastBreach.deepest<1.4||
             ([30,60,120].includes(fps)&&(!event('capsize')||!event('clamber')||!leaves.length||s.lostGoods!==117))))
            failures.push('Rooftop flight at '+fps)
        }else if(name==='underpass'&&(!clean||s.lastBreach.deepest<2.2||!event('keel')))
          failures.push('Missed the crossing keel')
        else if(name==='bowline'&&(!event('span')||!event('vault')||s.speed<19))
          failures.push('Missed the bow')
      }
      if(['tree','street'].includes(name)&&!leaves.length)failures.push('Missing leaf contact on '+name)
      if(leaves.some(e=>e.probe===undefined||!(e.closing>0)))failures.push('Unconfirmed brush on '+name)
      if(f.shelf){
        const stock=s.moments.filter(e=>e.site!==undefined)
        if(s.shards!==f.shards||!s.scattered||!s.damage.size||s.involved.size<2||
          !stock.length||stock.some(e=>!(e.triangle>=0&&e.probe>=0&&e.closing>0)))failures.push('Market contact '+name)
        if(f.id===6&&(!stock.some(e=>e.kind==='cloth')||!stock.some(e=>e.kind==='pluck')))
          failures.push('Missing fabric or flower '+name)
        if(f.id===7&&(!s.lastBreach?.clean||s.lastBreach.deepest<1.75||s.waterRun||s.speed<16))
          failures.push('Missed exit at the flower quay')
      }
      if(f.rail){
        const hull=s.moments.find(e=>e.kind==='capsize')
        const cargo=s.moments.find(e=>e.kind==='spill'&&e.hull===hull?.id)
        if(cargo?.count!==117||s.lostGoods!==117||![...s.freight].some(b=>b.id===hull?.craft&&b.cargo.empty))
          failures.push('Missing flower baskets, stalks or cup')
        if(!hull||s.capsizes!==1||s.spills!==2||s.speed<16||s.hulls.size!==0||
          !s.moments.some(e=>e.kind==='clamber'&&e.at>hull.at)||
          !s.moments.some(e=>e.kind==='splash'&&e.craft===hull.craft))failures.push('Missing capsize or recovery')
      }
      if(f?.dip){
        const e=s.lastBreach
        if(!e||!e.clean||e.craft==null||e.deepest<1.3||e.speed<18||e.precise!==!!f.kick||!commands.length||
          !timeline.some(q=>q[18]<-.76)||s.waterRun||s.depth!==0||s.line.counts.keel!==1)failures.push('Submerged pass '+name)
      }
    }
    const miss=r&&(!r.finish||r.finish.medals!==7||r.index!==c.gates.length||$('finish').hidden)
    const hard=f?.rail||f?.recover||name==='sunraid'||name==='spin'
    if(miss||s.touches!==intended||s.hitCount!==(hard?1:0)||s.wingHits!==(name==='market'||f?.carry?1:0)||cropped||arm<.5)failures.push(label)
    console.error(label,frames,run.medals,run.passed,run.hard,run.wing,run.people,run.cropped,run.score)
    release()
    save('summary',result)
  }
  press('Space');press('KeyM')
  for(let i=0;i<12;i++)draw()
  assert.ok(s.manual)
  for(const n of Object.keys(flights))if(!paths.length||paths.includes(n))await route(n)
  for(const [i,c] of rows.entries())if(!paths.length||paths.includes(c.key))await route(c.key,c,i)
  assert.ok(Object.keys(routes).length)
  result.records=Object.fromEntries(saves)
  const status=await page.close()
  save('device',status)
  save('summary',result)
  console.log(JSON.stringify({tested:Object.keys(routes).length,frames:status.frames,sha256:status.sha256,failures,errors:status.errors}))
  if(quiet)assert.deepEqual(failures,[])
}
run().then(()=>process.exit(0),e=>{console.error(e.stack?.slice(0,1500)||e);process.exit(1)})
