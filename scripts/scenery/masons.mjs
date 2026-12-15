// Build tenons and through courses independently of the original mesh,
// using the original authoring frame and metric dimensions.
import {districtPack} from './district-pack.mjs'
import {dressed} from './dressed-stone.mjs'
import {colors} from './workshop.mjs'
import {role} from '../../src/native/materials.js'
import {templeCourses} from '../../src/native/masons.js'
import {SOLID} from '../../src/native/scene.js'
import {skylens} from './skylens.mjs'
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'

const pack=districtPack()
const {r,pick}=colors(17054193)
const decks=templeCourses()
const {PI,ceil}=Math
const banks=[
  [0xd7ddde,0xd6d3c6,0xbdccdc,0xe8dccb,0xadadb1,0xd5dee2,0xb6c3cb],
  [0x72503d,0x82563b,0x62463d,0x755044,0x7d4e3a],
  [0xf3ede8,0xe1d7c7,0xc7c8c4,0xe3d7d2,0xd3d5d3]]
const pose=[]
for(let profile=0;profile<5;profile++){
  const key='talud'+profile+'_'
  const shape=profile<3?decks[0].stones.find(s=>s.profile===profile):decks[0].shelves[profile-3]
  const shelf=profile>=3
  const width=shelf?1.26:profile===2?.39:.42,depth=shelf?.39:profile===2?.93:.72
  const root=(profile===2?1.38:1.29+.22*profile)-.065-(shape.y-4.9+shape.h/2)*2.12/7.1
  const options={projected:true,first:shelf?22:16,second:shelf?63:54,far:1470,medium:0,remote:0,mask:SOLID,behavior:role.stone}
  const tints=banks[shelf?profile-2:0]
  const variants=tints.map((color,j)=>{
    const id=key+j
    const opt={seed:789637+457*profile+59*j,width,depth,height:shape.h,shelf,root,color,
      basalt:profile===3,core:profile===3?0x674537:0x969192}
    pack.kit(id,opt.seed,(g,lod)=>dressed(g,lod,opt),options)
    return id
  })
  function place(x,y,z,yaw,w=width){
    const id=pick(variants),value=r(.88,1.071)
    const tint=[value*r(.958,1.03),value,value*r(.934,1.067)]
    pack.place(id,x,y,z,yaw,w/width,1,1,tint)
    pose.push({profile,id,x,y,z,w,h:shape.h,d:depth,yaw})
  }
  for(const {stones,shelves} of decks){
    if(!shelf){
      for(const s of stones)if(s.profile===profile)place(s.x,s.y+s.h/2,s.z,s.yaw)
      continue
    }
    const {x,y,z,w,d,h}=shelves[profile-3]
    for(const horizontal of [false,true])for(const side of [-1,1]){
      const span=horizontal?w:d-2*depth+.021
      const cnt=ceil(span/width)
      const weights=Array.from({length:cnt},()=>r(.677,1.291))
      const meter=span/weights.reduce((a,b)=>a+b)
      let cursor=-span*.5
      for(const wt of weights){
        const len=wt*meter,u=cursor+len*.5
        const cut=len-r(.002,.006)
        if(horizontal)place(x+u,y+h/2,z+side*(d-depth)*.5,side===1?0:PI,cut)
        else place(x+side*(w-depth)*.5,y+h/2,z+u,side*PI/2,cut)
        cursor+=len
      }
      assert(Math.abs(cursor-span*.5)<1e-8)
    }
  }
}
const art=pack.save('public/art/masons.bin.gz',ctx=>skylens(ctx,()=>true,80))
const count=Array.from({length:5},(_,i)=>pose.filter(s=>s.profile===i).length)
const tris=Array(3).fill(0).map((_,i)=>pose.reduce((n,s)=>n+art.report[s.id].tris[i],0))
console.log('Courses',count,'triangles per level',tris,'file',art.bytes)
if(process.env.MASON_DATA)writeFileSync(process.env.MASON_DATA,JSON.stringify({art,count,tris,pose}))
