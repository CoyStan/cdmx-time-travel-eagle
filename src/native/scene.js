import {pages,sharedPages} from './visibility-pages.js'
import {receiverHull,receiverLimit} from './receivers.js'
import {combineDistrict} from './district-art.js'
import {visibilityRanges} from './levels.js'
import {plumage} from './plumage.js'
import {birdBones} from './digits.js'
import {thickness} from './visibility.js'
import {pavement} from './pavement.js'
import {handwork} from './handwork.js'
import {stockField} from './stock.js'
import {drawDamage} from './breakage.js'
import {washline} from './washline.js'
import {acting} from './company.js'
import {linear} from './math.js'
import {role,masked} from './materials.js'
const sin=Math.sin,cos=Math.cos,max=Math.max
// Masks for the eye, lake mirror, far and medium static shadows, moving
// contact shadow, eagle self-shadow and the overhead height cache.
export const EYE=1,MIRROR=2,WORLD=4,DISTRICT=8,NEAR=16,PLUME=32,ROOFS=64,HIGHLANDS=128
export const SOLID=EYE|MIRROR|WORLD|DISTRICT|NEAR|ROOFS
export const DETAIL=EYE|MIRROR|DISTRICT|NEAR
export const LIVE=EYE|MIRROR|NEAR
const tintCache=new Map()
function tint(key){
  if(typeof key!=='number')return key
  if(!tintCache.has(key))tintCache.set(key,linear(key))
  return tintCache.get(key)
}
const white=[1,1,1],zero=[0,0,0,0]

