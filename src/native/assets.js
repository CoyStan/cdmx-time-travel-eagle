import {weave} from './weave.js'
import {boatwork} from './boatwork.js'
import {sunmarket} from './sunmarket.js'
import {vertexPages} from './vertex-pages.js'
import {weatherLight} from './insolation.js'
import {activeSky,activeSurfaces,sunlight} from './surface-light.js'
import {irisPositions} from './eyes.js'
import {poseBounds} from './pose-bounds.js'
import {flightDetail} from './flight-detail.js'
import {groupSurfaces} from './levels.js'
import {STRIDE,surf,scans} from './materials.js'
import {fractureMesh} from './hull-parts.js'
import {districtArt} from './district-art.js'
import {contactAtlas} from './contact-atlas.js'
import {fieldDistance} from './field-distance.js'
import {landscape} from './landscape.js'
import {treeTemplates,netProfiles} from './boughs.js'
import {underleaf} from './underleaf.js'
import {markBuds} from './foliage.js'
import {tagCargo} from './cargo.js'
import {cargoParts} from './cargo-parts.js'
import {flowerCharts} from './garlands.js'
import {stockGeometry} from './stock.js'
import {chartDepth,uploadCharts} from './room-flux.js'
import {packGeometry} from './pack-mesh.js'
import {streamAssets} from './flight-transfer.js'

