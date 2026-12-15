import {roofwork} from './scenery/rooftops.mjs'
import {reeds as thatch} from './scenery/zacate.mjs'
import {remnants} from './scenery/remnants.mjs'
import {housework} from './scenery/housework.mjs'
import {supportSamples,terminalSamples} from './raptor/support.mjs'
import {tarsi} from './raptor/tarsi.mjs'
import {pinions,mantle,rectrices} from './raptor/pennon.mjs'
import {remiges} from './raptor/remiges.mjs'
import {transfer,opacityMask} from './lights/bake.mjs'
import {portrait} from './raptor/portrait.mjs'
import {down} from './raptor/coat.mjs'
import {fringe} from './scenery/fringe.mjs'
import {forest,forestLayers} from './scenery/canopy.mjs'
import {writePerformance} from './people/dialogue.mjs'
import {company} from './people/ensemble.mjs'
import {shapes} from "./scenery/shapes.mjs"
// Build-only authoring tools. No scene graph or rendering library ships
// with the WebGPU application. The streams have native GPU vertex layouts.
import {mkdirSync, writeFileSync, readFileSync, renameSync, existsSync} from 'node:fs'
import {looseLeaves} from './scenery/loose.mjs'
import {districtArt} from './scenery/district.mjs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createCanvas, Image} from '@napi-rs/canvas'
import * as T from 'three'
import {stall,textiles} from '../src/life.js'
import {Kit,atlas,accessories,roofKits,householdKits,plantBeds} from '../src/homes.js'
import {makeAtlas,lowBush,reeds} from '../src/groves.js'
import {maguey,bankSoil} from './scenery/pencas.mjs'
import {asset} from '../src/quays.js'
import library from '../src/waterfront-data.js'
import {createPrecinct} from '../src/precinct.js'
import {waterbirds} from '../src/waterbirds.js'
import {surf,role,STRIDE,pigmentSlot} from '../src/native/materials.js'

const study=process.argv.find(a=>a.startsWith('--study='))?.slice(8)
if(study!==undefined&&!/^[a-z0-9_-]+$/i.test(study))throw Error('Invalid study label')
const dir=study?'output/focus/experiments/'+study+'/':process.argv.includes('--trial')?'output/sculpt/trial/':'public/art/'
mkdirSync(dir,{recursive:true})
globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.window={localScenery:new Proxy({},{get:(_,key)=>'public/env/'+key+'.jpg'})}
globalThis.Image=Image
T.TextureLoader.prototype.load=function(path){const t = new T.Texture();t.name=path;return t}
const textures={},details={}
function paint(id,map,quality=95) {
  const name=Object.keys(surf).find(key=>surf[key]===id)+'.webp'
  opacityMask(id,map.image)
  const raw=map.image.toBuffer('image/webp',quality)
  writeFileSync(dir+name,raw)
  const slot=pigmentSlot(id)
  textures[slot]='art/'+name
  if(map.relief&&id!==surf.canopy){
    const physical='trace_'+name
    writeFileSync(dir+physical,map.relief.toBuffer('image/webp',97))
    details[id===surf.plumage?32:id===surf.down?35:id>=surf.face0&&id<=surf.face3?28+id-surf.face0:slot-17]='art/'+physical
  }
}
const vertices=[],elements=[],models={}, temple=[],solids=[],smoke=[]
let nv=0,ne=0
function mesh(name,g,material,behavior=role.stone,settings={}) {
  if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  if(!g.attributes.normal)g.computeVertexNormals()
  const {position:p,normal:n,uv,color:c,joint,surface,skinIndex,skinWeight,edgeDistance,apex,wing}=g.attributes
  const v=Buffer.alloc(p.count*STRIDE)
  const tint=settings.gain||1
  const col=x=>Math.round(Math.min(1,Math.sqrt(Math.max(0,x*tint)*.25))*255)
  const sn=x=>Math.round(Math.max(-1,Math.min(1,x))*127)
  let min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9]
  for(let i=0,k=0;i<p.count;i++,k+=STRIDE){
    for(let a=0;a<3;a++) {
      const x=p.array[3*i+a]
      if(!Number.isFinite(x))throw new Error('invalid position '+name)
      min[a]=Math.min(min[a],x);max[a]=Math.max(max[a],x)
      v.writeFloatLE(x,k+a*4)
      v.writeInt8(sn(n.array[3*i+a]),k+12+a)
      v[k+24+a]=col(c?c.array[3*i+a]:1)
    }
    v.writeFloatLE(uv?.getX(i)??0,k+16)
    v.writeFloatLE(1-(uv?.getY(i)??1),k+20)
    v[k+27]=g.attributes.layer?.getX(i)??material
    if(g.attributes.dye)v.writeInt8(sn(g.attributes.dye.getX(i)),k+15)
    if(g.attributes.influences){
      for(let a=0;a<4;a++)v.writeInt16LE(g.attributes.influences.array[4*i+a],k+28+2*a)
      continue
    }
    // Two influence indices and an interpolation weight for skinned assets.
    // For domestic props and the market, these carry pose/material selectors.
    const idx=settings.bone??0
    const j0=joint?.getX(i)??wing?.getX(i)??((skinIndex?.getX(i)??0)+idx)
    const j1=joint?.getY(i)??surface?.getX(i)??((skinIndex?.getY(i)??0)+idx)
    v.writeInt16LE(j0,k+28);v.writeInt16LE(j1,k+30)
    v.writeInt16LE(Math.round((skinWeight?.getY(i)??surface?.getY(i)??apex?.getX(i)??0)*16384),k+32)
    v.writeInt16LE(g.attributes.cluster?.getX(i)??(settings.tag||0),k+34)
    for(let a=0;a<4;a++)v[k+36+a]=edgeDistance?Math.round(Math.min(1,Math.max(0,edgeDistance.array[4*i+a]/1.5))*255):255
  }
  if(name in models)throw new Error('duplicate model '+name)
  const indices=Uint32Array.from(g.index.array)
  const info=models[name]={nv:p.count,ne:indices.length,v:nv,e:ne,material,behavior,min,max}
  if(g.userData.grids)info.grids=g.userData.grids
  if(g.userData.clefts)info.clefts=g.userData.clefts
  if(g.userData.bases)info.bases=g.userData.bases
  if(g.userData.drapes)info.drapes=g.userData.drapes
  vertices.push(v);elements.push(Buffer.from(indices.buffer))
  nv+=p.count;ne+=indices.length
  if(process.env.VERBOSE)console.log(name,info.nv,info.ne/3)
  return name
}