// Row-major affine transforms use three float4s. Then linear tint and animation
// mode, plus four independent pose controls. Visibility has its own tight stream
// so that the compute shader doesn't fetch any vertex or material data.
export function instances(pack){
  const models=Object.entries(pack.models).map(([name,m],id)=>{
    const [a,b,c]=m.min,[x,y,z]=m.max
    return Object.assign(m,{name,id,capacity:0,count:0,
      cx:(x+a)*.5,cy:(y+b)*.5,cz:(z+c)*.5,rx:(x-a)*.5,ry:(y-b)*.5,rz:(z-c)*.5})
  })
  let limit=16384,used=0,permanent=0,sealed=false
  // A private tail on the transform buffer holds detached parts. The
  // culler still sees one hull, with its sphere expanded for the spray.
  const reserveParts=8192
  const marked=new Map(),dirty=new Set()
  const dry=washline()
  let firstPart=0,nextPart=0
  let values=new Float32Array(limit*20),bounds=new Float32Array(limit*8)
  const {models:lookup}=pack
  function grow(){
    if(sealed)throw Error('Dynamic object budget exceeded')
    limit*=2
    const v=new Float32Array(limit*20),b=new Float32Array(limit*8)
    v.set(values);b.set(bounds);values=v;bounds=b
  }
  const trade=handwork(pack),grounding=pavement(),stock=stockField(pack)
  function commonBounds(a,b){bounds.copyWithin(b*8,a*8,a*8+4)}
  function place(name,x,y,z,yaw=0,w=1,h=1,d=1,color=white,far=1e4,mask=SOLID,near=0,motion=zero,behavior=-1){
    if(!sealed&&behavior===-1){
      const id=trade(name,x,y,z,yaw,w,h,d,far,mask,instance,commonBounds)
      if(id>=0)return id
    }
    return instance(name,x,y,z,yaw,w,h,d,color,far,mask,near,motion,behavior)
  }
  function instance(name,x,y,z,yaw,w,h,d,color,far,mask,near=0,motion=zero,behavior=-1){
    if(used>=limit)grow()
    const model=lookup[name]
    if(!model)throw Error('Unknown mesh '+name)
    if(!sealed){
      model.capacity++;model.passMask|=mask
      if(behavior>=64&&masked(behavior%64))model.cutout=true
    }
    else if(++model.count>model.reserve)throw Error('Exceeded '+name+' motion budget')
    const i=used++,k=i*20,b=i*8
    const c=cos(yaw),s=sin(yaw),a=tint(color)
    if(model.bases&&!near&&!sealed){
      for(const [u,height,v,r,thickness,energy] of model.bases){
        grounding.seat(x+c*u*w+s*v*d,y+h*height,z-s*u*w+c*v*d,r*(w+d)*.5,h*thickness,energy)
      }
    }
    const v=values
    v[k]=c*w;v[k+1]=0;v[k+2]=s*d;v[k+3]=x
    v[k+4]=0;v[k+5]=h;v[k+6]=0;v[k+7]=y
    v[k+8]=-s*w;v[k+9]=0;v[k+10]=c*d;v[k+11]=z
    v[k+12]=a[0];v[k+13]=a[1];v[k+14]=a[2];v[k+15]=behavior<0?model.behavior:behavior
    v[k+16]=motion[0];v[k+17]=motion[1];v[k+18]=motion[2];v[k+19]=motion[3]
    const tree=model.behavior===role.canopy
    const r=tree?.707*Math.max(w,h,d):Math.sqrt((model.rx*w)**2+(model.ry*h)**2+(model.rz*d)**2)
    // Every LOD of a tree is tested at the same point. Offsetting the test
    // by the centre of each layer can give a frame with no trunk or leaves.
    bounds[b]=tree?x:x+model.cx*w*c+model.cz*d*s
    bounds[b+1]=y+(tree?.5:model.cy)*h
    bounds[b+2]=tree?z:z-model.cx*w*s+model.cz*d*c
    bounds[b+3]=r+(model.behavior===role.banner?5:model.behavior?1:.12)
    bounds[b+4]=near;bounds[b+5]=far;bounds[b+6]=model.id;bounds[b+7]=mask
    if(!sealed&&pack.stock?.[name])stock.add(name,i,x,y,z,yaw,w,h,d,bounds[b+3])
    return i
  }
  // Dynamic props can follow an arbitrary pitch, roll or cloth tangent.
  // Update the culling sphere in that same basis, including in reflections.
  function align(i,xx,xy,xz,yx,yy,yz,zx,zy,zz){
    const k=i*20,b=i*8,v=values,m=models[bounds[b+6]]
    v[k]=xx;v[k+1]=yx;v[k+2]=zx
    v[k+4]=xy;v[k+5]=yy;v[k+6]=zy
    v[k+8]=xz;v[k+9]=yz;v[k+10]=zz
    bounds[b]=v[k+3]+m.cx*xx+m.cy*yx+m.cz*zx
    bounds[b+1]=v[k+7]+m.cx*xy+m.cy*yy+m.cz*zy
    bounds[b+2]=v[k+11]+m.cx*xz+m.cy*yz+m.cz*zz
    bounds[b+3]=Math.sqrt(m.rx*m.rx*(xx*xx+xy*xy+xz*xz)+m.ry*m.ry*(yx*yx+yy*yy+yz*yz)+m.rz*m.rz*(zx*zx+zy*zy+zz*zz))+.128
  }
  function reserve(name,n){const m=lookup[name];m.reserve=(m.reserve||0)+n}
  function seal(){
    let extra=0
    for(const m of models){m.capacity+=m.reserve||0;extra+=m.reserve||0}
    permanent=used
    firstPart=nextPart=used+extra
    while(limit<firstPart+reserveParts)grow()
    sealed=true
    return {values:values.subarray(0,(firstPart+reserveParts)*20),bounds:bounds.subarray(0,firstPart*8),count:firstPart}
  }
  function allocate(n){
    if(!n||nextPart+n>firstPart+reserveParts)return null
    const start=nextPart
    nextPart+=n
    return {values,start}
  }
  function fragments(owner,n,reach,fallback=-1){
    const block=allocate(n)
    values[owner*20+19]=block?.start??fallback
    if(block)bounds[owner*8+3]+=reach
    return block
  }
  function mark(site,mask,start){
    const {id,layers,radius}=site
    if(values[id*20+17]===mask&&values[id*20+18]===start)return
    if(mask)marked.set(id,site)
    else marked.delete(id)
    for(let i=id;i<id+layers;i++){
      values[i*20+17]=mask
      values[i*20+18]=start
      bounds[i*8+3]=radius+(start?9:0)
    }
    dirty.add(site)
  }
  function damage(s,eye,dt){
    dry(values,dirty,s,dt)
    for(const site of marked.values())if(!s.damage?.has(site.id))mark(site,0,0)
    if(s.damage?.size)drawDamage(s,eye,dt,allocate,mark)
  }
  function reset(){used=permanent;nextPart=firstPart;for(const m of models)m.count=0}
  function upload(gpu,objects,spheres){
    if(used>permanent){
      gpu.write(objects,values.subarray(permanent*20,used*20),permanent*80)
      gpu.write(spheres,bounds.subarray(permanent*8,used*8),permanent*32)
    }
    for(const {id,layers} of dirty){
      gpu.write(objects,values.subarray(id*20,(id+layers)*20),id*80)
      gpu.write(spheres,bounds.subarray(id*8,(id+layers)*8),id*32)
    }
    dirty.clear()
    if(nextPart>firstPart)gpu.write(objects,values.subarray(firstPart*20,nextPart*20),firstPart*80)
  }
  return {models,grounding,stock,pack,place,align,commonBounds,reset,reserve,seal,upload,fragments,damage,get total(){return used},get permanent(){return permanent}}
}
export function frustum(target,m){
  for(let i=0;i<6;i++){
    const k=i*4,a=i>>1,s=i%2?-1:1
    for(let j=0;j<4;j++)target[k+j]=(i===4?0:m[4*j+3])+s*m[4*j+a]
    const f=1/Math.hypot(target[k],target[k+1],target[k+2])
    for(let j=0;j<4;j++)target[k+j]*=f
  }
}
// This layout is fixed across districts. The GPU can compile against it
// before any model data arrives, then bind the same layout to the scene.
export function visibleGeometry(gpu){
  return gpu.layout('Visible geometry',Array.from({length:8},()=>[GPUShaderStage.VERTEX,'read-only-storage']))
}