let readAhead
export function beginTransfer(progress){
  if(globalThis.window?.nativeAssets)return
  const index=document.getElementById('flight-assets')
  if(!index)return
  const files=JSON.parse(index.textContent)
  if(sunlight(location.search)[1]<=.6)delete files['art/kloof.bin.gz']
  if(new URLSearchParams(location.search).get('transport')==='off'){
    delete files['art/irradiance.bin.gz']
    delete files['art/compass.bin.gz']
  }
  const decoder=import('meshoptimizer/decoder').then(async({MeshoptDecoder})=>{
    await MeshoptDecoder.ready
    return MeshoptDecoder
  })
  readAhead=streamAssets(files,import.meta.env.BASE_URL,progress,decoder)
}
export function endTransfer(){readAhead=undefined}
function retire(name){
  const tag=window.nativeAssets?.[name]
  if(!tag)return
  // Read and release each embedded payload once. This avoids keeping
  // another complete copy of the standalone page alive during flight.
  delete window.nativeAssets[name]
  if(typeof tag!=='string')tag.remove()
  return tag
}
function locationOf(name){
  const tag=retire(name)
  if(!tag)return import.meta.env.BASE_URL+name
  if(typeof tag==='string')return tag
  return tag.textContent
}
export async function data(name){
  const pending=readAhead?.(name)
  if(pending)return pending
  const path=locationOf(name)
  if(path.startsWith('data:')){
    const base64=path.slice(path.indexOf(',')+1)
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(base64)
    const bytes=new Uint8Array(base64.length/4*3)
    let written=0
    for(let start=0;start<base64.length;start+=1048576){
      const part=atob(base64.slice(start,start+1048576))
      for(let i=0;i<part.length;i++)bytes[written++]=part.charCodeAt(i)
    }
    return bytes.subarray(0,written)
  }
  const res=await fetch(path)
  if(!res.ok)throw Error(path+' '+res.status)
  return new Uint8Array(await res.arrayBuffer())
}
async function load(name){
  // Bound decoded pixel storage and release it deterministically as soon
  // as the queue owns a copy. Avoid DOM raster caches for 8k imagery.
  const bytes=await data(name)
  const type=name.endsWith('.webp')?'image/webp':name.endsWith('.png')?'image/png':'image/jpeg'
  return createImageBitmap(new Blob([bytes],{type}))
}
export async function expand(path,report){
  const raw=await data(path)
  if(raw[0]!==31||raw[1]!==139)return raw.buffer
  // All packs are single gzip members. Reading the ISIZE trailer first
  // lets the decoder stream directly into a single destination allocation.
  const size=new DataView(raw.buffer,raw.byteOffset,raw.byteLength).getUint32(raw.byteLength-4,true)
  const out=new Uint8Array(size)
  const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  let used=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    out.set(value,used)
    used+=value.byteLength
    if(report)report(used/size)
  }
  if(used!==size)throw Error('Incomplete geometry in '+path)
  return out.buffer
}
export async function geometry(gpu,progress=()=>{},materialsReady=()=>{}){
  const all=await expand('art/sculpt.bin.gz',value=>progress(.55*value))
  const [relief,contours,faces]=await Promise.all(['art/valley.bin.gz','art/contour.bin.gz','art/dialogue.bin.gz'].map(path=>expand(path)))
  const size=new Uint32Array(all,0,1)[0]
  const pack=JSON.parse(new TextDecoder().decode(new Uint8Array(all,4,size)))
  if(pack.version!==1)throw Error('Rebuild the art library with npm run sculpt.')
  const offset=(size+7)&~3
  const v=new Uint8Array(all,offset,pack.nv*STRIDE)
  const e=new Uint32Array(all,offset+v.byteLength,pack.ne)
  pack.eyes=irisPositions(pack,v)
  pack.poseBounds=poseBounds(pack.models,v)
  pack.crowns=treeTemplates(pack,v)
  markBuds(pack,v)
  pack.lightSamples=underleaf(pack,v,await expand('art/underleaf.bin.gz'))
  pack.looseVertices=tagCargo(pack,v)
  flowerCharts(pack,v,cargoParts)
  pack.nets=netProfiles(pack,v)
  const edits=import.meta.glob('./*-cut.js',{eager:true})
  for(const local of Object.values(edits))local.cutSurfaces(pack,v,e)
  groupSurfaces(pack.models,v,e)
  const land=landscape(pack,new Uint8Array(relief),contours)
  const seams=stockGeometry(pack,v,e,pack.nv+land.v.byteLength/STRIDE)
  const pottery=packGeometry(pack,v,e,pack.nv+(land.v.byteLength+seams.byteLength)/STRIDE)
  const bird=flightDetail(pack,v)
  groupSurfaces(bird.extra,v,bird.index)
  for(const m of Object.values(bird.extra))m.e+=pack.ne+land.e.length
  Object.assign(pack.models,bird.extra)
  const before=v.byteLength+land.v.byteLength+seams.byteLength+pottery.byteLength
  const previous=e.length+land.e.length+bird.index.length
  const distance=fieldDistance(pack,before/STRIDE,previous,v)
  // All material layers are assigned. Build the atlases while the
  // district geometry is still arriving and the GPU is receiving pages.
  materialsReady(pack)
  // Local art modules supply geometry only. A swap of district packs
  // never shifts a collision, actor, or breakable instance index.
  const packages=import.meta.glob('./*-districts.js',{eager:true})
  const districts=['art/domestic.bin.gz',...Object.values(packages).flatMap(p=>p.districts)]
  let vb=before+distance.vertices.byteLength,ib=previous+distance.indices.length
  const parts=[]
  for(const path of districts){
    const {vertices,indices}=districtArt(pack,await expand(path),vb/STRIDE,ib)
    parts.push({vertices,indices,v0:vb/STRIDE,e0:ib})
    vb+=vertices.byteLength
    ib+=indices.length
  }
  for(const {groundTransfer,groundTracks} of Object.values(packages)){
    if(groundTransfer)contactAtlas(pack,await expand(groundTransfer))
    if(groundTracks){
      const ink=new Float32Array(await expand(groundTracks))
      if(!ink.length||ink.length%12)throw Error('Incomplete track data')
      ;(pack.tracks??=[]).push(ink)
    }
  }
  const split=fractureMesh(pack,[{vertices:v,indices:e,v0:0,e0:0},...parts],vb/STRIDE,ib)
  parts.push(split);vb+=split.vertices.byteLength;ib+=split.indices.length
  const sheaf=boatwork(pack,await expand('art/boatwork.bin.gz'),v,e,vb/STRIDE,ib)
  parts.push(sheaf);vb+=sheaf.vertices.byteLength;ib+=sheaf.indices.length
  const porter=weave(pack,await expand('art/weave.bin.gz'),v,e,vb/STRIDE,ib)
  parts.push(porter);vb+=porter.vertices.byteLength;ib+=porter.indices.length
  const booth=sunmarket(pack,await expand('art/sunmarket.bin.gz'),vb/STRIDE,ib)
  parts.push(booth);vb+=booth.vertices.byteLength;ib+=booth.indices.length
  const banks=vertexPages(pack.models,[v,land.v,seams,pottery,distance.vertices],
    parts.map(p=>p.vertices),gpu.device.limits.maxBufferSize)
  const vertices=banks.map(({bytes},i)=>gpu.buffer('Sculpted vertices'+(i?' '+i:''),
    bytes,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST))
  const index=gpu.buffer('Sculpted faces',4*ib,GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST)
  // Keep upload pages bounded on a unified-memory device. Artist data,
  // compressed source, the GPU destination and driver staging overlap here.
  const page=16*1024*1024
  let pages=0,written=0
  async function upload(target,streams){
    let dest=0
    for(const src of streams){
      const bytes=new Uint8Array(src.buffer,src.byteOffset,src.byteLength)
      for(let i=0;i<bytes.length;i+=page){
        const chunk=bytes.subarray(i,i+page)
        gpu.write(target,chunk,dest)
        dest+=chunk.byteLength
        pages++
        if(pages%3===0)await gpu.device.queue.onSubmittedWorkDone()
        written+=chunk.byteLength
        progress(.55+.45*written/(vb+index.size))
      }
    }
    if(dest!==target.size)throw Error('Incomplete geometry upload '+target.label)
  }
  for(const [i,bank] of banks.entries())await upload(vertices[i],bank.streams)
  await upload(index,[e,land.e,bird.index,distance.indices,...parts.map(p=>p.indices)])
  await gpu.device.queue.onSubmittedWorkDone()
  gpu.info.geometry={bytes:written,chunk:page,pages,pageBytes:page,vertexBytes:vb,indexBytes:index.size,
    vertexPages:banks.map(b=>b.bytes),maxBufferSize:gpu.device.limits.maxBufferSize}
  const dialogue=gpu.buffer('Local expression keys',new Uint8Array(faces),GPUBufferUsage.STORAGE)
  if(new URLSearchParams(location.search).get('transport')!=='off'){
    const high=sunlight(location.search)[1]>.6
    pack.indirect=activeSurfaces(new Uint32Array(await expand('art/irradiance.bin.gz')),high,true)
    pack.compass=activeSky(new Uint32Array(await expand('art/compass.bin.gz')),high,true)
  }else{
    retire('art/compass.bin.gz')
    retire('art/irradiance.bin.gz')
  }
  return {...pack,vertex:vertices[0],vertexPages:vertices,index,dialogue}
}

