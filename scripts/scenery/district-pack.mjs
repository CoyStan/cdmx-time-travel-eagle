// Author small, nonblocking detail in metres, then stream it to a separate
// draw list. The scene's culler addresses the same owner at all distances.
import {gzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {simplify} from '../people/wardrobe.mjs'
import {workshop} from './workshop.mjs'
import {masked,STRIDE,role} from '../../src/native/materials.js'
import {linear} from '../../src/native/math.js'
import {DETAIL} from '../../src/native/scene.js'
const {min,max,round,sqrt,sin,cos,hypot}=Math
const clamp=(x,a,b)=>min(b,max(a,x))

export function districtPack(){
  let nv=0,ne=0
  const models=[],vertices=[],indices=[],poses=[],spheres=[],types=new Map(),report={}
  function append(name,geo,behavior,from=null){
    geo.computeBoundingBox()
    const {position,normal,uv,layer,color,dye}=geo.attributes
    const index=Uint32Array.from(geo.index.array)
    assert(index.length>0&&index.length%3===0&&index.every(i=>i<position.count),name+' indices')
    const box=geo.boundingBox
    const mesh={name,behavior,v:nv,nv:position.count,e:ne,ne:index.length,
      min:box.min.toArray(),max:box.max.toArray(),material:0,cutout:false}
    if(from)mesh.from=from
    const data=Buffer.alloc(STRIDE*mesh.nv)
    for(let i=0;i<mesh.nv;i++){
      const id=layer.getX(i)
      const k=i*STRIDE
      const n=hypot(normal.getX(i),normal.getY(i),normal.getZ(i))
      for(let j=0;j<3;j++){
        const p=position.array[i*3+j]
        const c=color.array[i*3+j]
        if(!Number.isFinite(p+n+c))throw Error(name+' invalid vector at '+i)
        data.writeFloatLE(p,k+j*4)
        const u=n>.001?normal.array[i*3+j]/n:+(j===1)
        data.writeInt8(round(127*clamp(u,-1,1)),k+12+j)
        data[k+24+j]=round(127.5*sqrt(clamp(c,0,4)))
      }
      data.writeInt8(round(127*clamp(dye.getX(i),0,1)),k+15)
      assert(Number.isFinite(uv.getX(i)+uv.getY(i)),name+' UV')
      data.writeFloatLE(uv.getX(i),k+16)
      data.writeFloatLE(uv.getY(i),k+20)
      data[k+27]=id
      data.writeInt16LE(1,k+30)
      // Carry a contact term even when the individual stem is subpixel.
      const depth=(position.getY(i)-mesh.min[1])/(mesh.max[1]-mesh.min[1]+.001)
      const fill=clamp(1.2*depth,0,1)
      data[k+36]=data[k+37]=round(158+91*sqrt(fill))
      data[k+38]=data[k+39]=round(212+41*fill)
      mesh.cutout||=masked(id)
    }
    models.push(mesh)
    vertices.push(data)
    indices.push(Buffer.from(index.buffer))
    nv+=position.count;ne+=index.length
    return mesh
  }
  function kit(key,seed,build,{projected=false,first=18,second=68,far=298,medium=449,remote=56,behavior=role.trade,mask=DETAIL}={}){
    const name='courts_'+key
    assert(!types.has(key))
    const draw=level=>{
      const g=workshop(seed)
      build(g,level)
      return g.finish()
    }
    const geo=draw(0),id=models.length
    const main=append(name,geo,behavior)
    const mesh=(n,level)=>n===0?draw(level):simplify(geo,min(geo.index.count/3-1,n),level===2)
    const secondMesh=append(name+'_1',mesh(medium,1),behavior,name)
    const distantMesh=append(name+'_2',mesh(remote,2),behavior,name)
    main.street={middle:secondMesh.name,remote:distantMesh.name,first,second}
    if(projected)main.street.projected=true
    const all=[main,secondMesh,distantMesh]
    const a=main.min.map((_,j)=>min(...all.map(m=>m.min[j])))
    const b=main.max.map((_,j)=>max(...all.map(m=>m.max[j])))
    const center=b.map((x,j)=>(x+a[j])*.5)
    const extents=b.map((x,j)=>(x-a[j])*.5)
    types.set(key,{id,behavior,mask,far,center,extents})
    report[key]={count:0,tris:all.map(m=>m.ne/3),a,b}
  }
  function place(key,x,y,z,yaw=0,w=1,h=1,d=1,tint=0xffffff,view=null){
    const {id,behavior,mask,far,center,extents}=types.get(key)
    const a=typeof tint==='number'?linear(tint):tint,s=sin(yaw),c=cos(yaw)
    const p=[c*w,0,s*d,x,0,h,0,y,-s*w,0,c*d,z,...a,behavior,0,0,0,0]
    const r=hypot(w*extents[0],h*extents[1],d*extents[2])
    const b=[x+c*w*center[0]+s*d*center[2],y+h*center[1],z-s*w*center[0]+c*d*center[2],
      r+(behavior===role.trade?.045:.281),0,view?.far??far,id,view?.mask??mask]
    assert(p.length===20&&b.every(Number.isFinite)&&p.every(Number.isFinite)&&w*h*d>0,key)
    poses.push(...p);spheres.push(...b);report[key].count++
  }
  function save(filename,finish){
    const count=poses.length/20
    const header=Buffer.from(JSON.stringify({version:1,nv,ne,models,count}))
    const prefix=Buffer.alloc((header.length+7)&~3)
    prefix.writeUInt32LE(header.length);header.copy(prefix,4)
    const raw=Buffer.concat([prefix,...vertices,...indices,
      Buffer.from(Float32Array.from(poses).buffer),Buffer.from(Float32Array.from(spheres).buffer)])
    assert.equal(raw.length,prefix.length+nv*STRIDE+ne*4+count*112)
    if(finish)finish({raw,models,nv,start:prefix.length})
    const data=gzipSync(raw,{level:7})
    writeFileSync(filename,data)
    return {count,nv,ne,models:models.length,bytes:data.length,report}
  }
  return {kit,place,save,types}
}
