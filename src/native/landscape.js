import {surf,STRIDE} from './materials.js'

const {min,max,abs,sin,cos,sqrt,hypot,atan2,floor,PI}=Math
const tau=PI*2

// The exact same polar grid drives physical landfalls and visible relief.
// Radius is quadratic. Extra rows at the near shore give subpixel ridges
// without carrying that tessellation across the whole valley.
export function relief(data){
  const header=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const u=i=>header.getUint32(i*4,true),f=i=>header.getFloat32(i*4,true)
  const cols=u(1),rows=u(2),inner=f(3),linear=f(4),quad=f(5),scale=f(6)
  if(u(0)!==0x31584554||u(7)!==8||data.byteLength!==32+cols*rows*8||cols%32)throw Error('Invalid valley mesh')
  const codes=data.subarray(32)
  const size=cols*rows
  const y=new Float32Array(size),elevation=new Uint16Array(size)
  for(let i=0,k=0;i<size;i++,k+=8){
    const prior=i-rows
    const v=codes[k]|(codes[k+1]<<8)
    const h=codes[k+2]|(codes[k+3]<<8)
    y[i]=((i<rows?v:(y[prior]+8)*scale+v)&65535)/scale-8
    elevation[i]=i<rows?h:elevation[prior]+h
  }
  function radius(j){
    const t=j/(rows-1)
    return inner+t*(linear+t*quad)
  }
  function height(x,z){
    const r=hypot(x,z)-inner
    if(r<=0)return -6
    const j=min(rows-1.001,2*r*(rows-1)/(linear+sqrt(linear*linear+4*quad*r)))
    const u=(atan2(x,-z)/tau+1)*cols%cols
    const a=floor(u)*rows+floor(j),b=(a+rows)%size
    const f=u%1,g=j%1
    // Same diagonal as the index stream below, including abrupt slopes.
    return (1-max(f,g))*y[a]+min(f,g)*y[b+1]+abs(f-g)*(f>g?y[b]:y[a+1])
  }
  return {cols,rows,codes,y,elevation,radius,height}
}
export function landscape(pack,data,contours){
  const terrain=pack.valley=relief(data)
  const {cols,rows,y,codes,radius,elevation}=terrain
  const sectors=32,w=cols/sectors+1
  const total=sectors*w*rows
  const v=new Uint8Array(total*STRIDE),f=new Float32Array(v.buffer)
  const e=new Uint32Array((w-1)*(rows-1)*6)
  const radii=Float32Array.from({length:rows},(_,j)=>radius(j))
  // One index stream is shared by all sectors.
  const ends=[0,84,216,rows-1]
  let index=0
  const bands=ends.slice(1).map((last,b)=>{
    const start=ends[b],offset=index
    for(let i=0;i<w-1;i++)for(let j=start;j<last;j++){
      const p=i*rows+j
      e[index++]=p;e[index++]=p+rows;e[index++]=p+rows+1
      e[index++]=p;e[index++]=p+rows+1;e[index++]=p+1
    }
    return {offset,length:index-offset,start,last}
  })
  let vertex=0
  pack.reliefNames=[]
  for(let s=0;s<sectors;s++){
    const v0=vertex
    const bounds=bands.map(()=>({lo:[1e5,1e5,1e5],hi:[-1e5,-1e5,-1e5]}))
    for(let c=0;c<w;c++){
      const i=(s*(w-1)+c)%cols,a=i/cols*tau,x=sin(a),z=-cos(a)
      const left=((i+cols-1)%cols)*rows,right=((i+1)%cols)*rows
      for(let j=0;j<rows;j++,vertex++){
        const p=i*rows+j
        const r=radii[j],h=y[p]
        const j0=max(0,j-1),j1=min(rows-1,j+1)
        const along=(y[right+j]-y[left+j])/(r*2*tau/cols)
        const radial=(y[i*rows+j1]-y[i*rows+j0])/(radii[j1]-radii[j0])
        const nx=z*along-x*radial,nz=-x*along-z*radial,scale=127/sqrt(1+nx*nx+nz*nz)
        const at=vertex*STRIDE,u=at/4,src=p*8
        f[u]=r*x;f[u+1]=h;f[u+2]=r*z
        v[at+12]=Math.round(nx*scale);v[at+13]=Math.round(scale);v[at+14]=Math.round(nz*scale)
        f[u+4]=elevation[p];f[u+5]=codes[src+7]/255
        v[at+24]=codes[src+4];v[at+25]=codes[src+5];v[at+26]=codes[src+6];v[at+27]=surf.mountain
        for(let band=0;band<bands.length;band++)if(j>=bands[band].start&&j<=bands[band].last){
          const {lo,hi}=bounds[band]
          lo[0]=min(lo[0],r*x);lo[1]=min(lo[1],h);lo[2]=min(lo[2],r*z)
          hi[0]=max(hi[0],r*x);hi[1]=max(hi[1],h);hi[2]=max(hi[2],r*z)
        }
      }
    }
    for(let k=0;k<bands.length;k++){
      const {offset,length}=bands[k],name='basin'+s+'-'+k
      const {lo:min,hi:max}=bounds[k]
      pack.models[name]={v:pack.nv+v0,e:pack.ne+offset,nv:vertex-v0,ne:length,behavior:0,material:surf.mountain,min,max}
      pack.reliefNames.push(name)
    }
  }
  if(contours)return {v,e:topology(pack,v.byteLength,contours)}
  return {v,e}
}

// Decode only element order. The higher resolution CPU survey is retained
// for homes on the outlying shore and the bend of each causeway.
function topology(pack,bytes,buffer){
  const sectors=pack.reliefNames.length
  const lengths=new Uint32Array(buffer,0,sectors+3)
  if(lengths[0]!==0x32455342||lengths[1]!==bytes||lengths[2]!==sectors)throw Error('Wrong map for relief. Run node scripts/valley/contours.mjs')
  const values=new Uint16Array(buffer,lengths.byteLength)
  const e=new Uint32Array(values.length)
  let offset=0
  for(let i=0;i<sectors;i++){
    const name=pack.reliefNames[i]
    const m=pack.models[name],n=lengths[i+3]
    m.e=pack.ne+offset;m.ne=n
    if(n%3||offset+n>e.length)throw Error('Invalid ridge index count')
    for(let p=0,id=0;p<n;p++){
      id=(id+values[offset])&65535
      if(id>=m.nv)throw Error('Out of range relief vertex')
      e[offset++]=id
    }
  }
  if(offset!==values.length)throw Error('Trailing ridge data')
  return e
}
