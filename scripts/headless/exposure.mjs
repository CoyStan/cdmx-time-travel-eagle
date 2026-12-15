// Use the joint moving-edge chart on the isolated software adapter.
// The shader, clock slots and signed depth come from the actual film pass.
import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {localDevice} from './actor-stage.mjs'
const root=process.argv[2]||'.'
const g=root+'/src/native/shaders/'
const film=read(g+'film.wgsl','utf8')
const engine=read(root+'/src/native/engine.js','utf8')
const opening=Number([...engine.matchAll(/sharpness:[\d.]+,shutter:([\d.]+)/g)].at(-1)?.[1])
assert(opening>0)
const source=read(g+'frame.wgsl','utf8')+film.slice(0,film.indexOf('@group(1) @binding(3)'))+
  film.slice(film.indexOf('fn shutter('),film.indexOf('fn spreadLight('))+`
@fragment fn chart(input:Screen)->@location(0) f32{
  let val=textureLoad(linearFrame,vec2i(input.h.xy),0);
  return shutter(input.h.xy/f.screen.xy,val.rgb,val.a).x;
}
`
const speeds=[0,2,4,6,8,12,16,24,32,40,48,56,64,72,84]
const duration=Number(process.env.TARGET||.15)
const limit=Number(process.env.CAP||8.1)

async function measure(gpu){
  const errors=gpu.info.errors
  const w=384,h=1080,span=h/speeds.length
  const {device,tex,group,buffer,layout,pipelineLayout,shader,write}=gpu
  device.pushErrorScope('validation')
  const F=GPUShaderStage.FRAGMENT,U=GPUBufferUsage,T=GPUTextureUsage
  const g=layout('Frame',[[F,'uniform']])
  const b=layout('Shutter',[[F,'float'],[F,'float'],[F,'filtering']])
  const module=await shader('Shutter test',source)
  const p=await device.createRenderPipelineAsync({layout:pipelineLayout(g,b),
    vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'chart',targets:[{format:'r32float'}]}})
  const iris=new Float32Array(320)
  iris.set([w,h,1,1/60],136);iris[155]=1;iris[158]=opening
  const head=buffer('Frame',iris,U.UNIFORM|U.COPY_DST)
  const line=tex('Radiance',w,h,'rgba16float',T.COPY_DST)
  const vx=tex('Motion',w,h,'rgba16float',T.COPY_DST)
  const out=tex('Plate',w,h,'r32float',T.COPY_SRC)
  const a=group('Frame',g,[head])
  const c=group('Filter',b,[line,vx,device.createSampler({magFilter:'linear',minFilter:'linear'})])
  const dst=buffer('Raw',4*w*h,U.MAP_READ|U.COPY_DST)
  function half(x){
    if(!x)return 0
    const e=Math.floor(Math.log2(Math.abs(x)))
    return (x<0?32768:0)+(e+15)*1024+Math.round((Math.abs(x)*2**-e-1)*1024)
  }
  const data=new Uint16Array(w*h*4),flow=new Uint16Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const kind=x>>6,s=x%64-32,i=4*(x+w*y)
    const feather=kind===2&&s>=0||kind===4&&s===0
    const z=feather?-3:kind===3&&s>=0?3:kind===4?36:8
    const signed=speeds[Math.floor(y/span)]*(y%2===0?1:-1)
    data[i]=half(+(kind===0||kind===4?s===0:kind===5?s%2===0:s>=0))
    data[i+3]=half(z)
    flow[i]=half(feather?0:signed/w);flow[i+3]=half(feather?.0625:0)
  }
  for(const [texture,values] of [[line,data],[vx,flow]])device.queue.writeTexture({texture},values,{bytesPerRow:w*8},[w,h])
  const tent=x=>x<=-1?0:x<0?(x+1)**2*.5:x<1?1-.5*(1-x)**2:1
  const ramp=x=>x<=-1?0:x<0?(x+1)**2*.5:x+.5
  const run=async()=>{
    write(head,iris)
    const cmd=device.createCommandEncoder()
    const pass=cmd.beginRenderPass({colorAttachments:[{view:out.createView(),loadOp:'clear',storeOp:'store'}]})
    pass.setPipeline(p);pass.setBindGroup(0,a);pass.setBindGroup(1,c);pass.draw(3);pass.end()
    cmd.copyTextureToBuffer({texture:out},{buffer:dst,bytesPerRow:w*4},[w,h])
    device.queue.submit([cmd.finish()])
    await dst.mapAsync(GPUMapMode.READ)
    const raw=new Float32Array(dst.getMappedRange()).slice()
    dst.unmap()
    let min=1,max=0,noMove=0,staticError=0
    for(let i=0;i<w*h;i++){
      const v=raw[i]
      if(!isFinite(v))throw Error('nonfinite')
      min=Math.min(min,v);max=Math.max(max,v)
      const e=Math.abs(v-(data[4*i]?1:0))
      if(i<w*span)noMove=Math.max(noMove,e)
      staticError=Math.max(staticError,e)
    }
    const detail=speeds.map((speed,j)=>{
      let power=0,bias=0,step=0,stepDepth=0,line=0,shimmer=0,leak=0,peak=0,lock=0
      const extent=Math.max(.001,Math.min(limit,speed*duration))
      for(let r=0;r<span;r++){
        let sum=0
        for(let s=-10;s<=10;s++){
          let i=(j*span+r)*w+s+32
          const d=(ramp(s+extent/2)-ramp(s-extent/2))/extent
          const f=(tent(s+extent/2)-tent(s-extent/2))/extent
          step+=Math.abs(raw[i+64]-d)
          stepDepth+=Math.abs(raw[i+192]-d)
          line+=Math.abs(raw[i]-f)
          leak=Math.max(leak,Math.abs(raw[i+128]-+(s>=0)),Math.abs(raw[i+256]-+(s===0)))
          if(s===0)lock=Math.max(lock,Math.abs(raw[i+256]-1))
          peak=Math.max(peak,raw[i])
          sum+=raw[i]
          bias+=raw[i]*s
          shimmer+=Math.abs(raw[i+320]-.5)
        }
        power+=sum
      }
      const rounded=v=>+v.toFixed(5)
      return {speed,step:rounded(step/span),stepDepth:rounded(stepDepth/span),line:rounded(line/span),
        leak:rounded(leak),lock:rounded(lock),power:rounded(power/span),shift:rounded(bias/span),peak:rounded(peak),stripe:rounded(shimmer/(21*span))}
    })
    return {detail,min,max,noMove,staticError}
  }
  const normal=await run()
  iris[139]=0
  const paused=(await run()).staticError
  iris[139]=1/60;iris[155]=0
  const cut=(await run()).staticError
  iris[155]=1;iris[158]=0
  const closed=(await run()).staticError
  const error=await device.popErrorScope()
  if(error)errors.push(error.message)
  return {...normal,paused,cut,closed,errors}
}

async function main(){
  const gpu=await localDevice()
  const run=await measure(gpu)
  gpu.device.destroy()
  console.log(JSON.stringify({root,opening,duration,limit,...run},null,2))
  assert.deepEqual(run.errors,[])
  for(const key of ['paused','cut','closed','noMove'])assert(run[key]<.00001,key)
  assert(run.min>=-.00001&&run.max<1.00001)
  assert(run.detail.every(d=>d.lock<.00001))
  if(process.env.CHECK!=='0'){
    assert(run.detail.every(d=>d.leak<.01),'foreground leak')
    assert(run.detail.every(d=>Math.abs(d.power-1)<.026),'line brightness')
  }
}
main().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1)})
