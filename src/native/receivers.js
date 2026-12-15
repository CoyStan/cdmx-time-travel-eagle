// A receiver of the finest shadow lies on screen, within eight metres.
// Extrude this truncated camera pyramid towards the sun. A caster outside
// that hull cannot shade such a receiver even when it straddles the lamp's
// own frustum. Include filter support, slope bias and a centimetre of slack.
// Coordinates are in metres. Inward normals are unit length.
const {hypot}=Math
export const receiverLimit=12
// The same extrusion can bound a secondary lighting direction.
// For that view include its finite footprint and the full clipping
// depth. The fine sun cascade retains its original limits.
export function receiverHull(reach=8,guard=.077){
  const rays=new Float64Array(30)
  return function planes(buffer,m,eye,light){
    const [lx,ly,lz]=light
    let count=0
    const emit=(x,y,z,bias)=>{
      const k=4*count
      const l=hypot(x,y,z)
      if(l<1e-5)return
      const inv=1/l
      buffer[k]=x*inv;buffer[k+1]=y*inv;buffer[k+2]=z*inv
      buffer[k+3]=(bias-eye.x*x-eye.y*y-eye.z*z)*inv+guard
      count++
    }
    // The apex is the eye. For the lid use clip W, which is
    // distance along the forward axis for the perspective lens.
    for(let i=0;i<5;i++){
      const side=i>>1,s=(i&1)?-1:1,k=i*5
      const x=i===4?-m[3]:m[3]+s*m[side]
      const y=i===4?-m[7]:m[7]+s*m[4+side]
      const z=i===4?-m[11]:m[11]+s*m[8+side]
      const d=x*lx+y*ly+z*lz,w=i===4?reach:0
      rays[k]=x;rays[k+1]=y;rays[k+2]=z;rays[k+3]=w;rays[k+4]=d
      if(d>=0)emit(x,y,z,w)
      // A positive combination of two adjacent camera half spaces
      // that is parallel to the light sweeps out a silhouette plane.
      for(let j=0;j<i;j++){
        if(i!==4&&(j>>1)===side)continue
        const q=j*5,e=rays[q+4]
        if(d*e>=0)continue
        const a=Math.abs(e),b=Math.abs(d)
        emit(a*x+b*rays[q],a*y+b*rays[q+1],a*z+b*rays[q+2],a*w+b*rays[q+3])
      }
    }
    emit(lx,ly,lz,reach)
    if(count>receiverLimit||count*4>buffer.length)throw Error('Shadow receiver capacity exceeded')
    return count
  }
}
