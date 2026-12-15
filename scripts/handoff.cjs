// Read only the palette of pairs in a particular square. WebGPU MAP_READ
// belongs to the reviewer and is never on the game's critical path.
async page=>page.evaluate(async()=>{
  const {gpu:{device},lab,life,view,scene}=game
  const {at=7,frames=270,step=1/20,center=[-33,210],radius=26,
    start=[-12,9,233,0,14],flying=false,track=447}=window.goodsStudy||{}
  const [x,z]=center,lens=[x,5,z,x-12,3,z,59]
  await lab.shot({start,at,lens:flying?undefined:lens})
  const pairs=life.pairs.filter(a=>Math.hypot(a.give.x-x,a.give.z-z)<radius)
  const size=32*96
  const b=device.createBuffer({size:size*2*pairs.length,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
  const N=scene.pack.performers
  const d3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
  const diff=(a,b)=>a.map((v,i)=>v-b[i])
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
  const stats={},history=[],targets={},codes={},previous=new Map()
  let frame=0
  function mark(tag,n,id){
    if(!Number.isFinite(n))throw Error(tag+' at '+frame)
    ;(stats[tag]??=[]).push(n)
    if(!targets[tag]||n<targets[tag].n)targets[tag]={n,frame,id}
  }
  for(;frame<frames;frame++){
    const t=flying?lab.tick({},step):lab.dolly(lens,frame*step,step)
    const cmd=device.createCommandEncoder()
    pairs.forEach(({give,take},j)=>[give,take].forEach((p,i)=>cmd.copyBufferToBuffer(view.actors,p.id*size,b,(j*2+i)*size,size)))
    device.queue.submit([cmd.finish()])
    await b.mapAsync(GPUMapMode.READ)
    const f=new Float32Array(b.getMappedRange())
    for(let j=0;j<pairs.length;j++){
      const {give,take,sample,phase}=pairs[j]
      const base=j*2*32*24+20*24
      const u=(t/(9.63+3.859*((phase*8.713)%1))+phase)%1
      const compare=f.slice(base,base+12)
      const prop=(x,y,z)=>[0,4,8].map(k=>f[base+k]*x+f[base+k+1]*y+f[base+k+2]*z+f[base+k+3])
      const item=prop(0,0,0),scale=Math.hypot(f[base+1],f[base+5],f[base+9])
      const dm=Math.max(...compare.map((v,i)=>Math.abs(v-f[base+i+32*24])))
      const who=give.id
      codes[who]=sample
      mark('negMatrixError',-dm,who)
      let support=1
      const palms=[]
      for(let i=0;i<2;i++){
        const p=i?take:give,m=p.kind
        const point=(k,x=0,y=0,z=0)=>{
          const pivot=N[m][k],off=((j*2+i)*32+k)*24
          return [0,4,8].map(t=>f[off+t]*(x+pivot[0])+f[off+t+1]*(y+pivot[1])+f[off+t+2]*(z+pivot[2])+f[off+t+3])
        }
        const near=point(2,.0,.072,0),head=point(4,0,.045,.043)
        const nearAxis=[near,point(2,0,-.097,0),point(2,0,-.245,0),point(0)]
        const dist=pos=>Math.min(...nearAxis.map(m=>d3(pos,m)))/p.size
        const shared=i?u>.26&&u<.75:u<.26||u>.74
        mark('itemChest',dist(item),who)
        mark('head',d3(item,head)/p.size,who)
        let miss=0
        const two=[]
        for(let k=0;k<2;k++){
          const j=10+k*6,side=1-2*k,hand=point(j,-.022*side,-.091,.014)
          const elbow=point(j-1),wrist=point(j),shoulder=point(j-2)
          const flower=sample===3
          const ow=i?-1:1
          const width=[.084,.097,.092,.028,.114][sample]
          const goal=prop(side*width*(i?1:.62)*ow,flower?(i?.033:-.034):(i?-.036:-.051),ow*(flower?-.022:i?-.054:-.06))
          const gap=d3(hand,goal)
          if(!(flower&&side<0.))miss=Math.max(miss,gap)
          mark('palmChest',dist(hand),p.id)
          mark('wristChest',dist(wrist),p.id)
          mark('elbowChest',dist(elbow),p.id)
          mark('armFold',d3(shoulder,wrist)/p.size,p.id)
          const shaft=diff(wrist,elbow),grip=diff(hand,wrist)
          mark('wristAngleCos',dot(shaft,grip)/Math.hypot(...shaft)/Math.hypot(...grip),p.id)
          const key=p.id*2+k
          if(previous.has(key)){
            const was=previous.get(key)
            mark('negSpeed',-d3(was.palm,hand)/step,p.id)
            mark('negElbowSpeed',-d3(was.elbow,elbow)/step,p.id)
          }
          previous.set(key,{palm:hand,elbow})
          palms.push(hand)
          two.push(hand)
        }
        mark('ownPalms',d3(...two)/p.size,p.id)
        support=Math.min(support,miss)
      }
      mark('negMiss',-support,who)
      mark('pairGap',Math.min(...palms.slice(0,2).flatMap(a=>palms.slice(2).map(b=>d3(a,b))))/scale,who)
      if(who===track)history.push([frame,u,item,support,dm,...palms,give.disturbance,take.disturbance])
    }
    b.unmap()
  }
  b.destroy()
  const summary={}
  for(const [k,list] of Object.entries(stats)){
    list.sort((a,b)=>a-b)
    summary[k]=[list.length,...[0,.01,.1,.5,.95,1].map(s=>+list[Math.floor(s*(list.length-1))].toFixed(4)),targets[k].id,targets[k].frame]
  }
  return {summary,codes,targets,history,errors:flightErrors,settings:{at,frames,step,center,radius,start,flying,track}}
})
