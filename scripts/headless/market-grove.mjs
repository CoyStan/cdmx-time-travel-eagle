// Check the former market bonus against all five bird surfaces, including
// independent covert motion. Treat each tree card as solid unless it
// approaches the bird. Refine those over the occupied texture cells.
// Endpoints of consecutive display frames share the same bound.
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
import {field,flights} from '../flight-lines.mjs'
import {localDevice,sculpt} from './actor-stage.mjs'
import {birdStage} from './bird-stage.mjs'
import {crownWind,crownStrength,windPoint} from '../../src/native/foliage.js'
import {bendHistory} from '../../src/native/boughs.js'
import {leafAtlas} from './leaf-texture.mjs'
const atlas=await leafAtlas()
const {min,max,sqrt,abs,hypot}=Math
const r=x=>+x.toFixed(6)
const axes=[]
for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)for(let z=-2;z<=2;z++){
  const d=sqrt(x*x+y*y+z*z)
  if(!d||!(x%2||y%2||z%2))continue
  axes.push([x/d,y/d,z/d])
}
function projection(points){
  const hi=axes.map(([x,y,z])=>{
    let f=-Infinity
    for(let k=0;k<points.length;k+=4)f=max(f,points[k]*x+points[k+1]*y+points[k+2]*z)
    return f
  })
  return hi
}
function crown(mesh,tree){
  const data=[],t=tree.grove
  for(let layer=2;layer<=4;layer++){
    const name='crown'+t.type+layer
    if(!mesh.header.models[name])continue
    const raw=mesh.vertices(name)
    const vertices=[]
    for(let j=0;j<raw.length;j+=40)vertices.push([raw.readFloatLE(j),raw.readFloatLE(j+4),raw.readFloatLE(j+8),max(0,raw.readInt8(j+15)/127)])
    const n=layer===3?vertices.length/(mesh.header.models['crown'+t.type+2].nv/3):6
    // Stems and blades in the closest layer have different vertex
    // counts. Keep each indexed component in one separating hull.
    let sizes
    if(layer===4){
      const {e,ne}=mesh.header.models[name],offset=40*mesh.header.nv+4*e
      const last=new Uint32Array(vertices.length)
      for(let k=0;k<ne;k+=3){
        const tri=[0,1,2].map(i=>mesh.raw.readUInt32LE(offset+4*(k+i)))
        const j=min(...tri)
        last[j]=max(last[j],...tri)
      }
      sizes=new Uint32Array(vertices.length)
      for(let lo=0;lo<vertices.length;lo+=sizes[lo]){
        let hi=lo
        for(let j=lo;j<=hi;j++)hi=max(hi,last[j])
        sizes[lo]=hi-lo+1
      }
    }
    data.push({layer,vertices,n,sizes,raw})
  }
  return data
}
function foliage(frame,o,data){
  const {time,state,events}=frame
  const body={p:{x:frame.m[12],y:frame.m[13],z:frame.m[14]},speed:state.speed}
  const drive=crownWind(o.grove,time)
  return data.map(({vertices,layer})=>vertices.map(v=>windPoint({},v,o,drive,time,body,events,crownStrength[layer])))
}
function triangles(mesh,bird){
  const {header,raw}=mesh
  const all=new Uint32Array(raw.buffer,raw.byteOffset+header.nv*40,header.ne)
  const lists=Object.entries(bird.parts)
  const ids=new Uint32Array(lists.reduce((sum,[name])=>sum+header.models[name].ne,0))
  let j=0
  for(const [name,part] of lists){
    const {e,ne}=header.models[name]
    for(let i=e;i<e+ne;i++)ids[j++]=4*(part.start+all[i])
  }
  assert.ok(ids.every(k=>k<bird.n*4))
  return ids
}
// A single plane under all five surfaces can cut through the empty
// space between a tucked wing and the tail. Split the index stream
// down to single triangles if a group has no shared separating plane.
const bits=new Map()
const cells=36
function occupied(tile){
  if(bits.has(tile))return bits.get(tile)
  const mask=new Uint8Array(cells*cells)
  const pitch=atlas.width/4
  const left=tile%4*pitch,top=(tile>>2)*pitch
  // Even faint (20% alpha) texels cover the cell. Extend coverage
  // three texels either side to include the filtered edge.
  for(let y=0;y<pitch;y++)for(let x=0;x<pitch;x++){
    if(atlas.look(left+x,top+y)<.2)continue
    const x0=max(0,Math.floor((x/pitch-.016-3/pitch)*cells/.968))
    const x1=min(cells-1,Math.floor((x/pitch-.016+4/pitch)*cells/.968))
    const y0=max(0,Math.floor((.98-y/pitch-4/pitch)*cells/.964))
    const y1=min(cells-1,Math.floor((.98-y/pitch+3/pitch)*cells/.964))
    for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++)mask[v*cells+u]=1
  }
  bits.set(tile,mask)
  return mask
}
function patches(group,last,offset,n,part){
  const tile=Math.floor(part.raw.readFloatLE(offset*40+16)*4)+4*Math.floor(part.raw.readFloatLE(offset*40+20)*4)
  const columns=n===12?3:2
  const mask=occupied(tile),rows=n/columns-1,all=[]
  assert.equal(cells%rows,0)
  for(let v=0;v<cells;v++)for(let u=0;u<cells;u++){
    if(!mask[u+v*cells])continue
    const row=Math.floor(v*rows/cells),column=Math.floor(u*(columns-1)/cells),j=offset+row*columns+column
    const l=u*(columns-1)/cells-column,r=(u+1)*(columns-1)/cells-column,b=v*rows/cells-row,t=(v+1)*rows/cells-row
    const corners=[[l,b],[l,t],[r,b],[r,t]]
    // If the cell straddles the diagonal include both intersections,
    // so the whole patch in either triangle lies in the convex hull.
    const p=max(l,b),q=min(r,t)
    if(p<q)corners.push([p,p],[q,q])
    const mins=new Float64Array(axes.length*2).fill(Infinity)
    for(const [k,verts] of [group,last].entries()){
      for(const [s,h] of corners){
        const a=verts[j],b=verts[j+columns+1],c=verts[j+(s>=h?1:columns)]
        const i=1-max(s,h),l=min(s,h),m=abs(s-h)
        const x=a.x*i+b.x*l+c.x*m,y=a.y*i+b.y*l+c.y*m,z=a.z*i+b.z*l+c.z*m
        for(let f=0;f<axes.length;f++){
          const w=axes[f],t=2*f+k
          mins[t]=min(mins[t],x*w[0]+y*w[1]+z*w[2])
        }
      }
    }
    all.push(mins)
  }
  return all
}
function refine(group,last,j,n,points,prior,ids,best,part){
  const planes=axes.map(axis=>{
    const [x,y,z]=axis
    let a=Infinity,b=Infinity
    for(let k=j;k<j+n;k++){
      const v=group[k],w=last[k]
      a=min(a,v.x*x+v.y*y+v.z*z);b=min(b,w.x*x+w.y*y+w.z*z)
    }
    return {x,y,z,a,b}
  })
  planes.unshift(planes.splice(best,1)[0])
  let regions
  const top=new Float64Array(axes.length*2)
  function leafBound(from){
    regions??=patches(group,last,j,n,part)
    top.fill(-Infinity)
    for(let k=0;k<3;k++){
      const id=ids[from+k]
      for(let i=0;i<axes.length;i++){
        const axis=axes[i],x=axis[0],y=axis[1],z=axis[2]
        top[i*2]=max(top[i*2],points[id]*x+points[id+1]*y+points[id+2]*z)
        top[i*2+1]=max(top[i*2+1],prior[id]*x+prior[id+1]*y+prior[id+2]*z)
      }
    }
    let bound=Infinity
    for(const low of regions){
      let gap=-Infinity
      for(let i=0;i<top.length;i+=2){
        gap=max(gap,min(low[i]-top[i],low[i+1]-top[i+1]))
        if(gap>=min(.084,bound))break
      }
      bound=min(bound,gap)
    }
    return bound
  }
  function bound(from,size){
    let gap=-Infinity
    for(let i=0;i<planes.length;i++){
      const {x,y,z,a,b}=planes[i]
      let f=Infinity
      for(let k=from;k<from+size;k++){
        const p=ids[k]
        f=min(f,a-points[p]*x-points[p+1]*y-points[p+2]*z,
          b-prior[p]*x-prior[p+1]*y-prior[p+2]*z)
        if(f<=gap)break
      }
      gap=max(gap,f)
      if(gap>=.12)return gap
    }
    if(gap>.081)return gap
    if(size<=3)return part.layer===4?gap:max(gap,leafBound(from))
    const split=3*Math.floor(size/6)
    return min(bound(from,split),bound(from+split,size-split))
  }
  let gap=Infinity
  for(let k=0;k<ids.length;k+=384)gap=min(gap,bound(k,min(384,ids.length-k)))
  return gap
}
function separate(a,b,v,w,parts,points,prior,ids){
  let minimum=Infinity,where
  for(let layer=0;layer<parts.length;layer++){
    const {sizes}=parts[layer],group=v[layer],last=w[layer]
    for(let j=0,n;j<group.length;j+=n){
      n=sizes?sizes[j]:parts[layer].n
      let distance=-Infinity,axis
      for(let i=0;i<axes.length;i++){
        const [x,y,z]=axes[i]
        let low=Infinity
        for(let k=j;k<j+n;k++){
          const q=group[k],p=last[k]
          low=min(low,q.x*x+q.y*y+q.z*z-a[i],p.x*x+p.y*y+p.z*z-b[i])
          if(low<=distance)break
        }
        if(low>distance){distance=low;axis=i}
        if(distance>=minimum)break
      }
      const coarse=distance
      if(distance<.081&&distance<minimum)distance=refine(group,last,j,n,points,prior,ids,axis,parts[layer])
      if(distance<minimum){minimum=distance;where={layer:parts[layer].layer,first:j,coarse:r(coarse),axis:axes[axis].map(r)}}
    }
  }
  return {minimum:r(minimum),...where}
}
async function main(){
  const gpu=await localDevice(),mesh=sculpt()
  const {run,pilot,eagle,camera}=field()
  const blade=await birdStage(gpu,mesh,eagle)
  const ids=triangles(mesh,blade)
  const [file]=process.argv.slice(2)
  const result={vertices:blade.n,triangles:ids.length/3,parts:blade.parts,springs:blade.springs,axes:axes.length,cells,atlas:atlas.hash,runs:[]}
  console.log('Bird',blade.n,blade.springs)
  for(const fps of (process.env.RATES||'60').split(',').map(Number)){
    const frames=[],trees=new Set()
    const flight=run({...flights.market,plunge:true,fps,after(s,world,time){
      const events=new Float32Array(24)
      bendHistory(events,0,s,time)
      const test=s.elapsed>=3.23&&s.elapsed<=3.94
      if(test)for(const o of pilot.world.list)if(o.grove&&hypot(o.grove.x-s.p.x,o.grove.z-s.p.z)<2.2+.72*max(o.grove.w,o.grove.d))trees.add(o)
      frames.push({state:{...s,p:{...s.p}},time,m:eagle.palette.slice(),events,test,
        view:{eye:camera.position.array(),focal:270/Math.tan(camera.fov*Math.PI/360)}})
    }})
    const targets=[...trees].map(o=>({o,data:crown(mesh,o)}))
    assert.ok(targets.length)
    const report={fps,trees:targets.map(({o,data})=>({x:o.grove.x,z:o.grove.z,type:o.grove.type,
      vertices:data.reduce((sum,layer)=>sum+layer.vertices.length,0)})),events:flight.events.map(e=>[e.kind,r(e.at)]),samples:[]}
    let prior,oldPoints
    for(let i=0;i<frames.length;i++){
      const row=frames[i]
      eagle.palette.set(row.m)
      const read=blade.pose(row.state,row.time,1/fps,i<2,row.test,row.view)
      if(!read)continue
      const points=await read()
      const hi=projection(points)
      let distance=Infinity,bound
      for(const target of targets){
        const {o,data}=target
        const v=foliage(row,o,data),w=target.last||v
        const q=separate(hi,prior||hi,v,w,data,points,oldPoints||points,ids)
        if(q.minimum<distance){distance=q.minimum;bound={...q,tree:[o.grove.x,o.grove.z]}}
        target.last=v
      }
      report.samples.push({at:r(row.state.elapsed),...bound})
      prior=hi;oldPoints=points
    }
    report.closest=report.samples.reduce((a,q)=>a.minimum<q.minimum?a:q)
    result.runs.push(report)
    writeFileSync(file,JSON.stringify(result,null,2))
    console.log('Market',fps,report.trees.length,report.samples.length,JSON.stringify(report.closest))
  }
  assert.ok(!gpu.info.errors.length)
  if(process.env.ASSERT)for(const q of result.runs)assert.ok(q.closest.minimum>.01)
  gpu.device.destroy()
}
main().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1)})
