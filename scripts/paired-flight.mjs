// Same controls through the same WebGPU player. All pages run offline in
// an isolated, muted headless process. Do not use audio, tours or replays.
import {silentBrowser,silentPage} from './silent-player.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {flights} from './flight-lines.mjs'

const number=n=>Math.round(n*1000)/1000
export function numbers(input){
  const a=input.filter(Number.isFinite).sort((x,y)=>x-y)
  const at=q=>number(a[Math.max(0,Math.ceil(a.length*q)-1)])
  return {n:a.length,median:at(.5),p95:at(.95),p99:at(.99),max:at(1)}
}

export async function openPlayer(file,width=1280,height=720,observe=null){
  const browser=await silentBrowser()
  try{
    const page=await silentPage(browser,{viewport:{width,height},deviceScaleFactor:1})
    const errors=[]
    if(observe)await page.addInitScript(observe)
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,512))})
    page.on('pageerror',e=>errors.push(e.message.slice(0,512)))
    page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('external request')})
    await page.goto(pathToFileURL(resolve(file)).href+'?review=1',{timeout:130000})
    await page.waitForFunction(()=>window.flightErrors?.length||window.game?.ready&&!document.getElementById('loading'),null,{timeout:130000})
    const status=await page.evaluate(()=>({
      ready:window.game?.ready,arch:window.game?.info.architecture,size:window.game?.info.size,
      shaders:window.game?.info.shaders.length,boot:window.game?.info.boot,city:window.game?.life.stats,errors:window.flightErrors}))
    if(!status.ready||status.errors?.length||errors.length)throw Error(JSON.stringify({status,errors}))
    return {browser,page,errors,status}
  }catch(e){await browser.close();throw e}
}

const frames={
  canal:[32,93,115,161,249,315,329,345,407,509,668,720],
  vault:[97,115,123,170,234,300],crew:[111,119,125,136,147,182,238,334,420],
  turn:[203,226,243,264,298,386,450],
  market:[16,24,34,48,54,63,113,142,217,240],
  street:[15,41,51,70,104,136,183,236,300],tree:[36,47,65,110,118,125,167,202,240],
  quay:[15,27,46,68,95,107,162,210,260,318,399,420]
}

