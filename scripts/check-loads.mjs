// Compare a porter's actual pack with the skinned bird at the same time.
// These vertex pairs bound near contact. They are not a signed volume
// test for fabric, moving outer coverts or the gaps between cobs.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {openPlayer} from './paired-flight.mjs'
import {STRIDE,surf} from '../src/native/materials.js'
import {flights} from './flight-lines.mjs'

const [file,out]=process.argv.slice(2)
const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const {models}=JSON.parse(bytes.toString('utf8',4,4+bytes.readUInt32LE(0)))
const raw=bytes.subarray((bytes.readUInt32LE(0)+7)&~3)
const bird=[],load=[]
for(const name of ['mantle','head','wings','feet','tail','actor00']){
  const model=models[name]
  for(let i=model.v*STRIDE;i<(model.v+model.nv)*STRIDE;i+=STRIDE){
    const x=raw.readFloatLE(i),y=raw.readFloatLE(i+4),z=raw.readFloatLE(i+8)
    const u=raw.readInt16LE(i+28)
    if(name==='actor00'){
      if((u>>10)===2&&(u&1023)===1023&&z<-.12&&[surf.harvest,surf.plait,surf.plain].includes(raw[i+27]))load.push([x,y,z])
    }else bird.push({x,y,z,name,a:u*16,b:16*raw.readInt16LE(i+30),t:raw.readInt16LE(i+32)/16384})
  }
}
assert.ok(load.length>2000)
function compare({at,p,torso,m,body,cap}){
  const bins=new Map()
  let highest=-1,delta=Infinity,part
  for(const [x,y,z] of load){
    const X=torso[0]*x+torso[1]*y+torso[2]*z+torso[3]
    const Y=torso[4]*x+torso[5]*y+torso[6]*z+torso[7]
    const Z=torso[8]*x+torso[9]*y+torso[10]*z+torso[11]
    const id=Math.floor(X*25)*4096+Math.floor(Z*25)
    highest=Math.max(highest,Y)
    let col=bins.get(id)
    if(!col)bins.set(id,col=[])
    col.push({X,Y,Z})
  }
  for(const {x,y,z,name,a,b,t} of bird){
    const X=(m[a]*x+m[a+4]*y+m[a+8]*z+m[a+12])*(1-t)+(m[b]*x+m[b+4]*y+m[b+8]*z+m[b+12])*t
    const Z=(m[a+2]*x+m[a+6]*y+m[a+10]*z+m[a+14])*(1-t)+(m[b+2]*x+m[b+6]*y+m[b+10]*z+m[b+14])*t
    const Y=(m[a+1]*x+m[a+5]*y+m[a+9]*z+m[a+13])*(1-t)+(m[b+1]*x+m[b+5]*y+m[b+9]*z+m[b+13])*t
    if(Y-highest>delta)continue
    const id=Math.floor(X*25)*4096+Math.floor(Z*25)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const candidates=bins.get(id+i*4096+j)
      if(!candidates)continue
      for(const a of candidates){
        if(Y-a.Y>=delta||(X-a.X)**2+(Z-a.Z)**2>.035**2)continue
        delta=Y-a.Y
        part=name
      }
    }
  }
  return {at,p,body,cap,highest,gap:Number.isFinite(delta)?delta:null,part}
}
async function collect({start,vertical}){
  const {pilot,life,lab,gpu,view,eagle}=game
  const {device}=gpu,s=pilot.state,frames=[]
  const dst=device.createBuffer({size:48,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
  try{
    life.restart()
    await lab.shot({start,at:3,settle:3})
    s.firstDive=true
    const actor=life.people[391]
    if(actor.kind!==0)throw Error('Different city seed')
    for(let i=1;i<=50;i++){
      lab.tick({vertical,stoop:true},1/120)
      if(i<38){
        if(i%4===0)await device.queue.onSubmittedWorkDone()
        continue
      }
      const cmd=device.createCommandEncoder()
      cmd.copyBufferToBuffer(view.actors,(32*actor.id+2)*96,dst,0,48)
      device.queue.submit([cmd.finish()])
      await dst.mapAsync(GPUMapMode.READ)
      const torso=[...new Float32Array(dst.getMappedRange())]
      dst.unmap()
      const parts=pilot.world.list.filter(o=>o.actor===actor)
      frames.push({at:s.elapsed,p:s.p.array(),torso,m:[...eagle.palette],
        body:parts.find(p=>!p.load)?.hi,cap:parts.find(p=>p.load)?.hi})
    }
    return {frames,events:s.moments,errors:flightErrors}
  }finally{dst.destroy()}
}
mkdirSync(out,{recursive:true})
const {page,errors,browser}=await openPlayer(file,896,504)
try{
  for(const label of ['market','street']){
    const input=flights[label]
    const result=await page.evaluate(collect,{start:input.start,vertical:input.input.vertical||0})
    assert.deepEqual(errors,[])
    assert.deepEqual(result.errors,[])
    const measurements=result.frames.map(compare)
    const visible=measurements.filter(q=>q.gap!==null)
    const event=result.events.find(e=>e.actor===391)
    const nearest=visible.reduce((a,b)=>a.gap<b.gap?a:b)
    const touch=visible.find(q=>q.gap<.025)
    const swept=event&&measurements.find(q=>Math.abs(q.at-event.at)<.00001)
    const data={label,event,loadPoints:load.length,nearest,touch,swept,measurements}
    writeFileSync(join(out,label+'.json'),JSON.stringify(data,null,2))
    console.log(label,nearest.at,nearest.gap,nearest.part,touch?.at,event?.at,event?.load)
    if(process.env.REFERENCE==='1')continue
    if(label==='market'){
      assert.ok(event?.load&&Math.abs(event.at-touch.at)<.018)
      // The carrier gives way after the first touch. Use that sweep's
      // geometry even if the closest pose is a frame later.
      assert.ok(Math.abs(swept.cap-swept.highest)<.074)
      assert.ok(swept.gap!==null&&Math.abs(swept.gap)<.044)
      assert.ok(nearest.gap>-.04)
    }else{
      assert.equal(event,undefined)
      assert.ok(nearest.gap>.174)
    }
  }
}finally{await browser.close()}
