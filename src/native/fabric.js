import {cueStride} from './cue.js'
// The rest charts are shared by every instance and every detail level.
// Keep a pool only for people around the lens. The CPU knows the placement
// of each crowd batch, but never reads back a simulated vertex or a joint.
const pool=384, capacity=16384, points=128, panels=3, stride=points*panels
export async function fabric(gpu,scene,values,bones,watch,pivots,clothCode){
  const {device,shader,layout,pipelineLayout,group,buffer}=gpu
  const {company,pack}=scene
  if(company.capacity>capacity)throw Error('Increase clothing ID table')
  const basis=new Float32Array(pack.performers.length*stride*8)
  const seams=pack.performers.map((_,i)=>{
    const pieces=pack.models['actor'+i+'0'].drapes||{}
    const result=[]
    for(const key in pieces){
      const {nodes,panel}=pieces[key]
      const base=i*stride+points*(+key)
      if(nodes.length!==points)throw Error('Cloth resolution')
      for(let j=0;j<nodes.length;j++){
        const [x,y,z,a,b,c,d]=nodes[j]
        basis.set([x,y,z,panel,a,b,c,d],(base+j)*8)
      }
      result.push(+key)
    }
    return result
  })
  const lookup=new Uint32Array(capacity),seen=new Uint32Array(capacity)
  const owners=new Int32Array(pool).fill(-1),pending=new Int32Array(company.capacity)
  const tasks=new Uint32Array(pool*panels*4)
  const stream=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST
  const state=buffer('Cloth and prior motion',lookup.byteLength+pool*stride*48,stream|GPUBufferUsage.COPY_SRC)
  const batches=buffer('Local garments',tasks.byteLength,stream)
  const pattern=buffer('Woven panels',basis,GPUBufferUsage.STORAGE)
  const C=GPUShaderStage.COMPUTE
  const read=[C,'read-only-storage']
  const set=layout('Garment solver',[read,read,read,[C,'storage'],[C,'uniform'],read])
  const binding=group('Seams and guides',set,[batches,pattern,bones,state,watch,pivots])
  const module=await shader('Warp, weft and body contact',clothCode)
  const pipeline=await device.createComputePipelineAsync({label:'Cloth',layout:pipelineLayout(set),compute:{module,entryPoint:'drape'}})
  let generation=0
  const stats={actors:0,panels:0,missed:0,resets:0}
  function run(cmd,power,timers){
    const lens=company.watch
    generation++
    let count=0,dirty=false
    if(power>0){
      for(let j=0;j<company.count;j++){
        const k=20*company.cues[j*cueStride]
        const x=values[k+3]-lens[0],z=values[k+11]-lens[2],y=values[k+7]+.8-lens[1]
        if(x*x+y*y+z*z>20*20)continue
        const id=values[k+16]
        if(!seams[values[k+17]].length)continue
        pending[count++]=k
        seen[id]=generation
      }
    }
    for(let i=0;i<pool;i++){
      const id=owners[i]
      if(id>=0&&seen[id]!==generation){
        owners[i]=-1;lookup[id]=0;dirty=true
      }
    }
    let search=0,used=0,missed=0,resets=0
    for(let i=0;i<count;i++){
      const k=pending[i],id=values[k+16],kind=values[k+17]
      let index=lookup[id]-1
      const fresh=index<0
      if(fresh){
        while(search<pool&&owners[search]>=0)search++
        if(search===pool){missed++;continue}
        index=search++
        lookup[id]=index+1;owners[index]=id;dirty=true
      }
      if(fresh||lens[8])resets++
      const pieces=seams[kind]
      for(let j=0;j<pieces.length;j++){
        const panel=points*pieces[j],offset=4*used++
        tasks[offset]=id
        tasks[offset+1]=index*stride+panel
        tasks[offset+2]=kind*stride+panel
        tasks[offset+3]=fresh||lens[8]?1:0
      }
    }
    if(dirty)gpu.write(state,lookup)
    stats.actors=count-missed;stats.panels=used;stats.missed=missed;stats.resets=resets
    if(!used)return
    gpu.write(batches,tasks.subarray(0,used*4))
    const pass=cmd.beginComputePass({label:'Moving fabric',...timers.mark('Cloth')})
    pass.setPipeline(pipeline);pass.setBindGroup(0,binding)
    pass.dispatchWorkgroups(used);pass.end()
  }
  return {run,state,stats,tasks,lookup}
}
