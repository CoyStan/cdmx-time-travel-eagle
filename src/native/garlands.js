// Index the visual chart of each stem and its petals after the cargo
// labels have been assigned. Only the horizontal texture coordinate
// changes. Repeat intervals let the same texture sample every basket.
// The boat and its released pieces keep the same original part IDs.
import {STRIDE,surf} from './materials.js'
export function flowerCharts(pack,vertices,loads){
  const source=new DataView(vertices.buffer,vertices.byteOffset,vertices.byteLength)
  let marked=0
  for(const [type,load] of loads.entries()){
    if(!load.parts.some(p=>p[0]==='flower'))continue
    const owners=new Int8Array(1+load.parts.length).fill(-1)
    let order=-1
    for(const [i,part] of load.parts.entries()){
      if(part[0]==='basket')order++
      if(part[0]==='flower')owners[i+1]=Math.max(0,order)%4
    }
    for(let level=0;level<load.layers.length;level++){
      const m=pack.models['dugout'+type+level]
      if(!m)continue
      for(let i=0;i<m.nv;i++){
        const k=(m.v+i)*STRIDE
        const group=owners[source.getUint16(k+30,true)]
        if(!(group>=0))continue
        const mat=vertices[k+27]
        if(mat!==surf.plain&&mat!==surf.harvest)continue
        const head=mat===surf.harvest&&vertices[k+24]>vertices[k+25]
        const u=source.getFloat32(k+16,true)
        source.setFloat32(k+16,u-8-4*group-(head?16:0),true)
        marked++
      }
    }
  }
  return marked
}

