// Digit order I (hallux), II, III, IV. Dimensions below in mm, Euler
// quantities in radians. Both the mesh compiler and live rig use these
// same axes, knuckles, projected chord and taper. See art/REFERENCES.md.
export const birdBones=86
const toes=[
  // offset, yaw, length of pads, angle, pad radius, chord, depth, width
  [-6.1,3.443,35.7,.726,8.75,40.8,10.2,8.9],
  [-10.6,-.392,41.9,-.067,8.1,35.9,10.1,8.6],
  [0,-.013,56.8,-.148,7.44,27.2,8.2,7.6],
  [10.3,.457,42.3,-.017,6.75,20.1,7.3,6.]
]
export function digit(side,id){
  const [x,az,len,pitch,r,chord,depth,width]=toes[id]
  const yaw=side*az
  const a=Math.sin(yaw),b=Math.cos(yaw)
  const joint=70+(side>0?8:0)+2*id
  const attach=[side*(53+x),-70+(id?-.9:1.6),258+(id===0?-4:id===2?7.1:5.8)]
  const dx=a*Math.cos(pitch),dz=b*Math.cos(pitch),dy=Math.sin(pitch)
  const toe=(s,vertical=0,across=0)=>[
    attach[0]+dx*s+across*b,
    attach[1]+dy*s+vertical,
    attach[2]+dz*s-across*a]
  const curl=id===0?2.368:id===1?2.294:2.186
  const radius=chord/(2*Math.sin(curl*.5))
  const rake=pitch+(id===0?.109:.079)
  const claw=(f)=>{
    // Circular main arc, ending in a fine, slightly inward hook.
    const angle=rake+curl*f
    const u=radius*(Math.sin(angle)-Math.sin(rake))
    const v=radius*(Math.cos(rake)-Math.cos(angle))
    const p=toe(len,0,id?-side*.934*f*f:side*1.248*f*f)
    return [p[0]+u*a,p[1]+v,p[2]+u*b]
  }
  const knuckle=toe(len*(id===2?.586:.521))
  return {id,side,a,b,yaw,pitch,axis:[b,0,-a],len,r,chord,depth,width,attach,knuckle,joint,toe,claw}
}
export const feet=[-1,1].map(side=>[0,1,2,3].map(id=>digit(side,id)))
