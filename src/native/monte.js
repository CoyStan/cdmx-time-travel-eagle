// The flyable basin is surrounded by a belt of trees. Beyond the
// inhabitable bank a crown spans 1-10 pixels in a normal lens. Keep the
// site, species, size, tint and ground offset from the solid model. Its
// projected sprays stand in a fixed radial plane, independent of the eye.
// The light direction, mist and mountain shadows remain live.
import {STRIDE,surf,role} from './materials.js'
const {max,min,hypot,round,sqrt}=Math
export function forestProfiles(pack,source,firstV,firstE,indices){
  if(pack.textures[49])throw Error('Valley foliage layer reserved')
  pack.textures[49]='art/monte.webp'
  const stems=pack.props.trunks
  const bytes=new Uint8Array(stems.reduce((s,a)=>s+a.length,0)*4*STRIDE)
  const floats=new Float32Array(bytes.buffer)
  const shorts=new Int16Array(bytes.buffer)
  const p=new Float32Array(source.buffer,source.byteOffset,source.byteLength/4)
  const j=new Int16Array(source.buffer,source.byteOffset,source.byteLength/2)
  let used=0
  for(const [style,roots] of stems.entries()){
    const model=pack.models['bosque'+style]
    const trees=roots.map(([x,z])=>({x,z,r:0,h:0,count:0,light:[0,0,0]}))
    for(let i=model.v;i<model.v+model.nv;i++){
      const off=i*STRIDE, k=off/4
      const tree=trees[j[off/2+14]]
      // Each trunk starts with a fork and three feet. Bark is a
      // different paint from the crown, skip those first four points.
      if(tree.count++<4)continue
      tree.h=max(tree.h,p[k+1])
      tree.r=max(tree.r,hypot(p[k]-tree.x,p[k+2]-tree.z))
      for(let c=0;c<3;c++)tree.light[c]+=source[off+24+c]**2
    }
    const start=used, begin=indices.length
    const low=[...model.min],high=[...model.max]
    for(const [id,{x,z,h,r,count,light}] of trees.entries()){
      if(count<10||h<=0||r<=0)throw Error('Missing grove root '+style+'/'+id)
      const slender=style>=12
      const band=style-(style%4)
      const tile=band+(style+id*3)%4
      const half=min(h*(slender?.318:.598),max(h*(slender?.175:.293),1.023*r))
      // .07 to .932 encloses the tree in the plate, .04 to .96
      // is the guard within the cell, reserving space for the mip taps.
      const reach=half*.46/.429,base=-.29,extent=(h-base)/.862
      const v0=base+.892*extent,v1=base-.028*extent
      const hue=light.map(sum=>round(sqrt(1.224*sum/(count-4))))
      if(reach>32.76||hue.some(x=>x>255))throw Error('Grove profile overflow')
      for(let c=0;c<4;c++){
        const off=used++*STRIDE,k=off/4,l=off/2
        const u=c&1,v=c>>1
        floats[k]=x;floats[k+1]=v?v1:v0;floats[k+2]=z
        bytes[off+14]=127
        floats[k+4]=8.+((tile%4)+.04+.92*u)/4
        floats[k+5]=((tile>>2)+.04+.92*v)/4
        bytes.set(hue,off+24)
        bytes[off+27]=surf.spray
        shorts[l+14]=id
        shorts[l+15]=round((u?1:-1)*1000*reach)
        bytes.fill(255,off+36,off+40)
      }
      // Allow the full radial span even after nonuniform scaling and
      // rotation in provinces, so the visibility box contains both tips.
      const pad=1.241*reach
      low[0]=min(low[0],x-pad);low[2]=min(low[2],z-pad)
      high[0]=max(high[0],x+pad);high[2]=max(high[2],z+pad)
      high[1]=max(high[1],v0)
      const i=id*4
      indices.push(i,i+2,i+1,i+1,i+2,i+3)
    }
    pack.models['monte'+style]={v:firstV+start,e:firstE+begin,nv:used-start,ne:indices.length-begin,
      material:surf.spray,behavior:role.grove,min:low,max:high,cutout:true}
  }
  return bytes
}
