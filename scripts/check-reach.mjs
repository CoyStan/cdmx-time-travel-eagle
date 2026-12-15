// Exercise only the regular WebGPU joint pass at a range of stride
// phases. This is a stress test of the pose solver. Full approaches
// with real agency, contact and history are in check-pavement.mjs.
import {silentBrowser,silentPage} from './silent-player.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {cueLayout} from '../src/native/cue.js'
import {millCode} from '../src/native/ranges.js'

const load=name=>readFileSync('src/native/shaders/'+name+'.wgsl','utf8')
const shader=cueLayout+load('oar')+load('actors')+load('recovery')+load('trade')+millCode+load('cooking')
const data=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const {performers}=JSON.parse(data.toString('utf8',4,4+data.readUInt32LE(0)))
const blank=mkdtempSync(join(tmpdir(),'eagle-reach-'))
writeFileSync(join(blank,'check.html'),'<!doctype html><title>Isolated joint test</title>')
const browser=await silentBrowser()
try{
  const page=await silentPage(browser)
  await page.goto(pathToFileURL(join(blank,'check.html')).href)
  const results=await page.evaluate(async({shader,performers,fps,phases,types})=>{
    const adapter=await navigator.gpu.requestAdapter()
    const device=await adapter.requestDevice()
    const errors=[]
    device.addEventListener('uncapturederror',e=>errors.push(e.error.message))
    const mod=device.createShaderModule({code:shader})
    const m=(await mod.getCompilationInfo()).messages.filter(a=>a.type==='error')
    if(m.length)throw new Error(m.map(a=>a.lineNum+' '+a.message).join('\n'))
    const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:mod,entryPoint:'perform'}})
    const levels=performers.flatMap(person=>person.flatMap(p=>[...p,1]))
    const {min,max,sin,hypot}=Math
    const stride=768
    const unit=v=>v.map(q=>q/hypot(...v))
    const minus=(v,w)=>v.map((q,i)=>q-w[i])
    const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)
    const results=[]
    for(const type of types){
      const span=type===3?3.24:type===2?3.52:1.67
      const samples=Math.ceil(span*fps)
      const actors=[]
      for(const k of [0,1,2,3,5,6,7,8,9,10])for(let i=0;i<phases;i++){
        actors.push({k,i,side:i%2?-1:1,mood:((i*7+k*3)%17)/16,seed:k*.603+i*2.179})
      }
      const n=Math.ceil(actors.length*samples/32)*32
      const uniforms=new Float32Array(n*20),cues=new Float32Array(n*16).fill(-1),poses=new Float32Array(n*12)
      for(let a=0;a<actors.length;a++){
        const {k,i,side,mood,seed}=actors[a]
        const w=1+.059*sin(seed*5.24)
        for(let j=0;j<samples;j++){
          const slot=a*samples+j
          const t=j/fps,clock=seed+min(.185,t)*3.71
          const walk=1-min(1,t*5.067)
          const flinch=sin(seed*7.51)*max(0,1-t/.34)
          uniforms.set([w,0,0,0,0,1,0,1.614,0,0,1,0,1,1,1,1,slot,k,clock,walk],slot*20)
          cues.set([slot,seed,mood,0,side*.546,max(0,.528-t*1.6),3+t,.42,0,flinch,0,0,type,t,side,.844],slot*16)
          poses.set([0,0,clock,walk,0,1,0,0,0,0,0,0],slot*12)
        }
      }
      const buffers=[uniforms,cues,new Float32Array(levels),n*stride*4,poses,n*64,64,64].map((raw,i)=>{
        const buffer=device.createBuffer({size:raw.byteLength||raw,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|(i===3?GPUBufferUsage.COPY_SRC:0)})
        if(raw.byteLength)device.queue.writeBuffer(buffer,0,raw)
        return buffer
      })
      const dst=device.createBuffer({size:n*stride*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))})
      const cmd=device.createCommandEncoder()
      const pass=cmd.beginComputePass()
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(n/32);pass.end()
      cmd.copyBufferToBuffer(buffers[3],0,dst,0,dst.size)
      device.queue.submit([cmd.finish()])
      await dst.mapAsync(GPUMapMode.READ)
      if(errors.length)throw new Error(errors.join('\n'))
      const values=new Float32Array(dst.getMappedRange())
      function pivot(o,j,p){
        const n=o+j*24
        return [0,4,8].map(u=>values[n+u]*p[0]+values[n+u+1]*p[1]+values[n+u+2]*p[2]+values[n+u+3])
      }
      function angle(o,j){
        const n=o+j*24
        let sum=0
        for(let c=0;c<3;c++){
          const x=[values[n+c],values[n+c+4],values[n+c+8]],p=n+c-stride
          const y=[values[p],values[p+4],values[p+8]]
          sum+=dot(x,y)/(hypot(...x)*hypot(...y))
        }
        return Math.acos(min(1,max(-1,(sum-1)*.5)))*fps
      }
      for(let a=0;a<actors.length;a++){
        const actor=actors[a]
        const piv=performers[actor.k]
        const peak={},angles={}
        const test=(series,key,x,j,t)=>{
          if(!Number.isFinite(x))throw Error('non-finite '+j+' at '+t)
          const s=series[key]
          if(!s||x>s[0])series[key]=[+x.toFixed(3),j,+t.toFixed(4)]
        }
        let total=0
        for(let j=1;j<samples;j++){
          const off=(a*samples+j)*stride
          for(let b of [8,14]){
            const t=j/fps
            for(let i=0;i<3;i++){
              const J=b+i,p=piv[J]
              const v=hypot(...minus(pivot(off,J,p),pivot(off-stride,J,p)))*fps
              test(peak,['shoulder','elbow','wrist'][i],v,J,t)
              test(angles,['arm','lower','palm'][i],angle(off,J),J,t)
              if(i===1&&v>10)total++
            }
            const arm=unit(minus(pivot(off,b+1,piv[b+1]),pivot(off,b,piv[b])))
            const fore=unit(minus(pivot(off,b+2,piv[b+2]),pivot(off,b+1,piv[b+1])))
            const fingers=unit([0,4,8].map(k=>-values[off+24*(b+2)+k+1]))
            const degrees=v=>180/Math.PI*Math.acos(min(1,max(-1,v)))
            test(angles,'flex',degrees(dot(arm,fore)),b+1,t)
            test(angles,'bend',degrees(dot(fore,fingers)),b+2,t)
            const twist=b===8?28:29
            test(angles,'sleeve',angle(off,twist),twist,t)
          }
        }
        results.push({...actor,type,peak,angles,total})
      }
      dst.unmap();dst.destroy();buffers.forEach(b=>b.destroy())
    }
    device.destroy()
    return results
  },{shader,performers,phases:+process.env.PHASES||6,fps:+process.env.FPS||60,types:(process.env.TYPES||'1 2 3').split(' ').map(Number)})
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(results))
  for(const typ of new Set(results.map(r=>r.type))){
    const selected=results.filter(q=>q.type===typ)
    const count=selected.reduce((s,q)=>s+q.total,0)
    const ceilings={elbow:11,wrist:12,arm:68,lower:65,palm:44,sleeve:75,flex:166,bend:109}
    console.log(typ,selected.length,'elbow intervals over 10 m/s',count)
    for(const [metric,name] of [['peak','elbow'],['peak','wrist'],['angles','arm'],['angles','lower'],['angles','palm'],['angles','sleeve'],['angles','flex'],['angles','bend']]){
      const v=selected.map(r=>[...r[metric][name],r.k,r.i]).sort((a,b)=>b[0]-a[0])
      console.log(name,'p95',v[Math.floor(.05*v.length)][0],v.slice(0,3).map(([rate,j,t,k,i])=>k+'/'+i+' '+j+'@'+t+'='+rate).join(' '))
      assert.ok(v[0][0]<ceilings[name],name+' out of bounds for fall '+typ)
    }
  }
}finally{
  await browser.close()
  rmSync(blank,{recursive:true})
}
