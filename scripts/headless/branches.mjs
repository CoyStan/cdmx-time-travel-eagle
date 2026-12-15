// Feed real geometry, wind, transform rows, root bone and impulse history
// through the local parts of mode 10 from rig.wgsl. Compare each vertex,
// then the mean of the ring or leaf edge used by the contact solver.
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {field,flights} from '../flight-lines.mjs'
import {load,sculpt,localDevice} from './actor-stage.mjs'
import {bendHistory} from '../../src/native/boughs.js'
import {crownWind,crownStrength,windPoint} from '../../src/native/foliage.js'
const {abs,min,max,hypot}=Math
const r=x=>+x.toFixed(7)
function shader(){
  function part(name,src='rig'){
    const code=load(src)
    const i=code.indexOf('fn '+name+'('),j=code.indexOf('\n}',i)
    assert.ok(i>=0&&j>i)
    return code.slice(i,j+2)
  }
  const code=load('rig')
  return `
${code.slice(0,code.indexOf('@group'))}
struct Pose{p:vec3f,n:vec3f}
struct Signals{contacts:array<vec4f,6>}
struct Sample{tree:Instance,body:vec4f,v:vec4f,clock:vec4f,signals:Signals}
struct Vertex{bent:vec4f,free:vec4f}
var<private> f:Signals;
@group(0) @binding(0) var<storage,read> input:array<Sample>;
@group(0) @binding(1) var<storage,read_write> points:array<Vertex>;
${load('frame').split('\n').find(line=>line.startsWith('fn unit('))}
${part('movePoint')}
${part('treeBend')}
${part('slipstream')}
${part('springMotion')}
${part('branchFreedom')}
${part('branchMotion')}
@compute @workgroup_size(64)
fn follow(@builtin(global_invocation_id) i:vec3u){
  if(i.x>=arrayLength(&input)){return;}
  let s=input[i.x];
  f=s.signals;
  let o=s.tree;
  let origin=vec3f(o.x.w,o.y.w,o.z.w);
  let flex=saturate(s.v.w);
  let bend=treeBend(s.v.xyz,origin,o.motion,flex,s.clock.x);
  var p=movePoint(o,s.v.xyz+bend.p);
  let center=movePoint(o,s.v.xyz);
  let freedom=flex*flex*o.motion.y;
  if(freedom>.001){p+=slipstream(center,s.body.xyz,freedom,s.body.w);}
  let give=branchFreedom(s.v.xyz,o.motion.y,flex);
  let hit=branchMotion(p,vec3f(0.,1.,0.),flex,s.clock.x,give);
  points[i.x]=Vertex(vec4f(hit.p,1.),vec4f(p,1.));
}
`
}
async function solve(gpu,samples){
  const {device,buffer,group}=gpu,n=samples.length
  assert.ok(n)
  const module=await gpu.shader('Moving branch rings',shader())
  const pipe=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'follow'}})
  const src=buffer('Branches',new Float32Array(samples.flat()),GPUBufferUsage.STORAGE)
  const result=buffer('Points',n*32,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
  const read=buffer('Rings',n*32,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
  const encoder=device.createCommandEncoder()
  const pass=encoder.beginComputePass()
  pass.setPipeline(pipe)
  pass.setBindGroup(0,group('Crown',pipe.getBindGroupLayout(0),[src,result]))
  pass.dispatchWorkgroups(Math.ceil(n/64))
  pass.end()
  encoder.copyBufferToBuffer(result,0,read,0,read.size)
  device.queue.submit([encoder.finish()])
  await read.mapAsync(GPUMapMode.READ)
  const data=new Float32Array(read.getMappedRange()).slice()
  read.unmap()
  return data
}
function pieceData(mesh,t,index,stage,scene){
  const arms=t.shape.arms.length
  const name='crown'+t.type,number=layer=>mesh.header.models[name+layer].nv
  let layer=0,count=5,first=number(0)-8*arms+Math.floor(index/3)*24+6*(index%3),step=6
  if(index>=arms){
    const j=index-arms,leaves=number(2)/6
    layer=j<leaves?2:3
    count=layer===2?2:number(3)/(8*leaves)
    step=layer===2?4:3*count
    first=layer===2?j*6:(j-leaves)*4*count
  }
  const buf=mesh.vertices(name+layer)
  const a=stage.values
  let matrix
  for(let k=0;k<scene.permanent*20;k+=20){
    if(a[k+15]===10&&a[k+3]===Math.fround(t.x)&&a[k+11]===Math.fround(t.z)&&
      a[k+17]===Math.fround(crownStrength[layer])&&a[k+18]===t.type){
      matrix=Array.from(a.subarray(k,k+20));break
    }
  }
  assert.ok(matrix)
  function ring(i){
    const k=(first+i*step)*40
    return Array.from({length:count},(_,j)=>{
      const a=k+40*j
      return [buf.readFloatLE(a),buf.readFloatLE(a+4),buf.readFloatLE(a+8),max(0,buf.readInt8(a+15)/127)]
    })
  }
  return {layer,matrix,edges:[ring(0),ring(1)],vertex(id){
    const a=(first+id)*40
    return [buf.readFloatLE(a),buf.readFloatLE(a+4),buf.readFloatLE(a+8),max(0,buf.readInt8(a+15)/127)]
  }}
}
const arr=p=>[p.x,p.y,p.z],distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
function between(p,a,b){
  const d=b.map((x,j)=>x-a[j])
  const h=max(0,min(1,d.reduce((sum,x,j)=>sum+x*(p[j]-a[j]),0)/max(1e-8,d.reduce((sum,x)=>sum+x*x,0))))
  return distance(p,a.map((x,j)=>x+h*d[j]))
}
async function main(){
  const gpu=await localDevice(),mesh=sculpt()
  const {pilot,run,eagle,stage,scene}=field({cast:true}),w=pilot.world,flex=w.flex
  const [file,...names]=process.argv.slice(2)
  const ages=[0,.016,.05,.1,.167,.245,.35,.55,.75,.92],reports=[],samples=[],actual=[],record=[]
  for(const name of names.length?names:['street','tree','quay','market'])for(const fps of (process.env.RATES||'60').split(',').map(Number)){
    const events=new Float32Array(24),queue=[]
    w.flex=(s,dt)=>{
      flex(s,dt)
      const time=3+s.elapsed
      for(let j=s.moments.length-1;j>=0;j--){
        const e=s.moments[j]
        if(abs(e.at-s.elapsed)>1e-6)break
        if(e.kind!=='branch'&&e.kind!=='leaves')continue
        const o=w.list.find(q=>q.grove&&q.grove.x===e.treeX&&q.grove.z===e.treeZ)
        assert.ok(o)
        const t=o.grove,data=pieceData(mesh,t,e.index,stage,scene)
        const report={name,fps,hit:e.kind,side:e.side,tree:[e.treeX,e.treeZ],species:t.type,layer:data.layer,index:e.index,time:r(e.at),force:r(e.force),checks:[]}
        reports.push(report)
        queue.push({e,o,data,report,point:t.shape.points[e.index]})
      }
      if(!queue.length)return
      bendHistory(events,0,s,time)
      const [x,y,z]=eagle.palette.subarray(12,15)
      const pose={p:{x,y,z},speed:s.speed}
      for(const {e,o,data,report,point} of queue){
        if(report.checks.length===ages.length||s.elapsed-e.at+1e-6<ages[report.checks.length])continue
        const wind=crownWind(o.grove,time)
        const world=(v,body)=>arr(windPoint({},v,o,wind,time,body,events,point.strength))
        const row={age:r(s.elapsed-e.at),head:0,error:0,kick:0}
        const pair=[point.root,point.tip].map(v=>world(v,pose))
        for(const [k,vertices] of data.edges.entries()){
          const mean=vertices[0].map((_,i)=>vertices.reduce((sum,x)=>sum+x[i],0)/vertices.length)
          assert.ok(distance(mean,k?point.tip:point.root)<.00001)
          for(const v of vertices){
            actual.push(world(v,pose))
            samples.push([...data.matrix,x,y,z,s.speed,...v,time,0,0,0,...events])
          }
        }
        const end=samples.length
        let weights
        if(e.probe!==undefined){
          const j=e.probe*6
          weights=point.pattern.slice(j+3,j+6)
          for(let i=0;i<3;i++){
            const v=data.vertex(point.pattern[j+i])
            actual.push(world(v,pose))
            samples.push([...data.matrix,x,y,z,s.speed,...v,time,0,0,0,...events])
          }
        }
        record.push({end,count:data.edges[0].length,pair,e,row,weights})
        report.checks.push(row)
      }
    }
    run({...flights[name],at:3,fps,plunge:true})
  }
  const data=await solve(gpu,samples)
  for(const {end,count,pair,e,row,weights} of record){
    const edge=[]
    for(let j=0;j<2;j++){
      const avg=[0,0,0]
      for(let n=end-count*(2-j);n<end-count*(1-j);n++){
        const point=data.subarray(n*8,n*8+3)
        const kick=distance(point,data.subarray(n*8+4,n*8+7))
        row.kick=max(row.kick,r(kick))
        row.error=max(row.error,r(distance(point,actual[n])))
        for(let i=0;i<3;i++)avg[i]+=point[i]/count
      }
      row.head=max(row.head,r(distance(avg,pair[j])))
      edge.push(avg)
    }
    if(weights){
      const probe=[0,0,0]
      for(let j=0;j<3;j++){
        const n=end+j,point=data.subarray(n*8,n*8+3)
        row.kick=max(row.kick,r(distance(point,data.subarray(n*8+4,n*8+7))))
        row.error=max(row.error,r(distance(point,actual[n])))
        for(let k=0;k<3;k++)probe[k]+=point[k]*weights[j]
      }
      row.probe=probe.map(r)
      if(!row.age)row.fromHit=r(distance(arr(e),probe))
    }else if(!row.age)row.fromHit=r(between(arr(e),...edge))
  }
  const rows=reports.flatMap(q=>q.checks)
  const largest=(set,key)=>max(...set.map(q=>q[key]))
  const results={samples:samples.length,hits:reports.length,poses:rows.length,maxVertex:largest(rows,'error'),
    maxAxis:largest(rows,'head'),maxContact:largest(rows.filter(q=>!q.age),'fromHit'),maxKick:largest(rows,'kick'),info:gpu.info,reports}
  for(const q of reports)console.log(q.name,q.fps,q.hit,q.index,q.time,'m',q.checks[0].fromHit,'peak',largest(q.checks,'kick'),'end',q.checks.at(-1).kick)
  console.log(JSON.stringify({...results,info:undefined,reports:undefined}))
  writeFileSync(file,JSON.stringify(results,null,2))
  assert.ok(gpu.info.errors.length===0)
  assert.ok(results.maxVertex<.0002&&results.maxContact<.004&&results.maxKick>.02)
  gpu.device.destroy()
}
main().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1)})
