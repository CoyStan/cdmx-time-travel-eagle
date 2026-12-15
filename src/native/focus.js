import {smooth} from './math.js'

// Give a fast crossing room to breathe in the same clock as the
// wingbeat, birds, traffic and water. The charge is earned at real
// contact. It cannot fire on an ordinary flyby or direct a turn.
function crossingPace(s){
  if(!s||!s.manual||s.directed||s.knock||s.waterRun||s.windowPass||s.impact>.17)return 1
  const push=s.lastPush,heel=s.slide||s.lastSlide,now=s.elapsed
  const hits=s.hitCount+s.wingHits+s.touches
  let amount=0
  if(push?.foot&&push.side&&push.hits===hits){
    const age=now-push.at
    if(age>=0&&age<.394){
      // Stretch the extension of the ankle and return to full
      // speed in open air. A second catch blends into the same arc.
      const power=smooth(25.8,37,push.after)
      amount=(.11+.48*power)*(1-smooth(.091,.389,age))
    }
  }
  if(heel?.side&&heel.hits===hits&&!heel.anchor&&!heel.wheel){
    const age=now-heel.at
    if(age>=0&&age<.448&&now-heel.last<.179){
      const power=smooth(21.6,33,heel.before||s.speed)
      const weight=(.074+.512*power)*(1-smooth(.149,.446,age))
      amount=Math.max(amount,weight*(1-smooth(.066,.177,now-heel.last)))
    }
  }
  if(heel?.cut&&!heel.anchor&&heel.hits===hits){
    // A last instant choice can change the tangent by more than a
    // right angle. Let the planted foot carry the shoulder through it.
    const turn=heel.cut*(1-smooth(.105,.321,now-heel.at))
    amount=Math.max(amount,.593*turn)
  }
  const toe=s.slidePeek
  if(!s.slide&&toe?.side&&s.heldTuck>.59&&toe.closing>3&&toe.eta<.122&&
     push?.foot&&push.hits===hits&&now-push.at<1.19)
    amount=Math.max(amount,.564*smooth(22,33,s.speed)*smooth(.124,.021,toe.eta))
  return 1-amount
}

// Subtracting two large rAF timestamps can move an exact display tick
// either side of a 120 Hz physics boundary. Coalesce only sub-nanosecond
// error near regular ticks. The 3600 Hz grid includes 24 through 240 Hz
// film and display cadences, including 90 and 144. Keep actual jitter.
export function frameDelta(ms){
  const dt=Math.min(.068,Math.max(0,ms*.001))
  const tick=Math.round(dt*3600)/3600
  return Math.abs(dt-tick)<1e-10?tick:dt
}

// The whole city shares this clock. Integrate the ramp, so that one
// 1/30 s interval travels as far as four 1/120 s intervals. Elapsed
// real flight time stays available for racing even at quarter speed.
export function focusClock(){
  let speed=1,loss=0
  return {
    tick(dt,held,pace=1){
      const end=held?.25:pace
      if(speed===end){
        loss+=(1-end)*dt
        return dt*end
      }
      const k=held?31:pace<.998?(pace<speed?22:12):15
      const area=(speed-end)*-Math.expm1(-k*dt)/k
      const tick=end*dt+area
      speed-=k*area
      if(Math.abs(speed-end)<1e-7)speed=end
      loss+=dt-tick
      return tick
    },
    // A bank and a squeeze of Focus can land halfway through the
    // same draw. Map both to their actual portion of flight time.
    // Advance the city and camera once, with exactly that elapsed time.
    step(dt,c,s){
      // Camera movement follows the displayed interval. The game
      // speed at the end of a frame isn't its integrated duration.
      if(s?.instinct)s.viewInterval=dt
      // One continuous move. Spend most of the decision before
      // contact, with a shorter moving stroke for a late bank.
      const fore=s?.rushFace,foot=s?.wallChoice
      if(dt&&(fore||foot&&!foot.up&&!foot.down&&s.elapsed-foot.at<foot.beat)){
        speed=fore?.267:.326
        if(c.focus)speed=Math.min(.25,speed)
        const tick=dt*speed
        loss+=dt-tick
        return tick
      }
      const pace=crossingPace(s)
      if(!c.focusEdges||!dt)return this.tick(dt,c.focus,pace)
      let i=0,j=0,from=0,played=0
      const banks=c.soar?null:c.banks
      const parts=[]
      while(from<1){
        const b=banks?.[i],z=c.focusEdges[j]
        const end=Math.min(b?.end??1,z?.end??1)
        const focus=z?.focus??c.focus
        played+=this.tick((end-from)*dt,focus,pace)
        if(end<1)parts.push({end:played,steer:b?.steer??c.steer,focus})
        if(b?.end===end)i++
        if(z?.end===end)j++
        from=end
      }
      for(const part of parts)part.end/=played
      c.banks=parts
      return played
    },
    clear(){speed=1},
    restart(rate=1){speed=Number.isFinite(rate)?Math.min(1,Math.max(.25,rate)):1;loss=0},
    get speed(){return speed},
    get delay(){return loss}
  }
}
