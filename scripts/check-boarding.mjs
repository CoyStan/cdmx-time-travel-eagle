// Measure contact against the fitted hull and the real WebGPU palette.
// These landmarks approximate the foot, palm and leg surfaces. Keep the
// full samples so people can also inspect unscored poses and timings.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {gunwale,handle} from '../src/native/stroke.js'
import {openPlayer} from './paired-flight.mjs'
import {readCrew,crossings} from './measure-deck.mjs'

const length=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
function measure(frames,role){
  const first=frames.find(f=>f[role]?.side)
  if(!first)return
  const {kind}=first
  const {side,model,id,localSize:size}=first[role]
  const maxima={}
  let last,count=0,under=0
  let plant,reach=0,early=0
  for(const r of frames){
    const p=r[role]
    if(!p?.side)continue
    const {t,pts:v}=p
    count++
    function peak(key,value,index){
      if(!Number.isFinite(value))throw Error('Invalid GPU pose')
      if(!maxima[key]||maxima[key].peak<value)maxima[key]={peak:value,at:t,index}
    }
    if(last){
      const dt=t-last.t
      for(let i=0;i<17;i++){
        const k=i>4?((i-5)%6):6
        const speed=length(v[i],last.pts[i])/dt
        peak(k===6?'torsoSpeed':k>=3?'armSpeed':'legSpeed',speed,i)
        if(t>2.68)peak('returnSpeed',speed,i)
      }
    }
    last=p
    if(v[4][1]<0)under++
    // The leading edge is resolved at each longitudinal station, with
    // nine samples along each segment. Measure against the upper side.
    for(const [a,b,radius] of [[0,0,.128],[5,6,.074],[11,12,.074],[6,7,.055],[12,13,.055],[17,18,.002],[20,21,.002]]){
      for(let n=0;n<=8;n++){
        const q=mix(v[a],v[b],n/8)
        const [w,h]=gunwale(kind,q[2],side)
        const across=Math.max(0,Math.abs(q[0]*side-w+.023)-.025)
        const high=Math.max(0,q[1]-h,-.21-q[1])
        peak('rimOverlap',Math.max(0,radius*size-Math.hypot(across,high)),[a,b,n])
      }
    }
    if(t>2.81&&t<3.44){
      for(const j of [19,22]){
        const q=v[j],[w,h]=gunwale(kind,q[2],side)
        peak('gripVertical',Math.abs(q[1]-.016*size-h),j)
        peak('gripLateral',Math.abs(side*q[0]+.025*size-w),j)
      }
      reach++
    }
    if(role==='rower'){
      const [grip,blade]=r.paddle
      peak('lengthError',Math.abs(length(grip,blade)-handle),19)
      if(t>.78&&t<4.12){
        peak('bladeFloat',Math.abs(blade[1]),19)
        const [width]=gunwale(kind,grip[2],1)
        const f=(width-grip[0])/(blade[0]-grip[0])
        const at=mix(grip,blade,f)
        const [,rim]=gunwale(kind,at[2],1)
        peak('shaftGap',f<0||f>1?1:Math.abs(at[1]-rim-.02),19)
      }
      if(t>3.6){
        const planted=Math.abs(.197-Math.min(...[17,18,20,21].map(j=>v[j][1])))
        if(plant===undefined&&planted<.004)plant=t
        if(t>4.22&&t<4.68)peak('soleGap',planted,7)
        if(t>4.218&&t<4.38)peak('paddleReach',length(grip,v[19]),19)
        if(t>4.16&&t<4.2)early=Math.max(early,planted)
      }
    }
  }
  return {role,id,model,side,count,under,reach,plant,early,maxima}
}

const [file,output,...labels]=process.argv.slice(2)
const reference=process.env.REFERENCE==='1'
const save=(label,data)=>writeFileSync(join(output,label+'.json'),JSON.stringify(data,(k,v)=>typeof v==='number'?+v.toFixed(6):v,1))
mkdirSync(output,{recursive:true})
const {browser,page,errors,status}=await openPlayer(file,896,504)
const summary={file,reference,status,shots:{}}
try{
  for(const label of labels.length?labels:Object.keys(crossings)){
    const start=crossings[label]
    const result=await page.evaluate(readCrew,{start,each:1})
    save(label,result)
    assert.deepEqual(errors,[])
    assert.deepEqual(result.errors,[])
    const crew=['rower','rider'].map(k=>measure(result.frames,k)).filter(Boolean)
    summary.shots[label]={start,crew,events:result.events}
    save('summary',summary)
    assert.equal(crew.length,label==='solo'?1:2)
    for(const p of crew){
      const {maxima:m}=p
      console.log(label,p.role,p.id,...['rimOverlap','gripLateral','gripVertical','soleGap','shaftGap','armSpeed','legSpeed'].map(k=>m[k]?.peak.toFixed(4)||'-'))
      if(reference)continue
      assert.ok(p.count>285&&p.reach>=33&&p.under>0)
      assert.deepEqual(result.events.filter(e=>e[1]===p.id).map(e=>e[0]),['overboard','splash','clamber'])
      for(const [key,limit] of Object.entries({rimOverlap:.012,gripLateral:.038,gripVertical:.045,
        torsoSpeed:8.5,armSpeed:12,legSpeed:12,returnSpeed:8.5,lengthError:.00025,
        bladeFloat:.023,shaftGap:.019,soleGap:.003,paddleReach:.093})){
        if(m[key])assert.ok(m[key].peak<limit,label+'/'+p.role+' '+key+' '+JSON.stringify(m[key]))
      }
    }
  }
}finally{await browser.close()}
