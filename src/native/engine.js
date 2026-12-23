import {skySurvey} from './sky-cache.js'
import {waterContact} from './water-contact.js'
import {lakeSpectrum} from './lake-spectrum.js'
import {prepareWind,windAndDepth} from './lee.js'
import {prepareActors} from './company.js'
import {sunReturn} from './sun-return.js'
import {convection} from './convection.js'
import {climate} from './climate.js'
import {bendHistory} from './boughs.js'
import quillCode from './shaders/ruffle.wgsl?raw'
import recoveryCode from './shaders/recovery.wgsl?raw'
import {smooth,V3} from './math.js'
import {portals,metropolis} from '../rift/city.js'
import clothCode from './shaders/fabric.wgsl?raw'
import buoyancy from './shaders/buoyancy.wgsl?raw'
import {waterline} from './swell.js'
import likenessCode from './shaders/likeness.wgsl?raw'
import {wetting} from './dew.js'
import {prepareRefocus,refocus} from './refocus.js'
import depthFieldCode from './shaders/depth-field.wgsl?raw'
import {waterMask} from './water-mask.js'
import {patina} from './traces.js'
import {footlights} from './grounding.js'
import {transport,boundaries} from './transport.js'
import {incident,compass,sunlight} from './surface-light.js'
import pathCode from './shaders/surface-light.wgsl?raw'
import compassCode from './shaders/compass.wgsl?raw'
import {gravityWaves} from './wakes.js'
import {bladeContact} from './blade.js'
import {canal,canalWGSL} from './canal.js'
import {bathymetry} from './bathymetry.js'
import {mat4,vec3} from 'gl-matrix'
import {STRIDE} from './materials.js'
import {profiler} from './device.js'
import {indirect,visibleGeometry, EYE,MIRROR,WORLD,DISTRICT,NEAR,PLUME,ROOFS,HIGHLANDS} from './scene.js'
import {splitLight} from './split-light.js'
import splitCode from './shaders/split-light.wgsl?raw'
import {visibilityBuffer} from './visibility-buffer.js'
import visibilityCode from './shaders/visibility-buffer.wgsl?raw'
import cullCode from './shaders/cull.wgsl?raw'
import boatCode from './shaders/oar.wgsl?raw'
import flowCode from './shaders/passers.wgsl?raw'
import actorCode from './shaders/actors.wgsl?raw'
import {dust} from './footdust.js'
import kitchenCode from './shaders/cooking.wgsl?raw'
import {millCode} from './ranges.js'
import tradeCode from './shaders/trade.wgsl?raw'
import frameHeader from './shaders/frame.wgsl?raw'
import skyIrradiance from './shaders/skydome.wgsl?raw'
import dyersCode from './shaders/dyers.wgsl?raw'
import rigCode from './shaders/rig.wgsl?raw'
import featherCode from './shaders/feather.wgsl?raw'
import relayCode from './shaders/relay.wgsl?raw'
import {roomCode,openRoomCode,chartFloats,writeCharts} from './room-flux.js'
import sunlightCode from './shaders/light.wgsl?raw'
import highlandCode from './shaders/uplands.wgsl?raw'
import terradoCode from './shaders/terrado.wgsl?raw'
import pavingCode from './shaders/lajas.wgsl?raw'
import clipping from './shaders/clipped.wgsl?raw'
import alphaCode from './shaders/coverage.wgsl?raw'
import colorCode from './shaders/world.wgsl?raw'
import portableCode from './shaders/portable.wgsl?raw'
import {surfaceChoice,launchSurfaces,pipelineCompiler,rendererPreparation} from './surface-launch.js'
import skyCode from './shaders/skylight.wgsl?raw'
import lakeOptics from './shaders/lake-optics.wgsl?raw'
import waterCode from './shaders/water.wgsl?raw'
import immersionCode from './shaders/immersion.wgsl?raw'
import bedCode from './shaders/lake-floor.wgsl?raw'
import shoalCode from './shaders/lake-life.wgsl?raw'
import fishCode from './shaders/silversides.wgsl?raw'
import {silverFish,shoalLayout} from './silversides.js'
import {atmosphere,lamps} from './weather.js'
import {cameraSpray} from './bow-spray.js'
import {cinema} from './composite.js'
import {lakeReflection} from './lake-filter.js'
import {driftingLeaves,surfaceLitterCode} from './drifting-leaves.js'

import {sunBank} from './sun-bank.js'
const sun=sunlight(globalThis.location?.search)
// The water and cloud passes cannot see buildings from their inside.
// Keep their original uniform prefix, as in the depth-only passes.
const frameCode=frameHeader+skyIrradiance
const wetLight=boundaries+pathCode+compassCode+openRoomCode+sunlightCode
const lightCode=boundaries+pathCode+compassCode+roomCode+sunlightCode
const {max,min,round,abs}=Math
const quad={vertex:'full'}
const attributes=[{arrayStride:STRIDE,attributes:[
  {shaderLocation:0,offset:0,format:'float32x3'},
  {shaderLocation:1,offset:12,format:'snorm8x4'},
  {shaderLocation:2,offset:16,format:'float32x2'},
  {shaderLocation:3,offset:24,format:'unorm8x4'},
  {shaderLocation:4,offset:28,format:'sint16x4'},
  {shaderLocation:5,offset:36,format:'unorm8x4'}
]}]
const depthFormat='depth32float'
const writing={format:depthFormat,depthWriteEnabled:true,depthCompare:'less'}
const reversed={...writing,depthCompare:'greater'}
const background={...reversed,depthWriteEnabled:false,depthCompare:'greater-equal'}
const hdr={format:'rgba16float'},vectors={format:'rgba16float'}
const clear=texture=>({view:texture.createView({mipLevelCount:1}),loadOp:'clear',storeOp:'store'})
const clearDepth=(texture,depthClearValue=1)=>({view:texture instanceof GPUTexture?texture.createView():texture,depthClearValue,depthLoadOp:'clear',depthStoreOp:'store'})
const wetSun=vec3.fromValues(.75019*sun[0],Math.sqrt(1-.75019**2*(1-sun[1]**2)),.75019*sun[2])
function sunClip(center,half,range,pixels,light=sun){
  const m=mat4.create(),p=mat4.create(),eye=vec3.scaleAndAdd(vec3.create(),center,light,range)
  mat4.lookAt(m,eye,center,[0,1,0])
  // Quantize only the coordinates on the light's image plane. Depth remains
  // continuous when the camera is banking or gaining altitude.
  const step=2*half/pixels
  for(const i of [12,13])m[i]=round(m[i]/step)*step
  mat4.orthoZO(p,-half,half,-half,half,0,range*2)
  return mat4.multiply(m,p,m)
}

