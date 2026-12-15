// Everything is generated locally. Long beds run on the audio clock, while
// flight input only moves their filters and triggers short, spatial accents.
const {PI, sin, pow, abs, min, max} = Math
const clamp = (x,a=0,b=1) => max(a,min(b,x))
const random = (lo,hi) => lo+(hi-lo)*Math.random()
const pick = list => list[Math.floor(random(0,list.length))]
const ease = v => { const t=clamp(v); return t*t*(3-2*t) }

function gain(ctx,output,value=1){
  const g=ctx.createGain()
  g.gain.value=value
  g.connect(output)
  return g
}
function filter(ctx,output,type,frequency,resonance){
  const node=ctx.createBiquadFilter()
  node.type=type
  node.frequency.value=frequency
  node.Q.value=resonance
  node.connect(output)
  return node
}
function spatial(ctx,out,pan){
  const node=ctx.createStereoPanner()
  node.pan.value=pan
  node.connect(out)
  return node
}
function noise(ctx,seconds,channels=2,decay=0){
  const buffer=ctx.createBuffer(channels,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate)
  for(let c=0;c<channels;c++){
    const a=buffer.getChannelData(c)
    for(let i=0;i<a.length;i++){
      const amp=decay ? pow(1-i/a.length,decay)*min(1,i/400) : 1
      a[i]=random(-amp,amp)
    }
  }
  return buffer
}

// A distant crowd, with no sampled conversation or fixed words. Render once
// off the main audio graph. Independent breath groups drive vowel resonances.
async function crowd(){
  const Offline=window.OfflineAudioContext || window.webkitOfflineAudioContext
  if(!Offline) return null
  const seconds=10.4
  const ctx=new Offline(2,Math.ceil(seconds*22050),22050)
  const bus=filter(ctx,ctx.destination,'highpass',145,-1)
  const vowels=[[730,1160],[530,1840],[385,2140],[480,945],[345,860],[625,1460]]
  const air=noise(ctx,1.82,1)
  for(let i=0;i<21;i++){
    const base=random(97,141)*(i%2?1:1.55)
    const pan=spatial(ctx,bus,random(-.93,.93))
    const voice=gain(ctx,pan,0)
    const throat=ctx.createOscillator()
    throat.type='sawtooth'
    const first=filter(ctx,voice,'bandpass',530,4.9)
    const second=filter(ctx,gain(ctx,voice,.59),'bandpass',1450,6.4)
    throat.connect(first)
    throat.connect(second)
    const hiss=ctx.createBufferSource()
    hiss.buffer=air; hiss.loop=true
    const consonant=gain(ctx,voice,0)
    hiss.connect(filter(ctx,consonant,'bandpass',3150,1.65))
    hiss.start(0,random(0,air.duration)); throat.start()
    let t=random(.01,1.98)
    const pace=random(.125,.236)
    const size=1+(base-140)/640
    while(t<seconds-.4){
      const count=Math.floor(random(2,10))
      const f0=base*random(.86,1.32)
      for(let j=0;j<count && t<seconds-.38;j++){
        const len=pace*random(.65,1.4)
        const [a,b]=pick(vowels)
        const pitch=f0*random(.95,1.08)*(1-.18*j/count)
        throat.frequency.setTargetAtTime(pitch,t,.039)
        first.frequency.setTargetAtTime(a*size,t,.026)
        second.frequency.setTargetAtTime(b*size,t,.031)
        voice.gain.setTargetAtTime(random(.035,.095),t,.026)
        voice.gain.setTargetAtTime(.012,t+.58*len,.033)
        consonant.gain.setTargetAtTime(random(.015,.17),t,.005)
        consonant.gain.setTargetAtTime(0,t+.035,.012)
        t+=len
      }
      voice.gain.setTargetAtTime(0,t,.035)
      t+=random(.31,1.85)
    }
  }
  const full=await ctx.startRendering()
  // Cross-lap the seam so groups do not audibly reset together.
  const n=Math.floor(ctx.sampleRate*1.8)
  const result=ctx.createBuffer(2,full.length-n,ctx.sampleRate)
  for(let c=0;c<2;c++){
    const original=full.getChannelData(c), out=result.getChannelData(c)
    out.set(original.subarray(n))
    for(let i=0;i<n;i++){
      const a=i/n*PI*.5
      out[out.length-n+i]=out[out.length-n+i]*Math.cos(a)+original[i]*sin(a)
    }
  }
  return result
}

