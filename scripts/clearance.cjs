// Evaluate clearance, acting and support in ordinary flight. Measurement
// runs only in the local reviewer, using the actual rendered GPU bones.
// Use window.stepStudy to change trajectory, interval or recorded IDs.
async page=>{
  return page.evaluate(async()=>{
    const {gpu:{device},lab,life,view,scene,pilot}=game
    const {start=[-112,11.39,210.57,-Math.PI/2,14.8],at=13,frames=425,from=226,meters=8,step=1,
      tracks=[],structures=false,keys=[[194,232,'stoop'],[251,474,'brake'],[395,461,'steer',-1],[472,836,'stoop']]}=window.stepStudy||{}
    await lab.shot({start,at})
    const size=32*96
    const b=device.createBuffer({size:size*310,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    const N=scene.pack.performers
    const d3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
    const d2=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
    const cm=x=>Math.round(x*1e4)*.01
    const nearMetrics={},bad=[]
    const update=(tag,val)=>(nearMetrics[tag]??=[]).push(val)
    const history=[]
    const worst=new Map(),prior=new Map(),kinematics=[]
    const note=(cat,v,who,other=-1)=>{
      const key=[cat,who,other].join(':')
      if(worst.has(key)&&worst.get(key).v<v)return
      worst.set(key,{cat,v:+v.toFixed(2),who,other,frame})
    }
    let frame=0
    for(;frame<frames;frame++){
      const commands={}
      for(const [lo,hi,key,value=true] of keys)if(frame>=lo&&frame<hi)commands[key]=value
      const time=lab.tick(commands)
      if(frame<from||(frame-from)%step!==0){if(frame%8===0)await device.queue.onSubmittedWorkDone();continue}
      const people=life.people.filter(a=>a.range<meters**2&&a.job!==5&&a.job!==6||tracks.includes(a.id))
      if(!people.length)continue
      if(people.length>310)throw Error('Choose a smaller radius')
      const cmd=device.createCommandEncoder()
      people.forEach((p,i)=>cmd.copyBufferToBuffer(view.actors,p.id*size,b,i*size,size))
      device.queue.submit([cmd.finish()])
      await b.mapAsync(GPUMapMode.READ)
      const f=new Float32Array(b.getMappedRange())
      const bodies=people.map((p,i)=>{
        const {id,kind,size}=p
        function mark(j,x=0,y=0,z=0){
          const pivot=N[kind][j],offset=(i*32+j)*24
          return [0,4,8].map(t=>f[offset+t]*(pivot[0]+x)+f[offset+t+1]*(pivot[1]+y)+f[offset+t+2]*(pivot[2]+z)+f[offset+t+3])
        }
        const feet=[mark(7),mark(13)]
        const knees=[mark(6),mark(12)]
        const hands=[mark(10,-.018,-.108,.024),mark(16,.018,-.108,.024)]
        const hips=mark(0),chest=mark(2,0,.142,0),head=mark(4,0,.044,.01)
        const lateral=pair=>(pair[0][0]-pair[1][0])*Math.cos(p.drawA)-(pair[0][2]-pair[1][2])*Math.sin(p.drawA)
        const normalized=lateral(feet)/size
        const off=i*32*24
        const axis=[f[off],f[off+4],f[off+8]]
        const hipGap=(axis[0]*(feet[0][0]-feet[1][0])+axis[2]*(feet[0][2]-feet[1][2]))/Math.hypot(...axis)/size
        update('hipSpaceCm',100*hipGap)
        if(hipGap<.028)note('hipScissor',100*hipGap,id)
        const previous=prior.get(id)
        if(previous?.frame===frame-step){
          const rate=60/step
          const speed=rate*d2(hips,previous.hips)
          const gaze=rate*d3(head,previous.head)
          const handSpeed=rate*Math.max(...hands.map((a,i)=>d3(a,previous.hands[i])))
          update('hipSpeed',speed);update('headSpeed',gaze);update('handSpeed',handSpeed)
          if(gaze>4.85)note('head',-gaze,id)
          if(handSpeed>8.)note('hand',-handSpeed,id)
          const footSpeed=rate*Math.max(...feet.map((a,i)=>d3(a,previous.feet[i])))
          update('swingSpeed',footSpeed)
          if(footSpeed>6)note('swing',-footSpeed,id)
        }
        prior.set(id,{feet,hips,head,hands,frame})
        update('lateralCm',100*normalized);update('stepCm',100*d2(...feet)/size)
        update('kneeCm',100*lateral(knees)/size)
        if(normalized<.01)note('scissor',100*normalized,id)
        if(normalized>.63)note('split',-100*normalized,id)
        if(tracks.includes(id)){
          const trim=a=>a.map(q=>+q.toFixed(4))
          kinematics.push([frame,id,trim([p.drawX,p.y,p.drawZ,p.drawA,p.approach,p.disturbance,p.look]),
            trim(hips),...feet.map(trim),...hands.map(trim),trim(head)])
        }
        if(structures&&p.lane){
          const {abs,min,max,hypot}=Math
          const test=(tag,[x,y,z],radius)=>{
            let closest=1
            for(const o of game.ground.cover.query([],x,y,z,.55,.57,.57)){
              if(o.hi<=p.y+.034)continue
              if(o.kind!=='wall'&&o.kind!=='post'&&o.kind!=='shade')continue
              const u=abs((x-o.x)*o.c-(z-o.z)*o.s)
              const v=abs((x-o.x)*o.s+(z-o.z)*o.c)
              const a=(o.round?hypot(u,v):u)-o.w,b=max(o.lo-y,y-o.hi)
              const d=o.round?-2:v-o.d
              closest=min(closest,hypot(max(0,a),max(0,b),max(0,d))+min(0,max(a,b,d)))
            }
            const value=(closest-radius*size)*100
            if(value<-.021)note(tag,value,id)
            update(tag+'ClearCm',value)
          }
          test('hip',hips,.189);test('torso',chest,.189);test('skull',head,.123)
          for(let i=0;i<2;i++){
            test('shoe',feet[i],.084);test('knee',knees[i],.088)
            test('palm',hands[i],.057)
            test('shoulder',mark(i?14:8),.096)
            test('elbow',mark(i?15:9),.068)
          }
        }
        return {feet,hands,hips,chest,head,size,id,p}
      })
      for(let i=0;i<bodies.length;i++){
        const a=bodies[i]
        for(let j=0;j<i;j++){
          const c=bodies[j],distance=d2(a.hips,c.hips)
          if(distance>1.34||Math.abs(a.hips[1]-c.hips[1])>1.05)continue
          const spacing=(a.size+c.size)*.5
          const closest=(p,group)=>Math.min(...group.map(k=>d3(p,k)))/spacing
          const face=Math.min(closest(a.head,c.hands),closest(c.head,a.hands))
          const chest=Math.min(closest(a.chest,c.hands),closest(c.chest,a.hands))
          const leg=Math.min(...a.feet.map(p=>closest(p,c.feet)))
          update('bodyGapCm',100*distance/spacing);update('faceGapCm',100*face);update('chestGapCm',100*chest)
          update('shoeGapCm',100*leg)
          if(distance/spacing<.474)note('overlap',100*distance/spacing,a.id,c.id)
          if(face<.185)note('face',100*face,a.id,c.id)
          if(chest<.238)note('chest',100*chest,a.id,c.id)
          if(leg<.104)note('foot',100*leg,a.id,c.id)
        }
      }
      history.push([frame,people.length,life.stats.reacting,pilot.state.hitCount])
      b.unmap()
    }
    b.destroy()
    const summary={}
    for(const [key,values] of Object.entries(nearMetrics)){
      values.sort((a,b)=>a-b)
      if(!values.every(Number.isFinite))throw Error('Nonfinite '+key)
      summary[key]=[values.length,...[0,.01,.1,.5,.9,.99,1].map(q=>+values[Math.floor((values.length-1)*q)].toFixed(3))]
    }
    const spikes=Array.from(worst.values()).sort((a,b)=>a.v-b.v)
    const problems={}
    for(const item of spikes)problems[item.cat]=(problems[item.cat]||0)+1
    return {summary,problems,spikes,history,kinematics,errors:flightErrors}
  })
}
