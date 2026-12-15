// Live guidance uses the same swept plane as the scorekeeper. It can
// draw a turn early, but has no access to the input or camera controls.
import {courses,attempt,advance,record} from './courses.js'
import {breachCue,levelStroke} from './plunge.js'
import {turnRate} from './soaring.js'
import {skipCall} from './skipping.js'
const $=id=>document.getElementById(id)
const {abs,hypot,atan2,sin,cos,PI}=Math
const wrap=a=>atan2(sin(a),cos(a))
const clock=t=>t.toFixed(2)+' s'
const signed=t=>(t>.005?'+':t<-.005?'−':'')+abs(t).toFixed(2)
const put=(e,v)=>{if(e.textContent!==v)e.textContent=v}
const storeKey=c=>'eagle1519-hoops-'+(c.version||1)+'-'+c.key
const read=c=>{
  try{
    const data=JSON.parse(localStorage.getItem(storeKey(c)))
    if(Number.isFinite(data?.time)&&data.time>0&&data?.splits?.length===c.gates.length&&data.splits.every(Number.isFinite))return data
  }catch{}
  return {}
}
function feathers(host,n){
  host.setAttribute('aria-label',total(n)+' of 3 feathers')
  for(const [i,svg] of Array.from(host.children).entries())svg.classList.toggle('won',!!(n&(1<<i)))
}
const total=n=>(n&1)+((n>>1)&1)+((n>>2)&1)
function plumage(host){
  for(let i=0;i<3;i++)host.append($('pin').content.cloneNode(true))
}
const announce=(value,mode,cmd='')=>({value,mode,cmd})
export function waiting(run,s,input){
  return !!(run?.course.opening&&s.elapsed===run.started&&(!input.stoop||run.course.slalom)&&!input.soar&&
    !input.plunge&&!input.brake&&(!input.tuck||run.course.fold)&&abs(input.steer||0)<.04&&abs(input.vertical||0)<.04)
}

