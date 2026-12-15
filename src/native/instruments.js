// Free flight stays readable above the water. Show the last clean move,
// its total and a narrow time trace. H removes the entire overlay.
import {breachCue,levelStroke} from './plunge.js'
import {reboundCue} from './impacts.js'
import {inStride,skipCue} from './skipping.js'
import {exitCue,liftCue} from './window-stroke.js'
import {wallCue} from './wall-flight.js'
import {pitchAxis} from './thumb.js'
const $=id=>document.getElementById(id)
const key='eagle1519-line-1'
// Keep the stone in view. This cue appears only for an undecided
// plant. A flash of contact on the way round a corner stays clear.
function talonDial(tip){
  const dial=document.createElement('div')
  dial.id='talonDial'
  dial.hidden=true
  const slot=(dir,text)=>{
    const item=document.createElement('span'),key=document.createElement('kbd')
    key.className='desktop';key.textContent=dir
    const name=document.createElement('strong')
    name.textContent=text
    item.append(key,name);dial.append(item)
    return item
  }
  const left=slot('A','←'),rise=slot('S','Over'),drop=slot('W','Dive'),right=slot('D','→')
  const kick=slot('Space','Push off')
  kick.className='stroke'
  const touch=document.createElement('span')
  touch.className='touch';touch.textContent='Flap'
  kick.prepend(touch)
  const time=document.createElement('i')
  dial.append(time);tip.after(dial)
  let source=null,held=-1
  return (s,foot,labels)=>{
    if(!foot||s.elapsed-foot.at+(foot.lead||0)<.018){
      if(!dial.hidden)dial.hidden=true
      return
    }
    const pad=!!labels
    if(source!==foot||held!==pad){
      source=foot;held=pad
      for(const i of [left,rise,drop,right])i.firstChild.hidden=pad
      kick.querySelector('kbd').textContent=labels?.Space||'Space'
    }
    rise.lastChild.textContent=pad?'Pull back':'Over'
    drop.lastChild.textContent=pad?'Push forward':'Dive'
    rise.hidden=!!foot.lintel
    drop.hidden=s.p.y<=Math.max(s.floor||0,foot.solid.lo)+.48
    const t=foot.span?.282+.718*foot.eta/foot.span:Math.max(0,1-(s.elapsed-foot.at)/foot.beat)*(foot.lead?.282:1)
    time.style.transform='scaleX('+t.toFixed(3)+')'
    dial.hidden=false
  }
}
export function instruments(){
  const element=$('line'),mark=$('move'),total=$('points'),links=$('links'),meter=$('duration'),tip=$('cue')
  const scope=$('scope'),watch=$('lookRead'),focus=$('focusRead'),offer=$('glanceTip')
  const keycap=tip.querySelector?.('kbd'),touch=tip.querySelector?.('.touch')
  const showTalon=talonDial(tip)
  const turn=document.createElement('span'),turnKey=document.createElement('kbd')
  turn.className='desktop'
  turn.hidden=true
  turn.append(turnKey,' Reverse')
  tip.append(turn)
  let record=0,at=-1,source,last=0,bar=-1
  try{record=Number(localStorage.getItem(key))||0}catch{}
  // Warm the locale tables before Take flight. A first line can arrive
  // within one display tick of a kick and a change of direction.
  const best=$('bestLine'),points=new Intl.NumberFormat().format
  function menu(){
    best.textContent=points(record)
  }
  menu()
  function update(s,on,speed=1,view='',input={},trial){
    const l=s.line,now=s.elapsed
    const looking=!!view
    const foot=s.rushFace||s.wallChoice
    const choose=foot&&!foot.up&&!foot.down
    showTalon(s,on&&!looking&&choose?foot:null,input.labels)
    scope.hidden=!on||(!looking&&(speed>.9||choose))
    watch.hidden=!looking
    focus.hidden=speed>.9||choose
    if(!focus.hidden){
      const angle=Math.max(0,Math.round(180*s.focusSweep/Math.PI/5)*5)
      const title=foot?(foot.down?'Talon dive':'Talon climb'):s.focusTurn>.018&&angle?'Focus   '+angle+'°':speed<.314?'Focus   ¼×':s.slide?'Talon slide':'Wall spring'
      if(focus.textContent!==title)focus.textContent=title
    }
    if(looking){
      const text=view==='watch'?'Live · release to return':'Looking back'
      if(watch.textContent!==text)watch.textContent=text
    }
    const glance=Math.max(s.lastTouch?.at??-9,s.lastHull?.at??-9,s.lastGoods?.at??-9,s.lastSnatch?.at??-9)
    offer.hidden=!on||looking||now-glance>1.27||s.waterRun
    $('hud').classList.toggle('glancing',looking)
    if(!on||source!==l){
      element.hidden=tip.hidden=true
      at=-1;last=0;source=l
      if(!on)return
    }
    if(l.best>record){
      record=l.best
      try{localStorage.setItem(key,record)}catch{}
    }
    if(at!==l.id){
      at=l.id
      element.hidden=!at
      if(at){
        total.textContent=points(l.points)
        links.textContent=l.chain+' linked'
        // A fresh label restarts the short slide with the next paint.
        // Let the browser batch the HUD update with the scene.
        const label=document.createElement('span')
        label.textContent=l.label+'  +'+l.gain
        mark.replaceChildren(label)
        element.classList.remove('broken')
      }
    }
    if(!element.hidden){
      const limp=now>l.expires
      if(limp&&!element.classList.contains('broken')){
        element.classList.add('broken')
        mark.textContent=l.points===record?'Personal best':'Line complete'
      }
      element.hidden=now>l.expires+1.72
      const length=Math.round(160*Math.max(0,(l.expires-now)/4.85))
      if(bar!==length){meter.style.transform='scaleX('+length/160+')';bar=length}
    }
    // Only the player may turn this cue into a vault. A committed
    // low approach keeps its line all the way to contact.
    if(choose){tip.hidden=true;return}
    const recover=reboundCue(s)
    const course=trial&&!trial.finish?trial.course:null
    const kick=!recover&&course?.key!=='sprint'&&breachCue(s)
    const push=!kick&&!recover&&wallCue(s)
    const skip=!push&&!course&&!recover&&!kick&&input.stoop&&!input.brake&&!input.tuck&&!input.plunge&&
      Math.abs(pitchAxis(input))<.186&&skipCue(s)
    const burst=!kick&&!recover&&!push&&exitCue(s)
    const aperture=!burst&&!kick&&!recover&&!push&&!s.boatLine&&s.windowHint
    const lift=aperture&&input.tuck&&!input.stoop&&liftCue(s)
    const help=!!(!looking&&!s.target&&!s.prospect&&now-(s.lastSnatch?.at??-9)>.54&&(kick||recover||push||aperture||burst||skip||(!s.entryPitch&&s.boatLine&&s.boatETA>.066&&s.boatETA<.88&&s.speed>10&&s.pop<=0&&s.clearTo<now&&s.passage<.15)))
    if(help){
      const action=aperture&&!lift?'E':'Space'
      const button=input.labels?.[action]||action
      const finger=aperture&&!lift?'Hold tuck':'Tap flap'
      if(keycap&&keycap.textContent!==button)keycap.textContent=button
      if(touch&&touch.textContent!==finger)touch.textContent=finger
      const name=burst?'Window burst':lift?'Lift to sill':aperture?'Window':push?'Push off':kick?'Breach':recover?'Recover':skip?(s.carry?'Flower skip':'Skip'):'Vault'
      if($('maneuver').textContent!==name)$('maneuver').textContent=name
      // Add the second control only once both feet are settled.
      // The initial reach, post turn and the edge of a jump stay clear.
      const foot=s.slide
      const pivot=foot&&(foot.side||foot.deck||foot.roof&&!foot.rim)&&!foot.anchor&&
        !foot.joining&&input.tuck&&push&&now-foot.at>.172&&foot.ahead>.68
      turn.hidden=!pivot
      if(pivot)turnKey.textContent=input.labels?.Q||'Q'
      const level=burst?!s.threshold:lift?true:aperture?!!s.windowPass:push?!!(s.wall||s.slide):kick?levelStroke(s):skip?inStride(s):recover||s.boatETA<.59&&s.boatETA>.12
      if(level!==last){last=level;tip.classList.toggle('lit',level)}
      tip.hidden=false
    }else tip.hidden=true
  }
  return {update,menu}
}
