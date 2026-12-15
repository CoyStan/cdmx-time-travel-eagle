// Run against the development build with ?review=1. Sample the actual
// displacement expression, boat pose and impulses after each submitted
// frame, with no feedback into the live controller.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById('loading'))
  return page.evaluate(async()=>{
    const {lab,life,gpu,city,view,eagle,camera}=game
    const {device,buffer}=gpu
    const {frames=241,dt=1/60,at=3,mode='track',controls={},steer=0,speed=28}=window.floatOptions||{}
    const {canalWGSL}=await import('/src/native/canal.js')
    const {bathymetry}=await import('/src/native/bathymetry.js')
    const shore=bathymetry(gpu,city)
    const follow=mode==='track'
    const lens=follow?[6.817,1.461,220.92,4.47,.76,219.73,47,0,2.107]:undefined
    const start=follow?[0,29,226,.03,14]:[-.93,.251,249,-.006,speed]
    Object.assign(view.controls,controls)
    await lab.shot({start,lens,at})
    const samples=26,actors=28,size=samples*actors*16
    const input=buffer('Readback targets',actors*16,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
    const write=buffer('Sampled displacement',size,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
    const host=buffer('Instrument readback',size,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
    const code=`
      struct Frame{focus:vec4f, lake:vec4f, probes:vec4f}
      @group(0) @binding(0) var<uniform> f:Frame;
      @group(0) @binding(1) var envFilter:sampler;
      @group(0) @binding(2) var<storage,read> pose:array<mat3x4f>;
      @group(0) @binding(3) var<storage,read> points:array<vec4f>;
      @group(0) @binding(4) var<storage,read_write> samples:array<vec4f>;
      @group(0) @binding(5) var<storage,read> inputs:array<vec4f>;
    `+canalWGSL+`
      @compute @workgroup_size(32)
      fn sampleField(@builtin(workgroup_id) j:vec3u,@builtin(local_invocation_index) k:u32){
        let i=j.x*${samples}u+k;
        let entry=points[j.x];
        if(k>=${samples}u||entry.w<0.){return;}
        if(j.x<4u){
          let p=entry.xyz;
          if(entry.w>0.&&k>0u){
            let idx=(u32(entry.w)-1u)*2u;
            let path=inputs[idx];
            let s=f32(k-1u)/24.;
            let q=mix(path.xy,path.zw,s);
            samples[i]=vec4f(q,surfaceSample(q).z,inputs[idx+1u].y);
          }else{samples[i]=surfaceSample(p.xz);}
          return;
        }
        let idx=u32(entry.w)*64u;
        let hull=pose[idx+40u];
        if(k==0u){
          let up=vec4f(0.,1.,0.,0.)*hull;
          let center=vec4f(0.,0.,0.,1.)*hull;
          samples[i]=vec4f(center.y,up/entry.z);
        }else if(k==1u){
          if(entry.x>=0.){
            let impulse=inputs[u32(entry.x)*2u];
            let force=inputs[u32(entry.x)*2u+1u].y;
            let paddle=pose[idx+38u];
            let tip=vec4f(0.,-2.034,0.,1.)*paddle;
            let dir=vec4f(0.,1.,0.,0.)*paddle;
            let t=dot(impulse.zw-tip.xz,dir.xz)/max(dot(dir.xz,dir.xz),.0001);
            let touch=tip+t*dir;
            samples[i]=vec4f(touch.y-surfaceSample(touch.xz).z,force,t,tip.y);
          }else{samples[i]=vec4f(0.);}
        }else{
          let n=k-2u;
          let along=f32(n/3u)*.58-2.03;
          let across=(f32(n%3u)-1.)*.52*entry.y;
          let local=vec4f(across,.078,along,1.);
          let deck=local*hull;
          let flood=surfaceSample(deck.xz).z;
          let outside=vec4f(1.5*entry.y,.0,along,1.)*hull;
          samples[i]=vec4f(deck.y-flood,flood,surfaceSample(outside.xz).z,outside.y);
        }
      }
    `
    const module=await gpu.shader('Water and deck sampling',code)
    const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'sampleField'}})
    const globals=buffer('Sampling lens',48,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    const field=view.lakeField
    const water=field.water
    const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:globals}},{binding:1,resource:water.sampler},
      {binding:2,resource:{buffer:view.actors}},{binding:3,resource:{buffer:input}},
      {binding:4,resource:{buffer:write}},{binding:5,resource:{buffer:water.impulses}},
      ...water.entries(6),{binding:10,resource:shore.createView()},{binding:11,resource:view.gravity.view}]})
    const targets=new Float32Array(actors*4)
    const peaks={},samplesByName={},last=new Map()
    const {abs,hypot,max}=Math
    const metric=(key,val,event)=>{
      if(!Number.isFinite(val))throw Error('Invalid '+key+' '+JSON.stringify(event))
      if(!peaks[key]||val>peaks[key][0])peaks[key]=[val,...event]
      ;(samplesByName[key]??=[]).push(val)
    }
    const wet={toe:0,wing:0,missed:0,dry:0,dryOver10mm:0,correctlyDry:0,partial:0}
    let probes=0
    for(let j=0;j<frames;j++){
      if(follow)lab.dolly(lens,(j+1)*dt,dt)
      else lab.tick({stoop:true,steer:steer*Math.cos((j+1)*dt*3.51)},dt)
      const pos=camera.position,c=view.controls
      const near=life.boats.filter(b=>hypot(b.x-pos.x,b.z-pos.z)<14).slice(0,actors-4)
      const active=field.sources.filter(s=>max(abs(s.x-pos.x),abs(s.z-pos.z))<32*.56).slice(0,32)
      targets.fill(-1)
      const slots=Array.from({length:4},(_,i)=>active.findIndex(v=>v.kind===(i<2?'talon':'wing')&&v.side*(i%2?1:-1)>0))
      for(let i=0;i<4;i++){
        const p=i<2?eagle.talons[i]:active[slots[i]]
        if(p)targets.set([p.x,p.y,p.z,1+slots[i]],4*i)
      }
      if(follow)targets.set([2.9,0,224.561,0,4.93,0,221.36,0],8)
      for(const [i,b] of near.entries()){
        const slot=active.findIndex(v=>v.kind==='paddle'&&v.side===16+b.id)
        targets.set([slot,[.483,.494,.442,.485,.347,.451][b.kind],b.size,b.id],(4+i)*4)
      }
      gpu.write(globals,new Float32Array([pos.x,pos.y,pos.z,0,0,0,0,c.fetch,0,0,c.wakes,c.swirl]))
      gpu.write(input,targets)
      const cmd=device.createCommandEncoder()
      const pass=cmd.beginComputePass()
      pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(actors);pass.end()
      cmd.copyBufferToBuffer(write,0,host,0,size)
      device.queue.submit([cmd.finish()])
      await host.mapAsync(GPUMapMode.READ)
      const f=new Float32Array(host.getMappedRange())
      for(let i=0;i<4;i++){
        const h=f[i*samples*4+2]
        if(!follow){
          const src=active[slots[i]]
          if(!src)continue
          const event=[i,j]
          const key=i<2?'toe':'wing'
          const base=i*samples*4
          const force=f[base+7]
          const y0=src.fromY??src.y
          const y1=src.y
          const d2=(src.x-src.fromX)**2+(src.z-src.fromZ)**2
          let best=10
          for(let k=1;k<samples;k++){
            const n=base+4*k
            const t=d2>0?((f[n]-src.fromX)*(src.x-src.fromX)+(f[n+1]-src.fromZ)*(src.z-src.fromZ))/d2:1
            const clearance=y0+t*(y1-y0)-f[n+2]
            best=Math.min(best,clearance)
          }
          const above=y1-h
          metric(key+'AboveMm',above*1000,event)
          if(force>.014){
            wet[key]++
            metric(key+'GapAlongMm',best*1000,event)
            metric(key+'Strength',force,event)
            if(best>0.)wet.dry++
            if(best>.010)wet.dryOver10mm++
            if(above>.002&&best<0.)wet.partial++
          }else if(best<-.01&&d2>.0001)wet.missed++
          else wet.correctlyDry++
        }else if(follow){
          const prior=last.get(-i)
          metric('waveMm',abs(h)*1000,[i,j])
          if(prior!==undefined)metric('verticalMmS',abs(h-prior)*1000/dt,[i,j])
          last.set(-i,h)
        }
      }
      for(const [i,b] of near.entries()){
        const start=(i+4)*samples*4,scale=b.size,id=b.id
        const old=last.get(id)
        const current=f.slice(start,start+4)
        const event=[id,j]
        metric('heaveMm',abs(current[0])*1000,event)
        metric('tiltDeg',Math.asin(Math.min(.99999,hypot(current[1],current[3])))*180/Math.PI,event)
        if(old&&old.j===j-1){
          const velocity=(current[0]-old.y)*1000/dt
          metric('heaveRateMmS',abs(velocity),event)
          if(old.velocity!==undefined)metric('verticalAcc',abs(velocity-old.velocity)*.001/dt,event)
          last.set(id,{j,velocity,y:current[0]})
        }else last.set(id,{j,y:current[0]})
        if(f[start+5]>.001&&f[start+6]>.016&&f[start+6]<.465){
          metric('bladeSurfaceDeltaMm',abs(f[start+4])*1000,event)
        }
        for(let k=2;k<samples;k++){
          const q=start+k*4
          metric('deckFloodMm',-1000*f[q],[...event,k])
          metric('sideElevationMm',1000*abs(f[q+2]-f[q+3]),[...event,k])
          probes++
        }
      }
      host.unmap()
    }
    for(const b of [input,write,host,globals,shore])b.destroy()
    for(const [tag,a] of Object.entries(samplesByName)){
      a.sort((x,y)=>x-y)
      samplesByName[tag]=[a.length,...[0,.5,.95,.99,1].map(q=>+a[Math.floor(q*(a.length-1))].toFixed(3))]
    }
    return {frames,dt,probes,wet,stats:'n min median p95 p99 max',metrics:samplesByName,peaks,errors:flightErrors}
  })
}