// Predict the crest of two opposite turns at the current airspeed.
// Integrate v*sin(heading) through the pilot's response and the return
// to parallel. Latch the signal once per gate so it doesn't flicker as
// the bank unwinds. Only the display reads this prediction.
export function bankCall(run,s){
  const {course:c,index:i}=run
  const side=c.slalom*(i%2?-1:1),g=c.gates[i]
  // Estimate how early to display the next signal from the last
  // observed reversal. Never use a missed cue as a slow response.
  if(run.request&&run.request*s.turn<-.04){
    const age=s.elapsed-run.requested
    if(age>.076&&age<.345){
      const reaction=Math.max(.099,Math.min(.273,age-.021))
      const prior=run.reaction??(c.fold?.201:reaction)
      run.reaction=.48*prior+.52*reaction
    }
    run.request=0
  }
  if(run.call===i)return -side
  const bearing=c.axis||0
  const x=g.x-s.p.x,z=g.z-s.p.z
  const lateral=x*cos(bearing)+z*sin(bearing)
  const forward=x*sin(bearing)-z*cos(bearing)
  const angle=side*wrap(s.heading-bearing)
  const omega=turnRate(s.airspeed,s.brake,s.tuck)*.959
  // The first change of direction in a tight lane comes while the
  // player is still setting the grip. Give that first arrow a little
  // extra lead, then use the observed response for each following one.
  const arc=angle+(.061+(run.reaction??(c.fold?.202:.177)))*omega
  const radius=hypot(s.vx,s.vz)/omega
  const across=radius*(1+cos(angle)-2*cos(arc))-side*lateral
  const along=radius*(2*sin(arc)-sin(angle))-forward
  if(angle>.08&&across+.267*Math.max(-3,Math.min(3,along))>=0){
    run.call=i
    run.request=-side;run.requested=s.elapsed
    return -side
  }
  return side
}
// The last reversal aims down the canal. Estimate how much of that
// arc will still be flown before the player's hand reaches centre.
// Only the prompt uses this heading estimate.
function crossing(run,s,touch){
  const n=run.course.crossing
  if(run.index<n-1)return null
  const below=run.course.gates[n]
  if(!run.straight){
    if(run.index<n&&run.call!==n-1)return null
    const delay=run.reaction??.176
    const omega=turnRate(s.airspeed,s.brake,s.tuck)*.933
    const rate=Math.min(omega,Math.max(.38,-s.yawRate))
    const x=s.p.x+delay*s.speed*sin(s.heading+.5*delay*rate)
    const aim=Math.max(-.109,Math.min(.109,(below.x-x)*.121))
    if(run.index<n&&s.heading+rate*(delay+.014)<aim)return null
    run.straight=s.elapsed
  }
  if(s.lastBreach?.at>run.straight){
    if(run.index<n+3)return announce('Glide','range','↑')
    return announce(touch?'Hold Tuck':'Hold E · tuck','go','↓')
  }
  if(s.waterRun?.release)return announce('Rise','range','↑')
  if(breachCue(s)&&levelStroke(s))return announce(touch?'Release · tap Flap':'Release F · tap Space','level','↑')
  // Allow a full pitch change from the last vault. A late switch
  // leaves the opening stroke in the path of the next bow.
  if(s.p.z-below.z<24.84||s.waterRun||s.entryPitch)
    return announce(touch?'Switch to Plunge':'Release Shift · hold F','go','↓')
  return announce(touch?'Centre stick':'Release D','level','↑')
}
// The outgoing side of the bow is behind the rider. Signal the return
// from the actual heading and turn rate, allowing for the reaction time
// observed on entry. Latch both cues until the player clears the arc.
function roundBow(run,s,touch,where){
  const gate=run.course.gates[2]
  const wall=s.raceTime??s.elapsed
  if(!run.bendAt){
    const left=s.p.z-gate.z
    if(run.index<2||left>4+.186*s.speed*run.pace){
      if(run.index<1)return announce(touch?'Skim':'Hold Shift','tip','↑')
      return announce(touch?'Ready Brake + Flap':'Ready Q + Space + ←','prepare','↰')
    }
    run.bendAt=wall
  }
  if(run.reaction===undefined&&s.turn>.16){
    const delay=wall-run.bendAt-.021
    // Lifting a finger is a different motion from finding the chord.
    // A very fast entry still needs time to see the exit arrow.
    // At a slow refresh the release can wait another half frame.
    const latest=.238+.58*Math.min(.042,run.interval)
    run.reaction=Math.min(latest,.154+.337*Math.max(.103,delay))
  }
  const omega=turnRate(s.airspeed,s.brake,s.tuck,s.pivot)
  const rate=Math.max(0,.32*s.yawRate+.68*omega)
  const forward=-s.heading+rate*((run.reaction??.18)*run.pace+.026)
  if(!run.releaseAt&&forward>=PI-.019)run.releaseAt=s.elapsed
  if(!run.releaseAt){
    const hold=s.turn>.75&&s.pivot>.51
    return announce(touch?(hold?'Hold both thumbs':'Left · Brake to Flap'):
      (hold?'Hold Q + Space + ←':'Q + Space + ←'),'go','↰')
  }
  if(run.index<4||s.elapsed-run.releaseAt<.64)
    return announce(touch?'Let go · hold Skim':'Let go · hold Shift','level','↑')
  return announce(where,'range','↑')
}

// Offer the next catch on the actual low return, regardless of whether
// the previous one scored. Allow for speed gained over the four arcs
// when calling the submerged gate, then wait for the wings to level.
function sprint(run,s,touch,where){
  const bridge=run.course.gates.at(-2)
  const along=(bridge.x-s.p.x)*bridge.nx+(bridge.z-s.p.z)*bridge.nz
  const eta=along/Math.max(11,s.speed)
  if(eta<1)run.diving=true
  if(run.diving){
    if(s.waterRun?.release||!s.waterRun&&s.lastBreach)return announce('Glide  ·  '+where,'range','↑')
    if(eta<.205&&breachCue(s)&&levelStroke(s))return announce(touch?'Release · tap Flap':'Release F · tap Space','go','↑')
    return announce(touch?'Switch to Plunge':'Release Shift · hold F','level','↓')
  }
  const n=s.line.counts.skip||0
  if(eta<=2.38||n>=4)return announce(touch?'Skim · ready Plunge':'Hold Shift · ready F','prepare','↓')
  if(skipCall(s))return announce(touch?'Flap · skip':'Tap Space · skip','go','↑')
  const count=s.moments.filter(e=>e.kind==='skip'&&e.precise).length
  const score=n?' · '+count+' perfect':''
  return announce((touch?'Hold Skim':'Hold Shift')+score,'range','↑')
}

