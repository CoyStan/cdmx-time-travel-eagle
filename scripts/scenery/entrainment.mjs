// Periodic three-dimensional erosion field. Broad billows roll against
// a smaller field of cooler air. The two last channels displace the
// sampling domain so there are no visible, repeated cell boundaries.
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const side=96
const {floor,sqrt,max,min,round}=Math
const N=side**3
let stream=0xe27a53
function uniform(){
  stream^=stream<<13;stream^=stream>>>17;stream^=stream<<5
  return (stream>>>0)/4294967296
}
function points(n){
  const random=Float32Array.from({length:n**3*3},uniform)
  const edge=n+2,index=(x,y,z)=>3*(x+edge*(y+edge*z))
  const table=new Float32Array(edge**3*3)
  for(let k=0;k<edge;k++)for(let j=0;j<edge;j++)for(let i=0;i<edge;i++){
    const at=index(i,j,k),start=3*((i+n-1)%n+n*((j+n-1)%n+n*((k+n-1)%n)))
    table[at]=i-.969+.938*random[start]
    table[at+1]=j-.969+.938*random[start+1]
    table[at+2]=k-.969+.938*random[start+2]
  }
  return (x,y,z)=>{
    const X=x*n,Y=y*n,Z=z*n
    const origin=index(floor(X),floor(Y),floor(Z))
    let near=4
    for(let k=0;k<=2;k++)for(let j=0;j<=2;j++){
      const base=origin+3*edge*(j+k*edge)
      for(let i=base;i<base+9;i+=3){
        const dx=X-table[i],dy=Y-table[i+1],dz=Z-table[i+2]
        near=min(near,dx*dx+dy*dy+dz*dz)
      }
    }
    return 1-sqrt(near)
  }
}
function field(n){
  const table=Float32Array.from({length:n**3},uniform)
  const ease=x=>x*x*(3-2*x)
  const lookup=(i,j,k)=>table[i%n+n*(j%n+n*(k%n))]
  const mix=(x,y,t)=>x+(y-x)*t
  return (x,y,z)=>{
    x*=n;y*=n;z*=n
    const i=floor(x),j=floor(y),k=floor(z),a=ease(x-i),b=ease(y-j),c=ease(z-k)
    const u=mix(lookup(i,j,k),lookup(i+1,j,k),a),v=mix(lookup(i,j+1,k),lookup(i+1,j+1,k),a)
    const s=mix(lookup(i,j,k+1),lookup(i+1,j,k+1),a),t=mix(lookup(i,j+1,k+1),lookup(i+1,j+1,k+1),a)
    return mix(mix(u,v,b),mix(s,t,b),c)
  }
}
function byte(t){return max(0,min(255,round(255*t)))}
const wide=points(5),crown=points(11),small=points(23)
const a=field(3),b=field(6),c=field(13),d=field(27),e=field(41)
const result=Buffer.alloc(4*N)
for(let k=0,w=0;k<side;k++)for(let j=0;j<side;j++)for(let i=0;i<side;i++,w+=4){
  const x=(i+.5)/side,y=(j+.5)/side,z=(k+.5)/side
  const px=.6*a(x,y,z)+.277*b(z,x,y)+.123*c(x,z,y)
  const py=.6*a(y,z,x)+.277*b(y,x,z)+.123*c(z,y,x)
  const pz=.6*a(z,x,y)+.277*b(x,y,z)+.123*c(y,z,x)
  const u=(x+.07*(px-.5)+1)%1,v=(y+.07*(py-.5)+1)%1,r=(z+.07*(pz-.5)+1)%1
  const low=wide(u,v,r),mid=crown(u,v,r),high=small(u,v,r)
  const f=.392*b(x,y,z)+.302*c(x,y,z)+.185*d(x,y,z)+.121*e(x,y,z)
  result[w]=byte(.5+1.535*(.481*low+.287*mid+.143*high+.089*f-.477))
  result[w+1]=byte(.5+1.712*(.418*f+.356*mid+.226*high-.484))
  result[w+2]=byte(px)
  result[w+3]=byte(py)
}
const packed=gzipSync(result,{level:5})
console.log({side,bytes:packed.length,digest:createHash('sha256').update(packed).digest('hex')})
writeFileSync('public/art/entrainment.bin.gz',packed)
