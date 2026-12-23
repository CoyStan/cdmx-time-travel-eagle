// @ts-check
import {base,scale} from './geo.js'

// The manifest already bounds every Hero vertex after quantization. For a
// street tile, the centre used for bucketing roads does not bound their ends.
// Measure referenced positions once, using the two scales in modelPoint.
export function cityBounds({batches,heroes},vertices,indices){
  const q=new Int16Array(vertices.buffer,vertices.byteOffset,vertices.length/2)
  return batches.map(([x,z,r,first,count],i)=>{
    let l=Infinity,t=Infinity,b=-Infinity,right=-Infinity,low=Infinity,high=-Infinity
    const hero=heroes[i]
    if(hero){
      ;[l,t,right,b]=hero.box
      low=base;high=hero.h
    }else for(let j=first;j<first+count;j++){
      const k=indices[j]*8,step=q[k+3]>=16?.2:.1
      const u=q[k]*step,y=q[k+1]/128,v=q[k+2]*step
      l=Math.min(l,u);right=Math.max(right,u)
      t=Math.min(t,v);b=Math.max(b,v)
      low=Math.min(low,y);high=Math.max(high,y)
    }
    // Pad for float32 reconstruction of model and clip coordinates.
    return {l:l-.01,t:t-.01,right:right+.01,b:b+.01,low:low-.01,high:high+.01,
      x,z,r,first,count,hero}
  })
}

// Positive support vertex against each inward WebGPU clip plane, including
// both depth planes. Works with reversed camera Z and ordinary light Z.
export function visible(box,planes){
  for(let i=0;i<24;i+=4){
    const x=planes[i],y=planes[i+1],z=planes[i+2]
    if(x*(x<0?box.l:box.right)+y*(y<0?box.low:box.high)+
       z*(z<0?box.t:box.b)+planes[i+3]<0)return false
  }
  return true
}

// A quadrant list omits two hidden walls of each verified closed box.
// Stay on the full list inside either slab, for zoomed views, and until
// the entire landmark clears 1600 real metres. No fade or silhouette swap.
export function horizon(box,eye,focal){
  const h=box.hero,dx=eye.x-box.x,dz=eye.z-box.z
  const range=box.r+scale*Math.max(1600,focal*2)
  if(dx*dx+dz*dz<range*range)return -1
  const a=h.axes,u=(dx*a[0]+dz*a[1])/(scale*scale),v=(dx*a[2]+dz*a[3])/(scale*scale)
  const x=h.lo[0],z=h.lo[2]
  if(u>=x-1&&u<=x+h.extent[0]+1||v>=z-1&&v<=z+h.extent[2]+1)return -1
  return (u>x?1:0)|(v>z?2:0)
}
