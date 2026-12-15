// Ten primaries and the first secondary of each hand. The socket follows one spar joint,
// while the end is aimed by the moving wrist and a spring on the finger.
// Resolve a rigid frame along that chord instead of letting the matrix
// blend stretch a feather every time the wrist turns through an elbow.
import {mat3,vec3} from 'gl-matrix'

function frame(axis,up){
  const side=vec3.normalize(vec3.create(),vec3.cross(vec3.create(),up,axis))
  const normal=vec3.cross(vec3.create(),axis,side)
  return mat3.fromValues(...side,...normal,...axis)
}
function prepare([j,...line]){
  const a=line.slice(0,3),b=line.slice(3,6),[lo,hi,w]=line.slice(6)
  const ray=vec3.normalize(vec3.create(),vec3.sub(vec3.create(),b,a))
  const from=frame(ray,[0,1,0])
  return {j,a,b,lo,hi,w,from:mat3.transpose(from,from)}
}
export function primaries(data){
  if(!data?.length)return
  const hand=data.map(prepare),stride=hand.length/2
  const tip=vec3.create(),root=vec3.create(),across=vec3.create(),up=vec3.create(),aim=vec3.create()
  const basis=mat3.create()
  return (m,side,i,bones)=>{
    if(i>=stride)return
    const {j,a,b,lo,hi,w,from}=hand[side*stride+i]
    // The shorter shafts follow the surface of the forearm at the
    // tip. Resolve their aim before the length constraint is applied.
    if(i>=7){
      for(let k=0;k<16;k++)m[k]=bones[lo][k]+(bones[hi][k]-bones[lo][k])*w
    }
    vec3.transformMat4(root,a,bones[j])
    vec3.transformMat4(tip,b,m)
    vec3.sub(aim,tip,root)
    vec3.normalize(aim,aim)
    // Transport the dorsal axis from the terminal joint to keep the
    // asymmetric webs in step with the pronation of the wrist.
    vec3.set(up,m[4],m[5],m[6])
    vec3.cross(across,up,aim)
    vec3.normalize(across,across)
    vec3.cross(up,aim,across)
    basis.set(across);basis.set(up,3);basis.set(aim,6)
    mat3.multiply(basis,basis,from)
    for(let i=0;i<3;i++){
      m[i]=basis[i];m[i+4]=basis[i+3];m[i+8]=basis[i+6]
      m[i+12]=root[i]-a[0]*m[i]-a[1]*m[i+4]-a[2]*m[i+8]
    }
  }
}
