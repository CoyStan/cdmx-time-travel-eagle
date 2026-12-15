// Development-only readback. Submit the real scene, recover both hands,
// both feet and the boat frame in every pose. Also recognizes the original
// procedural vertex path for measuring the previous rig in identical units.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById('loading'))
  return page.evaluate(async()=>{
    const {lab,life,scene,gpu:{device},view}=game
    const {at=3,frames=275,approach=false}=window.paddleOptions||{}
    const lens=[7.166,1.001,220.07,4.47,1.065,219.21,44,0,2.107]
    const start=approach?[5.11,1.61,236,.051,12.11]:[0,29,226,.03,14]
    await lab.shot({start,at,lens:approach?undefined:lens})
    const first=life.people.length
    const block=view.actors.size/(life.population??life.people.length+life.boats.length)
    const near=life.boats.filter(b=>!b.moored&&Math.hypot(b.x-4,b.z-220)<38)
    const bytes=block*life.boats.length
    const field=view.lakeField
    const impacts=field.water.impulses
    const sample=device.createBuffer({size:bytes+(impacts?.size??0),usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const metrics={},worst={},last=new Map()
    const {sin,cos,hypot,abs,max}=Math
    const plus=(p,q,w=1)=>p.map((v,i)=>v+w*q[i])
    const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
    const add=(tag,v,entry)=>{
      if(!Number.isFinite(v))throw Error('Nonfinite '+tag)
      const a=metrics[tag]??=[]
      if(!a.length||v>worst[tag][0])worst[tag]=[v,...entry]
      a.push(v)
    }
    let shared=false
    for(let j=0;j<frames;j++){
      if(approach)lab.tick({brake:true})
      else lab.dolly(lens,(j+1)/60)
      const command=device.createCommandEncoder()
      command.copyBufferToBuffer(view.actors,first*block,sample,0,bytes)
      if(impacts)command.copyBufferToBuffer(impacts,0,sample,bytes,impacts.size)
      device.queue.submit([command.finish()])
      await sample.mapAsync(GPUMapMode.READ)
      const f=new Float32Array(sample.getMappedRange())
      const position=game.camera.position
      const active=field.sources.filter(s=>max(abs(s.x-position.x),abs(s.z-position.z))<32*.56).slice(0,32)
      for(const b of near){
        const {id,size,stroke:r,angle}=b
        const model=scene.pack.performers[b.rower??4]
        const key=(id-first)*block/4
        const point=(joint,p,w=1)=>[0,4,8].map(k=>{
          k+=key+joint*24
          return f[k]*p[0]+f[k+1]*p[1]+f[k+2]*p[2]+w*f[k+3]
        })
        const a=sin(angle),c=cos(angle),e=.027*cos(r),d=-.012*sin(r*.58)
        function original([x,y,z]){
          const h=cos(d)*y-sin(d)*z
          const u=cos(e)*x-sin(e)*h,v=sin(d)*y+cos(d)*z
          return [b.x+size*(c*u+a*v),size*(sin(e)*x+cos(e)*h+.019*sin(r*.64)),b.z+size*(c*v-a*u)]
        }
        shared=hypot(...point(20,[0,0,1],0))>.5
        const hull=p=>shared?point(20,p):original(p)
        const pull=-cos(r),lift=max(0,sin(r))
        const grip=[.069+.026*pull,1.581+.108*lift-.044*pull,-1.242+.071*pull]
        const shaft=[.566+.157*lift,-.944+.21*lift,.371*pull]
        const hand=(k)=>shared?point(19,[0,k,0]):original(plus(grip,shaft,-k/hypot(...shaft)))
        const origin=hull([0,.197,-1.611])
        const basis=[0,1,2].map(k=>plus(hull([+(k===0),.197+ +(k===1),-1.611+ +(k===2)]),origin,-1))
        const inverse=p=>basis.map(q=>dot(q,plus(p,origin,-1))/(size*size))
        const event=[id,j,r%(2*Math.PI),b.disturbance]
        for(let leg=0;leg<2;leg++){
          const sign=1-2*leg,k=7+6*leg
          const x=model[k][0],z=model[k][2]
          const middle=inverse(point(k,[x,0,z+.04]))
          const prior=last.get(2*id+leg)
          if(prior)add('soleSpeedMmS',60000*hypot(...plus(middle,prior,-1)),event)
          last.set(2*id+leg,middle)
          for(const along of [-.038,.179]){
            const p=inverse(point(k,[x,0,z+along]))
            add('deckGapMm',abs(p[1])*1e3,event)
          }
          const wrist=point(k+3,model[k+3])
          const palm=point(k+3,plus(model[k+3],[-sign*.042,-.085,.015]))
          const desired=hand(leg?.029:shared?-.472:-.576)
          add(leg?'topGripMm':'lowerGripMm',hypot(...plus(palm,desired,-1))*1000,event)
          add('wristDistanceMm',hypot(...plus(wrist,desired,-1))*1000,event)
        }
        const head=point(4,plus(model[4],[0,.04,.003]))
        let nearest=10
        for(let k=-11;k<2;k++){
          const p=hand(k*.045)
          const delta=plus(head,p,-1)
          nearest=Math.min(nearest,hypot(...delta))
        }
        add('intrusionMm',max(0,.16*size-nearest)*1000,event)
        const blade=hand(-2.034)
        if(b.bladeDepth>0&&Math.abs(b.lastWaveTime-at-(j+1)/60)<.001){
          add('inWaterMm',-blade[1]*1000,event)
          add('entryErrorMm',abs(blade[1]+size*b.bladeDepth)*1000,event)
        }
        const index=active.findIndex(v=>v.kind==='paddle'&&v.side===16+id)
        if(impacts&&index>=0){
          const ix=bytes/4+8*index
          const t=sin(r)>.316
          const strength=f[ix+5]
          if(t)add('recoveryHeightMm',blade[1]*1e3,event)
          if(sin(r)<-.31)add('poweredDepthMm',-blade[1]*1e3,event)
          if(strength>.001){
            // Measure distance from the actual pressure application point
            // to the rendered blade centre line, bounded by the end cap.
            const axis=plus(hand(-1.566),blade,-1)
            const dx=f[ix+2]-blade[0],dz=f[ix+3]-blade[2]
            const u=Math.min(1,max(0,(dx*axis[0]+dz*axis[2])/(axis[0]*axis[0]+axis[2]*axis[2])))
            add('surfaceDistanceMm',hypot(dx-u*axis[0],dz-u*axis[2])*1000,event)
            add('dryForce',blade[1]>.091?strength:0,event)
          }
        }
        add('heelDeg',abs(Math.asin(basis[0][1]/size))*180/Math.PI,event)
        add('approach',b.disturbance,event)
      }
      sample.unmap()
    }
    sample.destroy()
    for(const [tag,a] of Object.entries(metrics)){
      a.sort((x,y)=>x-y)
      metrics[tag]=[a.length,...[.5,.95,.99,1].map(q=>+a[Math.floor(q*(a.length-1))].toFixed(3))]
    }
    return {frames,agents:near.length,shared,metrics,worst,errors:flightErrors}
  })
}