// Signal a change of bank just before entry, then the kick. The
// duration of the final part of the turn depends on the depth and the
// speed still left. Measure the response to the first prompt in real
// time, including the time it takes a thumb to reach full travel.
function keelTurn(run,s,touch,where){
  const time=s.raceTime??s.elapsed,q=s.waterRun
  if(s.lastBreach){
    if(s.elapsed-s.lastBreach.at<.058)return announce('Rise','range','↑')
    if(s.elapsed-s.lastBreach.at<1.1)return announce(touch?'Hold Skim':'Hold Shift','go','↑')
    return announce(where,'range')
  }
  if(!run.turnAt){
    if(s.p.z>250.94||run.index===0)return announce(touch?'Plunge · ready left':'Hold F · ready A','prepare','↰')
    run.turnAt=time
  }
  if(!run.reaction&&s.turn>.16)run.reaction=Math.max(.116,Math.min(.295,time-run.turnAt-.019))
  if(q&&q.turn>0){
    const omega=Math.min(4.52,hypot(s.vx,s.vz)/5.43)
    // The hand can release faster than it found the key on entry.
    // A long first delay therefore moves the cue only part way.
    const delay=.134+.307*(run.reaction??.181)
    if(q.turn+omega*(delay*run.pace+.026)>=PI-.012)run.kick=true
  }
  if(q?.boost)return announce('Rise','range','↑')
  if(run.kick||q?.release)return announce(touch?'Lift both · tap Flap':'Let go · tap Space','level','↑')
  return announce(touch?'Plunge · hard left':'Hold F + A','go','↰')
}

export function guide(run,s,touch){
  const c=run.course,i=run.index,target=c.gates[i],p=s.p
  if(run.behind)return announce('Gate missed','miss')
  const dist=hypot(target.x-p.x,target.z-p.z)
  const where=Math.max(1,Math.round(dist))+' m'
  const key=(cmd,action)=>touch?action:cmd+'  '+action
  if(c.opening&&s.elapsed===run.started)return announce(c.opening[touch?1:0],'start','›')
  if(c.key==='line'){
    if(s.elapsed===run.started)return announce('Beat '+clock(c.reference.time),'start','›')
    const next=c.gates[i+1]
    const down=target.y<-.43
    if(!down&&s.waterRun){
      if(breachCue(s)&&levelStroke(s))return announce(touch?'Release · tap Flap':'Release F · tap Space','level','↑')
      return announce(s.waterRun.release?'Rise':touch?'Release Plunge':'Release F','go','↑')
    }
    if(down&&p.y>-.34)return announce(key('F','Plunge'),'go','↓')
    const bearing=wrap(atan2(target.x-p.x,p.z-target.z)-s.heading)
    if(abs(bearing)>.167&&dist>4)return announce(where,'prepare',bearing>0?'↱':'↰')
    if(next?.y<-.43&&!down&&dist<9)return announce('Dive next','prepare','↓')
    const dy=target.y-p.y
    return announce(where,'range',abs(dy)>2.41?(dy>0?'↑':'↓'):'')
  }
  if(c.key==='return')return roundBow(run,s,touch,where)
  if(c.key==='curl')return keelTurn(run,s,touch,where)
  if(c.key==='sprint')return sprint(run,s,touch,where)
  if(c.crossing){
    const cue=crossing(run,s,touch)
    if(cue)return cue
  }
  if(c.slalom){
    const side=bankCall(run,s),right=side>0
    const name=right?'right':'left',code=right?'D':'A'
    const value=s.turn*side<-.31?(touch?'Hold '+name:'Hold '+code)+'  ·  '+where:key(code,'Bank '+name)
    return announce(value,name,right?'↱':'↰')
  }
  if(c.key==='under'){
    if(breachCue(s)&&levelStroke(s))return announce(touch?'Release · tap Flap':'Release F · tap Space','go','↑')
    if(s.waterRun?.release||s.lastBreach)return announce('Glide  ·  '+where,'level','↑')
    return announce(touch?'Hold Plunge':'Hold F','prepare','↓')
  }
  if(c.key==='loom'){
    if(i===0)return announce(c.opening[touch?1:0],'prepare','↓')
    if(i===1)return announce(touch?'Release Tuck · Skim only':'Release W + E · keep Shift','level','↑')
    return announce(touch?'Keep Skim':'Keep Shift','range')
  }
  if(c.key==='baskets'){
    if(i===0)return announce(c.opening[touch?1:0],'prepare','↓')
    if(i===1)return announce(touch?'Skim only':'Release W · keep Shift','level','↑')
    if(i===2)return announce(touch?'Skim + Plunge':'Hold F + Shift','go','↓')
    if(i===3)return announce(touch?'Release Plunge':'Release F · keep Shift','level','↑')
    return announce(where,'range')
  }
  if(c.turns)for(const [at,k] of c.turns){
    const exit=k*PI/2,delta=wrap(exit-s.heading)
    if(i!==at&&i!==at+1)continue
    // Read distance *along* the incoming leg. A lateral offset should
    // not delay the cue, especially when the entry is near one bank.
    const along=(p.x-target.x)*cos(exit)+(p.z-target.z)*sin(exit)
    const lead=Math.max(2,Math.min(6,s.speed*.205))
    if(i===at&&along>lead)return announce('Right in '+Math.max(1,Math.round(along-lead))+' m','prepare','↱')
    if(delta>.349)return announce(key('D','Bank right'),'go','↱')
    if(delta>-.092)return announce(touch?'Centre stick':'Release D','level','↑')
  }
  if(c.climb){
    if(i===c.climb[0]&&dist>4)return announce('Climb in '+where,'prepare','↑')
    if(i<=c.climb[1]&&i>=c.climb[0]){
      if(i===c.climb[1]&&dist<14)return announce(dist>3?'Dive in '+where:touch?'Skim only':'Shift only · dive','go','↓')
      return announce(key('S','Climb')+' + '+(touch?'Flap':'Space'),'go','↑')
    }
    if(i>c.climb[1])return announce(touch?'Skim only':'Shift only · dive','go','↓')
  }
  const below=target.y-p.y
  const direction=wrap(atan2(target.x-p.x,p.z-target.z)-s.heading)
  if(Math.abs(direction)>.35&&dist>6)return announce(where,'prepare',direction<0?'←':'→')
  if(c.feat==='centres'){
    const sign=abs(below)>4?(below>0?'↑':'↓'):''
    return announce(where+'  ·  '+run.centres+' centres','range',sign)
  }
  if(i===0&&s.elapsed-run.started<1.12){
    if(c.key==='quay')return announce(key('E','Hold tuck'),'tip')
    if(['bows','water','porter','reed'].includes(c.key))return announce(key('Shift','Skim'),'tip')
    return announce(c.tip,'tip')
  }
  return announce(where,'range',abs(below)>6?(below>0?'↑':'↓'):'')
}

