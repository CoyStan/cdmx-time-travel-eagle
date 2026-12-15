// Inspect individual slices of the actual Chrome GPU lighting volumes.
async page=>{
  const summary=await page.evaluate(async()=>{
    const device=game.gpu.device
    const fields=game.view.fieldGI.fields
    const {width:w,height:h}=fields[0]
    const bytes=w*h*4
    const y=1
    const read=device.createBuffer({size:bytes*3,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const cmd=device.createCommandEncoder()
    fields.forEach((texture,i)=>cmd.copyTextureToBuffer({texture,origin:[0,0,y]},
      {buffer:read,bytesPerRow:4*w,offset:bytes*i},[w,h,1]))
    device.queue.submit([cmd.finish()])
    await read.mapAsync(GPUMapMode.READ)
    const data=new Uint8Array(read.getMappedRange())
    const canvas=document.createElement('canvas')
    canvas.width=w*3;canvas.height=h
    const context=canvas.getContext('2d')
    const out=[]
    for(let j=0;j<3;j++){
      const src=context.createImageData(w,h)
      const sum=[0,0,0,0],lo=[255,255,255,255],hi=[0,0,0,0]
      for(let k=0;k<bytes;k+=4){
        const id=k+j*bytes
        for(let l=0;l<4;l++){
          let m=data[id+l]
          sum[l]+=m/(w*h*255)
          lo[l]=Math.min(lo[l],m);hi[l]=Math.max(hi[l],m)
        }
        const x=data[id+3]
        const s=j===1?2.167:1
        for(let l=0;l<3;l++)src.data[k+l]=j===0?x:data[id+l]*s
        src.data[k+3]=255
      }
      context.putImageData(src,j*w,0)
      out.push({mean:sum,min:lo,max:hi})
    }
    read.unmap();read.destroy()
    window.probeImage=canvas.toDataURL()
    return out
  })
  const dl=page.waitForEvent('download')
  await page.evaluate(()=>{
    const a=document.createElement('a');a.download='probes.png';a.href=window.probeImage;a.click()
    delete window.probeImage
  })
  const params=new URL(page.url()).searchParams
  await (await dl).saveAs('output/playwright/v4/probes-'+(params.get('test')||'main').replace(/[^a-z0-9-]/gi,'')+'.png')
  return summary
}