// Generate identical modules for play and offline validation. Both
// resource limits can be compiled without building the city.
export function surfacePrograms(compact,clip,late=false,materials='full'){
  // In the compact layout only hull wetness moves to vertex frequency.
  // All lake pixels still trace the same moving wave field.
  const meniscus=compact?
    'fn hullEdge(v:Placed)->f32{return waves(v.p.xz,distance(f.eye.xyz,v.p)).z;} fn hullLine(v:VS,d:f32)->f32{return v.rim.x;}' :
    'fn hullEdge(v:Placed)->f32{return 0.;} fn hullLine(v:VS,d:f32)->f32{return waves(v.p.xz,d).z;}'
  const rig=likenessCode+dyersCode+rigCode+meniscus
  const shared=frameCode+canalWGSL+rig+lightCode+featherCode+highlandCode+pavingCode+terradoCode+alphaCode+immersionCode
  function materialCode(masked){
    if(materials==='split')return colorCode+splitCode
    if(materials!=='portable')return colorCode
    const start=colorCode.indexOf('fn shade('),end=colorCode.indexOf('struct Film {',start)
    if(start<0||end<start)throw Error('Missing material fragment boundary')
    const cover='fn portableCoverage(v:VS){'+(masked?'checkCoverage(v);':'')+'}\n'
    return colorCode.slice(0,start)+cover+portableCode+'\n'+colorCode.slice(end)
  }
  const prefix=materials==='portable'?'Portable · ':materials==='split'?'Split · ':''
  const modules=[
    [prefix+'Direct radiance, shadows and poses',shared+relayCode+'fn rejectPixel(a:bool){ if(a){discard;} }\n'+materialCode(true)],
    [prefix+'Opaque city',(clip?'enable clip_distances;\n':'')+shared+'fn rejectPixel(a:bool){}\n'+materialCode(false)+(clip?clipping:'')+(late?visibilityCode:'')],
    ['Sky visibility',frameCode+skyCode],
    ['Lake',frameCode+wetLight+canalWGSL+immersionCode+lakeOptics+waterCode+bedCode+shoalCode+fishCode+surfaceLitterCode(0)]
  ]
  return {rig,modules}
}

const builds=rendererPreparation(buildRenderer)
export const prepareRenderer=builds.prepare

export function renderer(gpu,scene,maps,camera,eagle,city,loading=()=>{}){
  return builds.start(gpu,{scene,maps,camera,eagle,city,loading})
}

async function bindCity(gpu,globals,geometryLayout,sceneReady){
  const programs=prepareActors(gpu,boatCode+likenessCode+actorCode+recoveryCode+tradeCode+millCode+kitchenCode,flowCode)
  const [{scene,maps,eagle,city,loading},actors]=await Promise.all([sceneReady,programs])
  gpu.info.preparation.scene=performance.now()
  const [radiance,lakeField,gravity]=await Promise.all([
    lakeReflection(gpu,maps.filter),
    canal(gpu,eagle,city,scene.pack.models.wings.tips,sun[1]),
    gravityWaves(gpu,city.boats)
  ])
  const shore=bathymetry(gpu,city)
  const surface={...waterline(gpu,lakeField.water,gravity,shore),buoyancy}
  loading('Stirring the crowds',.8)
  const draws=await indirect(gpu,scene,cullCode,actors,depthFieldCode,city.occluders,surface,clothCode,quillCode,geometryLayout)
  loading('Casting light and shadow',.853)
  gpu.info.preparation.crowds=performance.now()
  const [grounding,streets]=await Promise.all([
    footlights(gpu,globals,frameCode,draws.cast,scene),
    patina(gpu,city,scene)
  ])
  return {radiance,lakeField,gravity,shore,surface,draws,grounding,streets}
}

