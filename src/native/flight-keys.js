// A quick bank is often a roll across two keys. Take the new edge
// immediately. Releasing it exposes any older, still-held key on that
// axis, including across WASD and arrow aliases.
const axis=new Map([
  ['KeyA',-1],['ArrowLeft',-1],['KeyD',1],['ArrowRight',1],
  // Pull back to climb. This map is only sampled during flight.
  ['KeyS',2],['ArrowDown',2],['KeyW',-2],['ArrowUp',-2]
])
export function flightKeys(){
  const held=new Set(),fresh=new Map()
  const edges=[],focus=[]
  let x=0,y=0
  function turn(){
    let value=0
    for(const key of held){
      const d=axis.get(key)
      if(Math.abs(d)===1)value=d
    }
    return value
  }
  // rAF and keyboard hardware share the document's millisecond clock.
  // Retain the part of this display interval BEFORE each changed bank.
  // Do not interpolate toward a target: the last input takes effect
  // at its own time, including across a roll onto the opposite key.
  function intervals(events,key,dt,now){
    if(!events.length||dt<.002||!Number.isFinite(now))return null
    const ms=1000*dt
    let parts=null,last=0
    for(const e of events){
      const to=1+(e.time-now)/ms
      if(!Number.isFinite(to)||to>1)return null
      if(to<=last+.00001)continue
      const end=Math.min(to,1-.0006/dt)
      if((end-last)*dt<.0006)continue
      parts??=[]
      parts.push({end,[key]:e.before})
      last=end
    }
    return parts
  }
  const api={
    steer:0,vertical:0,banks:null,focusEdges:null,
    has:k=>held.has(k),
    add(k,time){
      if(held.has(k))return
      const d=axis.get(k)
      if(Math.abs(d)===1){
        const before=turn()
        if(d!==before)edges.push({time,before})
      }
      if(k==='KeyZ')focus.push({time,before:false})
      held.add(k)
      if(axis.has(k))fresh.set(k,time)
    },
    delete(k,time){
      if(!held.has(k))return
      const d=axis.get(k)
      const before=Math.abs(d)===1?turn():0
      held.delete(k)
      if(k==='KeyZ')focus.push({time,before:true})
      if(before&&before!==turn())edges.push({time,before})
      if(!fresh.has(k))return
      // Both events landed between draws. Integrate the press once,
      // with at least one 120 Hz force sample even on a slow display.
      const span=Math.max(1/120,(time-fresh.get(k))*.001)
      fresh.delete(k)
      if(Math.abs(d)===1)x=d*span
      else y=d*.5*span
    },
    releaseTaps(){fresh.clear();edges.length=focus.length=0;x=y=0},
    clear(){held.clear();api.releaseTaps();api.steer=api.vertical=0;api.banks=api.focusEdges=null},
    sample(dt,now,polled=now){
      const rate=1/Math.max(dt,1/120)
      let h=Math.min(1,Math.max(-1,x*rate)),v=Math.min(1,Math.max(-1,y*rate))
      // Iterate in press order. A continuing hold wins over a
      // transient pulse on the same axis that has already finished.
      for(const key of held){
        const d=axis.get(key)
        if(!d)continue
        if(Math.abs(d)===1)h=d
        else v=d*.5
      }
      api.steer=h;api.vertical=v
      // The browser timestamps rAF at the refresh boundary. An event
      // delivered between that boundary and the input poll still belongs
      // in this draw, but must not buy a whole draw of extra steering.
      const end=now+Math.min(1000*dt,Math.max(0,polled-now))
      api.banks=x?null:intervals(edges,'steer',dt,end)
      api.focusEdges=intervals(focus,'focus',dt,end)
      if(dt>0)api.releaseTaps()
    }
  }
  return api
}
