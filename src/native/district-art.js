// Visual detail has its own space after the last reserved fragment, even
// when the number of citizens or loose parts changes during a flight.
// The pilot, collision world, pose offsets and damage handles keep the
// exact order established by the base scene.
import {STRIDE} from './materials.js'
import {contactArea} from './contact-atlas.js'

export function districtArt(pack,bin,v0,e0){
  const length=new DataView(bin).getUint32(0,true)
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(bin,4,length)))
  const {version,nv,ne,models,count}=header
  if(version!==1)throw Error('Rebuild the domestic geometry')
  let base=(length+7)&~3
  const vertices=new Uint8Array(bin,base,nv*STRIDE)
  base+=vertices.byteLength
  const indices=new Uint32Array(bin,base,ne)
  base+=indices.byteLength
  const values=new Float32Array(bin,base,count*20)
  base+=values.byteLength
  const bounds=new Float32Array(bin,base,count*8)
  if(base+bounds.byteLength!==bin.byteLength)throw Error('Incomplete neighbourhood')
  const names=[]
  for(const m of models){
    if(pack.models[m.name])throw Error('Duplicate detail '+m.name)
    pack.models[m.name]={...m,v:m.v+v0,e:m.e+e0}
    names.push(m.name)
  }
  ;(pack.extensionDraws??=[]).push({names,count,values,bounds})
  return {vertices,indices}
}

export function combineDistrict(pack,values,bounds,contacts=null){
  if(!pack.extensionDraws)return {values,bounds,added:0}
  const added=pack.extensionDraws.reduce((n,q)=>n+q.count,0)
  let start=values.length/20
  const all=new Float32Array(values.length+20*added)
  const spheres=new Float32Array(8*(start+added))
  all.set(values)
  spheres.set(bounds)
  for(const art of pack.extensionDraws){
    all.set(art.values,20*start)
    spheres.set(art.bounds,8*start)
    const lookup=art.names.map(name=>pack.models[name])
    const end=(start+art.count)*8
    for(let j=start*8;j<end;j+=8){
      const model=lookup[spheres[j+6]]
      if(contacts && model.groundPlane && (spheres[j+7]&1) && !spheres[j+4]){
        contactArea(contacts,model.groundPlane,all,j/8*20)
      }
      spheres[j+6]=model.id
      model.capacity++
      model.passMask|=spheres[j+7]
    }
    start+=art.count
  }
  delete pack.extensionDraws
  return {values:all,bounds:spheres,added}
}