// Build the graphics programs while assets are on the wire. Only bind
// scene-dependent resources once the real world and texture maps exist.
async function buildRenderer(gpu,sceneReady){
  const {device,tex,buffer,layout,pipelineLayout,group,shader,info}=gpu
  const timers=profiler(gpu)
  const geometryLayout=visibleGeometry(gpu)
  const prep=info.preparation={start:performance.now(),pipelines:[]}
  const V=GPUShaderStage.VERTEX,F=GPUShaderStage.FRAGMENT,C=GPUShaderStage.COMPUTE
  const vf=V|F
  const array={viewDimension:'2d-array'}
  // Limit visibility to the stages that actually sample each resource.
  // Portable WebGPU guarantees 16 fragment textures. The water pipeline
  // spends four of those slots on reflected and transmitted colour/depth.
  const compact=device.limits.maxSampledTexturesPerShaderStage<20
  const waveStage=compact?V:vf
  const frameSlots=[[vf|C,'uniform'],[F,'float',array],[F,'float',array],[F,'filtering'],[F|C,'float'],[vf|C,'filtering'],
    [vf,'uniform'],[waveStage,'float'],[waveStage,'float'],[vf,'filtering'],[V,'float'],[waveStage,'float'],[F,'read-only-storage']]
  const globals=layout('Camera, time and art',frameSlots)
  const waterFrame=layout('Lake camera',frameSlots.map((entry,i)=>i===1||i===2?null:[4,7,8,10,11].includes(i)?[vf|C,'float']:[6,9].includes(i)?[vf|C,entry[1]]:entry))
  const field=[F,'float',{viewDimension:'3d'}]
  const sunSlots=[[F,'depth',array],[F,'depth'],[F,'depth'],[F,'depth'],[F,'comparison'],null,[F,'float'],[F,'filtering'],
    field,field,field,[F,'read-only-storage'],field,[F,'float'],[F,'float'],[F,'read-only-storage'],[F,'depth'],field,[F,'read-only-storage']]
  const direct=slots=>slots.map((entry,i)=>i<8||i===12||i===16?entry:null)
  const lakeLight=layout('Sun and sky visibility',direct(sunSlots))
  const light=layout('Sun, sky and indirect radiance',sunSlots)
  info.hullSamples=compact?'vertex':'fragment'
  const lake=layout('Planar reflection',[[F,'float'],[F,'depth'],[F,'float'],[F,'depth']])
  const skyLayout=layout('Horizon integration',[[C,'depth'],[C,'depth'],[C,'write-only',{format:'rgba16float'}]])
  const clip=device.features.has('clip-distances')
  const late=info.lighting==='late'?visibilityBuffer(gpu,globals,geometryLayout,light):null
  const query=globalThis.location?.search
  const preset=new URLSearchParams(query)
  const balanced=preset.get('quality')!=='high'&&preset.get('quality')!=='ultra'
  const choice=balanced&&!preset.has('materials')?'portable':surfaceChoice(info,query)
  const selectSplit=new URLSearchParams(query).get('materials')==='split'
  const initial=late?(choice==='portable'?choice:'full'):selectSplit?'split':choice
  // Reuse the district surface slot. The split pass already finished
  // evaluating that texture before it needs the incident-light chart.
  const cityOnly=slots=>slots.map((entry,i)=>i===14?null:entry)
  const solved=initial==='split'?layout('Light after materials',cityOnly(sunSlots)):null
  const stack=solved?splitLight(gpu,frameSlots,globals,geometryLayout,solved,lakeLight):null
  info.materials=initial
  const serial=new URLSearchParams(query).has('graphicsRetry')
  // Overlap independent shader builds on desktop D3D12. Keep the
  // existing conservative compiler limit and recovery path elsewhere.
  const width=info.platform==='Windows'&&navigator.hardwareConcurrency>=8?4:3
  const compile=pipelineCompiler(device,info,undefined,serial?1:width)
  const {rig,modules}=surfacePrograms(compact,clip,!!late,initial)
  const [world,solid,sky,water]=await Promise.all(modules.map(([name,source])=>shader(name,source)))
  prep.modules=performance.now()
  const depthLayout=pipelineLayout(globals,geometryLayout)
  const surfaceLayout=pipelineLayout(globals,geometryLayout,light)
  const lakeLayout=pipelineLayout(waterFrame,geometryLayout,lakeLight,lake)
  const skyboxLayout=pipelineLayout(globals)
  function pipeline(label,module,layout,vertex,entryPoint,targets,depthStencil,buffers){
    return compile({label,layout,vertex:{module,entryPoint:vertex,buffers},fragment:{module,entryPoint,targets},
      primitive:{topology:'triangle-list',cullMode:'none'},depthStencil})
  }
  const slope={...writing,depthBias:1,depthBiasSlopeScale:1.11,depthBiasClamp:.00063}
  const reflectedSun=new URLSearchParams(globalThis.location?.search).get('relay')!=='0'
  const fluxTargets=[{format:'r32uint'}]
  const directTargets=[hdr,vectors,{format:'rg32uint'},{format:'rg32uint'}]
  const reflectedTargets=[hdr]
  const lit={...reversed,depthWriteEnabled:false,depthCompare:'always'}
  const equal={...reversed,depthCompare:'equal',depthWriteEnabled:false}
  const surfaces=launchSurfaces(info,async materials=>{
    let city=world,stone=solid
    if(materials!==initial){
      const retry=surfacePrograms(compact,clip,!!late,materials).modules.slice(0,2)
      const pair=await Promise.all(retry.map(([name,source])=>shader(name,source)))
      city=pair[0];stone=pair[1]
    }
    const layered=materials==='split'
    const opaqueTargets=layered?stack.targets:late?.targets??directTargets
    const mirrorTargets=layered?stack.targets:late?.targets??reflectedTargets
    const selected=(label,vertex,opaque,entry,targets,depth=reversed)=>pipeline(label,late||opaque?stone:city,surfaceLayout,vertex,
      late?opaque?'recordSurface':'recordStrands':layered?'atlasPaint':entry,targets,depth,attributes)
    const cover=(label,targets)=>!late&&pipeline(label,stone,surfaceLayout,'vertex','fibreTest',
      targets.map(t=>({...t,writeMask:0})),reversed,attributes)
    const resolve=(entry,targets,hills=false)=>layered&&pipeline(entry,stone,hills?stack.highland:stack.config,'full',entry,targets,lit)
    const citySurface=selected('Sunlit city','vertex',false,'opaque',opaqueTargets)
    const strands=!late&&selected('Visible fibres','vertex',true,'opaque',opaqueTargets,equal)
    const stencil=cover('Fibre coverage',opaqueTargets)
    return {
      'Opaque city':selected('Opaque city','vertex',true,'opaque',opaqueTargets),
      'Opaque reflections':clip&&selected('Opaque reflections','clipToLake',true,'reflected',mirrorTargets),
      'Sunlit city':citySurface,
      'City mirror':layered?citySurface:selected('City mirror','vertex',false,'reflected',mirrorTargets),
      'Visible fibres':strands,
      'Sunlit fibre reflections':layered?strands:!late&&selected('Sunlit fibre reflections','vertex',true,'reflected',mirrorTargets,equal),
      'Fibre coverage':stencil,
      'Reflected fibre coverage':layered?stencil:cover('Reflected fibre coverage',mirrorTargets),
      'Resolve city':late&&pipeline('Resolve city',stone,late.config,'full','lightSurface',directTargets,lit),
      'Resolve mirror':late&&pipeline('Resolve mirror',stone,late.config,'full','lightReflection',reflectedTargets,lit),
      'Town light':resolve('lightTown',directTargets),
      'Wing light':resolve('lightWing',directTargets),
      'Highland light':resolve('lightHills',directTargets,true),
      'Town reflection':resolve('mirrorTown',reflectedTargets),
      'Wing reflection':resolve('mirrorWing',reflectedTargets),
      'Highland reflection':resolve('mirrorHills',reflectedTargets,true)
    }
  })
  const mix={operation:'add',srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'}
  const hazeColour={color:mix,alpha:{operation:'add',srcFactor:'zero',dstFactor:'one'}}
  const hazeVector={color:mix,alpha:{operation:'max',srcFactor:'one',dstFactor:'one'}}
  const [[earlyMain,earlyMirror,main,mirror,edgeLighting,lakeLighting,edgeMask,lakeMask,wideEye,wideMirror,...solvers],solidFlux,maskedFlux,earlyDepth,shadow,terrain,skybox,skyRef,waterPass,composite,air,fieldGI,resources,wind,environment,bounce,bedPass,waterGarden,schools,flotsam,portal,litter]=await Promise.all([
    surfaces,
    reflectedSun?pipeline('Diffuse reflectors',world,depthLayout,'sunlightVertex','sunSolid',fluxTargets,slope,attributes):null,
    reflectedSun?pipeline('Perforated reflectors',world,depthLayout,'sunlightVertex','sunCutout',fluxTargets,slope,attributes):null,
    compile({label:'Solid depth',layout:depthLayout,
      vertex:{module:solid,entryPoint:'depthOnly',buffers:attributes},depthStencil:slope}),
    pipeline('Shadow casting',world,depthLayout,'shadowVertex','shadowDepth',[],slope,attributes),
    pipeline('Height cache',world,depthLayout,'shadowVertex','shadowDepth',[],writing,attributes),
    pipeline('Sky',world,skyboxLayout,'full','sky',[hdr,vectors],background),
    pipeline('Mirrored sky',world,skyboxLayout,'full','mirrorSky',[hdr],background),
    pipeline('Lake Texcoco',water,lakeLayout,'lakeVertex','lake',[hdr,vectors],reversed),
    cinema(gpu,globals,frameCode,pipeline,timers,sceneReady),
    atmosphere(gpu,globals,lakeLight,frameCode,wetLight,pipeline,reversed,sceneReady),
    transport(gpu,globals,geometryLayout,attributes,frameCode+canalWGSL,rig,sceneReady),
    bindCity(gpu,globals,geometryLayout,sceneReady),
    prepareWind(gpu,globals,frameCode),
    Promise.all([
      climate(gpu,globals,frameCode,sceneReady),
      convection(gpu,globals,frameCode,sceneReady),
      lakeSpectrum(gpu,globals,frameCode,sceneReady),
      prepareRefocus(gpu,globals,frameCode)
    ]),
    device.createComputePipelineAsync({label:'Static sky + bounce',layout:pipelineLayout(globals,skyLayout),compute:{module:sky,entryPoint:'integrate'}}),
    pipeline('Lake bed',water,lakeLayout,'full','floorOfLake',[hdr,vectors],reversed),
    pipeline('Submerged roots',water,lakeLayout,'macrophyte','stipule',[hdr,vectors],reversed),
    pipeline('Canal silversides',water,lakeLayout,'shoalVertex','silverScale',[hdr,vectors],reversed,shoalLayout),
    pipeline('Waterborne flecks',water,lakeLayout,'marineSnow','fleck',
      [{...hdr,blend:hazeColour},{...vectors,blend:hazeVector}],{...reversed,depthWriteEnabled:false}),
    portals(gpu,globals),
    // The mirror format is settled once the material compiler (including
    // fallback) finishes. These pipelines need no island or texture data.
    surfaces.then(()=>{
      const mirror=(info.materials==='split'?stack:late)?.mirrorTargets
      return driftingLeaves(gpu,water,waterFrame,lakeLayout,pipeline,[hdr,vectors],reversed,
        pipelineLayout(waterFrame,geometryLayout,lakeLight),mirror)
    })
  ])
  const {scene,maps,camera,eagle,city,loading}=await sceneReady
  const {radiance,lakeField,gravity,shore,surface,draws,grounding,streets}=resources
  prep.world=performance.now()
  const split=info.materials==='split'?stack:null
  const stages=split??late
  const opaqueTargets=stages?.targets??directTargets
  const mirrorTargets=stages?.targets??reflectedTargets
  const gradeMain=split?solvers.slice(0,3):wideEye
  const gradeMirror=split?solvers.slice(3):wideMirror
  if(split)info.lighting='split'
  const fish=silverFish(gpu,city)
  const leaves=[]
  for(let j=0;j<12;j++)for(let k=0;k<7;k++){
    const n=j*16+k*2
    leaves.push(n,n+1,n+2,n+1,n+3,n+2)
  }
  const ribbon=buffer('Tapering ribbons',new Uint16Array(leaves),GPUBufferUsage.INDEX)
  const primaryPeel=[edgeMask,edgeLighting],secondaryPeel=[lakeMask,lakeLighting]
  loading('Casting light and shadow',.93)
  const [pavement,contact]=await Promise.all([
    dust(gpu,draws.cast,scene.company,air),
    bladeContact(gpu,lakeField.water,draws.cast.bones,air,surface)
  ])
  const dew=await wetting(gpu,draws.quills,surface,air,contact.cursor,scene.pack.models.wings)
  prep.contacts=performance.now()
  air.dustCursor=pavement.cursor
  // Visibility settings reproduce the independent comparison stages.
  // 1 uses the camera hulls, 2 adds lake coverage, 3 the crossing depth,
  // 4 the mirror hulls and 5 the dry depth mask. In 6 the last two
  // are reserved for higher viewpoints where they can reject more city.
  // Fibre mode 1 splits the closest hair, straw and flight feathers, 2
  // also splits vegetation. The latter costs more on the canal.
  const controls={soot:1,thermals:1,airWork:Number(new URLSearchParams(query).get('airwork')??2),districtAir:sun[1]>.6?.738:.612,skyCache:new URLSearchParams(query).get('skycache')==='off'?0:1,exposure:1.07,direct:1.146,indirect:1.027,quality:balanced?0:preset.get("quality")==="ultra"?2:1,actors:.792,pose:1,receivers:1,bundles:1,early:2,visibility:6,casters:1,plume:2,fibres:1,reflectedFibres:1,wear:1,aa:1,contact:2.069,sharpness:.213,shutter:.078,glow:.027,meter:.836,vignette:.486,grounding:1,
    gi:1,sky:.974,bounce:1.367,bias:1,penumbra:1.281,foreground:1,decorrelate:1,garments:1,shafts:1,aerosol:.614,grade:.556,
    ripples:.893,reedWater:1.556,reflectivity:1,fetch:1,refraction:1,wetStone:1,rebound:1.4,skylake:1.58,mist:1,horizon:1,solar:1,panorama:1,
    localLight:1,returnLight:.677,thinness:1.061,visualize:0,contactRay:1,skin:1,cloth:1,shape:1,lamps:1,embers:1,inner:1,showInner:0,templeGI:1,marketGI:1,northGI:1,wakes:1.358,swirl:.518,paving:1,depthCuts:1,sediment:1,waterWear:1}
  Object.assign(controls,{floating:1,barbs:1,gloss:1.254,passage:1.918,billow:1})
  Object.assign(controls,{grade:4,glow:.036,exposure:1.144,sharpness:.194,shutter:.183,sky:.958,bounce:1.274})
  if(sun[1]>.6)Object.assign(controls,{mist:.625,aerosol:.362,sky:.977,bounce:1.131})
  Object.assign(controls,sun[1]>.6?{direct:1.713,indirect:1.106,exposure:.644,penumbra:1.269,glow:.039}:
    {direct:1.801,indirect:1.143,exposure:sun[1]>.26?.751:.879,penumbra:1.29,glow:.051,
     aerosol:.447,sky:.989,bounce:1.235})
  if(sun[1]<.26)Object.assign(controls,{indirect:.804,direct:1.925,exposure:.877,glow:.045,rebound:2.216,skylake:1.46,penumbra:1.15,sky:.986,aerosol:.256,panorama:.412,districtAir:.414,mist:.673})
  info.sun=Array.from(sun)
  const survey=skySurvey()
  const frame=new Float32Array(316)
  sunBank(frame,sun,'mexica')
  const sprayContact=cameraSpray(info)
  const chambers=new Float32Array(chartFloats),previousCharts=new Float32Array(chartFloats)
  const chartBuffer=buffer('Nearby buildings',chambers.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const sensor=info.display==='buffer'&&new URLSearchParams(location.search).get('sensor')==='linear'?{frame:new Float32Array(frame.length)}:null
  const rakingLight=sunClip([0,20,0],7340,9180,4096)
  frame.set(rakingLight,180)
  let foregroundBlend=0
  const previous=mat4.create(),mirrorVP=mat4.create()
  const reflection=mat4.fromScaling(mat4.create(),[1,-1,1])
  const cached=mat4.create()
  mat4.lookAt(cached,[0,112,0],[0,0,0],[0,0,-1])
  mat4.multiply(cached,mat4.orthoZO(mat4.create(),-768,768,-768,768,0,128),cached)
  const lights=[sunClip([0,12,0],782,1230,4096),null,null,null]
  const center=[0,-999,0]
  // The two immutable 4096-square shadow maps share an array. Render
  // straight to its slices so no copy or duplicate atlas is needed.
  const fixed=tex('Valley and island shadows',4096,4096,depthFormat,0,2)
  function makeView(label,mask,pixels=0,slice=-1,skyCaster=null){
    const subset=draws.view(label,mask,skyCaster?.reach,skyCaster?.guard)
    const local=mask===NEAR&&pixels===2048||mask===DISTRICT
    const size=reflectedSun?pixels:1
    const flux=local?tex('Reflected sun',size,size,'r32uint',GPUTextureUsage.COPY_SRC):null
    const relay=local&&reflectedSun
    const uniform=buffer(label+' frame',frame.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    const {grid,windView,wakeView,sampler}=lakeField.water
    const frameData=[uniform,maps.material,maps.physical,maps.trilinear,maps.sky,maps.skySampler,
      grid,windView,wakeView,sampler,shore,gravity.map,chartBuffer]
    const header=group(label,globals,frameData)
    const lakeHeader=mask===EYE?group('Lake camera',waterFrame,frameData.map((data,i)=>i===1||i===2?null:data)):null
    const depth=slice>=0?fixed.createView({dimension:'2d',baseArrayLayer:slice,arrayLayerCount:1}):
      pixels?tex(label,pixels,pixels,depthFormat):null
    const inv=mat4.create()
    function prepare(cmd,clip,bias=1,cut=10000){
      const eye=camera.position
      frame.set(clip,0);frame.set(mat4.invert(inv,clip),16)
      frame[129]=mask===MIRROR?-eye.y:eye.y
      frame[136]=mask===MIRROR?image.mirror.width:image.color.width
      frame[137]=mask===MIRROR?image.mirror.height:image.color.height
      frame[138]=mask
      gpu.write(uniform,frame)
      const coverage=frame[312]&&mask===EYE?0:mask===MIRROR&&eye.y<.24?0:controls.visibility===6&&eye.y<3.87?3:controls.visibility
      subset.classify(cmd,clip,eye,bias,cut,coverage,(pixels||frame[137])*controls.actors,controls.casters,controls.plume,controls.pose,
        controls.receivers&&mask===NEAR&&(pixels===2560||skyCaster)?camera.matrix:null,skyCaster?.axis??sun,mask===EYE&&!!frame[312])
    }
    // Only the binding and indirect commands are invariant. Instance IDs,
    // shape counts, joint palettes, cascades and the frame block all change
    // between executions, without re-recording hundreds of JS calls.
    const peel=mask===EYE?primaryPeel:secondaryPeel
    let commands,sorted,grouped,strands,leaves,shared
    const early=mask===EYE?earlyMain:mask===MIRROR?earlyMirror:relay?solidFlux:mask===NEAR?earlyDepth:null
    const colour=mask===EYE||mask===MIRROR
    const pipeline=mask===EYE?main:mask===MIRROR?mirror:mask===ROOFS?terrain:relay?maskedFlux:shadow
    function issue(pass,solids,divide,layer=0,modern=false){
      if(!solids)pass.setPipeline(pipeline)
      pass.setBindGroup(0,header)
      if(colour)pass.setBindGroup(2,sunGroup)
      subset.draw(pass,solids,pipeline,divide,layer?peel:null,layer>1,modern)
    }
    function bundleFor(solids,divide,layer=0,modern=false){
      const colorFormats=(mask===EYE?opaqueTargets:mask===MIRROR?mirrorTargets:relay?fluxTargets:[]).map(t=>t.format)
      const bundle=device.createRenderBundleEncoder({label,colorFormats,depthStencilFormat:depthFormat})
      issue(bundle,solids,divide,layer,modern)
      return [bundle.finish({label})]
    }
    function record(){
      commands=bundleFor()
      if(mask===EYE)shared=bundleFor(early,true,0,true)
      if(early){sorted=bundleFor(early);grouped=bundleFor(early,true)}
      if(colour&&early&&!late){strands=bundleFor(early,true,1);leaves=bundleFor(early,true,2)}
    }
    function draw(pass,modern=false){
      if(modern)return shared&&controls.bundles?pass.executeBundles(shared):issue(pass,early,true,0,true)
      const divide=controls.early>1
      const layer=divide&&early&&colour&&!late?(mask===EYE?controls.fibres:controls.reflectedFibres):0
      if(commands&&controls.bundles){
        const set=layer===2?leaves:layer===1?strands:divide?grouped:sorted
        pass.executeBundles(controls.early&&set?set:commands)
      }else issue(pass,controls.early&&early,divide,layer)
    }
    function cast(cmd,clip,bias=1,extent=0){
      prepare(cmd,clip,bias)
      const pass=cmd.beginRenderPass({label,colorAttachments:relay?[clear(flux)]:[],depthStencilAttachment:clearDepth(depth),...timers.mark(label)})
      if(extent)pass.setViewport(0,0,extent,extent,0,1)
      draw(pass)
      pass.end()
    }
    const lightingHeader=colour&&split?split.header(frameData):null
    return {subset,header,lightingHeader,lakeHeader,depth,flux,prepare,cast,record,draw}
  }
  const eye=makeView('Eye',EYE),lakeEye=makeView('Reflection',MIRROR)
  const shadows=[makeView('Island',WORLD,4096,0),makeView('District',DISTRICT,3072),
    makeView('Local',NEAR,2048),makeView('Feather',PLUME,1024)]
  const waterlineView=makeView('Waterline',NEAR,1024)
  const fine=makeView('Foreground',NEAR,2560)
  // A large luminous patch high on the other side of the sky.
  // The solid angle of the actual buildings below it is resolved at
  // the eye. This view includes people, leaves and cloth in motion.
  const skyAxis=vec3.normalize(vec3.create(),[.571,1.,.444])
  // Exterior silhouette of the eye pyramid, swept up the sky axis.
  // The kernel spans at most 1.43*(1+1.27*.5*.36) metres plus one
  // depth texel. The taper allows a point .35 m behind that plane.
  // A 2.1 m guard encloses both. This view never lights the mirror.
  // Its farthest caster is within 104 m axially, 22 m on each side
  // and its origin within 23 m of the eye while the view is active.
  const softSky=makeView('Vault shadow',NEAR,1536,-1,{axis:skyAxis,reach:160,guard:2.1})
  const softProjection=buffer('Sky quadrature',64,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const height=makeView('Rooflines',ROOFS,2048)
  const sierra=makeView('Valley relief',HIGHLANDS,4096,1)
  const occlusion=tex('Integrated irradiance',1536,1536,'rgba16float',GPUTextureUsage.STORAGE_BINDING)
  const irradiance=group('Sky input',skyLayout,[height.depth,shadows[0].depth,occlusion])
  const shadowSampler=device.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'})
  const [condition,marchSky,waveOptics,photons]=environment
  const caustic=refocus(gpu,photons,lakeField.water,shore,shadows,shadowSampler,gravity)
  const [wet,underHull,relayLight]=await Promise.all([
    waterMask(gpu,frameCode,globals,eye.subset.blockers,mirrorTargets),
    waterContact(gpu,maps,waterlineView),
    sunReturn(gpu,globals,frameCode,maps,shadows)
  ])
  prep.effects=performance.now()
  const [basin,temple,market,north]=fieldGI.fields
  const lighting=[fixed,...shadows.slice(1).map(s=>s.depth),shadowSampler,null,occlusion,maps.filter,
    basin,temple,market,incident(gpu,scene.pack),caustic.field,shore,streets,lamps(gpu,city),fine.depth,north,compass(gpu,scene.pack)]
  const sunGroup=group('Direct and ambient',light,lighting)
  const solveGroup=split?group('Split incident lighting',solved,cityOnly(lighting)):sunGroup
  const waterLight=group('Lake atmosphere',lakeLight,direct(lighting))
  for(const view of [eye,lakeEye,shadows[1],shadows[2],shadows[3],fine,waterlineView,softSky])view.record()
  let first=true,seq=0,image=null,mirrorGroup,history=0,lastTime=-Infinity
  const resize=()=>{
    if(image)for(const target of Object.values(image))target.destroy()
    const w=innerWidth,h=innerHeight
    const q=controls.quality
    const scale=Math.min([.78,1.38,1.83][q],Math.max(1,devicePixelRatio),Math.sqrt([610000,2450000,4550000][q]/(w*h)))
    const W=round(w*scale),H=round(h*scale)
    gpu.canvas.width=W;gpu.canvas.height=H
    camera.aspect=W/H;camera.updateProjectionMatrix()
    const frac=[.35,.741,.9][q]
    const from=GPUTextureUsage.COPY_SRC,to=GPUTextureUsage.COPY_DST
    image={facets:tex('Optical interfaces',W,H,'rg32uint'),material:tex('Diffuse and surface direction',W,H,'rg32uint'),color:tex('Linear HDR',W,H,'rgba16float',from),velocity:tex('Motion',W,H,'rgba16float',sensor?from:0),
      underwater:tex('Lake transmission',W,H,'rgba16float',to),
      bedDepth:tex('Underwater depth',W,H,depthFormat,to),
      depth:tex('Depth',W,H,depthFormat,from),mirror:radiance.allocate(round(W*frac),round(H*frac)),
      reflectedDepth:tex('Reflected depth',round(W*frac),round(H*frac),depthFormat)}
    mirrorGroup=group('Reflected and transmitted rays',lake,[image.mirror,image.reflectedDepth,image.underwater,image.bedDepth])
    composite.setup(image,shadows,shadowSampler,shore,sensor?from:0,caustic.field,occlusion,streets,maps.cumulus,height.depth,sierra.depth,softSky.depth,softProjection,q)
    air.resize(image)
    grounding.resize(image,pavement,streets)
    wet.resize(image.depth)
    stages?.resize(image)
    history=0
    info.size=[W,H]
  }
  resize();window.addEventListener('resize',resize)
  // Immutable geometry has its own loading phase. Neither a clock tick
  // nor a gameplay update is needed to build the four irradiance fields.
  // Submit small independent batches and leave a gap for other GPU work.
  async function illuminate(){
    const start=performance.now()
    const batches=[]
    const encode=()=>device.createCommandEncoder({label:'Sky and indirect light'})
    async function submit(cmd,label){
      const begin=performance.now()
      device.queue.submit([cmd.finish()])
      // Keep each dispatch short. Queue ordering also orders the small
      // per-slice uniform writes; a CPU round trip isn't needed between
      // adjacent slices. Drain regularly and before freeing temporaries.
      const drain=batches.length%4===3||label==='Wind shelter and bed'||label==='Skylight'
      if(drain)await device.queue.onSubmittedWorkDone()
      batches.push([label,performance.now()-begin,drain])
      if(batches.length%7===0)loading('Lighting the city',.931+.028*Math.min(1,batches.length/71))
      return encode()
    }
    const c=camera.position
    frame.set(lights[0],48)
    frame.set([c.x,c.y,c.z,0,...sun,0,0,0,0,0,c.x,c.y,c.z,controls.quality],128)
    frame.set([controls.exposure,controls.direct,controls.indirect,0],148)
    frame.set([controls.gi,controls.sky,controls.bounce,controls.bias],164)
    frame.set([controls.mist,controls.horizon,controls.solar,controls.panorama],176)
    let cmd=encode()
    sierra.cast(cmd,rakingLight,0)
    shadows[0].cast(cmd,lights[0],0)
    cmd=await submit(cmd,'Valley and island')
    height.cast(cmd,cached,0)
    cmd=await submit(cmd,'Roof heights')
    const fetch=windAndDepth(gpu,wind,cmd,height.header,maps,height.depth,shore)
    cmd=await submit(cmd,'Wind shelter and bed')
    fetch.destroy()
    cmd=await fieldGI.bake(cmd,height,shadows[0].depth,timers,submit)
    const pass=cmd.beginComputePass({label:'Skylight'})
    pass.setPipeline(bounce);pass.setBindGroup(0,height.header);pass.setBindGroup(1,irradiance)
    pass.dispatchWorkgroups(192,192);pass.end()
    await submit(cmd,'Skylight')
    fieldGI.release()
    info.lightBuild={batches,ms:performance.now()-start}
  }
  const beam=frame.slice(304,307)
  await illuminate()
  const ahead=new V3()
  async function loadModern(progress){
    const city=await metropolis(gpu,progress,{globals,shadows,sampler:shadowSampler,sunClip,sun,beam,module:portal.module})
    scene.modern=city
    return city
  }
  const shadowCenter=vec3.create()
  function render(time,dt,state){
    const c=camera.position,p=state.p,modern=state.modern
    const swapped=!!frame[312]!==!!modern
    frame[312]=modern?1:0;frame[313]=state.pulse||0;frame[314]=state.sunset||0
    const jitter=controls.aa
    const W=image.color.width,H=image.color.height
    // A replay can seek without moving beyond a camera cut. Never sample
    // a future colour, contact shadow or feather pose after that seek.
    const cut=time<lastTime||dt<0||Math.hypot(frame[140]-c.x,frame[141]-c.y,frame[142]-c.z)>6
    lastTime=time
    if(cut||swapped)history=0
    // The preceding focal length and flight state matter for more than
    // the camera. A nearby shoot, a drying cloth and even a tapered quill
    // can change their shape in response to the lens or the bird.
    const focal=.5*H/Math.tan(camera.fov*Math.PI/360)
    if(history){
      frame.set([frame[140],frame[141],frame[142],frame[152],frame[144],frame[145],frame[146],frame[151]],248)
    }else frame.set([c.x,c.y,c.z,focal,p.x,p.y,p.z,state.speed],248)
    frame.set([focal,camera.near,camera.far,history?jitter:0],152)
    frame.set([controls.contact,controls.sharpness,controls.shutter,controls.glow],156)
    camera.update((halton(history%16+1,2)-.5)*2*jitter/W,(halton(history%16+1,3)-.5)*2*jitter/H)
    const ox=-.5*camera.projection[8],oy=.5*camera.projection[9]
    frame.set([ox-frame[162],oy-frame[163],ox,oy],160)
    frame.set([controls.gi,controls.sky,controls.bounce,controls.bias],164)
    frame.set([controls.penumbra,controls.shafts,controls.aerosol,controls.grade],168)
    frame.set([controls.ripples,controls.reedWater,controls.reflectivity,controls.fetch],172)
    frame.set([controls.mist,controls.horizon,controls.solar,controls.panorama],176)
    const refract=c.y<.36||state.plunge>.001?1:controls.quality?controls.refraction*Math.min(1,Math.max(0,(28-c.y)/11)):0
    const rebound=controls.quality?controls.rebound*Math.min(1,Math.max(0,(21-c.y)/11)):0
    frame.set([refract,controls.wetStone,rebound,controls.skylake],196)
    frame.set([controls.meter,controls.vignette,controls.wear,history?1:0],200)
    frame.set([controls.quality?controls.localLight:0,controls.returnLight,controls.thinness,controls.visualize],204)
    frame.set([controls.contactRay,controls.skin,controls.cloth,controls.shape],208)
    frame.set([controls.lamps,controls.embers,controls.inner,controls.showInner],212)
    frame.set([controls.templeGI,controls.marketGI,controls.wakes,controls.swirl],216)
    history++
    if(!modern){
      mat4.multiply(mirrorVP,camera.matrix,reflection)
      // Pad the lake frustum for reflection rays outside the camera.
      for(let k=0;k<16;k+=4){mirrorVP[k]/=1.207;mirrorVP[k+1]/=1.207}
    }
    const moves=first||swapped||Math.hypot(c.x-center[0],c.z-center[2])>24||abs(c.y-center[1])>30
    if(moves){
      center[0]=c.x;center[1]=c.y;center[2]=c.z
      lights[1]=sunClip([c.x,Math.max(16,c.y*.19),c.z],modern?146:113,500,3072)
    }
    camera.getWorldDirection(ahead)
    const localMoves=first||swapped||Math.hypot(c.x-shadowCenter[0],c.y-shadowCenter[1],c.z-shadowCenter[2])>7
    if(modern&&localMoves){
      vec3.set(shadowCenter,c.x,c.y,c.z)
      lights[2]=sunClip([c.x+ahead.x*13,c.y,c.z+ahead.z*13],38,480,2048)
    }
    if(!modern)lights[2]=sunClip([c.x+ahead.x*10,Math.max(6,c.y+ahead.y*10),c.z+ahead.z*10],24,160,2048)
    // Once submerged, use the same 3 mm shadow atlas for the refracted
    // beam and the bird's caustic shadow in the water column.
    let key=sun
    if(p.y<.013){
      key=vec3.lerp(vec3.create(),sun,wetSun,smooth(-.013,.339,-p.y))
      vec3.normalize(key,key)
    }
    lights[3]=sunClip(p.array(),1.51,3.2,1024,key)
    // A 3 mm light grid in the first few metres. Snap to the sun plane,
    // allow all near casters and blend with the district on wider shots.
    // Let the bird's own close projection carry the unbroken skyline.
    // Activate the extra cascade for roof skims, streets, temple orbits
    // and raised platforms. Ease both approaches and steep departures.
    const temple=Math.min(Math.hypot(c.x,c.z+43),Math.hypot(c.x+588,c.z-373.5))
    const proximity=Math.max(smooth(15.,8.,c.y),smooth(10.,5.,state.altitude),
      smooth(95.,56.,temple)*smooth(72.,59.,c.y))
    foregroundBlend=dt>0&&history>1?
      foregroundBlend+(proximity-foregroundBlend)*(1.-Math.exp(-17.4*dt)):proximity
    const focus=!modern&&controls.quality&&foregroundBlend>.003?controls.foreground*foregroundBlend:0
    const origin=[c.x+ahead.x*2.69,c.y+ahead.y*2.69,c.z+ahead.z*2.69]
    const frontal=sunClip(origin,3.84,160,2560)
    frame.set(frontal,220)
    frame.set([focus,controls.decorrelate,controls.garments,controls.northGI],236)
    frame.set([controls.paving>.5?(scene.pack.civicMap??1):controls.paving,controls.depthCuts,controls.sediment,controls.waterWear],240)
    frame.set([controls.barbs,controls.gloss,controls.passage,controls.billow],244)
    bendHistory(frame,256,state,time)
    frame[280]=state.manual&&eagle.root.visible?1:0
    // Follow the release in world space, including on a paused take
    // or a seek. Camera history is independent of the foam source.
    frame[283]=0
    if(state.plunge>.38&&state.wet>.87&&state.vy>1.42&&p.y<.363&&p.y>-.29){
      const wash=smooth(-.29,.169,p.y)*smooth(1.42,9.7,state.vy)
      frame[281]=p.x+.006*state.vx
      frame[282]=p.z+.006*state.vz
      frame[283]=.798*wash
    }
    if(state.breach>0&&state.moments){
      for(let j=state.moments.length-1;j>=0;j--){
        const q=state.moments[j]
        const t=state.elapsed-q.at
        if(t>.63)break
        if(q.kind!=='breach'||t<0)continue
        const drift=.119*(1-Math.exp(-2.87*t))
        frame[281]=q.x+q.vx*drift
        frame[282]=q.z+q.vz*drift
        frame[283]=.74+.26*q.force
        break
      }
    }
    frame.copyWithin(288,284,288)
    frame.set([state.plunge||0,state.depth||0,state.wet||0,state.breach||0],284)
    if(history<=1)frame.copyWithin(288,284,288)
    writeCharts(chambers,c)
    // A chart update only matters if the selected rooms or reach changed.
    for(let i=0;i<chartFloats;i++)if(previousCharts[i]!==chambers[i]){
      previousCharts.set(chambers)
      gpu.write(chartBuffer,chambers)
      break
    }
    const carryHistory=history>1
    frame.set(first||!carryHistory?camera.matrix:previous,32)
    for(let i=0;i<lights.length;i++)frame.set(lights[i],48+i*16)
    frame.set(mirrorVP,112)
    frame.set([c.x,c.y,c.z,time,...sun,seq,0,0,0,dt,c.x,c.y,c.z,controls.quality,p.x,p.y,p.z,state.skim,controls.exposure,controls.direct,controls.indirect,state.speed],128)
    const carry=history>1&&dt>=0&&dt<.147
    // The balanced preset retains the full spherical cloud survey. Camera
    // bearings still reproject it, including on the first frame of a cut.
    const fresh=(first||controls.quality>0||!controls.skyCache)&&survey(frame,camera,time,carry,controls.skyCache&&controls.quality<2,seq)
    if(!fresh&&!controls.quality)frame[295]=0
    frame[300]=modern?0:controls.districtAir
    sprayContact(frame,state,c,controls.glassSpray!==0)
    timers.start(seq++)
    draws.update(eagle)
    const cmd=device.createCommandEncoder({label:'Flight '+seq})
    draws.quills.simulate(cmd,time,dt,state,controls.billow,history<=1,timers)
    if(modern){
      if(moves)scene.modern.shadow(cmd,2,shadows[1].depth,lights[1])
      if(localMoves)scene.modern.shadow(cmd,3,shadows[2].depth,lights[2])
    }else{
      gravity.step(cmd,c,time,controls.wakes,timers,state.replay?.boats)
      surface.update(c,controls.wakes,controls.fetch)
      lakeField.prepare(cmd,time,timers.mark('Wind').timestampWrites)
      dew.step(cmd,time,dt,history<=1)
      draws.animate(cmd,controls.garments,timers)
      lakeField.update(cmd,dt,time,camera,state,timers.mark('Water').timestampWrites,contact.dispatch)
      air.update(lakeField.sources,time,dt,state,eagle.vanes,eagle.palette)
      pavement.move(cmd,dt,history<=1||dt>.106)
      if(moves)shadows[1].cast(cmd,lights[1],1.1)
      shadows[2].cast(cmd,lights[2])

      if(focus>0)fine.cast(cmd,frontal)
      if(controls.quality>=1&&c.y<78.&&c.y>-.032){
        const direction=sunClip([c.x+11*ahead.x,c.y+11*ahead.y,c.z+11*ahead.z],22.,104,1536,skyAxis)
        gpu.write(softProjection,direction)
        softSky.cast(cmd,direction,.797)
      }
      if(controls.quality>=1&&rebound>0&&c.y<(controls.quality>=2?15.:8.5))underHull(cmd,camera,timers,controls.quality>=2)
    }
    shadows[3].cast(cmd,lights[3])
    eye.prepare(cmd,camera.matrix,controls.quality||modern?1:1.85,c.y<-.17?64:10000)
    if(sensor)sensor.frame.set(frame)
    if(!modern){
      air.shadow(cmd,eye.header,maps.sky,timers,controls.soot&&controls.thermals&&controls.districtAir&&controls.quality)
      if(controls.quality||seq<=2||seq%3===0)waveOptics(cmd,eye.header,timers)
      litter.step(cmd,eye.lakeHeader,timers,controls.floating&&controls.quality&&Math.abs(c.y)<20.4)
    }
    if(fresh){
      marchSky(cmd,eye.header,timers,carry,controls.quality>=2)
      condition(cmd,eye.header,timers)
    }
    if(!modern&&rebound>0)caustic.draw(cmd,eye.header,timers,c.y<7.97||state.plunge>.001&&p.y<1.32)
    if(!modern&&controls.quality&&reflectedSun)relayLight(cmd,eye.header,timers)
    if(!controls.airWork)composite.integrateLight(cmd,eye.header,image,0)
    const frameAttachments=[clear(image.color),clear(image.velocity),clear(image.material),clear(image.facets)]
    let worldPass=stages?stages.eye.begin(cmd,timers.mark('Coverage')):cmd.beginRenderPass({label:'Main camera',colorAttachments:frameAttachments,
      depthStencilAttachment:clearDepth(image.depth,0),...timers.mark('Scene')})
    eye.draw(worldPass,modern)
    if(stages){
      worldPass.end()
      worldPass=stages.eye.shade(cmd,eye,solveGroup,frameAttachments,timers.mark('Scene'),gradeMain,waterLight)
      // Split lighting reads depth as a texture. Finish that pass before
      // attaching the same depth buffer for writing the modern geometry.
      if(modern){
        worldPass.end()
        worldPass=cmd.beginRenderPass({label:'Mexico City',colorAttachments:frameAttachments.map(a=>({...a,loadOp:'load'})),
          depthStencilAttachment:{view:image.depth.createView(),depthLoadOp:'load',depthStoreOp:'store'}})
      }
    }
    if(modern)scene.modern.draw(worldPass,eye.header,camera,focal)
    worldPass.end()
    if(!modern){
      if(controls.visibility>1&&c.y>=.24)wet.generate(cmd,eye.header)
      // A submerged mirror sees the near hulls, paddle blades and bird
      // against the bed. Nothing beyond attenuation distance survives.
      lakeEye.prepare(cmd,mirrorVP,controls.quality?1.32:3.4,c.y<-.014?27:10000)
      let r=stages?stages.mirror.begin(cmd,timers.mark('Mirror cover')):cmd.beginRenderPass({label:'Planar lake',colorAttachments:[clear(image.mirror)],
        depthStencilAttachment:clearDepth(image.reflectedDepth,0),...timers.mark('Reflection')})
      if(controls.visibility===5&&c.y>=.24||controls.visibility>=6&&c.y>=3.87)wet.limit(r,lakeEye.header)
      lakeEye.draw(r)
      if(c.y>=-.014)litter.mirror(r,eye,waterLight,true)
      if(stages){
        r.end()
        r=stages.mirror.shade(cmd,lakeEye,solveGroup,[clear(image.mirror)],timers.mark('Reflection'),gradeMirror,waterLight)
      }
      if(c.y>=-.014){r.setPipeline(skyRef);r.setBindGroup(0,lakeEye.header);r.draw(3);litter.mirror(r,eye,waterLight)}
      r.end()
      radiance.resolve(cmd,timers)
      if(refract>0){
        // The hull, blade, wet stairs and rushes continue through the water.
        // Only split the tile pass within reach of visible submerged detail.
        const size=[W,H]
        cmd.copyTextureToTexture({texture:image.color},{texture:image.underwater},size)
        cmd.copyTextureToTexture({texture:image.depth},{texture:image.bedDepth},size)
      }
    }
    worldPass=cmd.beginRenderPass({label:'Lake surface and spray',colorAttachments:
        [image.color,image.velocity].map(t=>({view:t.createView(),loadOp:'load',storeOp:'store'})),
        depthStencilAttachment:{view:image.depth.createView(),depthLoadOp:'load',depthStoreOp:'store'},
        ...timers.mark('Surface')})
    if(!modern){
      worldPass.setBindGroup(0,eye.lakeHeader);worldPass.setBindGroup(1,eye.subset.subset);worldPass.setBindGroup(2,waterLight)
      worldPass.setBindGroup(3,mirrorGroup)
      if(c.y<.36){
        worldPass.setPipeline(bedPass);worldPass.draw(3)
        worldPass.setPipeline(waterGarden);worldPass.setIndexBuffer(ribbon,'uint16')
        worldPass.drawIndexed(leaves.length,27*27)
      }
      if(c.y<.36||state.leaps?.length||state.fishCatch)fish(worldPass,schools,camera,state,cut?0:dt,eagle)
      if(c.y<.0)litter.draw(worldPass)
      worldPass.setPipeline(waterPass);lakeField.draw(worldPass)
      if(c.y>=.0)litter.draw(worldPass)
      if(c.y<.36){
        worldPass.setPipeline(flotsam);worldPass.draw(6,35*35*14)
      }
    }
    portal.draw(worldPass,eye.header)
    worldPass.setPipeline(skybox);worldPass.setBindGroup(0,eye.header);worldPass.draw(3)
    worldPass.end()
    if(!modern&&controls.grounding)grounding.draw(cmd,eye.header,image,timers,c)
    // Recycle the transmission texture after the lake pass. Only shots
    // close to the lake need a resolved background behind the spray.
    if(p.y<2.01||state.breach>0||state.plunge>0){
      cmd.copyTextureToTexture({texture:image.color},{texture:image.underwater},[W,H])
    }
    if(controls.airWork)composite.integrateLight(cmd,eye.header,image,controls.airWork)
    if(!modern)air.render(cmd,image,eye.header,waterLight,timers,controls.thermals)
    const linear=composite.draw(cmd,eye.header,image,controls,state,c)
    if(sensor){sensor.linear=linear;sensor.velocity=image.velocity}
    timers.resolve(cmd)
    device.queue.submit([cmd.finish()])
    timers.read()
    mat4.copy(previous,camera.matrix)
    first=false;info.frames=seq
  }
  return {render,loadModern,air,litter,sensor,quills:draws.quills,meter:composite.meter,actors:draws.cast.bones,fabric:draws.cast.cloth,agents:draws.cast.agents,solved:draws.cast.solved,fieldGI,lakeField,contact,gravity,resetHistory(){history=0},quality(n){controls.quality=n;resize()},controls,info,views:{eye,lakeEye,shadows,height,fine}}
}

function halton(index,base){
  let f=1,n=0
  while(index>0){
    f/=base;n+=(index%base)*f;index=Math.floor(index/base)
  }
  return n
}
