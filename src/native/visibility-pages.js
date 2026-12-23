// The pilot, recorded flight, skin and response systems share the same
// object addresses. Build a second, spatially ordered index without
// touching those addresses. One conservative hull covers 32 permanent
// instances. The mutable tail is processed by the original per-item code.
const {min,max,floor,sqrt}=Math
export const pageSize=32
const bucketCount=128*128
function interleave(t){
  let n=t&127
  n=(n|(n<<4))&0xf0f
  n=(n|(n<<2))&0x3333
  return (n|(n<<1))&0x5555
}
function cell(a){
  return interleave(min(127,max(0,floor(a/16)+64)))
}
export function pages(bounds,list,permanent,added,stock=null){
  const cap=bounds.length/8-added
  const count=permanent+added
  const n=Math.ceil(count/pageSize)
  const index=new Uint32Array(count)
  const hash=new Uint32Array(count)
  const prefix=new Uint32Array(bucketCount*6)
  let staticMask=0
  // Sort by reach first: a roof two districts away often contributes
  // to the skyline, but its clay pots and rail ties cannot.
  for(let k=0;k<count;k++){
    const id=k>=permanent?k-permanent+cap:k,b=id*8,t=bounds[b+6]*8
    const tail=list[t]===3
    const far=tail?max(bounds[b+5],list[t+2]):bounds[b+5]
    const cls=bounds[b+3]>34?5:far<=36?0:far<=92?1:far<=187?2:far<=467?3:4
    const group=cls*bucketCount+cell(bounds[b])+2*cell(bounds[b+2])
    prefix[group]++
    hash[k]=group
    staticMask|=bounds[b+7]|(tail&&list[t+3]?4:0)
  }
  let sum=0
  for(let i=0;i<prefix.length;i++){
    const step=prefix[i]
    prefix[i]=sum;sum+=step
  }
  for(let k=0;k<count;k++){
    index[prefix[hash[k]]++]=k>=permanent?k-permanent+cap:k
  }
  // Reuse the last part of the detail binding, which is common to all
  // frusta. No additional buffer slot or per-frame pass. A page consists
  // of eight 32-bit hull values and 32 original instance numbers.
  const data=new Uint32Array(list.length+n*(8+pageSize))
  data.set(list)
  const f=new Float32Array(data.buffer)
  for(let p=0;p<n;p++){
    const j=list.length+p*(8+pageSize)
    const start=p*pageSize,end=min(count,start+pageSize)
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
    let radius=0,far=0,mask=0,near=Infinity
    for(let k=start;k<end;k++){
      const i=index[k],b=i*8
      const x=bounds[b],y=bounds[b+1],z=bounds[b+2],key=bounds[b+6]
      x0=min(x0,x);y0=min(y0,y);z0=min(z0,z)
      x1=max(x1,x);y1=max(y1,y);z1=max(z1,z)
      const tail=list[key*8]===3
      // Loose wares can grow the bound even on an otherwise static stand.
      radius=max(radius,bounds[b+3]+(stock?.[key]?9:0))
      near=min(near,bounds[b+4])
      far=max(far,bounds[b+5],tail?list[key*8+2]:0)
      mask|=bounds[b+7]|(tail&&list[key*8+3]?4:0)
      data[j+8+k-start]=i
    }
    f[j]=(x0+x1)*.5;f[j+1]=(y0+y1)*.5;f[j+2]=(z0+z1)*.5
    let squared=0
    for(let k=start;k<end;k++){
      const b=index[k]*8
      const x=bounds[b]-f[j],y=bounds[b+1]-f[j+1],z=bounds[b+2]-f[j+2]
      squared=max(squared,x*x+y*y+z*z)
    }
    f[j+3]=sqrt(squared)+.064
    f[j+4]=radius+.064;f[j+5]=max(0,near-.05);f[j+6]=far+.05
    data[j+7]=mask
  }
  return {data,staticMask,offset:list.length/8,count,lanes:n*pageSize}
}

// Preserve the original page bounds, IDs and order for the island. The
// modern camera only needs pages containing relief or a shared bird mesh.
// Copy whole pages so the existing compute shader can use either range.
export function sharedPages(grouped,bounds,shared){
  const {data,offset,count}=grouped
  const stride=8+pageSize,selected=[]
  let used=0
  for(let i=0;i<count;i+=pageSize){
    const page=offset*8+i/pageSize*stride,n=Math.min(pageSize,count-i)
    for(let j=0;j<n;j++){
      const id=data[page+8+j]
      if(!shared[bounds[id*8+6]])continue
      selected.push(page)
      used+=n
      break
    }
  }
  const combined=new Uint32Array(data.length+selected.length*stride)
  combined.set(data)
  for(let i=0;i<selected.length;i++){
    const start=selected[i]
    combined.set(data.subarray(start,start+stride),data.length+i*stride)
  }
  return {data:combined,offset:data.length/8,count:used,lanes:selected.length*pageSize}
}