function soundscape(ctx,muted){
  const master=gain(ctx,ctx.destination,0)
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-13
  limiter.knee.value=12
  limiter.ratio.value=6
  limiter.attack.value=.004
  limiter.release.value=.21
  limiter.connect(master)
  const dry=filter(ctx,limiter,'highpass',39,-1)
  const field=gain(ctx,dry)
  const space=ctx.createConvolver()
  space.buffer=noise(ctx,1.27,2,3.7)
  space.connect(filter(ctx,gain(ctx,dry,.28),'lowpass',4200,-2))
  field.connect(space)
  const air=noise(ctx,5.43)
  function loop(buffer,out,rate=1){
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.loop=true
    source.playbackRate.value=rate
    source.connect(out)
    source.start(0,random(0,buffer.duration))
    return source
  }
  function bed(hz,q,pan=0,out=dry){
    const g=gain(ctx,spatial(ctx,out,pan),0)
    const f=filter(ctx,g,'bandpass',hz,q)
    loop(air,f,random(.8,1.14))
    return {volume:g.gain,hz:f.frequency}
  }
  const wind=bed(142,.72,0,filter(ctx,dry,'lowpass',1180,-2))
  const featherAir=filter(ctx,dry,'lowpass',4380,-1)
  const edgeL=bed(1150,1.1,-.88,featherAir), edgeR=bed(1350,1.1,.88,featherAir)
  const ground=bed(475,.85)
  const surf=bed(620,.69)
  const froth=bed(3100,1.18)
  const voices=gain(ctx,field,0)
  const distance=filter(ctx,voices,'lowpass',1400,-2)
  crowd().then(buffer=>{
    if(buffer && ctx.state!=='closed'){
      loop(buffer,distance,.96)
      loop(buffer,spatial(ctx,distance,.42),1.054)
    }
  }).catch(()=>{ /* Flight audio remains available on older browsers. */ })
  const mute=value=>{
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setTargetAtTime(value ? 0 : .93,ctx.currentTime,.045)
  }
  mute(muted)

  // Filtered noise with a pitch sweep and a soft-edged envelope.
  function rush(t,length,start,end,q,volume,pan,attack=.23,out=dry){
    const g=gain(ctx,spatial(ctx,out,pan),0)
    const band=filter(ctx,g,'bandpass',start,q)
    const src=ctx.createBufferSource()
    src.buffer=air
    src.connect(band)
    band.frequency.setValueAtTime(start,t)
    band.frequency.exponentialRampToValueAtTime(end,t+length)
    g.gain.setValueAtTime(0,t)
    g.gain.linearRampToValueAtTime(volume,t+length*attack)
    g.gain.exponentialRampToValueAtTime(.0001,t+length)
    src.start(t,random(0,air.duration-length),length)
  }

  // Frequencies are sampled along a contour, including bends and vibrato.
  function tone(out,t,length,hz,volume,attack=.04,sustain=.62){
    const osc=ctx.createOscillator(), amp=gain(ctx,out,0)
    osc.connect(amp)
    hz.forEach((v,i)=>{
      const at=t+length*i/(hz.length-1)
      if(i===0) osc.frequency.setValueAtTime(v,at)
      else osc.frequency.exponentialRampToValueAtTime(v,at)
    })
    amp.gain.setValueAtTime(0,t)
    amp.gain.linearRampToValueAtTime(volume,t+length*attack)
    amp.gain.linearRampToValueAtTime(volume*.63,t+length*sustain)
    amp.gain.exponentialRampToValueAtTime(.00001,t+length)
    osc.start(t); osc.stop(t+length+.01)
  }
  function flute(t,hz,len,volume,pan){
    const out=spatial(ctx,field,pan)
    const bend=random(.969,.991)
    const contour=Array.from({length:26},(_,i)=>{
      const f=i/25
      return hz*(1+(bend-1)*Math.exp(-f*36)+.004*f*sin(PI*10*len*f)-.048*pow(f,8))
    })
    tone(out,t,len,contour,volume,.19,.59)
    tone(out,t,len*.93,contour.map(x=>x*2.003),volume*.145,.14,.56)
    tone(out,t,len*.74,contour.map(x=>x*3.006),volume*.053,.12,.5)
    rush(t,len,hz*2.3,hz*1.6,1.3,volume*.55,pan,.15,field)
  }
  function call(t){
    const pan=random(-.88,.88)
    const out=spatial(ctx,field,pan)
    const base=random(1240,2390)
    const count=Math.floor(random(1,4))
    for(let i=0;i<count;i++){
      const v=random(.003,.008)
      const freq=base*random(.88,1.15)
      const length=random(.17,.42)
      const path=pick([[.67,1,1.14,1.02,.92,.81,.75],[1.34,1.26,1.2,1,.89,.85,.91],[.8,1,.87,1.07,1.03,.91,.83]])
      tone(out,t,length,path.map(x=>x*freq),v,.16,.62)
      tone(out,t,length,path.map(x=>x*freq*2.04),v*.11,.17,.5)
      t+=length+random(-.032,.14)
    }
  }
  function chime(kind){
    const t=ctx.currentTime+.015
    if(kind==='gate'){
      // Short woody resonance, leaving room for gates in close succession.
      const f=pick([293.66,369.99,440])
      tone(field,t,.49,[f*2.01,f*2,f*2],.033,.018,.17)
      tone(field,t,.21,[f*4.18,f*4.14],.009,.02,.13)
      rush(t,.145,930,320,1.6,.069,0,.069,field)
      return
    }
    const notes=kind==='finish'?[293.66,440,493.88,587.33,739.99]:[440,587.33,659.25]
    for(let i=0;i<notes.length;i++){
      const hz=notes[i]
      flute(t+i*.255,hz,i===notes.length-1?1.42:.54,.043,.15*sin(i*2))
    }
    tone(field,t,2.5,[147.32,146.83],.037,.053,.29)
  }

  let time=0,lastBeat=0,lastSkim=0,lastNear=0,previousSpeed=0
  let birdAt=random(2,7),fluteAt=random(23,50),passAt=0,waterAt=0,marketAt=0
  let heard=null,nextSound=0,priorTuck=0,priorArch=0,lastRattle=0
  // Each contact has a physical side and a simulation timestamp. During a
  // long frame play the new ones in order. Never replay old sounds on unmute.
  function accent(e,t){
    const {kind,side=0}=e
    const pan=.81*side
    if(kind==='leaves'||kind==='cloth'||kind==='branch'){
      const wood=kind==='branch',fabric=kind==='cloth'
      if(!wood&&t<lastRattle)return
      lastRattle=t+.067
      rush(t,.247,wood?681:1260,192,1.37,.25,pan,.07)
      if(wood){
        rush(t,.115,2100,417,2.13,.52,pan,.03)
        const snap=spatial(ctx,field,pan)
        tone(snap,t,.09,[244,122,77],.081,.025,.16)
        tone(snap,t+.011,.11,[774,540],.024,.024,.17)
      }
      if(fabric)rush(t,.51,466,182,.82,.36,pan,.14)
      else for(let j=0;j<8;j++){
        const f=random(1850,5530)
        rush(t+random(0,.148),random(.02,.11),f,.37*f,1.76,random(.06,.14),clamp(pan+random(-.28,.28),-1,1),.116)
      }
    }else if(kind==='splash'||kind==='clamber'){
      const k=kind==='splash'?1:.49
      rush(t,.49,427,74,.69,.67*k,pan*.5,.13,field)
      rush(t+.057,1.14,2450,710,1,.34*k,pan*.54,.09,field)
      for(let j=0;j<10;j++){
        const f=random(210,1330),at=t+.097+.47*random(0,1)
        tone(spatial(ctx,field,random(-.44,.44)),at,.081,[f,f*1.92],.019*k,.05,.29)
      }
    }else if(kind==='wing'||kind==='strike'){
      const hard=kind==='strike'
      const k=hard?clamp(e.closing/16,.31,1):.33
      rush(t,.23,368,76,1.18,.72*k,pan,.042)
      rush(t+.014,.21,3280,491,.99,.23*k,pan,.037)
      if(hard)tone(spatial(ctx,field,pan),t,.184,[178,88,48],.083*k,.03,.22)
    }else if(kind==='overboard'||kind==='reel'||kind==='stumble'||kind==='kneel'||kind==='sit'||kind==='brace'){
      const boat=kind==='overboard'||kind==='reel'
      const out=spatial(ctx,field,pan*.69)
      rush(t,.254,870,132,1.17,.39,pan,.071)
      if(boat){
        tone(out,t+.037,.294,[212,164,143],.064,.037,.217)
        tone(out,t+.086,.149,[770,573],.022,.019,.138)
      }else{
        for(const at of [t+.124,t+.297])rush(at,.22,1227,184,1.01,.17,pan*.51,.037,field)
      }
    }
    if(e.score){
      const scale=[293.66,369.99,440,493.88,587.33,739.99,880]
      const f=scale[min(scale.length-1,e.chain-1)]
      const note=spatial(ctx,field,pan*.46)
      tone(note,t,.35,[f*1.009,f,f],.028,.016,.157)
      tone(note,t,.16,[f*2.74,f*2.71],.006,.015,.139)
      if(e.precise||e.manual)flute(t+.039,f*1.5,.384,.024,-.18)
    }
  }
  function update(dt,{speed=0,bank=0,skim=0,altitude=0,market=0,near=0,beats,strokePower,draft=0,
    moments,elapsed=0,tuck=0,passage=0,gapLeft=9,gapRight=9,wingDip=0}={}){
    dt=clamp(dt,0,.09)
    time+=dt
    const now=ctx.currentTime
    if(moments!==heard){heard=moments;nextSound=0;lastRattle=0;previousSpeed=0}
    if(moments?.length&&moments[moments.length-1].id>nextSound){
      for(const e of moments){
        if(e.id<=nextSound)continue
        nextSound=e.id
        if(elapsed-e.at<.16)accent(e,now+max(.003,dt+e.at-elapsed))
      }
    }
    if(priorTuck<.42&&tuck>=.42){
      rush(now,.29,2140,230,1.7,.23,-.53,.11)
      rush(now+.016,.29,1840,213,1.49,.23,.53,.11)
    }
    if(priorArch<.46&&passage>=.46){
      rush(now,.65,278,69,1.11,.57,.14,.39,field)
      rush(now+.12,.32,647,179,1.18,.246,-.34,.35)
    }
    priorTuck=tuck;priorArch=passage
    const target=(param,value,smoothing=.096)=>param.setTargetAtTime(value,now,smoothing)
    const fast=ease((speed-17)/35)
    const motion=clamp(speed/44)
    const low=1-ease((altitude-.3)/12)
    const turn=clamp(bank,-1,1)
    const gust=1+.09*sin(1.7*time)+.063*sin(3.86*time+.46)+.04*sin(time*7.17)
    const acceleration=previousSpeed ? clamp((speed-previousSpeed)/max(dt,.01)/28,-1,1) : 0
    previousSpeed=speed
    target(wind.volume,(.115+.37*motion+.094*fast+.038*acceleration)*gust)
    target(wind.hz,92+128*motion+44*fast+17*sin(time*3.2)+17*acceleration)
    const hiss=(.007+.029*motion+.039*fast+.012*abs(turn))*(1-.48*tuck)
    target(edgeL.volume,hiss*(1+.37*turn+.14*sin(time*4.4))+.115*motion*ease((2-gapLeft)/1.37),.047)
    target(edgeR.volume,hiss*(1-.37*turn+.124*sin(time*5.6))+.115*motion*ease((2-gapRight)/1.37),.047)
    target(edgeL.hz,530+draft*47+790*motion+121*sin(time*2.3))
    target(edgeR.hz,575+draft*49+860*motion+171*sin(time*2.7))
    target(ground.volume,.112*motion*low+.071*near)
    target(ground.hz,306+347*motion+147*near)
    target(voices.gain,1.02*market,.38)
    target(distance.frequency,820+1810*market,.33)

    if(market>.46 && time>marketAt){
      // Irregular clacks of goods being handled among the voices.
      const side=random(-.73,.73)
      const base=random(260,540)
      const hollow=spatial(ctx,field,side)
      const count=pick([1,1,2,3])
      for(let j=0;j<count;j++){
        const t=now+j*random(.092,.196)
        const f=base*random(.88,1.08)
        tone(hollow,t,.114,[f,f*.94],.013*market,.032,.22)
        tone(hollow,t,.084,[f*2.41,f*2.28],.006*market,.036,.21)
        rush(t,.155,f*4.8,f*.41,1.91,.096*market,side,.08,field)
      }
      marketAt=time+random(.86,3.8)
    }
    if(near>.39 && lastNear<=.39 && time>passAt){
      const side=abs(turn)>.12?Math.sign(turn):pick([-1,1])
      const strength=.48+.52*motion
      rush(now,.57-.19*motion,490,83,1.22,.79*strength,side*.77,.25)
      rush(now+.014,.44,1570,310,1.12,.137*strength,side*.82,.24)
      passAt=time+.33
    }
    lastNear=near
    // Trigger off the pilot's downstroke, including a single tapped
    // beat. The same counter drives the rig at any refresh rate.
    const power=strokePower??0
    const stroke=beats>lastBeat
    lastBeat=beats??0
    if(power>.099 && stroke){
      const strength=power*random(.86,1.04)
      rush(now,.348,288,79,.94,.65*strength,0,.31)
      rush(now+.033,.237,154,55,1.048,.37*strength,.088*turn,.279)
      rush(now+.064,.29,1320,343,.98,.14*strength,-.65,.24)
      rush(now+.087,.31,1490,380,1.15,.13*strength,.65,.23)
    }

    target(surf.volume,skim*(.12+.12*motion)*gust,.059)
    target(froth.volume,(skim*(.028+.035*motion)+.093*wingDip)/gust,.063)
    target(froth.hz,2260+1130*gust)
    if(skim>.24 && lastSkim<=.24){
      rush(now,.73,815,147,.91,.39,-.05,.094,field)
      rush(now+.039,.54,3750,1230,1.15,.109,.13,.15)
    }
    if(skim>.16 && time>waterAt){
      const pan=random(-.71,.71)
      const f=random(410,1960)
      const g=spatial(ctx,dry,pan)
      tone(g,now,.052,[f,f*1.55,f*1.95],skim*random(.002,.008),.03,.17)
      rush(now,.18,random(850,2340),520,1.6,.049*skim,pan,.16)
      waterAt=time+random(.029,.147)
    }
    lastSkim=skim
    if(time>birdAt){
      if(speed<41) call(now+.08)
      birdAt=time+random(7,19)
    }
    if(time>fluteAt){
      if(speed<34){
        const phrase=pick([[293.66,369.99,440],[493.88,440,369.99,293.66],[440,587.33,493.88]])
        const pan=random(-.63,.63)
        let t=now+.17
        for(const f of phrase){
          const len=random(.64,1.45)
          flute(t,f,len,.013,pan)
          t+=len*.76
        }
      }
      fluteAt=time+random(39,80)
    }
  }
  // A local review can capture the same game mix without also playing the
  // take through the workstation speakers. No microphone is involved.
  function monitor(){
    const output=ctx.createMediaStreamDestination()
    master.disconnect(ctx.destination)
    master.connect(output)
    return {track:output.stream.getAudioTracks()[0],end(){
      master.disconnect(output)
      master.connect(ctx.destination)
    }}
  }
  return {update,chime,mute,monitor}
}

export function createAudio(){
  let ctx,mix,muted=false
  return {
    monitor(){return mix.monitor()},
    enable(){
      const Audio=window.AudioContext || window.webkitAudioContext
      if(!Audio) return
      if(!ctx){
        ctx=new Audio({latencyHint:'interactive'})
        mix=soundscape(ctx,muted)
      }
      if(ctx.state!=='running') ctx.resume().catch(()=>{})
    },
    mute(value){
      muted=!!value
      mix?.mute(muted)
    },
    update(dt,state){
      if(mix && ctx.state==='running' && !muted) mix.update(dt,state)
    },
    chime(kind){
      if(!muted) mix?.chime(kind)
    }
  }
}
