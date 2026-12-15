// Read the shipping actor palette after real flying inputs. Resolve the
// entire pose against the rendered rolling hull, independent of the bird,
// the wake, and the camera. All local measurements in metres.
export const crossings={
  solo:[5.03,8.8,271,.019,24],
  port:[4.53567,1.76,267.25086,0,23.8],
  narrow:[4.19567,1.76,161.20657,0,23.8],
  twin:[4.19567,1.76,300.0693,0,23.8],
  return:[-4.53567,1.76,232.01209,-Math.PI,23.8],
}
export async function readCrew({start,each=2,lens=false}){
  const {life,lab,pilot,gpu,view,scene,camera}=window.game
  const {device}=gpu,s=pilot.state
  const bytes=32*96
  const staging=device.createBuffer({size:bytes*2,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
  const frames=[]
  let target
  const ctrl={stoop:true,vertical:-1}
  const copy=async b=>{
    const cmd=device.createCommandEncoder()
    cmd.copyBufferToBuffer(view.actors,b.id*bytes,staging,0,bytes)
    if(b.rider)cmd.copyBufferToBuffer(view.actors,b.rider.id*bytes,staging,bytes,bytes)
    device.queue.submit([cmd.finish()])
    await staging.mapAsync(GPUMapMode.READ)
    const a=new Float32Array(staging.getMappedRange().slice(0))
    staging.unmap()
    const point=(i,v=[0,0,0])=>[0,1,2].map(k=>{
      const j=i*24+k*4
      return a[j]*v[0]+a[j+1]*v[1]+a[j+2]*v[2]+a[j+3]
    })
    const centre=point(20)
    const inv=1/(b.size*b.size)
    const local=(i,v)=>{
      const p=point(i,v)
      for(let j=0;j<3;j++)p[j]-=centre[j]
      return [0,1,2].map(k=>Math.round(10000*inv*(p[0]*a[480+k]+p[1]*a[484+k]+p[2]*a[488+k]))*.0001)
    }
    function pose(p,offset,model){
      const joints=scene.pack.performers[model]
      const q=p.response
      const answer={id:p.id,model,t:q?.age,side:q?.side||0,load:q?.force,
        localSize:p.localSize||1,along:p.riding?p.along:-1.611,across:p.across||0,pts:joints.map((v,i)=>local(i+offset,v))}
      for(const base of [5,11]){
        const ankle=joints[base+2]
        const length=[.179,.164,.185,.181,.179,.165,.178,.181,.163,.18,.184,.182,.165][model]
        answer.pts.push(local(offset+base+2,[ankle[0],0,ankle[2]+length]))
        answer.pts.push(local(offset+base+2,[ankle[0],0,ankle[2]-.053]))
        const palm=joints[base+5]
        answer.pts.push(local(offset+base+5,[palm[0],palm[1]-.074,palm[2]+.018]))
      }
      return answer
    }
    const paddle=[local(19),local(19,[0,-2.034,0]),local(19,[0,-.472,0])]
    return {at:s.elapsed,b:b.id,kind:b.kind,scale:b.size,centre,angle:b.angle,
      paddle,rower:pose(b,0,b.rower),rider:b.rider&&pose(b.rider,32,b.rider.kind),prop:b.rider&&local(52)}
  }
  life.restart()
  await lab.shot({start,at:3,settle:3})
  s.firstDive=true
  let first
  try{
    for(let i=0;i<460;i++){
      lab.tick(ctrl)
      if(!target){
        const person=[...s.responders].find(p=>p.response.type===5)
        if(!person){
          if(i%4===0)await device.queue.onSubmittedWorkDone()
          if(s.elapsed>2.2)throw Error('No boarding event')
          continue
        }
        target=person.response.craft
        first=s.elapsed
      }
      if(i%each===0){
        if(lens){
          const b=target,a=b.a,u=Math.sin(a),v=Math.cos(a)
          camera.position.set(b.x+4*v,1.5,b.z-4*u)
          camera.lookAt({x:b.x,y:.39,z:b.z})
          await lab.present()
        }
        frames.push(await copy(target))
      }
      if(s.elapsed-first>=5.15)break
    }
  }finally{staging.destroy()}
  return {frames,events:s.moments.map(({kind,actor,at})=>[kind,actor,at]),errors:window.flightErrors}
}
