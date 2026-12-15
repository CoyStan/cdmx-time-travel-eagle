// Pre-sort the immutable contact stream. A few small contiguous draw
// ranges replace a visit to every vessel and tree on the whole island.
// Keep the shader's per-contact distance and height tests as the final
// authority. The extra 10 cm cover the quantised bounds and camera.
const size=32,horizon=53.1
const {floor,min,max}=Math
const tile=x=>floor(x/size),key=(x,z)=>x+z*65536
export function footprints(area){
  const bins=new Map()
  for(let i=0;i<area.length;i+=8){
    const x=area[i],y=area[i+1],z=area[i+2]
    const id=key(tile(x),tile(z))
    let cell=bins.get(id)
    if(!cell)bins.set(id,cell={parts:[],x0:x,x1:x,y0:y,y1:y,z0:z,z1:z})
    cell.x0=min(x,cell.x0);cell.x1=max(x,cell.x1)
    cell.y0=min(y,cell.y0);cell.y1=max(y,cell.y1)
    cell.z0=min(z,cell.z0);cell.z1=max(z,cell.z1)
    cell.parts.push(i)
  }
  const packed=new Float32Array(area.length||8)
  let base=0
  for(const bin of [...bins.keys()].sort((a,b)=>a-b)){
    const cell=bins.get(bin)
    cell.offset=base
    cell.count=cell.parts.length
    for(const index of cell.parts){
      for(let j=0;j<8;j++)packed[base*8+j]=area[index+j]
      base++
    }
    cell.parts=null
  }
  function submit({x,y,z},pass){
    const ax=tile(x-horizon),bx=tile(x+horizon)
    const az=tile(z-horizon),bz=tile(z+horizon)
    let start=0,total=0,length=0
    for(let v=az;v<=bz;v++)for(let u=ax;u<=bx;u++){
      const c=bins.get(key(u,v))
      if(!c||y<c.y0-.16)continue
      const dx=max(c.x0-x,x-c.x1,0),dy=max(y-c.y1,0),dz=max(c.z0-z,z-c.z1,0)
      if(dx*dx+dy*dy+dz*dz>horizon*horizon)continue
      if(length&&start+length!==c.offset){
        pass.draw(6,length,0,start)
        length=0
      }
      if(!length)start=c.offset
      length+=c.count;total+=c.count
    }
    if(length)pass.draw(6,length,0,start)
    return total
  }
  return {submit,packed,count:base}
}
