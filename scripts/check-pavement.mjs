// Actual moving-market contacts. At each frame read the palette written
// by the shipping compute pass, without substituting a fallen pose.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import {openPlayer} from './paired-flight.mjs'
import {flights} from './flight-lines.mjs'
import {measureLanding} from './measure-pavement.mjs'

const rig={
  maize:{start:flights.market.start},
  steps:{start:[4.2,3.16,115,0,20.5]},
  pottery:{start:[-3.4359,3.164,91.6385,0,19.4]},
  cloth:{start:[-3.5639,3.164,113.3176,0,19.4]},
  east:{start:[-7.4187,3.164,113.9965,4.7124,19.4]},
  walk:{start:[4.4822,3.164,77.3571,0,19.4]},
  braid:{start:[3.877,3.164,77.0584,0,19.4]},
  sit:{start:[-3.2213,3.164,57.0689,0,19.4]},
  turn:{start:[6,3.164,79.6675,3.1416,19.4]},
  west:{start:[4.2347,3.164,99.12,3.1416,19.4]},
  basket:{start:[-2.9893,3.164,68.9225,3.1416,19.4]},
  stair:{start:[-2.877,3.164,56.8863,0,19.4]},
  shade:{start:[3.877,3.164,63.9384,3.1416,19.4]},
  jar:{start:[-3.4359,3.164,78.5185,3.1416,19.4]},
  thread:{start:[-3.5639,3.164,100.1976,3.1416,19.4]}
}
const fps=+(process.env.FPS||60)
const shots=process.env.SHOTS==='1'
async function observer(){
  const {life,pilot,lab,gpu,view,scene,camera,eagle}=game
  const {device}=gpu
  const s=pilot.state
  const size=3072
  const dst=device.createBuffer({size:size*8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
  const focus=new Map()
  let frame=0,fps=60,limit=0,stumbles=false
  window.landStart=async options=>{
    life.restart()
    await lab.shot({start:options.start,at:options.at??3,settle:3})
    focus.clear()
    s.firstDive=true;frame=0;fps=options.fps;limit=options.limit;stumbles=options.stumbles
  }
  window.landTrack=async duration=>{
    while(frame<Math.round(fps*duration)){
      frame++
      lab.tick({stoop:true,vertical:-1},1/fps)
      for(const p of s.responders)if(s.elapsed<limit&&(p.response.type===2||p.response.type===3||stumbles&&p.response.type===1)&&!focus.has(p.id)){
        const {id,kind,size,width}=p
        const {side,type,at,rate}=p.response
        focus.set(p.id,{id,kind,size,width,side,type,at,rate,joints:scene.pack.performers[p.kind],rows:[]})
      }
      const actors=[...focus.values()].filter(q=>s.elapsed-q.at<4.32).slice(0,8)
      if(!actors.length){
        if(frame%4===0)await device.queue.onSubmittedWorkDone()
        continue
      }
      const cmd=device.createCommandEncoder()
      for(const [i,p] of actors.entries())cmd.copyBufferToBuffer(view.actors,p.id*size,dst,i*size,size)
      device.queue.submit([cmd.finish()])
      await dst.mapAsync(GPUMapMode.READ)
      const raw=dst.getMappedRange()
      for(const [i,q] of actors.entries()){
        const p=life.people[q.id]
        const p32=new Float32Array(raw,i*size,768)
        const pose=[]
        for(let k=0;k<32;k++)pose.push(...p32.subarray(k*24,k*24+12))
        q.rows.push({at:s.elapsed,t:p.response?.age??-1,x:p.drawX,z:p.drawZ,y:p.y,yaw:p.drawA,pose})
      }
      dst.unmap()
    }
  }
  window.landView=async({index=0,d=2.35,h=.79,f=.65,dx=1.9})=>{
    const entry=Array.from(focus.values())[index]
    if(!entry)return false
    const q=entry.rows.at(-1)
    const a=q.yaw,si=Math.sin(a),co=Math.cos(a)
    camera.position.set(q.x+dx*co+d*si,q.y+h,q.z-dx*si+d*co)
    camera.lookAt(new qVector(q.x,q.y+f,q.z))
    camera.fov=46;eagle.root.visible=false
    view.resetHistory()
    for(let i=0;i<4;i++)await lab.present(0)
    return true
  }
  const qVector=s.p.constructor
  window.landResult=()=>({tracks:[...focus.values()],events:s.moments,errors:flightErrors})
  window.landFinish=()=>dst.destroy()
}

export async function samplePavement(page,status,errors,out,list=[]){
  const info={status,errors,fps,tracks:{}}
  mkdirSync(out,{recursive:true})
  const save=(n,v)=>writeFileSync(join(out,n+'.json'),JSON.stringify(v))

  const faults=[]
  await page.evaluate(observer)
  for(const label of list.length?list:['maize','steps','pottery','cloth','east','walk','sit']){
    const q=rig[label]
    assert.ok(q)
    const long=['maize','steps'].includes(label)
    await page.evaluate(p=>landStart(p),{...q,fps,limit:long?4:.71,stumbles:long})
    const views=[.512,.750,.967,1.361,1.791,2.213,2.579,3.028,3.33]
    if(shots)for(const [i,t] of views.entries()){
      await page.evaluate(t=>landTrack(t),t)
      for(const [n,d] of [['profile',{dx:2.25,d:.65}],['near',{dx:1.64,d:1.85}]]){
        if(await page.evaluate(d=>landView(d),d))await page.screenshot({type:'jpeg',quality:93,path:join(out,label+'-'+n+'-'+i+'.jpg')})
      }
    }
    await page.evaluate(t=>landTrack(t),long?5.27:4.72)
    const raw=await page.evaluate(()=>landResult())
    save(label,raw)
    assert.deepEqual(raw.errors,[]);assert.deepEqual(errors,[])
    assert.ok(raw.tracks.length)
    for(const t of raw.tracks){
      const r=measureLanding(t)
      if(process.env.MEASURE_ONLY!=='1'){
        const key=label+'/'+t.id
        const fail=what=>faults.push(key+' '+what)
        const {deep,high,fast,radians}=r
        if(t.rows.some(q=>!q.pose.every(Number.isFinite)))fail('non-finite palette')
        if(!(fast.elbow<12&&fast.hand<15))fail('abrupt arm motion')
        if(!Object.values(radians).every(v=>Number.isFinite(v)&&v<87))fail('sleeve or hand flip')
        if(t.type!==1&&t.at<2){
          if(r.planted<.31*fps)fail('ground phase missing')
          if(Math.min(deep.handR,deep.handL)<-.012||Math.max(high.handR,high.handL)>.023)fail('lost hand support')
          if(Math.min(deep.footL,deep.footR)<-.026)fail('sole below ground')
          if(deep.load!==undefined&&(deep.load<-.005||t.type===3&&high.load>.025))fail('load off ground')
        }
      }
      info.tracks[label+'/'+t.id]=r
      console.log(label,t.id,t.kind,t.type,JSON.stringify(r))
    }
    save('summary',info)
  }
  await page.evaluate(()=>landFinish())
  assert.deepEqual(faults,[])
  return info
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [file,out,...list]=process.argv.slice(2)
  const {browser,page,status,errors}=await openPlayer(file,+process.env.WIDTH||1056,+process.env.HEIGHT||594)
  try{
    await samplePavement(page,status,errors,out,list)
  }finally{await browser.close()}
}
