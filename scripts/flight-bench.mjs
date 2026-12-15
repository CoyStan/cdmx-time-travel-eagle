import {sunmarket} from '../src/native/sunmarket.js'
// Deterministic pilot runs with the shipping colliders, canoe lanes, skinned
// wing positions and actual chase lens. No browser timing assumptions.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {Camera,V3,random} from '../src/native/math.js'
import {buildIsland} from '../src/native/island.js'
import {instances} from '../src/native/scene.js'
import {trade} from '../src/native/traffic.js'
import {raptor} from '../src/native/raptor.js'
import {landscape} from '../src/native/landscape.js'
import {flight,heights} from '../src/flight.js'
import {director,launch} from '../src/tour.js'
import {treeTemplates,netProfiles} from '../src/native/boughs.js'
import {irisPositions} from '../src/native/eyes.js'
import {stockGeometry} from '../src/native/stock.js'
import {STRIDE} from '../src/native/materials.js'
const {abs,hypot,max,min}=Math
const key=()=>({steer:0,vertical:0,stoop:false,brake:false,soar:false,look:0,tilt:0})
const left=(t,a,b)=>t>=a&&t<b
export const maneuvers={
  guided:{start:launch,duration:123},
  manual:{start:launch,duration:16,release:3.68,control:(t,i)=>{
    i.stoop=left(t,3.68,4.39)||left(t,10.23,11.61)
    i.soar=left(t,7.1,9.07)
    i.steer=left(t,5.56,6.13)||left(t,12.19,12.84)?-1:left(t,6.2,6.88)||left(t,8.21,9.68)?1:0
  }},
  canal:{start:[0,21,507,0,21],duration:18,control:(t,i)=>{i.stoop=true}},
  stalls:{start:[-34.29,4.16,231,0,17],duration:11,control:(t,i)=>{i.stoop=true}},
  banks:{start:[-.43,.28,371,0,32],duration:14,control:(t,i)=>{i.steer=.64*Math.cos(2.58*t);i.stoop=true}},
  temple:{start:[24,8,79,.13,25],duration:14,control:(t,i)=>{i.stoop=true;i.steer=t>3.16&&t<3.82?.6:0}},
  chase:{start:[-48,25,262,-.117,19],duration:24,control:(t,i)=>{
    i.steer=.8*Math.sin(t*1.13)*Math.sin(.6*t)
    i.stoop=t%6<4.8
    i.soar=t%6>=5.2
    i.brake=t>8.2&&t<8.9
  }}
}
export function course({cast=false}={}){
  const bytes=gunzipSync(fs.readFileSync('public/art/sculpt.bin.gz'))
  const pack=JSON.parse(bytes.toString('utf8',4,4+bytes.readUInt32LE(0)))
  const raw=bytes.subarray((bytes.readUInt32LE(0)+7)&~3)
  pack.crowns=treeTemplates(pack,raw)
  pack.nets=netProfiles(pack,raw)
  stockGeometry(pack,raw,new Uint32Array(raw.buffer,raw.byteOffset+pack.nv*STRIDE,pack.ne))
  const market=gunzipSync(fs.readFileSync('public/art/sunmarket.bin.gz'))
  pack.shoreline=true
  sunmarket(pack,market.buffer.slice(market.byteOffset,market.byteOffset+market.byteLength),0,0,true)
  landscape(pack,gunzipSync(fs.readFileSync('public/art/valley.bin.gz')))
  const ground=heights(),scene=instances(pack)
  const city=buildIsland(scene,ground)
  if(cast){
    pack.eyes=irisPositions(pack,raw)
    // Offscreen joint tests need the real instance stream, including
    // its visibility order, stable actor IDs and paired exchange cues.
    const life=trade(scene,city,ground),stage=scene.seal()
    const update=life.update
    life.update=(...args)=>{scene.reset();update(...args)}
    return {pack,ground,scene,stage,city,life}
  }
  // Keep the actual static market instance stream, its footprints and
  // the support discs under every jar and post. Skip only drawing and
  // live uploads so a long Node run cannot grow the instance array.
  let placing=true
  const life=trade({pack,grounding:scene.grounding,reserve(){},
    place(...args){return placing?scene.place(...args):0},
    commonBounds:scene.commonBounds},city,ground)
  placing=false
  return {pack,ground,scene,city,life}
}
export function simulation(world,scenario,{fps=60,offset=0,mode=0}={}){
  const {city,ground,life}=world
  const camera=new Camera(),eagle=raptor(world.pack.models.wings)
  const pilot=flight(city,ground,camera,eagle),s=pilot.state
  const guide=director(),ctrl=key()
  life.update(offset,0,camera,s,true)
  pilot.reset(...scenario.start)
  const step=1/fps
  let finished=false,under=0,skim=0,hard=0,lens=0,wing=0,wet=0,deck=0,update=0,closest=1e5
  const caps={trunk:0,shade:0,low:0,piling:0,deckEye:0,deckWing:0,occlude:0}
  const prior=new V3(),oldEye=new V3(),view=new V3(),oldView=new V3()
  const trace=[],events=[],rates=[],translation=[],actual=[]
  for(let k=0;k<36;k++)pilot.update(step,offset,ctrl,false,mode)
  life.update(offset,0,camera,s,true)
  let trees=[]
  const onBridge=(b,x,z)=>[max(0,abs(b.rot?x-b.x:z-b.z)-(b.edge||0)),abs(b.rot?z-b.z:x-b.x)]
  const wings=[[0,0,0],[0,0,0]]
  for(let k=0;k<scenario.duration*fps;k++){
    const t=k/fps
    const isGuide=!scenario.control||t<scenario.release
    if(isGuide){
      if(!guide(s,ctrl)){finished=true;break}
    }else{
      Object.assign(ctrl,key())
      scenario.control(t,ctrl)
    }
    prior.copy(s.p);oldEye.copy(camera.position)
    camera.getWorldDirection(oldView)
    pilot.update(step,offset+t,ctrl,true,mode)
    life.update(offset+t,step,camera,s,true)
    camera.getWorldDirection(view)
    const p=s.p,e=camera.position
    const speed=p.distanceTo(prior)*fps
    const lensDelta=e.distanceTo(oldEye)*fps
    const spin=view.distanceTo(oldView)*fps
    const floor=ground.at(p.x,p.z),bottom=ground.at(e.x,e.z)
    const near=e.y-bottom
    let trouble=''
    if(speed>s.speed*1.12){hard++;trouble+=' step'}
    if(near<.08){lens++;trouble+=' lens'}
    if(spin>4.31){trouble+=' angular'}
    if(lensDelta>81){trouble+=' lens speed'}
    let tipMin=1e3
    for(const side of [-1,1]){
      const i=16*(side<0?19:44)
      const m=eagle.palette
      const tx=m[i]*side*1.318-m[i+8]*.094+m[i+12]
      const ty=m[i+1]*side*1.318-m[i+9]*.094+m[i+13]
      const tz=m[i+2]*side*1.318-m[i+10]*.094+m[i+14]
      const v=wings[side>0?1:0];v[0]=tx;v[1]=ty;v[2]=tz
      tipMin=min(tipMin,ty-ground.at(tx,tz))
    }
    if(tipMin<-.006){wing++;trouble+=' wing'}
    if(!(k%20))trees=city.trees.filter(([x,y,z])=>abs(p.x-x)<55&&abs(p.z-z)<55)
    let trunk=0,shade=0,low=0
    if(p.y<19||e.y<19)for(const [x,y,z,h,type] of trees){
      const d=(p.x-x)**2+(p.z-z)**2
      const de=(e.x-x)**2+(e.z-z)**2
      if(p.y<y+h*.588&&d<.32||e.y<y+h*.588&&de<.24)trunk++
      const rad=h*([.265,.141,.25,.148,.13,.283][type]||.2)
      if((p.y<y+h&&p.y>y+h*.31&&d<rad*rad)||(e.y<y+h&&e.y>y+h*.31&&de<rad*rad))shade++
    }
    if(trunk){trouble+=' trunk';caps.trunk++}
    if(shade){trouble+=' shade';caps.shade++}
    if(p.y<3.2)for(const b of city.boats){
      if(abs(b.x-p.x)>5||abs(b.z-p.z)>5)continue
      const dx=p.x-b.x,dz=p.z-b.z
      const f=(dx*Math.sin(b.a)+dz*Math.cos(b.a))/b.size
      const r=(dx*Math.cos(b.a)-dz*Math.sin(b.a))/b.size
      if(abs(r)<.78&&abs(f)<3.1&&p.y<b.size*(abs(f+1.61)<.66?2.39:1.21))low++
    }
    if(low){trouble+=' canoe';caps.low++}
    for(const b of city.bridges){
      if(abs(b.x-p.x)>28||abs(b.z-p.z)>28)continue
      const [eAlong,eRad]=onBridge(b,e.x,e.z)
      if(eAlong<1.88&&eRad<b.span*.5&&e.y>2.59&&e.y<3.64){caps.deckEye++;trouble+=' deckEye'}
      for(const [tx,ty,tz] of wings){
        const [a,r]=onBridge(b,tx,tz)
        if(a<1.81&&r<b.span*.5&&ty>2.65&&ty<3.54){caps.deckWing++;trouble+=' deckWing'}
        if(abs(a-1.51)<.24&&abs(r-b.span*.391)<.28&&ty<4.32){caps.piling++;trouble+=' piling'}
      }
      const a=max(0,abs(b.rot?p.x-b.x:p.z-b.z)-(b.edge||0)),r=abs(b.rot?p.z-b.z:p.x-b.x)
      if(a<1.8&&r<b.span*.5&&p.y>2.68&&p.y<3.78){deck++;trouble+=' deck'}
    }
    for(let j=1;j<8;j++){
      const a=j*.125
      if(p.y+(e.y-p.y)*a<ground.at(p.x+(e.x-p.x)*a,p.z+(e.z-p.z)*a)){
        caps.occlude++;trouble+=' occlude';break
      }
    }
    if(trouble&&(!events.length||events.at(-1).problem!==trouble||t-events.at(-1).t>1.3)){
      events.push({problem:trouble,t,place:p.array(),speed,lensDelta,spin,tipMin})
    }
    closest=min(closest,p.y-floor)
    if(s.under)under++
    if(s.skim>.6)skim++
    if(s.skim>.8&&eagle.talons.every(v=>v.y<.107))wet++
    if(k){rates.push(spin);translation.push(lensDelta);actual.push(speed)}
    trace.push([t,p.x,p.y,p.z,s.speed,s.bank,s.glide,s.skim,s.under,e.x,e.y,e.z,spin,speed,tipMin,ctrl.steer,ctrl.vertical])
    update++
  }
  const quant=(v,f)=>v.sort((a,b)=>a-b)[Math.round(f*(v.length-1))]
  const round=x=>Math.round(x*100)/100
  const result={time:round(update/fps),done:finished,under,skim,wet,best:round(s.bestSkim),hard,lens,deck,wing,
    maxCam:round(max(...translation)),maxSpin:round(max(...rates)),p99Spin:round(quant(rates,.99)),maxSpeed:round(max(...actual)),...caps}
  return {result,events,trace}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const world=course()
  const run=process.argv[2]||'tracking'
  const results={}
  fs.mkdirSync('output/playwright/v4/bench',{recursive:true})
  const items=Object.entries(maneuvers)
  if(process.argv.includes('--sweep')){
    const rng=random(1447)
    for(let j=0;j<24;j++){
      const phase=rng()*6.28
      const start=[rng()*400-200,12+rng()*33,rng()*700-350,rng()*6.28,19+rng()*14]
      items.push(['p'+j,{start,duration:18,control:(t,i)=>{
        i.steer=.97*Math.sin(t*1.66+phase)*Math.sin(.41*t-phase)
        i.stoop=t%7.3<(j%3===0?5.85:3.62)
        i.soar=t%7.3>6
        i.brake=t>8.2&&t<8.9
      }},{fps:j%2?60:30,mode:j%3===2?1:0}])
    }
    for(const offset of [1.9,4.2,7.1,15.1,36.78,122]){
      items.push(['g'+offset,maneuvers.guided,{fps:60,offset}])
    }
  }
  for(const [name,setting,options] of items){
    const sample=simulation(world,setting,options)
    results[name]=sample.result
    fs.writeFileSync('output/playwright/v4/bench/'+run+'-'+name+'.json',JSON.stringify(sample))
  }
  console.table(results)
}
