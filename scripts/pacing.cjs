// Exercise exactly one game frame per presentation opportunity, without
// readback, video encoding or screenshot requests in the timed interval.
// CPU measures JavaScript update + encoding + submission. GPU timestamps
// are sparse and can overlap, so only the full span is used as a duration.
async page=>page.evaluate(async()=>{
  const {lab,view,info,pilot,gpu:{device},life}=game
  const {start=[-112,11.39,210.57,-Math.PI/2,14.8],at=13,from=154,to=560,
    keys=[[194,232,'stoop'],[251,474,'brake'],[395,461,'steer',-1],[472,836,'stoop']],
    controls={},mode=0,station,variants,span=11,profile=false}=window.paceOptions||{}
  const prior={...view.controls}
  Object.assign(view.controls,controls)
  const preset=typeof station==='string'?lab.stations[station]:station
  await lab.shot(preset||{start,at})
  const timings={},restore=[]
  // Profile test-only call boundaries, never fence or wait during play.
  const costs={}
  function meter(obj,k,label){
    const fn=obj[k],v=costs[label]=[]
    obj[k]=function(...args){
      const t=performance.now()
      const res=fn.apply(this,args)
      if(j>=from)v.push(performance.now()-t)
      return res
    }
    restore.push(()=>{obj[k]=fn})
  }
  if(profile){
    meter(pilot,'update','pilot')
    meter(game.eagle,'update','animation')
    meter(life,'update','traffic')
    meter(view,'render','encode')
  }
  let j=0,choice=0
  const variantBySlot=[]
  function paint(){
    const cmd={}
    for(const [a,b,k,v=true] of keys)if(j>=a&&j<b)cmd[k]=v
    if(variants){
      choice=Math.floor(j/span)%variants.length
      Object.assign(view.controls,prior,controls,variants[choice])
      if(info.frames%18===0&&j>=from)variantBySlot.push([j,choice])
    }
    if(preset?.lens)lab.dolly(preset.lens,j/60)
    else lab.tick(cmd,1/60,mode)
    j++
  }
  for(;j<from;){
    paint()
    if(!(j%7))await device.queue.onSubmittedWorkDone()
  }
  await device.queue.onSubmittedWorkDone()
  const samples=[]
  info.history.length=0
  let last
  const data=[]
  await new Promise(done=>{
    function frame(now){
      const start=performance.now()
      paint()
      const cpu=performance.now()-start
      const p=pilot.state.p
      if(last!==undefined)samples.push([j-1,+(now-last).toFixed(3),+cpu.toFixed(3),life.stats.nearby,life.stats.reacting,+p.x.toFixed(2),+p.y.toFixed(2),+p.z.toFixed(2),choice])
      last=now
      if(j<to)requestAnimationFrame(frame)
      else done()
    }
    requestAnimationFrame(frame)
  })
  await device.queue.onSubmittedWorkDone()
  const stats=values=>{
    const v=values.slice().sort((a,b)=>a-b)
    const q=f=>+v[Math.floor(f*(v.length-1))]?.toFixed(3)
    return [v.length,q(.5),q(.9),q(.95),q(.99),q(1)]
  }
  Object.assign(view.controls,prior)
  for(const remove of restore)remove()
  for(const [k,v] of Object.entries(costs))timings[k]=stats(v)
  const work=info.history
  const groups=Object.fromEntries(Object.keys(work[0]||{}).map(name=>[name,stats(work.map(s=>s[name]).filter(Number.isFinite))]))
  const summary={size:info.size,controls,start,at,from,to,device:info.architecture,
    interval:stats(samples.map(s=>s[1])),missed:samples.filter(s=>s[1]>24.99).length,
    cpu:stats(samples.map(s=>s[2])),gpu:groups.total,errors:flightErrors}
  const trials=variants?.map((variant,i)=>{
    const lines=samples.filter(s=>s.at(-1)===i)
    const timings=work.filter((_,j)=>variantBySlot[j]?.[1]===i)
    return {variant,cpu:stats(lines.map(x=>x[2])),gpu:stats(timings.map(x=>x.total)),scene:stats(timings.map(x=>x.Scene))}
  })
  return {summary,timings,groups,samples,spans:work,variants,trials,variantBySlot}
})
