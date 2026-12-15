// Sculpting bench. Stamps are smooth unions/differences in a narrow
// band. Cut with a curve, lay a bead, or stamp a custom relief field.
// One connected stone is extracted per block, so the carvings do not
// acquire intersecting seams when baked or viewed against the sun.
import * as T from 'three'
import {MeshoptSimplifier as reduce} from 'meshoptimizer'
import {linear} from '../../src/native/math.js'
await reduce.ready
const {min,max,hypot,sqrt,floor,abs,ceil,sin,cos}=Math
const clamp=t=>max(0,min(1,t))
export function bench(lo,hi,spacing){
  const h=spacing
  const [nx,ny,nz]=hi.map((q,i)=>ceil((q-lo[i])/h)+1)
  const row=nx,plane=nx*ny,count=plane*nz
  const [x0,y0,z0]=lo
  const field=new Float32Array(count).fill(1e5)
  const finish=new Uint8Array(count)
  const tint=new Map(),palette=[[0,0,0,0]]
  function swatch(c){
    if(!tint.has(c)){
      const dye=c==='glaze'
      const rgb=dye?[1.,1.,1.]:linear(c)
      tint.set(c,palette.length)
      palette.push([...rgb,dye?1:0])
    }
    return tint.get(c)
  }
  const kinds=['add','cut','paint']
  function stamp(a,b,finishCode,sdf,width=.02,type='add'){
    const colour=swatch(finishCode)
    const key=kinds.indexOf(type)
    if(key<0||colour>254)throw Error('invalid stamp')
    const padding=key===2?0:3.56*h+width*1.088
    const [i0,j0,k0]=a.map((p,i)=>max(0,floor((p-lo[i]-padding)/h)))
    const [i1,j1,k1]=b.map((p,i)=>min([nx,ny,nz][i]-1,ceil((p-lo[i]+padding)/h)))
    const inv=1./max(1e-6,width)
    for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++){
      const y=y0+j*h,z=z0+k*h
      let q=plane*k+row*j+i0
      for(let i=i0;i<=i1;i++,q++){
        const x=x0+i*h,p=field[q],d=sdf(x,y,z)
        if(key===2){
          if(d<0.)finish[q]=colour
          continue
        }
        const a=key===0?p:-p
        const t=max(0.,width-abs(d-a))*inv
        const m=min(d,a)-t*t*width*.25
        field[q]=key===0?m:-m
        if(d<=a)finish[q]=colour
      }
    }
  }
  const stampBounds=(center,radii)=>[center.map((p,i)=>p-radii[i]),center.map((p,i)=>p+radii[i])]
  function sphere(center,radii,tint,width=.02,type='add'){
    const [x,y,z]=center,[a,b,c]=radii,m=min(a,b,c)
    stamp(...stampBounds(center,radii),tint,(u,v,w)=>{
      const p=(x-u)/a,q=(y-v)/b,r=(z-w)/c
      return (sqrt(p*p+q*q+r*r)-1)*m
    },width,type)
  }
  function block(center,radii,bevel,tint,width=.017,type='add'){
    const [x,y,z]=center,[a,b,c]=radii,l=min(bevel,a,b,c)
    stamp(...stampBounds(center,radii),tint,(u,v,w)=>{
      const p=abs(x-u)-a+l,q=abs(y-v)-b+l,r=abs(z-w)-c+l
      const i=max(0,p),j=max(0,q),k=max(0,r)
      return min(0,max(p,q,r))+sqrt(i*i+j*j+k*k)-l
    },width,type)
  }
  function stroke(points,tint,width=.018,type='add'){
    for(let i=1;i<points.length;i++){
      const [x,y,z,r]=points[i-1],[u,v,w,R]=points[i]
      const a=u-x,b=v-y,c=w-z
      const L=1/max(1e-9,a*a+b*b+c*c)
      const low=[min(x-r,u-R),min(y-r,v-R),min(z-r,w-R)]
      const high=[max(x+r,u+R),max(y+r,v+R),max(z+r,w+R)]
      stamp(low,high,tint,(p,q,k)=>{
        const X=p-x,Y=q-y,Z=k-z
        const t=clamp((a*X+b*Y+c*Z)*L)
        const U=X-t*a,V=Y-t*b,W=Z-t*c
        return sqrt(U*U+V*V+W*W)-(r+t*(R-r))
      },width,type)
    }
  }
  function curve(n,sample,tint,width,type){
    stroke(Array.from({length:n+1},(_,i)=>sample(i/n)),tint,width,type)
  }
  // A vertex on each sign-changing cell. Lay the vertex at the centroid
  // of all cut edges. Weight pigment toward the nearest surviving face.
  function finishBlock({chip=.0027,warp=.0076}={}){
    const stride=[1,row,plane],corners=[0,1,row,row+1,plane,plane+1,plane+row,plane+row+1]
    const p=[],c=[],index=[],active=new Int32Array(count).fill(-1)
    const D=new Float32Array(8)
    for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++){
      let q=k*plane+j*row
      for(let i=0;i<nx-1;i++,q++){
        let mask=0
        for(let a=0;a<8;a++){
          const d=D[a]=field[q+corners[a]]
          if(d<0)mask|=1<<a
        }
        if(!mask||mask===255)continue
        let X=0,Y=0,Z=0,samples=0,P=0,Q=0,R=0,F=0
        for(let l=0;l<3;l++){
          const bit=1<<l,delta=stride[l]
          for(let a=0;a<8;a++){
            if(a&bit)continue
            const d=D[a],e=D[a+bit]
            if((d<0)===(e<0))continue
            const t=d/(d-e)
            X+=l===0?t:a&1
            Y+=l===1?t:(a&2)>>1
            Z+=l===2?t:a>>2
            const s=q+corners[a]
            const A=palette[finish[s]],B=palette[finish[s+delta]]
            P+=A[0]+t*(B[0]-A[0]);Q+=A[1]+t*(B[1]-A[1]);R+=A[2]+t*(B[2]-A[2])
            F+=A[3]+t*(B[3]-A[3])
            samples++
          }
        }
        const u=1/samples
        active[q]=p.length/3
        const x=x0+(i+X*u)*h,y=y0+(j+Y*u)*h,z=z0+(k+Z*u)*h
        // Hand-tooled waves of different lengths, fixed in object space.
        const a=sin(8.2*x-2.11*y+3.733*z),b=cos(9.21*z+2.147*x+4.1*y)
        const d=sin(39.*x+15.22*z+21*y)*sin(29.8*y+41.1*z)
        const m=cos(27*y-33.7*z-.391*x)*sin(39.*x-14.33*y+22.*z)
        p.push(x+warp*a+chip*d,y+warp*(a*.44+b*.56)+chip*m,z+warp*b+chip*d)
        c.push(P*u,Q*u,R*u,F*u)
        for(let l=0;l<3;l++){
          if((D[0]<0)===(D[1<<l]<0))continue
          const A=stride[(l+1)%3],B=stride[(l+2)%3]
          const a=active[q],b=active[q-A],d=active[q-B],e=active[q-A-B]
          if(min(b,d,e)<0)throw Error('Cut crosses boundary at '+[x,y,z])
          if(D[0]<0)index.push(a,b,e,e,d,a)
          else index.push(a,d,e,e,b,a)
        }
      }
    }
    const g=new T.BufferGeometry()
    g.setIndex(index)
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.computeVertexNormals()
    const color=new Float32Array(p.length),dye=new Float32Array(p.length/3),uv=new Float32Array(dye.length*2)
    for(let i=0;i<dye.length;i++){
      for(let j=0;j<3;j++)color[3*i+j]=c[4*i+j]
      dye[i]=c[4*i+3]
    }
    g.setAttribute('uv',new T.BufferAttribute(uv,2))
    g.setAttribute('color',new T.BufferAttribute(color,3))
    g.setAttribute('dye',new T.BufferAttribute(dye,1))
    return g
  }
  return {stamp,block,sphere,stroke,curve,finish:finishBlock}
}
// Keep landmarks painted on flat surfaces. Position-only decimation
// would remove all the pigment changes in the centre of a disc.
export function reliefLod(g,triangles,keep=.037){
  const {position:p,normal:n,color:c,dye:d}=g.attributes
  const mix=new Float32Array(p.count*7)
  for(let i=0;i<p.count;i++){
    for(let j=0;j<3;j++){
      mix[i*7+j]=n.array[i*3+j]
      mix[i*7+3+j]=c.array[i*3+j]
    }
    mix[i*7+6]=d.array[i]
  }
  const [ids]=reduce.simplifyWithAttributes(new Uint32Array(g.index.array),p.array,3,mix,7,[.012,.012,.012,keep,keep,keep,keep],null,triangles*3,.35,['Permissive'])
  const out=new T.BufferGeometry(),order=new Map()
  out.setIndex(Array.from(ids,i=>{
    if(!order.has(i))order.set(i,order.size)
    return order.get(i)
  }))
  for(const [key,v] of Object.entries(g.attributes)){
    const a=new Float32Array(order.size*v.itemSize)
    for(const [old,i] of order)for(let j=0;j<v.itemSize;j++)a[i*v.itemSize+j]=v.array[old*v.itemSize+j]
    out.setAttribute(key,new T.BufferAttribute(a,v.itemSize))
  }
  return out
}
