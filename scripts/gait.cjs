// Compare skinned sole heights against the plane over an entire gait.
// Exercise the production compute pipeline with a grid of staggered clocks.
// Reload after this inspection to restore normal street traffic.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById('loading'))
  const result=await page.evaluate(async()=>{
    const {life,gpu:{device},scene:{pack},view}=game
    const {people}=life
    const family=[0,1,2,3,5,6,7,8,9,10],frames=48,at=3
    const count=family.length*frames
    const y=1.614
    const seed=window.gaitSeed??=people.map(p=>({...p}))
    for(let j=0;j<people.length;j++){
      const q=people[j]
      if(j>=count){Object.assign(q,{lane:null,x:3000});continue}
      const x=(j%24-12)*1.581,z=58+Math.floor(j/24)*1.68
      const phase=j%frames/frames
      const kind=family[Math.floor(j/frames)]
      const lane={x,z,dx:0,dz:1,length:10,yaw:0}
      Object.assign(q,seed[j],{x,y,z,a:0,kind,job:0,size:1,width:1,speed:0,lane,phase:0,radius:0,
        pause:null,companion:0,listen:0,behavior:.4,rate:0,seed:(phase-.076)*Math.PI*2,sx:0,sz:0,approach:0,look:0,disturbance:0})
    }
    await game.lab.shot({at,start:[0,48,67],lens:[0,34,71,0,0,68,65]})
    const b=device.createBuffer({size:count*32*96,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const cmd=device.createCommandEncoder()
    cmd.copyBufferToBuffer(view.actors,0,b,0,b.size)
    device.queue.submit([cmd.finish()])
    await b.mapAsync(GPUMapMode.READ)
    const pose=new Float32Array(b.getMappedRange()).slice()
    b.unmap();b.destroy()
    const raw=await fetch('art/sculpt.bin.gz').then(s=>s.blob())
    const file=new Uint8Array(await raw.slice(0,1).arrayBuffer())[0]!==31?await raw.arrayBuffer():await new Response(raw.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const offset=(new Uint32Array(file,0,1)[0]+7)&~3
    const pos=new DataView(file,offset)
    const table={}
    const m4=(j,i,a)=>pose[(j*32+i)*24+a]
    for(const [i,k] of family.entries()){
      const samples=table[k]=[]
      const geo=pack.models['actor'+k+'0']
      const vertices=[]
      for(let l=geo.v*40;l<(geo.v+geo.nv)*40;l+=40){
        const h=pos.getFloat32(l+4,true)
        if(h>.187)continue
        const x=pos.getFloat32(l,true),z=pos.getFloat32(l+8,true)
        const weights=[]
        for(let w=0;w<4;w++){
          const val=pos.getUint16(l+28+w*2,true)
          if(val&1023)weights.push([val>>10,(val&1023)/1023])
        }
        vertices.push({x,h,z,weights})
      }
      for(let j=i*frames;j<(i+1)*frames;j++){
        const minima=[1,1],rz=[1,1]
        for(const {x,h,z,weights} of vertices){
          let ty=0
          for(const [idx,w]of weights)ty+=w*(m4(j,idx,4)*x+m4(j,idx,5)*h+m4(j,idx,6)*z+m4(j,idx,7))
          const side=Number(x<0)
          if(ty-y<minima[side]){minima[side]=ty-y;rz[side]=z}
        }
        samples.push([...minima,...rz].map(k=>Math.round(k*1000)))
      }
    }
    return table
  })
  const summary={}
  for(const [key,set] of Object.entries(result)){
    const support=set.map(n=>Math.min(...n.slice(0,2)))
    summary[key]=[Math.min(...support),Math.max(...support),support.filter(v=>Math.abs(v)>12).length]
  }
  return [summary,result[1].filter((_,i)=>i%2===0)]
}
