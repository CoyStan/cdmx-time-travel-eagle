import {STRIDE,masked} from './materials.js'

// Reorder faces in a mixed actor once at upload time. Positions, weights,
// actor IDs, faces, winding and order within each material are unchanged.
// Some grooms contain both solid strands and a cutout border on one scalp.
export function groupSurfaces(models,v,e){
  let tail=new Uint32Array()
  for(const m of Object.values(models)){
    m.cutout=false
    const end=(m.v+m.nv)*STRIDE
    for(let k=m.v*STRIDE+27;k<end;k+=STRIDE){
      if(masked(v[k])){m.cutout=true;break}
    }
    if(!m.cutout||!(m.behavior===1||m.behavior===11))continue
    const pigment=m.v*STRIDE+27
    if(tail.length<m.ne)tail=new Uint32Array(m.ne)
    let solid=m.e,foliage=0
    for(let i=m.e;i<m.e+m.ne;i+=3){
      const a=e[i],b=e[i+1],c=e[i+2]
      if(masked(v[pigment+STRIDE*a])||masked(v[pigment+STRIDE*b])||masked(v[pigment+STRIDE*c])){
        tail[foliage++]=a;tail[foliage++]=b;tail[foliage++]=c
      }else{
        e[solid++]=a;e[solid++]=b;e[solid++]=c
      }
    }
    e.set(tail.subarray(0,foliage),solid)
    if(foliage===0)m.cutout=false
    else if(solid>m.e)m.opaqueLength=solid-m.e
  }
}

// An actor has one pose, while each camera needs a different triangle
// count. The compute pass can send the same posed ID to a different bin in
// the reflection or in each shadow map. No second pose or draw-list readback.
export function visibilityRanges(models){
  let spare=models.length
  const slots=new Uint32Array((spare+models.filter(m=>m.opaqueLength).length*2)*5)
  const list=new Uint32Array(models.length*8)
  const lookup=new Map(models.map(m=>[m.name,m]))
  const live=new Set()
  let count=0
  for(const m of models){
    let capacity=m.capacity
    if(m.from){
      const main=lookup.get(m.from)
      // Aliases have their own draw range but no second placement.
      // All potential source instances can be visible in one camera.
      capacity=m.capacity=main.capacity
      m.passMask=main.passMask|(m.wide?4:0)
    }
    if(m.street){
      const {middle,remote,first,second}=m.street
      list.set([m.street.projected?5:4,m.id,lookup.get(middle).id,lookup.get(remote).id,
        Math.round(first*100),Math.round(second*100),0,0],m.id*8)
    }
    if(m.horizon){
      const {name,range,wide}=m.horizon
      list.set([3,lookup.get(name).id,range,wide,0,0,0,0],m.id*8)
      if(wide&&name===m.name)m.passMask|=4
    }
    const actor=/^actor(\d+)([0-4])$/.exec(m.name)
    if(actor){
      const family=[0,4,1,2,3].map(n=>lookup.get('actor'+actor[1]+n))
      if(family.every(Boolean)){
        // Keep a full-size range per possible destination. Even if all
        // actors fall into one bin there is no overlap with another draw.
        capacity=family.reduce((a,b)=>a+b.capacity,0)
        list.set([1,...family.map(b=>b.id),0,m.poseOffset||0],m.id*8)
        if(capacity>0)live.add(m.id)
      }
    }
    if(m.behavior===1){
      if(m.master){
        capacity=lookup.get(m.master).capacity
        if(capacity)live.add(m.id)
      }else if(lookup.has(m.name+'_2')){
        list.set([2,m.id,lookup.get(m.name+'_1').id,lookup.get(m.name+'_2').id,0,0,0,0],m.id*8)
      }
    }
    const base=m.vertexOffset??m.v
    slots.set([m.ne,0,m.e,base,count],m.id*5)
    if(m.opaqueLength){
      // Two draws share the same compacted instance list and starting
      // instance. The unsplit draw remains for the height cache and tests.
      m.separate=spare
      list[m.id*8+6]=spare
      slots.set([m.opaqueLength,0,m.e,base,count,m.ne-m.opaqueLength,0,m.e+m.opaqueLength,base,count],spare*5)
      spare+=2
    }
    count+=capacity
  }
  return {slots,count,live,list}
}