// Rebuild only the closest shoots. Keep every other mesh and its
// ordering byte-for-byte. This includes the wood and spray centres used
// by the collision code. A normal full bake uses the same generator.
const houses=process.argv.includes('--roofwork')
const pencas=process.argv.includes('--pencas')
if(pencas&&!study)throw Error('Use --study=label for an isolated maguey replacement')
const secondary=process.argv.includes('--branches')
const tailors=process.argv.includes('--tailor')
const lastPass=process.argv.includes('--finishing')
const plumage=process.argv.includes('--plumage')
// Isolate the actors and every associated motion key from scenery.
if(process.argv.includes('--cast')){
  if(!study)throw Error('--cast needs --study=label')
  const performers=await company(mesh,paint,{dir,geometryOnly:process.argv.includes('--reuse-cloth')})
  transfer(Object.keys(models),vertices,elements)
  writePerformance(dir)
  writeLibrary({version:1,nv,ne,models,textures,details,performers})
  process.exit(0)
}
// A five-mesh study avoids copying the entire city into each feather
// trial. The earlier --fit-joint also selects a different rest pose.
if(process.argv.includes('--fit-joint')||process.argv.includes('--bird-only')){
  if(!study||!plumage)throw Error('Use --plumage --study=label for a bird study')
  raptor()
  transfer(Object.keys(models),vertices,elements)
  writeLibrary({version:1,nv,ne,models,textures,details})
  process.exit(0)
}
if(process.argv.includes('--leaflets')||secondary||tailors||lastPass||plumage||houses||pencas){
  const base=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
  const size=base.readUInt32LE(),start=(size+7)&~3
  const source=JSON.parse(base.toString('utf8',4,4+size))
  const wardrobe=new Map()
  if(tailors||plumage){
    Object.assign(textures,source.textures)
    Object.assign(details,source.details)
    if(plumage)raptor()
    else source.performers=await company(mesh,paint,{dir})
    source.textures=textures
    source.details=details
    transfer(Object.keys(models),vertices,elements)
    for(const [i,name] of Object.keys(models).entries()){
      wardrobe.set(name,[models[name],vertices[i],elements[i]])
      delete models[name]
    }
    vertices.length=elements.length=nv=ne=0
  }
  for(const [name,m] of Object.entries(source.models)){
    if(pencas&&name==='bankSoil')continue
    if(pencas&&name==='maguey'){
      mesh(name,maguey(),surf.plain,role.branches)
      continue
    }
    if(wardrobe.has(name)){
      const [entry,v,e]=wardrobe.get(name)
      models[name]={...entry,v:nv,e:ne}
      vertices.push(v);elements.push(e)
      nv+=entry.nv;ne+=entry.ne
      wardrobe.delete(name)
      continue
    }
    if(houses&&(name.startsWith('yard_')||/^(?:eave|ends)\dL?$/.test(name)))continue
    if(lastPass&&(name.startsWith('windfall')||name.startsWith('terrace_lot')||name.startsWith('trade_drift')))continue
    const capture=!houses&&!lastPass&&!tailors&&!plumage&&!pencas&&name.match(secondary?/^crown([0-5])([34])$/:/^crown([0-5])(4)$/)
    if(capture){
      const type=Number(capture[1])
      const level=Number(capture[2])
      const layer=forestLayers(type)[level]
      if(layer.p.length===0)throw Error('No near shoots for '+name)
      mesh(name,layer.bake(),level===3?surf.canopy:surf.blade,role.canopy)
      continue
    }
    models[name]={...m,v:nv,e:ne}
    const loc=start+m.v*STRIDE,indices=start+source.nv*STRIDE+4*m.e
    vertices.push(base.subarray(loc,loc+m.nv*STRIDE))
    elements.push(base.subarray(indices,indices+m.ne*4))
    nv+=m.nv;ne+=m.ne
  }
  if(wardrobe.size)throw Error('Unmatched meshes '+[...wardrobe.keys()].join(', '))
  if(lastPass){
    const detail=vertices.length
    looseLeaves(mesh)
    housework(mesh)
    remnants(mesh)
    transfer(Object.keys(models).slice(detail),vertices.slice(detail),elements.slice(detail),true)
  }
  if(houses){
    const detail=vertices.length
    for(let i=0;i<3;i++)thatch(mesh,i)
    roofwork(mesh)
    transfer(Object.keys(models).slice(detail),vertices.slice(detail),elements.slice(detail),true)
  }
  if(tailors)writePerformance(dir)
  if(pencas)mesh('bankSoil',bankSoil(),surf.earth)
  writeLibrary({...source,nv,ne,models})
  process.exit(0)
}