export async function indirect(gpu,scene,source,actors,depthCode,solids,water,clothCode,quillCode,materials=visibleGeometry(gpu)){
  const {device,layout,pipelineLayout,buffer,group}=gpu
  const {models,pack}=scene
  const {values,bounds,count}=scene.seal()
  const mem=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST
  const graphics=combineDistrict(pack,values,bounds,scene.grounding.bases)
  const added=graphics.added
  const objects=buffer('Transforms and poses',graphics.values,mem)
  const spheres=buffer('Cull spheres',graphics.bounds,mem)
  const palette=buffer('Skin matrices',birdBones*64*2,mem)
  const ranges=visibilityRanges(models),args=ranges.slots
  const grouped=pages(graphics.bounds,ranges.list,scene.permanent,added,models.map(m=>!!pack.stock?.[m.name]))
  const common=models.map(m=>m.behavior===role.bird||pack.reliefNames.includes(m.name))
  const future=sharedPages(grouped,graphics.bounds,common)
  const levels=buffer('View dependent actor levels',future.data,GPUBufferUsage.STORAGE)
  if(ranges.count<count+added)throw Error('Invalid indirect capacity')
  const hulls=buffer('Rest boxes per joint',pack.poseBounds,GPUBufferUsage.STORAGE)
  const initial=buffer('Draw range template',args,GPUBufferUsage.COPY_SRC)
  const [module,blockers]=await Promise.all([gpu.shader('Visibility and detail selection',source),thickness(gpu,depthCode,solids)])
  const C=GPUShaderStage.COMPUTE
  const bind=layout('Visibility',[[C,'uniform'],[C,'read-only-storage'],[C,'storage'],[C,'storage'],
    ...Array.from({length:5},()=>[C,'read-only-storage'])])
  const [compute,company,quills]=await Promise.all([
    device.createComputePipelineAsync({label:'Select draws',layout:pipelineLayout(bind),compute:{module,entryPoint:'classify'}}),
    acting(gpu,scene,objects,actors,water,values,clothCode),
    plumage(gpu,pack,palette,quillCode)
  ])
  function view(label,mask,receiverReach,receiverGuard){
    const last=56+4*receiverLimit
    const data=new Float32Array(last+4)
    const fixed=(grouped.staticMask&mask)?grouped.lanes:0
    const head=scene.permanent
    function pageInfo(modern=false){
      const source=modern?future:grouped
      data[last]=source.offset
      data[last+1]=modern?future.lanes:fixed
      data[last+2]=head
      data[last+3]=source.count
    }
    const hull=receiverHull(receiverReach,receiverGuard),extras=data.subarray(56)
    const planes=data.subarray(16,40)
    const config=buffer(label+' planes',data.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    const ids=buffer(label+' visible',ranges.count*4,GPUBufferUsage.STORAGE)
    const draws=buffer(label+' indirect',args.byteLength,GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST|GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
    const cull=group(label+' culling',bind,[config,spheres,draws,ids,blockers.pyramid,levels,objects,company.bones,hulls])
    const raster=mask===EYE||mask===MIRROR?blockers.scope(label,config):null
    const subset=group(label+' instances',materials,[objects,ids,palette,company.bones,company.pivots,pack.dialogue,company.cloth.state,quills.shape])
    const bins=models.filter(m=>ranges.live.has(m.id)?(mask&(m.master?PLUME|LIVE:LIVE))!==0:m.capacity>0&&(m.reserve||m.passMask&mask)&&(mask!==PLUME||m.behavior===role.bird))
    function classify(cmd,matrix,eye,bias=1,far=1e5,visibility=1,screen=0,casters=0,plume=0,pose=0,receiver=null,sun=null,modern=false){
      frustum(planes,matrix)
      data.set(matrix)
      const enabled=mask===NEAR?-casters:mask===MIRROR&&visibility>1?visibility:
        mask===EYE&&visibility>0&&eye.y<14?1:0
      const scale=j=>Math.hypot(matrix[j],matrix[j+4],matrix[j+8])
      data.set([eye.x,eye.y,eye.z,bias,mask,far,scene.total,+enabled,scale(0),scale(1),scale(2),screen*.5],40)
      data[52]=plume;data[53]=pose;data[55]=added
      data[54]=receiver?hull(extras,receiver,eye,sun):0
      pageInfo(modern)
      gpu.write(config,data)
      if(enabled===1||enabled>=4)raster(cmd)
      dispatch(cmd)
    }
    function crop(cmd,clip,temporary){
      // Several culls use the same list in one submission. Enqueue
      // the config change *between* them to preserve the first draw.
      if(mask!==ROOFS)throw Error('Only the static roof list can be cropped')
      data.set(clip)
      frustum(planes,clip)
      data.fill(0,40)
      data.set([mask,1e5,scene.total],44)
      data[55]=added
      pageInfo()
      const packet=buffer(label+' district bounds',data,GPUBufferUsage.COPY_SRC)
      temporary.push(packet)
      cmd.copyBufferToBuffer(packet,0,config,0,data.byteLength)
      dispatch(cmd)
    }
    function dispatch(cmd){
      cmd.copyBufferToBuffer(initial,0,draws,0,args.byteLength)
      const pass=cmd.beginComputePass({label:'Cull '+label})
      pass.setPipeline(compute);pass.setBindGroup(0,cull)
      pass.dispatchWorkgroups(Math.max(1,Math.ceil((scene.total-head+data[last+1])/128)));pass.end()
    }
    const shared=bins.filter(m=>common[m.id])
    function draw(pass,solid,cutout,divide=false,peel=null,full=false,modern=false){
      let current=-1
      function issue(model,id){
        if(current!==model.vertexPage){
          current=model.vertexPage
          pass.setVertexBuffer(0,pack.vertexPages[current])
        }
        pass.drawIndexedIndirect(draws,id*20)
      }
      pass.setIndexBuffer(pack.index,'uint32')
      pass.setBindGroup(1,subset)
      if(solid){
        pass.setPipeline(solid)
        for(const m of (modern?shared:bins)){
          if(!m.cutout)issue(m,m.id)
          else if(divide&&m.separate)issue(m,m.separate)
        }
        const maskedDraw=m=>issue(m,divide&&m.separate?m.separate+1:m.id)
        const split=m=>peel&&(full||m.behavior===role.bird||m.behavior===role.citizen||m.behavior===role.thatch)
        if(peel){
          for(const pipeline of peel){
            pass.setPipeline(pipeline)
            for(const m of (modern?shared:bins))if(m.cutout&&split(m))maskedDraw(m)
          }
        }
        if(!peel||!full){
          pass.setPipeline(cutout)
          for(const m of (modern?shared:bins))if(m.cutout&&!split(m))maskedDraw(m)
        }
      }else for(const m of (modern?shared:bins))issue(m,m.id)
    }
    return {classify,crop,draw,draws,subset,bins,blockers:blockers.pyramid}
  }
  const skin=new Float32Array(birdBones*32)
  let first=true
  function update(eagle){
    scene.upload(gpu,objects,spheres)
    if(first)skin.set(eagle.palette,birdBones*16)
    else skin.copyWithin(birdBones*16,0,birdBones*16)
    first=false
    skin.set(eagle.palette)
    gpu.write(palette,skin)
  }
  gpu.info.scenery={objects:scene.total,detail:added,dynamicCapacity:count-scene.total,models:models.length}
  return {view,materials,update,quills,animate:company.update,cast:company}
}
