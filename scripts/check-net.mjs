// Offline-only pose assay. Read the shader and the Eye frame already
// submitted by the live build. Reuse the actual drying net's placed
// vertices with the same time and impulses in a separate compute pass.
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {openPlayer,install} from './paired-flight.mjs'
import {flights} from './flight-lines.mjs'

const [file,out,flag]=process.argv.slice(2)
// The same landing seen up and down the canal. Heights and yaw vary
// which part of the scalloped rope meets the bird on approach.
const variants=[
  ['tree',flights.tree.start,123],
  ['low',[9.7,7.4,255,-.009,22],122],
  ['middle',[10.24,7.4,255,-.009,22],123],
  ['high',[10.54,7.4,255,-.009,22],122],
  ['centre',[11.14,7.4,255,-.009,22],127],
  ['slow',[10.382,3.35,223,0,16],43],
  ['cruise',[10.382,3.35,223,0,22],35],
  ['dive',[10.382,3.35,223,0,27],28],
  ['fast',[10.382,3.35,223,0,33],23],
  ['right',[10.9,3.28,217,.09,29],13],
  ['return',[10.03,2.88,204,Math.PI,26],13]
]
mkdirSync(out,{recursive:true})
const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const n=bytes.readUInt32LE(0),base=(n+7)&~3
const pack=JSON.parse(bytes.toString('utf8',4,4+n)),m=pack.models.trade_pier0
const points=[],ids=new Map(),edges=[]
for(let i=m.v;i<m.v+m.nv;i++){
  const k=base+i*40
  const x=bytes.readFloatLE(k),y=bytes.readFloatLE(k+4),z=bytes.readFloatLE(k+8),mat=bytes[k+27]
  if(x<2.46||mat!==0&&mat!==4||y>4.555-.186*z||z< -1.18||z>2.2)continue
  ids.set(i,points.length/4)
  points.push(x,y,z,mat)
}
for(let i=m.e;i<m.e+m.ne;i+=3){
  const a=[0,1,2].map(j=>ids.get(m.v+bytes.readUInt32LE(base+pack.nv*40+4*(i+j))))
  for(let j=0;j<3;j++){
    const x=a[j],y=a[(j+1)%3]
    if(x===undefined||y===undefined)continue
    const d=Math.hypot(...[0,1,2].map(k=>points[4*x+k]-points[4*y+k]))
    if(d>.035)edges.push([x*8,y*8,d])
  }
}
function see(){
  const get=GPUDevice.prototype.createBuffer,shader=GPUDevice.prototype.createShaderModule
  GPUDevice.prototype.createBuffer=function(d){
    const buffer=get.call(this,d)
    if(d.label==='Eye frame')window.eyeUniform=buffer
    return buffer
  }
  GPUDevice.prototype.createShaderModule=function(d){
    if(!window.netModule&&d.code.includes('fn stallAir('))window.netModule=d.code
    return shader.call(this,d)
  }
}
async function prepare({points,edges}){
  const {gpu:{device},city,pilot,eagle}=game
  const [x,z,angle]=city.landings.find(([u,v,a,stairs])=>stairs&&Math.abs(u-11)<.04&&Math.abs(v-207)<.61)
  const c=Math.cos(angle),b=Math.sin(angle)
  const source=window.netModule
  function part(start,end){
    const a=source.indexOf(start),b=source.indexOf(end,a+1)
    if(a===-1||b<0)throw Error('Missing: '+start+'...'+end)
    return source.slice(a,b)
  }
  const code=part('struct Frame {','@group(0) @binding(1)')+
    part('struct Instance{','@group(1) @binding(0)')+
    part('fn unit(','}')+'}'+
    'struct Pose{p:vec3f,n:vec3f}'+
    part('struct Placed {','fn bannerPose')+part('fn springMotion(','fn treeBend(')+`
    struct Point{p:vec3f}
    @group(0) @binding(1) var<storage,read> rest:array<vec4f>;
    @group(0) @binding(2) var<storage,read_write> samplePos:array<vec4f>;
    fn evaluate(o:Instance,p:vec4f)->Placed{
      let m=Point(p.xyz);
      let pos=vec3f(dot(p.xyz,o.x.xyz)+o.x.w,p.y,dot(p.xyz,o.z.xyz)+o.z.w);
      let normal=vec3f(1.,0.,0.);let uv=vec2f(0.);let color=vec3f(1.);
      let time=f.eye.w;let mat=u32(p.w);let mode=16u;
    `+part('if(m.p.x*o.motion.w>2.46','let flex=saturate(m.n.w);')+`
      return Placed(pos,normal,uv,color,mat,mode,pos);
    }
    @compute @workgroup_size(64) fn track(@builtin(global_invocation_id) gid:vec3u){
      let i=gid.x;if(i>=arrayLength(&rest)){return;}
      let o=Instance(vec4f(${c},0.,${b},${x}),vec4f(0.,1.,0.,0.),vec4f(${-b},0.,${c},${z}),vec4f(0.),vec4f(0.,0.,0.,1.));
      let moved=evaluate(o,rest[i]);
      samplePos[2*i]=vec4f(moved.p,1.);
      samplePos[2*i+1]=vec4f(moved.prior,1.);
    }`
  const module=device.createShaderModule({code})
  const messages=(await module.getCompilationInfo()).messages.filter(q=>q.type==='error')
  if(messages.length)throw Error(messages.map(q=>q.message).join(' '))
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'track'}})
  const u=GPUBufferUsage,size=points.length*8,count=points.length/4
  const input=device.createBuffer({size:size*.5,usage:u.COPY_DST|u.STORAGE})
  device.queue.writeBuffer(input,0,new Float32Array(points))
  const output=device.createBuffer({size,usage:u.COPY_SRC|u.STORAGE})
  const target=device.createBuffer({size,usage:u.MAP_READ|u.COPY_DST})
  const entries=[window.eyeUniform,input,output].map((buffer,binding)=>({binding,resource:{buffer}}))
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries})
  let previous=null
  window.restartNet=()=>{previous=null}
  const fix=x=>+x.toFixed(5)
  window.checkNet=async frame=>{
    const cmd=device.createCommandEncoder(),pass=cmd.beginComputePass()
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(count/64));pass.end()
    cmd.copyBufferToBuffer(output,0,target,0,size);device.queue.submit([cmd.finish()])
    await target.mapAsync(GPUMapMode.READ)
    const q=new Float32Array(target.getMappedRange()).slice()
    target.unmap()
    const {state:s,world:{rig}}=pilot,p=s.p,mat=eagle.palette
    let core=20,wing=20,contact=0,close=0,minY=20,error=0,most=0,nearest
    const bodies=[]
    for(const z of [-.31,-.22,-.113,0,.13,.24]){
      bodies.push([mat[12]+z*mat[8],mat[13]+z*mat[9],mat[14]+z*mat[10],z<-.25?.074:z>.2?.066:.12])
    }
    for(let i=0;i<q.length;i+=8){
      const x=q[i],y=q[i+1],z=q[i+2]
      if(previous){
        error=Math.max(error,Math.hypot(previous[i]-q[i+4],previous[i+1]-q[i+5],previous[i+2]-q[i+6]))
        most=Math.max(most,Math.hypot(previous[i]-x,previous[i+1]-y,previous[i+2]-z))
      }
      if(points[i*.5+3]===4)minY=Math.min(minY,y)
      if(Math.abs(z-p.z)>2||Math.abs(x-p.x)>2)continue
      for(const [u,v,w,r] of bodies){
        const clearance=Math.hypot(u-x,v-y,w-z)-r
        if(clearance<0)contact++
        if(clearance<core){
          core=clearance
          nearest=[...points.slice(i/2,i/2+3),x,y,z,u,v,w,r].map(fix)
        }
      }
      for(let j=0;j<rig.length;j+=3){
        const dx=x-p.x-rig[j],dy=y-p.y-rig[j+1],dz=z-p.z-rig[j+2]
        const d=dx*dx+dy*dy+dz*dz
        if(d<.051**2)close++
        wing=Math.min(wing,Math.sqrt(d))
      }
    }
    let stretched=0,ratio=0,ij
    for(const [i,j,d] of edges){
      const s=Math.hypot(q[i]-q[j],q[i+1]-q[j+1],q[i+2]-q[j+2])/d
      if(s>1.4)stretched++
      if(s>ratio){ratio=s;ij=[i/2,j/2]}
    }
    previous=q
    const edge=ij.flatMap(i=>points.slice(i,i+3).map(fix))
    return {frame,core:fix(core),wing:fix(wing),contact,close,minY:fix(minY),error:fix(error),most:fix(most),stretched,ratio:fix(ratio),edge,nearest}
  }
  return {x,z,angle,count,links:edges.length}
}
const {browser,page,errors}=await openPlayer(file,960,540,see)
try{
  await page.evaluate(install)
  const info=await page.evaluate(prepare,{points,edges})
  console.log(info)
  console.log('path arm velocity core wing step prior >1.4x longest contact close')
  const cases=flag==='--all'?variants:variants.filter(([name])=>(flag||'tree').split(',').includes(name))
  assert.ok(cases.length,'Please supply a valid approach or --all')
  for(const [name,start,at] of cases){
    const {frames,event}=await page.evaluate(async({start,at,first})=>{
      await rigStart({label:'tree',start})
      restartNet()
      const frames=[]
      for(let i=at-9;i<=at+(first?62:16);i++){await rigTo(i);frames.push(await checkNet(i))}
      return {frames,event:rigResult().events.find(e=>e.net)}
    },{start,at,first:name==='tree'})
    assert.deepEqual(errors,[])
    assert.ok(event,name+' missed the net')
    writeFileSync(out+'/tension'+(name==='tree'?'':'-'+name)+'.json',JSON.stringify({info,start,event,frames}))
    const peak=k=>Math.max(...frames.map(q=>q[k]))
    const low=k=>Math.min(...frames.map(q=>q[k]))
    console.log(name,event.side,event.vz.toFixed(2),low('core'),low('wing'),peak('most'),peak('error'),peak('stretched'),peak('ratio'),frames.filter(q=>q.contact).length,frames.filter(q=>q.close).length)
  }
}finally{await browser.close()}