export function routeGuide(s,pads){
  const touch=matchMedia('(pointer:coarse)').matches
  const records=courses.map(read),rows=[]
  const panel=$('trial'),score=$('finish'),title=$('trialName'),hud=$('hud')
  const o=$('raceClock'),aim=$('steer'),distance=$('range'),mark=$('glyph'),count=$('gateCount')
  const meter=$('progressTrack'),split=$('split')
  let run=null,index=-1,previous=null,rings=null,dirty=0,stamp=0,candidate=0,draw=null,command=null
  let stopped=false
  const special=courses.findIndex(c=>c.opening)
  const groups=[$('classic'),$('skill')]
  const memory=[0,special]
  let page=-1

  function preview(i){
    candidate=i
    const c=courses[i]
    const next=Number(i>=special)
    if(page!==next){
      page=next
      for(let j=0;j<rows.length;j++)rows[j].hidden=(j>=special)!==!!page
      groups.forEach((button,k)=>button.setAttribute('aria-pressed',String(page===k)))
    }
    memory[page]=i
    for(let j=0;j<rows.length;j++)rows[j].classList.toggle('selected',j===i)
    put($('routeName'),c.title)
    put($('routeSkill'),c.skill)
    put($('routeHint'),pads?.keys?pads.words(c.help):touch&&c.touch?c.touch:c.help)
    put($('routeTime'),clock(c.par))
    put($('routeLength'),c.gates.length+' gates')
    draw?.(c)
  }
  function fill(){
    const best=records.reduce((sum,r)=>sum+total(r.medals),0)
    put($('collected'),best+' / '+3*records.length)
    for(const [i,row] of rows.entries()){
      const current=records[i]
      put(row.querySelector('small'),current.time?clock(current.time):courses[i].gates.length+' gates')
      feathers(row.querySelector('span'),current.medals||0)
    }
  }
  for(const [i,c] of courses.entries()){
    const row=document.createElement('button')
    row.dataset.route=i;row.className='route'
    row.setAttribute('aria-describedby','routeHint routeSkill routeTime')
    const number=document.createElement('i'),caption=document.createElement('b')
    const stat=document.createElement('small'),medals=document.createElement('span')
    number.textContent=String(i+1-(i>=special?special:0)).padStart(2,'0')
    caption.textContent=c.title;plumage(medals)
    const brief=document.createElement('div')
    brief.className='routeBrief'
    brief.textContent=clock(c.par)+'  ·  '+c.skill
    row.append(number,caption,stat,medals,brief)
    $('routeList').append(row);rows.push(row)
    row.onpointerenter=()=>preview(i)
    row.onfocus=()=>preview(i)

  }
  groups.forEach((button,i)=>button.onclick=()=>preview(memory[i]))
  plumage($('finishFeathers'))
  fill()

  function refresh(){
    const c=run?.course
    for(const [i,m] of rings.entries()){
      const g=c?.gates[run.index+i]
      m.visible=!!g
      if(!g)continue
      m.position.set(g.x,g.y,g.z)
      m.rotation.y=-g.heading
      m.radius=g.radius
      m.tint=i===0?0xffffff:i===1?0x9bbcef:0x6a92c7
    }
    if(!run)return
    put(count,Math.min(c.gates.length,run.index+1)+' / '+c.gates.length)
    meter.style.transform='scaleX('+run.index/c.gates.length+')'
  }
  function start(id,meshes,local){
    rings=meshes
    index=id
    run=id<0&&!local?null:attempt(local||courses[id],s)
    previous=local?.reference||records[id]
    panel.hidden=!run
    hud.classList.toggle('racing',!!run)
    score.hidden=split.hidden=true
    $('retry').hidden=true
    stopped=false;dirty=-1;stamp=-1;command=null
    if(run){
      put(title,run.course.title)
      if(!local)candidate=index
    }
    refresh()
    if(local)update()
  }
  function finish(f){
    const best=record(previous,f)
    if(index<0)run.course.reference=best
    else{
      records[index]=best
      try{localStorage.setItem(storeKey(run.course),JSON.stringify(best))}catch{}
    }
    panel.hidden=true
    score.hidden=false
    feathers($('finishFeathers'),f.medals)
    const diff=previous.time?f.time-previous.time:0
    put($('finishTime'),clock(f.time))
    const tied=index<0&&(abs(diff)<.0001||clock(f.time)===clock(previous.time))
    put($('finishTop'),tied?'Matched best':!previous.time?'First finish':(diff<0?'Personal best':'Finish')+'  '+signed(diff))
    const c=run.course
    const tip=!(f.medals&4)?(f.clean?c.skill:'Try a clean pass'):!(f.medals&2)?'Beat '+clock(c.par):'All three feathers'
    put($('finishHint'),index<0?'Best '+clock(best.time)+' · '+tip:tip)
  }
  function update(){
    if(!run||stopped)return
    if(run.finish){
      if(s.elapsed-run.finish.at>6){
        stopped=true
        score.hidden=true
        hud.classList.remove('racing')
      }
      return
    }
    const before=run.behind,pass=advance(run,s)
    if(pass){
      refresh()
      if(run.finish){finish(run.finish);return}
      const best=previous.splits?.[pass.index]
      const diff=pass.time-best
      split.classList.toggle('slower',diff>.005)
      put(split,best?signed(diff):'✓')
      split.hidden=false
      stamp=s.elapsed
    }else if(s.elapsed-stamp>.88)split.hidden=true
    const changed=before!==run.behind
    if(changed){
      rings[0].tint=run.behind?0xf58d68:0xffffff
      $('retry').hidden=!run.behind
    }
    if(!changed&&!pass&&s.elapsed-dirty<.024)return
    dirty=s.elapsed
    put(o,clock(run.at))
    const g=guide(run,s,touch&&!pads?.keys)
    if(g.mode!==command){command=g.mode;aim.dataset.state=command}
    put(mark,g.cmd)
    put(distance,pads?.keys?pads.words(g.value):g.value)
  }

  return {
    courses,update,start,
    select(code){
      if(code==='ArrowLeft'||code==='ArrowRight'){
        preview(memory[1-page])
        rows[candidate].focus()
        return
      }
      const direction=code==='ArrowUp'?-1:1
      const at=rows.indexOf(document.activeElement)
      const begin=page?special:0,size=(page?rows.length:special)-begin
      const i=at<0||rows[at].hidden?candidate:begin+(at-begin+direction+size)%size
      rows[i].focus()
    },
    shortcut(n){
      const at=(page?special:0)+(n+9)%10
      return at<(page?courses.length:special)?at:-1
    },
    menu(drawMap){draw=drawMap;fill();preview(candidate)},
    get active(){return run&&!stopped},
    get run(){return run},
    get next(){return run?(index+1)%courses.length:0}
  }
}