// Install observation in a local review tab only. Frame index counts
// simulation advances. No rewinds and no alternate camera in a pass.
export function install(){
  const {pilot,lab,life,camera,gpu,info,view,eagle}=game
  const {state:s,world}=pilot
  const step=1/60
  let frame=0,previous,metrics=[],startTime=0
  let seen
  const times=[]
  let control
  const sample=(cpuMs)=>{
    const now=info.ms
    if(now&&seen!==now){times.push(now);seen=now}
    const rot=camera.rotation,cp=camera.position,p=s.p
    const r=[...world.rig],m=camera.matrix
    let hand=0,dx=0,dy=0,n=0,edge=0
    for(let j=0;j<r.length;j+=3){
      if(previous)hand=Math.max(hand,Math.hypot(r[j]-previous.r[j],r[j+1]-previous.r[j+1],r[j+2]-previous.r[j+2]))
      const x=r[j]+p.x,y=r[j+1]+p.y,z=r[j+2]+p.z
      const w=m[3]*x+m[7]*y+m[11]*z+m[15]
      const ax=Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])/w
      const ay=Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])/w
      edge=Math.max(edge,ax,ay)
      if(ax>1||ay>1||w<.05)n++
    }
    const diff=a=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))
    if(previous){
      dx=diff(rot.y-previous.yaw)*180/Math.PI
      dy=diff(rot.x-previous.pitch)*180/Math.PI
    }
    const eye=cp.array(),at=p.array()
    const speed=previous?Math.hypot(...eye.map((a,i)=>a-previous.eye[i])):0
    previous={eye,r,yaw:rot.y,pitch:rot.x}
    const row=[frame,cpuMs,hand,dx,dy,n,edge,speed,...at,s.speed,s.skim,s.bank,s.tuck,s.gliding??s.glide,s.impact,s.arm,life.stats.reacting,s.strokePower,s.wingDip,s.under,s.floor,s.pressure,...eye,rot.y,rot.x]
    if(!row.every(Number.isFinite)||!eagle.palette.every(Number.isFinite))throw Error('non-finite pose at frame '+frame)
    metrics.push(row.map(n=>Math.round(n*1e5)/1e5))
  }
  window.rigStart=async({start,label})=>{
    life.restart()
    await lab.shot({start,at:3,mode:0})
    s.firstDive=true
    view.resetHistory()
    frame=0;metrics=[];times.length=0;previous=null;seen=info.ms
    info.benchmark=true
    control=label
    startTime=performance.now()
  }
  window.rigTo=async to=>{
    while(frame<to){
      const t=frame*step
      const input={stoop:true,vertical:0}
      if(control==='crew'||control==='market')input.vertical=-1
      if(control==='turn')input.steer=s.p.z<202&&s.yaw> -1.437?1:0
      if(control==='quay')input.tuck=true
      if(control==='vault'&&t<2&&s.boatLine&&s.boatETA<.425&&s.boatETA>.334){
        if(!s.rowing)pilot.beat()
        input.soar=true
      }
      const start=performance.now()
      lab.tick(input,step,0)
      frame++
      sample(performance.now()-start)
      if(frame%3===0)await gpu.device.queue.onSubmittedWorkDone()
    }
    await gpu.device.queue.onSubmittedWorkDone()
  }
  window.rigResult=()=>({
    metrics,times,wall:performance.now()-startTime,events:s.moments,position:s.p.array(),
    speed:s.speed,skim:s.bestSkim,hard:s.hitCount,wing:s.wingHits,brush:s.brushCount,contact:s.touches,
    falls:s.falls,overboard:s.spills,score:s.line.best,heading:s.heading,errors:window.flightErrors})
}
export function summarize(r){
  const rows=r.metrics
  const field=k=>rows.map(q=>q[k])
  const worst=field(2).indexOf(Math.max(...field(2)))+1
  return {frames:rows.length,at:r.position.map(number),speed:number(r.speed),skim:number(r.skim),hard:r.hard,
    wing:r.wing,contacts:r.contact,falls:r.falls,spills:r.overboard,brush:r.brush,score:r.score,
    events:r.events.map(e=>e.kind+(e.precise?'*':'')+'@'+Math.round(e.at*60)),
    cpuMs:numbers(field(1)),gpuMs:numbers(r.times.map(v=>v.total)),tip:numbers(field(2)),worst,
    yaw:numbers(field(3)),pitch:numbers(field(4)),edge:numbers(field(6)),travel:numbers(field(7)),
    cropped:field(5).filter(n=>n>0).length,crowd:Math.max(...field(18))}
}

export async function paired(file,out,labels=Object.keys(frames),images=true,width=1280,height=720){
  mkdirSync(out,{recursive:true})
  const {page,browser,errors,status}=await openPlayer(file,width,height)
  try{
    console.log('Ready',JSON.stringify(status))
    const save=(f,v)=>writeFileSync(join(out,f+'.json'),JSON.stringify(v))
    const summary={status,errors,lines:{}}
    await page.evaluate(install)
    for(const label of labels){
      const steps=frames[label]
      await page.evaluate(o=>window.rigStart(o),{start:flights[label].start,label})
      for(const step of steps){
        await page.evaluate(n=>window.rigTo(n),step)
        if(images)await page.screenshot({type:'jpeg',quality:94,path:join(out,label+'-'+step+'.jpg')})
      }
      const result=await page.evaluate(()=>window.rigResult())
      save(label,result)
      const line=summary.lines[label]=summarize(result)
      console.log(label,line.speed,line.hard,line.contacts,line.gpuMs.median,line.gpuMs.p95,line.tip.max,line.worst,line.cropped,line.events.join(' '))
      save('summary',summary)
      if(errors.length||result.errors.length)throw Error(JSON.stringify([...errors,...result.errors]))
    }
    return summary
  }finally{await browser.close()}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [file,out,...labels]=process.argv.slice(2)
  if(!file||!out)throw Error('Specify a local standalone HTML file and a destination for stills and measurements.')
  await paired(file,out,labels.length?labels:undefined,process.env.FRAMES!=='0')
}
