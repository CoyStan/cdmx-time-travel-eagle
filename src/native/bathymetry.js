// Bank distance and soil type for the shallow water, encoded in two channels.
// Signed distance extends inside each quay to stabilise bilinear filtering.
// The field shares world coordinates with the height and irradiance caches.
export function drawBanks(islands,size=3072){
  const pixels=new Uint8Array(size*size*2)
  const scale=size/1536,half=size/2,limit=14
  for(let i=0;i<pixels.length;i+=2)pixels[i]=255
  for(const [x,z,width,depth,farm] of islands){
    const px=x*scale+half-.5,pz=z*scale+half-.5
    const a=width*.5*scale,b=depth*.5*scale
    const x0=Math.max(0,Math.floor(px-a-limit*scale)),x1=Math.min(size,Math.ceil(px+a+limit*scale))
    const z0=Math.max(0,Math.floor(pz-b-limit*scale)),z1=Math.min(size,Math.ceil(pz+b+limit*scale))
    for(let j=z0;j<z1;j++){
      const dy=Math.abs(j-pz)-b
      for(let i=x0;i<x1;i++){
        const dx=Math.abs(i-px)-a
        const d=(dx>0&&dy>0?Math.sqrt(dx*dx+dy*dy):Math.max(dx,dy))/scale
        const signed=Math.max(0,Math.round((d+1)*17))
        const offset=(j*size+i)*2
        if(pixels[offset]>signed){
          pixels[offset]=signed
          pixels[offset+1]=farm?255:0
        }
      }
    }
  }
  return pixels
}
export function bathymetry({device,tex},city){
  const size=3072
  const data=drawBanks(city.islands,size)
  const bed=tex('Shorelines',size,size,'rg8unorm',GPUTextureUsage.COPY_DST)
  device.queue.writeTexture({texture:bed},data,{bytesPerRow:2*size},[size,size])
  return bed
}
