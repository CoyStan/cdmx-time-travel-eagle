// Passive sampling. Installed only in the isolated review page.
export function observer(){
  const {pilot,camera,info,eagle}=window.game
  const {state:s,world}=pilot
  let active=false,calls=[],samples=[],timings=[]
  let last=0,previous=0,seen,rig
  addEventListener('keydown',e=>{
    if(e.repeat)return
    if(e.code==='KeyR'){
      active=true
      last=previous=0
      calls=[];samples=[];timings=[]
      rig=null;seen=info.ms
    }
    if(active)calls.push([e.code,'down',s.elapsed,performance.now(),s.yaw,s.boatETA])
  })
  addEventListener('keyup',e=>{
    if(active)calls.push([e.code,'up',s.elapsed,performance.now(),s.yaw,s.boatETA])
  })
  const angle=q=>Math.atan2(Math.sin(q),Math.cos(q))
  function sample(t){
    requestAnimationFrame(sample)
    if(!active||s.elapsed<=previous)return
    const m=camera.matrix,p=s.p,c=world.rig
    let extent=0,hand=0
    for(let i=0;i<c.length;i+=3){
      const x=p.x+c[i],y=p.y+c[i+1],z=p.z+c[i+2]
      const w=m[3]*x+m[7]*y+m[11]*z+m[15]
      const a=Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])/w
      const b=Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])/w
      extent=Math.max(extent,a,b)
      if(rig)hand=Math.max(hand,Math.hypot(c[i]-rig[i],c[i+1]-rig[i+1],c[i+2]-rig[i+2]))
    }
    rig??=new Float32Array(c.length)
    rig.set(c)
    const now=info.ms
    if(now&&now!==seen){timings.push(now);seen=now}
    const dt=s.elapsed-previous
    const r=camera.rotation
    const yaw=angle(r.y-(samples.at(-1)?.[12]??r.y))
    const pitch=r.x-(samples.at(-1)?.[13]??r.x)
    const q=[s.elapsed,last?t-last:0,dt,p.x,p.y,p.z,s.speed,s.bank,s.yaw,s.tuck,s.skim,s.arm,r.y,r.x,
      yaw,pitch,extent,hand,s.wingDip,s.hitCount,s.touches,s.wingHits,s.line.best,s.strokePower,
      ...camera.position.array()]
    if(!q.every(Number.isFinite)||!eagle.palette.every(Number.isFinite))throw Error('invalid flight state')
    samples.push(q)
    last=t;previous=s.elapsed
  }
  requestAnimationFrame(sample)
  window.readRun=()=>{
    active=false
    return {calls,samples,timings,speed:s.speed,events:s.moments,position:s.p.array(),yaw:s.yaw,
      hard:s.hitCount,wing:s.wingHits,brush:s.brushCount,contacts:s.touches,falls:s.falls,spills:s.spills,
      skim:s.bestSkim,score:s.line.best,errors:window.flightErrors}
  }
}