function raptor(){
  // Bind indices are fixed across takes. WGSL skins these for every view.
  const springs=[]
  remiges(paint)
  down(paint)
  for(const [geometry,name,bone] of [[mantle(springs),'mantle',0],[pinions(springs),'wings',1],[tarsi(),'feet',0],
    [portrait(),'head',57],[rectrices(springs),'tail',58]]){
    mesh(name,geometry,surf.plumage,role.bird,{bone})
    // Locate the actual end of every digit after left/right variation
    // and moult. The game uses these points after bending the primaries.
    if(['tail','feet','head'].includes(name)){
      const support=name==='head'?portrait(true):name==='tail'?rectrices([],true):geometry
      const {position,skinIndex,skinWeight}=support.attributes
      models.wings[name]=terminalSamples(position,skinIndex,skinWeight,bone)
    }
    if(name==='wings'){
      // Sample the original structural stations before pliable margins
      // and individual barb damage. Refining the visible surface should
      // leave flight, water and obstacle probes at their old bindings.
      const structure=pinions([],true)
      const {position:p,skinIndex,skinWeight}=structure.attributes
      const tips=Array.from({length:14},()=>[0,0,0])
      for(let i=0;i<p.count;i++){
        const digit=skinIndex.getY(i)%25-18
        if(digit<0||skinWeight.getY(i)<.999)continue
        const x=p.getX(i),k=digit+(x>0?7:0)
        if(Math.abs(x)>Math.abs(tips[k][0]))tips[k]=[x,p.getY(i),p.getZ(i)]
      }
      if(tips.some(([x])=>Math.abs(x)<.96))throw Error('Missing primary tip')
      models[name].springs=springs
      models[name].shafts=geometry.userData.shafts
      models[name].tips=tips
      models[name].contact=supportSamples(structure)
    }
  }
}

