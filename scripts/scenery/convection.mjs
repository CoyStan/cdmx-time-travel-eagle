// Volumetric weather above the valley. The layer tiles in the horizontal
// axes only. Density has a common lifting level but a different head for
// each convective cell. The optical paths are traced in metres in the
// two actual illumination directions and along the local zenith.
import {gzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import {sunlight} from '../../src/native/surface-light.js'
const {exp,sqrt,sin,cos,hypot,round,max,min,abs,floor}=Math
const N=384, H=48, M=N*N, L=1728, depth=216, scale=.0576
// Preserve the original optical mass (6 m per slice at 0.0576/m).
// Projection uses the compressed 216 m cloud height, equivalent to
// 4.5 m per slice at 0.0768/m apart from float32 rounding.
const opticalStep=6.
const size=M*H
let state=8402587
function rand(){
  state=Math.imul(state,1664525)+1013904223|0
  return state/2147483648
}
const clamp=x=>min(1,max(0,x))
const cubic=t=>t*t*(3-2*t)
const mix=(a,b,t)=>a+t*(b-a)
function lattice(n){
  const a=Float32Array.from({length:n*n*max(n/4,5)},rand)
  const i=(x,z,h)=>a[x+z*n+h*n*n]
  return function(x,z,y){
    x=(x+2)*n;z=(z+2)*n;y=(y+1.41)*n*.125
    const x0=floor(x)%n,z0=floor(z)%n,y0=floor(y)%(max(n/4,5)-1)
    const a=(x0+1)%n,b=(z0+1)%n,c=y0+1
    const u=cubic(x-floor(x)),v=cubic(z-floor(z)),t=cubic(y-floor(y))
    const near=mix(mix(i(x0,z0,y0),i(a,z0,y0),u),mix(i(x0,b,y0),i(a,b,y0),u),v)
    const far=mix(mix(i(x0,z0,c),i(a,z0,c),u),mix(i(x0,b,c),i(a,b,c),u),v)
    return mix(near,far,t)
  }
}
const broad=lattice(4),curl=lattice(8),shear=lattice(12),cell=lattice(20),loft=lattice(36),rift=lattice(68),wisp=lattice(132),wool=lattice(228)
// A continuous puff kernel, displaced from its lattice. A rounded
// top is preserved as the boundary erodes into a finer fringe.
function lobes(n){
  const grid=Float32Array.from({length:n*n*9*4},rand)
  return function(x,z,y){
    const px=x*n, pz=z*n, py=y*n/8
    const i=floor(px),j=floor(pz),k=floor(py)
    let best=-10
    for(let v=k-1;v<=k+1;v++)
      for(let b=j-1;b<=j+1;b++)
        for(let a=i-1;a<=i+1;a++){
          const loc=4*((a+n)%n+(b+n)%n*n+(v+9)%9*n*n)
          const dx=px-a-.5-grid[loc]*.394,dz=pz-b-.5-grid[loc+1]*.394
          const dy=py-v-.5-grid[loc+2]*.386
          const score=.56+.16*grid[loc+3]-dx*dx-dz*dz-dy*dy
          best=max(best,score)
        }
    return best
  }
}
const puff=lobes(24)
const field=new Uint8Array(size*4),rho=new Float32Array(size)
let total=0
const threshold=Number(process.env.THRESHOLD??.542)
const clouds=new Float32Array(M)
function make(){
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=(i+.5)/N,z=(j+.5)/N
    const bend=curl(x+.42,z,.38)
    const eddy=shear(z+.26,x,.67)
    const u=x+bend*.052,v=z+eddy*.031
    const source=broad(u,v,.26)*.861+curl(u,v,.18)*.553+shear(u,v,.61)*.333+cell(u,v,.38)*.141
    const floorY=.089+.028*bend+.047*eddy
    const cap=.476+.299*source+.169*curl(u+.13,v+.27,.47)
    for(let k=0;k<H;k++){
      const h=(k+.5)/H
      const trend=max(0,h-floorY)
      const X=x+.037*trend*trend+.017*eddy,Z=z+.014*h+.012*bend
      const tumble=rift(X,Z,h),lift=wisp(X,Z,h)
      const bend1=loft(X,Z,h)
      const warp=.0057*bend1+.0033*tumble+.0028*lift
      const xw=X+warp,zw=Z-.71*warp,a=h+.039*tumble-.019*lift
      const body=source+.426*cell(xw,zw,a)+.232*bend1+.147*tumble+.113*lift+.071*wool(X,Z,h)
      const base=(floorY-h)*7.188
      const top=(h-cap)*1.523
      const edge=max(0,base)+max(0,top)
      const limit=body-threshold-edge
      if(limit<-.439||h<.023||h>.98)continue
      const bubble=puff(xw,zw,a)
      const d=limit+.899*bubble
      const core=cubic(clamp(d*1.263+.064))
      const compression=cubic(clamp((h-.026)*14))*cubic(clamp((.985-h)*7.99))
      const value=compression*core*(.617+.193*tumble+.147*lift+.224*bend1)
      const o=i+j*N+k*M
      const t=field[o*4]=round(255*clamp(value))
      rho[o]=t*scale/255
      total+=rho[o]
      clouds[i+j*N]+=rho[o]*opticalStep
    }
  }
}
const sortedQ=a=>{const s=Array.from(a).sort((a,b)=>a-b);return [.05,.1,.25,.4,.5,.6,.7,.8,.9,.95].map(t=>+s[floor(t*s.length)].toFixed(3))}
const optical=new Float32Array(size)
const base=new Float32Array(M)
const mask=new Uint8Array(M*4)
const sample=(array,x,z)=>{
  const a=floor(x),b=floor(z),u=x-a,v=z-b
  const x0=(a+N)%N,x1=(a+N+1)%N,z0=(b+N)%N*N,z1=(b+N+1)%N*N
  return mix(mix(array[x0+z0],array[x1+z0],u),mix(array[x0+z1],array[x1+z1],u),v)
}
function illuminate(dir,ch){
  const dx=dir[0]/dir[1]*depth/H*N/L,dz=dir[2]/dir[1]*depth/H*N/L
  const ds=opticalStep/dir[1]
  // Integrate aligned columns in a sheared coordinate frame rather
  // than blurring every layer by recursively sampling a previous slice.
  base.fill(0)
  for(let k=H-1;k>=0;k--){
    const x=(k+.5)*dx,z=(k+.5)*dz,data=rho.subarray(k*M,(k+1)*M)
    const over=optical.subarray(k*M,(k+1)*M)
    for(let j=0,i=0;j<N;j++)for(let m=0;m<N;m++,i++){
      const path=sample(data,m+x,j+z)*ds
      over[i]=base[i]+.5*path
      base[i]+=path
    }
    for(let j=0,i=0;j<N;j++)for(let m=0;m<N;m++,i++){
      const thickness=sample(over,m-x,j-z)
      field[4*(k*M+i)+ch]=round(255*exp(-thickness*(ch===3?.268:.417)))
    }
  }
  const direct=Float32Array.from(base,t=>exp(-.97*t))
  // Solar penumbra and sky view use the same extinction with different
  // footprints. Preserve a wide halo at the margin of a moving shadow.
  let dim=0
  for(let j=0,i=0;j<N;j++)for(let m=0;m<N;m++,i++){
    let value=0,weight=0
    const step=ch===3?2.561:ch===1?.452:1.07
    for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
      const mass=exp(-.334*(u*u+v*v))
      value+=mass*sample(direct,m+u*step,j+v*step)
      weight+=mass
    }
    const t=value/weight
    if(t<.5)dim++
    mask[4*i+ch-1]=round(255*(t<.0031308?t*12.92:1.055*Math.pow(t,1/2.4)-.055))
    mask[4*i+3]=255
  }
  console.log('sun',ch,Array.from(dir),sortedQ(direct),'fraction in shadow',dim/M)
}
make()
console.log({N,H,size,threshold,mean:total/size,q:sortedQ(clouds)})
illuminate(sunlight('?sun=high'),1)
illuminate(sunlight(),2)
illuminate([0,1,0],3)
const side=N+4
const wide=Buffer.alloc(side*side*4)
for(let j=0;j<side;j++)for(let i=0;i<side;i++){
  const k=((j+N-2)%N*N+(i+N-2)%N)*4
  wide.set(mask.subarray(k,k+4),(j*side+i)*4)
}
const result=gzipSync(Buffer.concat([field,wide]),{level:5})
console.log('bytes',result.length)
writeFileSync('public/art/convection.bin.gz',result)
