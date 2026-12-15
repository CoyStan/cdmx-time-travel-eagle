// Compile local displacement and normal differences. At most six shape
// keys have an appreciable effect on one surface point. Unused bytes are
// zero and the body, clothing and hair need no slots. Costs depend on
// visible vertices, not the number of residents in the city.
import * as T from 'three'
import {gzipSync} from 'node:zlib'
import {writeFileSync,renameSync} from 'node:fs'
import {targets} from './profiles.mjs'

const {abs,hypot,round,min,max}=Math
const slots=6,recordBytes=slots*8
const keys=[
  ['eye-left-closure','eye-right-closure'],
  ['eye-left-slit','eye-right-slit'],
  ['eyebrows-left-down','eyebrows-right-down'],
  ['eyebrows-left-extern-up','eyebrows-left-inner-up'],
  ['eyebrows-right-extern-up','eyebrows-right-inner-up'],
  ['nose-left-dilatation','nose-right-dilatation'],
  ['mouth-corner-puller'],['mouth-depression'],
  ['mouth-open'],['mouth-parling'],['mouth-pursing'],['mouth-compression']
]
const snorm=x=>round(min(1,max(-1,x))*127)
const parts=[],unique=new Map()
let count=0
export function writePerformance(dir){
  if(!count)return
  const bytes=gzipSync(Buffer.concat(parts),{level:9})
  const path=dir+'dialogue.bin.gz'
  writeFileSync(path+'.part',bytes)
  renameSync(path+'.part',path)
  console.log('Face controls',count,'samples of',recordBytes,'bytes each,',bytes.length,'compressed')
}
// Averaged normals regenerated for each expression. Do this before
// reduction so the same samples can be used on every detail mesh.
function normals(g,coords){
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.BufferAttribute(coords,3))
  out.setIndex(g.indices)
  out.computeVertexNormals()
  const a=out.attributes.normal
  for(const [i,j] of g.seam){
    const avg=new T.Vector3().fromBufferAttribute(a,i).add(new T.Vector3().fromBufferAttribute(a,j)).normalize()
    a.setXYZ(i,...avg.toArray());a.setXYZ(j,...avg.toArray())
  }
  return a.array
}
function expression(body,names){
  const values=new Float32Array(body.p.length*3)
  for(const [i,variant] of ['asian','caucasian','african'].entries()){
    for(const name of names){
      const scale=body.scale*body.blend[i]
      for(const [id,x,y,z] of targets[variant+'/'+name]){
        const k=id*3
        values[k]+=x*scale;values[k+1]+=y*scale;values[k+2]+=z*scale
      }
    }
  }
  return values
}
export function actions(body,g){
  const sources=[]
  function track(index,influences){
    sources.push([index,influences])
  }
  function register(surface){
    return (index,i)=>{
      const p=surface.p[i]
      if(p.y>body.pivots[4].y-.118&&abs(p.x)<.112)track(index,surface.stencil[i]??[[i,1]])
    }
  }
  function attachment(shape){
    return (index,i)=>{
      const [a,b,c,x,y,z]=shape.fitting[i]
      track(index,b===undefined?[[a,1]]:[[a,x],[b,y],[c,z]])
    }
  }
  function bake(){
    const basis=Float32Array.from(g.p),rest=normals(g,basis)
    const alters=keys.map(names=>{
      const offsets=expression(body,names)
      const image=basis.slice()
      for(const [j,binding] of sources){
        for(const [a,w] of binding){
          for(let k=0;k<3;k++)image[j*3+k]+=w*offsets[a*3+k]
        }
      }
      const rotated=normals(g,image)
      return {image,rotated}
    })
    const row=Buffer.alloc(recordBytes)
    for(const [j] of sources){
      const a=j*3
      const deltas=[]
      for(let i=0;i<keys.length;i++){
        const {image,rotated}=alters[i]
        const dp=[0,1,2].map(k=>image[a+k]-basis[a+k])
        const dn=[0,1,2].map(k=>rotated[a+k]-rest[a+k])
        const strength=hypot(...dp)+.0036*hypot(...dn)
        if(strength<.000066)continue
        deltas.push({dp,dn,strength,i})
      }
      if(!deltas.length)continue
      deltas.sort((a,b)=>b.strength-a.strength)
      row.fill(0)
      for(let m=0;m<min(slots,deltas.length);m++){
        const {dp,dn,i}=deltas[m]
        const mm=max(.25,ceilQuarter(max(...dp.map(abs))*1000))
        for(let k=0;k<3;k++){
          row.writeInt8(snorm(dp[k]*1000/mm),m*8+k)
          row.writeInt8(snorm(dn[k]/1.49),m*8+4+k)
        }
        row[8*m+3]=i
        row[8*m+7]=min(255,mm*4)
      }
      const key=row.toString('base64')
      let id=unique.get(key)
      if(id===undefined){
        id=count++
        unique.set(key,id)
        parts.push(Buffer.from(row))
      }
      // The sign bit marks a face index. Retain the two largest
      // influences for the neck to cranium transition.
      const w=4*j,first=g.joints[w]&1023,second=g.joints[w+1]&1023
      const x=round(first*1023/(first+second))
      g.joints[w]=(g.joints[w]&~1023)|x
      g.joints[w+1]=(g.joints[w+1]&~1023)|(1023-x)
      g.joints[w+2]=id&32767
      g.joints[w+3]=-1-(id>>15)
    }
  }
  return {register,attachment,bake,track}
}
const ceilQuarter=x=>Math.ceil(x*4)*.25