// Iteration option. Reuse the already baked first part of the geometry
// stream. Everything after the city marker is replaced on each pass.
const carved=[]
let performers,props
const dresser=process.argv.includes('--people')
const bird=process.argv.includes('--eagle')
if(process.argv.includes('--district')||dresser||bird){
  const base=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
  const size=base.readUInt32LE(),start=(size+7)&~3
  const source=JSON.parse(base.toString('utf8',4,4+size))
  const names=Object.keys(source.models)
  performers=source.performers;props=source.props
  const rebuild=new Set(source.temple.map(([name])=>name))
  Object.assign(textures,source.textures)
  Object.assign(details,source.details)
  if(bird){
    raptor()
    transfer(Object.keys(models),vertices,elements)
  }
  for(const name of names.slice(0,source.district??names.length)){
    if(bird&&source.models[name].behavior===role.bird)continue
    const m=source.models[name]
    if(rebuild.has(name)||name.startsWith('dugout')||dresser&&name.startsWith('actor'))continue
    models[name]={...m,v:nv,e:ne}
    const loc=start+m.v*STRIDE,indices=start+source.nv*STRIDE+4*m.e
    vertices.push(base.subarray(loc,loc+m.nv*STRIDE))
    elements.push(base.subarray(indices,indices+m.ne*4))
    nv+=m.nv;ne+=m.ne
  }
  if(dresser){
    const start=vertices.length
    performers=await company(mesh,paint,{dir})
    transfer(Object.keys(models).slice(start),vertices.slice(start),elements.slice(start))
  }
}else{
raptor()
paint(surf.cotton,textiles())
for(let k=0;k<5;k++)for(let l=0;l<2;l++)mesh('stall'+k+l,stall(k,!l),surf.cotton,role.goods,{tag:k})
const ducks=new T.Group()
waterbirds(ducks,{islands:[]})
mesh('gull',ducks.children[0].geometry,surf.plain,role.gull)
paint(surf.home,atlas())
const keys={}
function register(label,range,build){
  const g=new Kit()
  build(g)
  const name=label+(keys[label]=(keys[label]??-1)+1)
  mesh(name,g.finish(),surf.home,role.cloth)
  return name
}
props={...accessories(register),...roofKits(register),...householdKits(register)}
plantBeds(register,[])
paint(surf.leaf,makeAtlas(),95)
mesh('shrub',lowBush(),surf.leaf,role.branches)
mesh('tule',reeds(),surf.leaf,role.branches)
mesh('maguey',maguey(),surf.plain,role.branches)
mesh('pad',new T.CircleGeometry(1,12,0,5.8).rotateX(-Math.PI/2),surf.plain,role.branches)
for(const [name,data] of Object.entries(library)){
  const rock=name.startsWith('Basalt')
  mesh(name,asset(data,rock),rock?surf.basalt:surf.timber)
}
mesh('race',new T.TorusGeometry(1,.018,8,96),surf.ring)
mesh('race2',new T.TorusGeometry(1.047,.005,5,96),surf.ring)
shapes(mesh)
performers=await company(mesh,paint,{dir})
await forest(mesh,paint)
props.trunks=fringe(mesh)
transfer(Object.keys(models),vertices,elements)
}
function mainPrecinct(){
  const precinct=new T.Group()
  createPrecinct(precinct,(...b)=>solids.push(b),{
    head(p,yaw,k,c){carved.push(['head',p,yaw,k,c])}
  })
  let banner=0
  for(const obj of precinct.children[0].children){
    const g=obj.geometry, map=obj.material.map
    if(!g)continue
    if(obj.name==='Cotton banners'){
      const id=banner?surf.jade:surf.ochre
      const model=mesh('pendant'+banner++,g,id,role.banner)
      paint(id,map)
      for(let i=0;i<obj.count;i++){
        const m=Array.from(obj.instanceMatrix.array.slice(i*16,i*16+16))
        temple.push([model,m,g.attributes.phase.array[i]])
      }
    }else if(obj.name==='Painted cornices'){
      paint(surf.fret,map)
      temple.push([mesh(obj.name,g,surf.fret)])
    }else if(obj.name==='Burnished stucco'||obj.name==='Woven reeds'||obj.name==='Grand stairways'||obj.name==='Stonework'){
      const id=({'Burnished stucco':surf.lime,'Woven reeds':surf.reed,'Grand stairways':surf.steps,'Stonework':surf.basalt})[obj.name]
      temple.push([mesh(obj.name,g,id)])
    }else if(g.attributes.offset&&g.attributes.seed){
      const v=g.attributes.offset.array
      for(let i=0;i<v.length;i+=4*23)smoke.push(Array.from(v.slice(i,i+4)))
    }
  }
}
mainPrecinct()
const district=vertices.length
const repaint=!bird&&!dresser&&!process.argv.includes('--district')||process.argv.includes('--paint')
const missing=id=>repaint||!textures[pigmentSlot(id)]||!existsSync(dir+textures[pigmentSlot(id)].slice(4))
await districtArt(mesh,paint,missing)
transfer(Object.keys(models).slice(district),vertices.slice(district),elements.slice(district),true)
mesh('bankSoil',bankSoil(),surf.earth)
const header={district,performers,version:1,nv,ne,models,props,temple,carved,solids,smoke,textures,details}
writePerformance(dir)
writeLibrary(header)
console.log('Sacred precinct',temple.length,'elements,',solids.length,'colliders,',smoke.length,'incense burners.')

function writeLibrary(header){
  const json=Buffer.from(JSON.stringify(header))
  const info=Buffer.alloc(Math.ceil((json.length+4)/4)*4)
  info.writeUInt32LE(json.length);json.copy(info,4)
  const output=Buffer.concat([info,...vertices,...elements])
  const gz=gzipSync(output,{level:6})
  writeFileSync(dir+'sculpt.bin.gz.part',gz)
  renameSync(dir+'sculpt.bin.gz.part',dir+'sculpt.bin.gz')
  console.log('Art library',Object.keys(models).length,'meshes',nv,'vertices',ne/3,'triangles',Math.round(gz.length/1024),'KiB.')
}
