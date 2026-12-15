// Work in the neutral face before the vertex rig. Fit each side to its
// own crease. Moving points vertically into the nose preserves the lip,
// the alar silhouette and the spacing across the nasal bridge.
import {STRIDE,surf} from './materials.js'
const {abs,round,hypot,min}=Math
const skin=x=>x>=surf.face0&&x<=surf.face3
export function cutSurfaces(pack,bytes){
  const f=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4)
  const n=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length)
  let nodes=0
  for(let actor=0;actor<(pack.performers?.length??0);actor++){
    const m=pack.models['actor'+actor+'0']
    if(!m)continue
    const sites=[[],[]],anchors=[Infinity,Infinity],centres=[0,0]
    for(let j=m.v;j<m.v+m.nv;j++){
      const p=j*10
      if(!skin(bytes[j*STRIDE+27]))continue
      const x=(f[p+5]-.51683)*1000
      const y=(f[p+4]-.837)*1000
      if(abs(x)>17.5||abs(x)<.76||y<34.75||y>48.)continue
      const i=+(x>0)
      sites[i].push(p)
      const h=(abs(x)-8.3)**2+(y-41.44)**2
      if(h<anchors[i]){anchors[i]=h;centres[i]=p}
    }
    if(anchors.some(d=>d>.75))continue
    for(let i=0;i<2;i++){
      const center=centres[i]
      const xc=f[center],yc=f[center+1],zc=f[center+2]
      const side=Math.sign(xc)
      const wide=2.83+((actor*33)%7)*.057
      const deep=4.61+((actor*49)%5)*.133
      const depth=4.97+.157*(actor%4)
      for(const p of sites[i]){
        const x=1000*(f[p]-xc)*side
        const y=1000*(f[p+1]-yc)
        const z=1000*(f[p+2]-zc)
        if(y>2.1||y< -4.9)continue
        const a=(.892*x+.452*z)/wide
        const b=(.892*z-.452*x)/deep
        const h=1.-a*a-b*b
        if(h<=0)continue
        // Some faces have almost no change in Z between the floor
        // of the recess and the upper lip. Ease that transition in Y.
        const w=min(1.,(y+4.9)/3.92)
        const fall=w*w*(3.-2.*w)
        const lift=depth*h*h*fall
        const jac=1.+depth*h*h*6*w*(1.-w)/3.92
        if(lift<.00019)continue
        const dx=-4*depth*h*fall*(.892*a/wide-.452*b/deep)*side
        const dz=-4*depth*h*fall*(.452*a/wide+.892*b/deep)
        const base=4*p
        // Inverse-transpose of the local shear. Each original seam
        // point and its duplicate move together. Leave joint weights
        // and expression-key addresses untouched.
        const norm=base+12
        const ny=n[norm+1]/jac,nx=n[norm]-ny*dx,nz=n[norm+2]-ny*dz
        const length=hypot(nx,ny,nz)
        if(!length)continue
        f[p+1]+=.001*lift
        n[norm]=round(127*nx/length)
        n[norm+1]=round(127*ny/length)
        n[norm+2]=round(127*nz/length)
        for(let k=0;k<3;k++){
          // Darker mucosal lining on the inside of the recess.
          const value=bytes[base+24+k]*(1.-(.39+.082*k)*h*h)
          bytes[base+24+k]=min(255,round(value))
        }
        nodes++
      }
    }
  }
  pack.nares=nodes
}
