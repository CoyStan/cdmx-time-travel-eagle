import {random} from './math.js'

// One source record per fire. A flame and a plume occupy separate
// intervals of space and can disappear behind different surfaces.
export function burners(city){
  const records=[]
  const sources=[]
  for(const [x,y,z,size,kind,kx=0,kz=0] of city.smoke){
    // Keep local flame flicker and smoke independent of the number of
    // households active in other parts of town.
    const rng=random(Math.imul(117863,Math.round(x*703.31))^Math.imul(55673,Math.round(z*631.227)))
    if(kind==='embers'||kind==='steam'){
      const hot=kind==='embers'
      records.push(x,y,z,0,0,0,0,0,size,hot?1:(size<.16?.215:.347),rng()*7,hot?2:3)
      continue
    }
    const domestic=kind==='vent'||kind==='ridge'
    // Extend the [0,61) phase with two high bits for the fuel.
    // The record size, source order and all spray addresses stay fixed.
    const smoke=domestic?(city.plan?.id==='london'?3:city.plan?.id==='venice'?2:1):0
    const stack=smoke>1
    const rate=(.74+rng()*.691)*(stack?1.173:domestic?.954:1.276)
    const height=(domestic?3.657+5.763*rng():4.136+4.787*size+3.95*rng())
    const seed=rng()*61.+smoke*64.
    const power=(.37+.63*rng())*(domestic?kind==='vent'?.693:.351:.969)
    // Current from the lake accelerates the plume after it clears
    // the roofs. Greater updrafts give a steeper apparent slope.
    const lean=(.564+.487*rng())/(rate+.104)
    // A stack keeps its draw after the stove would already have
    // cooled. The outlet of a wall oven is much closer to the fuel.
    const draw=stack?(.992+.588*size):1
    const fuel=smoke===3?1.532:smoke===2?1.253:domestic?1.232:1.103
    sources.push(x,y,z,rate,kx,height*draw,kz,lean,size,power*fuel,seed,1)
    if(!domestic)records.push(x,y,z,0,0,0,0,0,size,.95,rng()*5,2)
  }
  return [...sources,...records]
}

// Four statistically independent scalar fields. Hardware interpolation
// keeps small curls continuous across all three axes of a moving sample.
export function airCells({device}){
  const n=64
  const cells=new Uint8Array(n*n*n*4)
  const rng=random(56537)
  for(let i=0;i<cells.length;i++)cells[i]=rng()*256
  const texture=device.createTexture({label:'Turbulent mixing',size:[n,n,n],dimension:'3d',format:'rgba8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  device.queue.writeTexture({texture},cells,{bytesPerRow:4*n,rowsPerImage:n},[n,n,n])
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'})
  return [texture,sampler]
}
