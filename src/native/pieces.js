const {sin,cos}=Math
// Orientation YXZ, matching the deck and the joint transforms. The
// original local centre maps exactly to the simulated centre of mass.
export function turn(out,j,yaw,pitch,roll,size){
  const s=sin(yaw),c=cos(yaw),u=sin(pitch),v=cos(pitch),l=sin(roll),r=cos(roll)
  out[j]=(c*r+s*u*l)*size
  out[j+1]=(s*u*r-c*l)*size
  out[j+2]=s*v*size
  out[j+4]=v*l*size
  out[j+5]=v*r*size
  out[j+6]=-u*size
  out[j+8]=(c*u*l-s*r)*size
  out[j+9]=(s*l+c*u*r)*size
  out[j+10]=c*v*size
}
export const dot=(a,j,x,y,z)=>x*a[j]+y*a[j+1]+z*a[j+2]