const images=['','white_plaster_02','old_stone_wall_02','cobblestone_floor_05','rough_wood','thatch_roof_angled','dirt_floor','leafy_grass','plastered_stone_wall_diff']
const source=key=>'env/'+key+'.jpg'
export const packingCode=`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var extra: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
struct V { @builtin(position) position:vec4f, @location(0) uv:vec2f }
@vertex fn screen(@builtin(vertex_index) i:u32)->V{
  let st=vec2f(f32(i&1u)*2.,f32(i&2u));
  return V(vec4f(st*vec2f(2.,-2.)-vec2f(1.,-1.),0.,1.),st);
}
@fragment fn copy(v:V)->@location(0) vec4f{return textureSampleLevel(t,s,v.uv,0.);}
@fragment fn white(v:V)->@location(0) vec4f{return vec4f(1.);}
// Weight linear leaf radiance by area *before* the mip filter. Keep
// the far side of a cutout from bleeding black across the lamina.
@fragment fn foliage(v:V)->@location(0) vec4f{
  let paint=textureSampleLevel(t,s,v.uv,0.);
  return vec4f(paint.rgb*paint.a,paint.a);
}
@fragment fn mask(v:V)->@location(0) vec4f{
  let a=textureSampleLevel(extra,s,v.uv,0.).r;
  return vec4f(textureSampleLevel(t,s,v.uv,0.).rgb*a,a);
}
@fragment fn pbr(v:V)->@location(0) vec4f{
  let nr=textureSampleLevel(t,s,v.uv,0.).rg;
  let ar=textureSampleLevel(extra,s,v.uv,0.).rg;
  return vec4f(nr,ar.g,ar.r);
}
@fragment fn wall(v:V)->@location(0) vec4f{return vec4f(textureSampleLevel(t,s,v.uv,0.).rg,.82,1.);}
@fragment fn flat(v:V)->@location(0) vec4f{return vec4f(.5,.5,.87,1.);}
`
export async function textures(gpu,pack,progress=()=>{}){
  const {device,tex,group,layout,pipelineLayout}=gpu
  const module=await gpu.shader('Material packing + mipmaps',packingCode)
  const frag=GPUShaderStage.FRAGMENT
  const bind=layout('Atlas input',[[frag,'float'],[frag,'float'],[frag,'filtering']])
  const pipeline=pipelineLayout(bind)
  const copy=GPUTextureUsage.COPY_DST, linear='rgba8unorm', srgb='rgba8unorm-srgb'
  const trilinear=device.createSampler({label:'Material filtering',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:4,addressModeU:'repeat',addressModeV:'repeat'})
  const filter=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})
  const skySampler=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat'})
  const traits=['expressionA','expressionB']
  // Painted cotton and a relief matched to its woven fields.
  pack.textures[46]='art/dye.webp'
  ;(pack.details??={})[38]='art/trace_dye.webp'
  // Willow cutouts use premultiplied linear filtering, including mips.
  pack.textures[45]='art/willow.webp'
  ;(pack.details??={})[37]='art/willow_blade.webp'
  const colors=Math.max(44,41+traits.length,27+scans.length,...Object.keys(pack.textures).map(i=>+i+1))
  const details=pack.details||{}
  const layers=Math.max(37,24+traits.length,10+scans.length,...Object.keys(details).map(i=>+i+1))
  const size=/^(high|ultra)$/.test(new URLSearchParams(globalThis.location?.search).get('quality'))?1536:1024
  const material=tex('Pigments',size,size,srgb,0,colors+2,11)
  // Terrain occupies four padded angular sectors and one stand of
  // trees. Place them under the last four shared material layers so
  // the existing indices and atlas filtering do not change.
  const geomorphology=Math.max(chartDepth,layers)+2
  const physical=tex('Normal, roughness and occlusion',1024,1024,linear,copy,geomorphology+9,11)
  await uploadCharts(device,physical,expand,layers)
  const jobs=new Map(),pipes=new Map()
  const imageTexture=(name,format)=>{
    if(!jobs.has(name))jobs.set(name,load(name).then(img=>{
      const target=tex(name,img.width,img.height,format,copy)
      device.queue.copyExternalImageToTexture({source:img},{texture:target},[img.width,img.height])
      img.close()
      return target
    }))
    return jobs.get(name)
  }
  const encoder=()=>device.createCommandEncoder({label:'Prepare texture array'})
  let cmd=encoder()
  function render(dest,layer,level,src,entryPoint='copy',extra=src){
    const format=dest.format,key=entryPoint+format
    if(!pipes.has(key))pipes.set(key,device.createRenderPipeline({label:'Pack '+key,layout:pipeline,
      vertex:{module,entryPoint:'screen'},fragment:{module,entryPoint,targets:[{format}]}}))
    const dst=dest.createView({dimension:'2d',baseMipLevel:level,mipLevelCount:1,baseArrayLayer:layer,arrayLayerCount:1})
    const pass=cmd.beginRenderPass({colorAttachments:[{view:dst,loadOp:'clear',storeOp:'store'}]})
    pass.setPipeline(pipes.get(key))
    pass.setBindGroup(0,group(key,bind,[src,extra,filter]))
    pass.draw(3);pass.end()
    return dst
  }
  function layer(target,i,a,kind='copy',b=a){
    let prev=render(target,i,0,a,kind,b)
    for(let k=1;k<target.mipLevelCount;k++)prev=render(target,i,k,prev)
  }
  const fallback=tex('Blank',1,1,linear)
  // Timber lives above both the district art and the local irradiance
  // fields. The same shader addresses the last layer on every map.
  const physicalPlate=async (path,tag,i)=>{
    const bytes=new Uint8Array(await expand(path))
    if(bytes.length!==4194304)throw Error('Invalid surface layer '+path)
    const plate=tex(tag,1024,1024,linear,copy)
    device.queue.writeTexture({texture:plate},bytes,{bytesPerRow:4096},[1024,1024,1])
    jobs.set(path,Promise.resolve(plate))
    layer(physical,geomorphology+5+i,plate)
  }
  const jobs2=[
    ()=>physicalPlate('art/market_depth.bin.gz','Reed, harvest, clay and split timber',-6),
    ...[0,1,2,3].map(page=>()=>physicalPlate('art/watershed'+page+'.bin.gz','Valley catchment '+page,page-5)),
    ()=>physicalPlate('art/pinar.bin.gz','Pine and juniper cover',-1),
    ()=>physicalPlate('art/skinpaths.bin.gz','Skin paths and curvature',0),
    ()=>physicalPlate('art/cuticle.bin.gz','Leaf epidermis',1),
    ()=>physicalPlate('art/aggregate.bin.gz','Aggregate at 625 microns',2),
    async()=>{
    // Isolate the raised wall from flux charts. Timber remains last
    // in both arrays, keeping the common slots stable across cities.
    layer(material,colors,await imageTexture('art/impasto.webp',srgb))
    layer(physical,geomorphology-2,await imageTexture('art/trace_impasto.webp',linear))
  },async()=>{
    layer(material,colors+1,await imageTexture('art/timber.webp',srgb))
    layer(physical,geomorphology+8,await imageTexture('art/trace_timber.webp',linear))
  },async()=>layer(physical,36,await imageTexture('art/trace_lime.webp',linear)),
    async()=>layer(physical,34,await imageTexture('art/trace_burnish.webp',linear)),
    async()=>layer(physical,33,await imageTexture('art/trace_canopy.webp',linear)),async()=>{
    layer(material,43,await imageTexture('art/lajas.webp',srgb))
    layer(physical,26,await imageTexture('art/trace_lajas.webp',linear))
  },...traits.map((name,i)=>async()=>{
    layer(material,41+i,await imageTexture('art/'+name+'.webp',srgb))
    layer(physical,24+i,await imageTexture('art/trace_'+name+'.webp',linear))
  }),...scans.map((name,i)=>async()=>{
    const [albedo,normal,arm]=await Promise.all(['diff','nor_gl','arm'].map((suffix,x)=>
      imageTexture('env/'+name+'_'+suffix+'.webp',x===0?srgb:linear)))
    layer(material,27+i,albedo)
    layer(physical,10+i,normal,'pbr',arm)
  }),...images.map((name,i)=>async()=>{
    const first=name?await imageTexture(source(name),srgb):fallback
    layer(material,i,first,name?'copy':'white')
    if(i===surf.grass||!name)layer(physical,i,fallback,'flat')
    else if(i===surf.wear)layer(physical,i,await imageTexture(source('plastered_stone_wall_nor_gl'),linear),'wall')
    else{
      const [normal,arm]=await Promise.all(['_nor_gl','_arm'].map(suffix=>imageTexture(source(name+suffix),linear)))
      layer(physical,i,normal,'pbr',arm)
    }
  }), ...Object.entries(details).map(([i,path])=>async()=>layer(physical,Number(i),await imageTexture(path,linear))),
  ...Object.entries(pack.textures).map(([i,path])=>async()=>layer(material,Number(i),await imageTexture(path,srgb),(+i===surf.canopy||+i===45||+i===48||+i===49)?'foliage':'copy')),
    async()=>{
      layer(material,surf.bark,await imageTexture(source('bark_willow_diff'),srgb))
      layer(physical,9,await imageTexture(source('bark_willow_nor_gl'),linear),'pbr',await imageTexture(source('bark_willow_arm'),linear))
    },
    async()=>layer(material,surf.blade,await imageTexture(source('island_tree_03_leaves_diff'),srgb),'mask',await imageTexture(source('island_tree_03_leaves_alpha'),linear))]
  // Several decodes can overlap. Keep the transient image memory bounded.
  const batch=readAhead?4:2
  const byteCounts=[]
  for(let i=0;i<jobs2.length;i+=batch){
    await Promise.all(jobs2.slice(i,i+batch).map(work=>work()))
    device.queue.submit([cmd.finish()])
    let size=0
    for(const task of jobs.values()){
      const t=await task
      size+=t.width*t.height*4
      t.destroy()
    }
    byteCounts.push(size)
    jobs.clear()
    await device.queue.onSubmittedWorkDone()
    progress(.85*Math.min(1,(i+batch)/jobs2.length))
    cmd=encoder()
  }
  const img=await load(source('sky'))
  gpu.info.uploads={batches:byteCounts.length,maxBytes:Math.max(...byteCounts),sourceBytes:byteCounts.reduce((a,b)=>a+b,0),skyBytes:img.width*img.height*4}
  const sky=tex('Dawn panorama',img.width,img.height,srgb,copy,1,10)
  device.queue.copyExternalImageToTexture({source:img},{texture:sky},[img.width,img.height])
  img.close()
  if(sky.width<8192||sky.height<4096)throw Error('Sky and light maps do not fit the panorama')
  // Illuminate the condensate at the actual elevation and azimuth.
  // In daylight the upper left of the photographic atlas is the
  // Kloofendal HDR survey. No extra sampler, bind slot or resident texture.
  if(sunlight(globalThis.location?.search)[1]>.6){
    const probe=await expand('art/kloof.bin.gz')
    if(probe.byteLength!==4100*1028*4)throw Error('Incomplete upper hemisphere')
    device.queue.writeTexture({texture:sky},probe,{bytesPerRow:4100*4},[4100,1028])
  }else retire('art/kloof.bin.gz')
  const mass=await expand('art/convection.bin.gz')
  const {weather:cumulus,release}=await weatherLight(gpu,cmd,sky,mass,2.901)
  const detail=await expand('art/entrainment.bin.gz')
  if(detail.byteLength!==96**3*4)throw Error('Incomplete fine eddy field')
  const eddies=device.createTexture({label:'Subcell rotation',dimension:'3d',size:[96,96,96],
    format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|copy})
  device.queue.writeTexture({texture:eddies},detail,{bytesPerRow:384,rowsPerImage:96},[96,96,96])
  let src=sky.createView({baseMipLevel:0,mipLevelCount:1})
  for(let m=1;m<sky.mipLevelCount;m++)src=render(sky,0,m,src)
  device.queue.submit([cmd.finish()])
  fallback.destroy()
  release()
  await device.queue.onSubmittedWorkDone()
  progress(1)
  return {material,physical,sky,cumulus,eddies,trilinear,filter,skySampler}
}
