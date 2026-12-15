// White furnace for the dielectric interface. Store the two Schlick
// terms of visible GGX with height-correlated Smith shadowing. The light
// grid addresses only xy of the first 160^2 records. Use zw of the first
// 33^2, one record per angle and perceptual roughness. No texture slot,
// new GPU allocation, persistent cache or network request.
const {sqrt,sin,cos,max,min,PI}=Math
export const furnaceSize=33
export function disk(count){
  // Equal-area polar strata with a low discrepancy rotation. Use the
  // same sequence for every angle so the derivative is well behaved.
  const a=new Float64Array(count*2)
  for(let i=0;i<count;i++){
    const r=sqrt((i+.5)/count)
    const theta=(i+.5)*PI*(3-sqrt(5))
    a[2*i]=r*cos(theta);a[2*i+1]=r*sin(theta)
  }
  return a
}
export function whiteFurnace(samples,cosine,rough){
  const a=max(.021,rough*rough),a2=a*a
  const v=max(.0001,cosine),u=sqrt(1-v*v)
  const norm=sqrt(a2*u*u+v*v)
  const x=a*u/norm,z=v/norm,s=.5*(1+z)
  const gv=norm/v
  let bias=0,gain=0
  for(let i=0;i<samples.length;i+=2){
    // Project the disk onto the visible cap in the stretched frame,
    // then transform that normal back into the true distribution.
    const h=samples[i],r=sqrt(max(0,1-h*h))
    const b=(1-s)*r+s*samples[i+1]
    const c=sqrt(max(0,r*r-b*b))
    const dx=a*(x*c-z*b),dy=a*h,dz=max(0,z*c+x*b)
    const inv=1/sqrt(max(1e-20,dx*dx+dy*dy+dz*dz))
    const vh=min(1,(dx*u+dz*v)*inv)
    const l=2*vh*dz*inv-v
    if(l<=0)continue
    const g=(1+gv)/(gv+sqrt(1-a2+a2/(l*l)))
    const w=1-vh,q=w*w
    const f=q*q*w
    bias+=f*g
    gain+=(1-f)*g
  }
  return [gain*2/samples.length,bias*2/samples.length]
}
let table
export function integrateInterface(addresses){
  const n=furnaceSize
  if(addresses.length<4*n*n)throw Error('Lamp grid too small for dielectric integration')
  if(!table){
    const samples=disk(1024)
    table=new Float32Array(2*n*n)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const nv=(x/(n-1))**2
      table.set(whiteFurnace(samples,nv,y/(n-1)),2*(x+n*y))
    }
  }
  for(let i=0;i<n*n;i++){
    addresses[i*4+2]=table[2*i];addresses[i*4+3]=table[2*i+1]
  }
}
