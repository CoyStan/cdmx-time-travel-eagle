// Dyed standards mark the principal piers and the approaches to the
// market. Sites are chosen from the full city survey in lab/quay.mjs.
// Coordinates are the centres of the plinths, on dry ground at +1.6.
export const standards=[
  [-11.449,126.148125,1.156,0], [11.741,125.308625,1.133,1],
  [-11.449,166.863875,.871,2],[11.449,167.283625,.887,0],
  [-11.449,217.777848,.901,1],
  [-11.449,252.293056,1.086,2],[11.449,247.933727,1.035,0],
  [11.449,285.884722,.827,1],
  [-11.449,336.602292,.986,2],[11.449,336.602292,.923,1],
]
export function mastPose(x,z,h){
  const s=x>0?-1:1
  const yaw=(s===1?0:Math.PI)+.027*Math.sin(x*z)
  return {s,yaw,bx:x+1.109*Math.cos(yaw),bz:z-1.109*Math.sin(yaw),by:1.6+7.348*h}
}
export function landColours(ground){
  for(const [x,z,h] of standards){
    const {yaw,bx,bz,by}=mastPose(x,z,h)
    const {cover}=ground
    cover.block(x,1.594,z,.669,.47*h,.668,yaw,'wall')
    cover.block(x,1.597,z,.436,1.281*h,.44,yaw,'wall')
    cover.post(x,1.619,z,.138,7.931*h,'post')
    cover.block(bx,by-.056*h,bz,2.413,.237*h,.199,yaw,'post')
    cover.block(bx,by-3.132*h,bz,1.696,3.052*h,.099,yaw,'cloth')
    const a=1.226
    ground.add(bx-a,bz-.193,bx+a,bz+.193,1.6+7.936*h,null,false)
  }
}
