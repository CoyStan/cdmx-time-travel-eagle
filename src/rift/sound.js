// All sources stay connected across the cut. User gestures unlock audio.
export function soundscape(){
  let swell,ac,out,old,now,wind,wing,buffer,muted=false,next=0,beat=0
  function gain(parent,value=0){
    const g=ac.createGain();g.connect(parent);g.gain.value=value
    return g
  }
  function tone(parent,freq,end,vol,length,attack=.01,delay=0){
    const t=ac.currentTime+delay,o=ac.createOscillator(),g=gain(parent)
    o.connect(g);o.frequency.setValueAtTime(freq,t)
    o.frequency.exponentialRampToValueAtTime(end,t+length)
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack)
    g.gain.exponentialRampToValueAtTime(.00001,t+length)
    o.start(t);o.stop(t+length+.02)
  }
  function noise(parent,frequency,volume){
    const source=ac.createBufferSource(),filter=ac.createBiquadFilter()
    const g=gain(parent,volume)
    source.buffer=buffer;source.loop=true;source.connect(filter);filter.connect(g)
    filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.63
    source.start(0,Math.random())
    return g.gain
  }
  function unlock(){
    if(!window.AudioContext)return
    if(!ac){
      ac=new AudioContext()
      out=gain(ac.destination,muted?0:.52)
      old=gain(out,1);now=gain(out)
      buffer=ac.createBuffer(1,3*ac.sampleRate,ac.sampleRate)
      const pcm=buffer.getChannelData(0)
      for(let j=0;j<pcm.length;j++)pcm[j]=Math.random()*2-1
      wind=noise(out,425,.08);wing=noise(out,1260,0);swell=noise(out,1960,0)
      noise(old,2300,.037);noise(now,124,.154);noise(now,790,.055)
      for(const f of [110,164.81,220.4,277.18,329.6]){
        const pad=ac.createOscillator()
        pad.frequency.value=f;pad.connect(gain(now,.016));pad.start()
      }
    }
    if(ac.state==='suspended')ac.resume().catch(()=>{})
  }
  function update(s,quiet){
    if(!ac)return
    const t=ac.currentTime
    out.gain.setTargetAtTime(muted||quiet?0:.52,t,.04)
    old.gain.setTargetAtTime(+!s.modern,t,.12)
    now.gain.setTargetAtTime(+s.modern,t,.12)
    wind.setTargetAtTime(.046+Math.min(.24,s.speed*.004),t,.09)
    wing.setTargetAtTime(.14*s.strokePower*(.5-.5*Math.cos(s.phase)),t,.041)
    if(t>next&&!quiet){
      next=t+2.86
      tone(old,126,59,.106,.51)
      tone(old,109,57,.07,.4,.01,.41)
      const f=[440,493.88,659.26,587.33][beat++%4]
      tone(old,f*.982,f,.048,1.7,.34,.72)
      if(beat%3===1)for(let j=0;j<3;j++)tone(old,1810+j*89,1390,.026,.24,.1,1.83+j*.29)
    }
  }
  function rift(){
    if(!ac)return
    tone(out,122,33,.41,1.35)
    for(const f of [219,323,551,882])tone(out,f,f*.982,.074,1.54)
    tone(out,193,2680,.087,.452,.301)
    const t=ac.currentTime
    swell.cancelScheduledValues(t);swell.setValueAtTime(0,t)
    swell.linearRampToValueAtTime(.34,t+.19);swell.exponentialRampToValueAtTime(.0001,t+.51)
  }
  return {unlock,update,rift,toggle(){muted=!muted;unlock();return muted}}
}
