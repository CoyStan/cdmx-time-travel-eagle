// A pressure front propagates from the struck end of a boat. A row in
// the strip is one parcel at the waterline, with its own birth, position
// and velocity. The sheet and the ejected drops use the same parcels.
const {min,max,sin,cos,abs,sqrt,hypot}=Math
const clamp=(n,lo=0,hi=1)=>max(lo,min(hi,n))
export const segments=64
const layers=12
const width=segments+1
const perHit=4
const retained=3
const drops=43
export const impactRecords=width*perHit*retained
const samples=new WeakMap()
export function impactFront(e){
  if(!e||e.kind!=='wreck'||!Number.isFinite(e.x+e.z+e.vx+e.vz+e.closing+e.at+e.heading+e.width+e.length+e.cx+e.cz))return null
  if(e.closing<6.5||e.width<.13||e.length<.3)return null
  if(samples.has(e))return samples.get(e)
  const v=hypot(e.vx,e.vz)
  if(!(v>.1))return null
  const data=new Float32Array(width*perHit*12)
  const hx=sin(e.heading),hz=cos(e.heading)
  const dx=e.cx-e.x,dz=e.cz-e.z
  const distance=dx*hx+dz*hz
  const sign=distance<0?-1:1
  // x points along the struck craft, towards the longer intact section.
  const x=sign*hx,z=sign*hz
  const ax=e.vx/v,az=e.vz/v
  const transverse=ax*z-az*x
  const angle=clamp(abs(distance)/(.5*e.length))
  const head=clamp((angle-.391)*1.94)
  const cross=dx*z-dz*x
  const beam=e.width*.5
  const scale=clamp(sqrt(e.width/1.19),.73,1.27)
  const energy=clamp((e.closing-5.1)/20.36)
  const strike=(1.9+.397*min(29,e.closing))*(.63+.37*scale)
  let hash=(e.seed??(e.id||1)*13187)>>>0
  const random=()=>((hash=(Math.imul(hash,1664525)+1013904223)>>>0)/4294967296)
  const stamp=random()*71
  for(let row=0;row<perHit;row++){
    const side=row%2?1:-1
    const near=row<2
    const origin=random()*5.67
    const impulse=.768+.318*random()
    const offset=(near?.009:.036)*(.371+.89*random())
    const progress=min(e.length*.553,near?1.396:3.56)
    const force=clamp(1.-abs(transverse)*(.207+.32*side*transverse),.493,1.077)
    for(let i=0;i<=segments;i++){
      const u=i/segments
      const k=(i+row*width)*12
      const d=u*progress
      const reef=.69*sin(origin+u*5.713)+.285*sin(u*10.76-origin*3.12)+.081*sin(17.3*u+origin*5.43)
      const comb=.573*sin(u*31.47+origin*6.2)+.271*cos(49.11*u-origin)+.143*sin(136.9*u+origin*8.19)
      const flare=clamp((.36+u*1.271)*(.811+.223*reef),.24,1.)
      const half=beam*(.178+.822*flare)
      const contact=cross*clamp(.126+u*3.218)
      const local=near?d-.137*beam:d+.241*beam
      const along=local*head+side*local*.481*(1.-head)
      const across=contact*head+side*(near?.791:1.011)*half
      const arrival=offset+d/max(5.32,near?.893*v:.819*v)+.00045*comb
      data[k]=e.x+x*along+z*across
      data[k+1]=(.061+.025*reef+.018*comb)*(near?1.74:.67)+.107*energy*head*(near?1.-u:0)
      data[k+2]=e.z+z*along-x*across
      data[k+3]=max(0,arrival)
      // Water caught between the plumage and the stem travels forward
      // and up. The pressure pulse outboard of the rail peels away later.
      const push=(.463+.234*u+.052*reef+.008*comb)*(near?.716:1.048)
      const speed=strike*force*impulse
      const gain=.963+.193*reef+.017*comb
      const edge=sqrt(clamp(min(1,u*6.21,(1.-u)*4.76)))
      const fanY=near?1.046+.078*reef:.583+.228*u
      const ahead=near?.14+.513*u:.364+.124*u
      const carry=speed*(ahead+.051*reef+.004*comb)
      const out=side*speed*push
      const slip=-head*min(e.cruise||0,4.7)*.28
      data[k+4]=ax*carry+z*out+x*slip
      data[k+5]=min(v*.702,speed*gain*fanY)*(.531+.469*edge)
      data[k+6]=az*carry-x*out+z*slip
      data[k+7]=max(.016,force*(.298+.739*energy)*edge)
      data[k+8]=u
      data[k+9]=origin+stamp
      data[k+10]=(.011+.17*row)+reef*.297+comb*.061
      data[k+11]=near?1:0
    }
  }
  samples.set(e,data)
  return data
}
export function impactShader(text,railAndRunoff){
  return text.replace('CRUSH_OFFSET',railAndRunoff+impactRecords)
    .replaceAll('CRUSH_SIZE',width).replaceAll('CRUSH_DEPTH',layers+1).replaceAll('CRUSH_DROPS',drops)
}
export function impactWater(gpu,stream,base){
  const index=[]
  for(let i=0;i<segments;i++)for(let j=0;j<layers;j++){
    const a=i*(layers+1)+j,b=a+layers+1
    index.push(a,b,a+1,a+1,b,b+1)
  }
  const indices=gpu.buffer('Splash grid',new Uint16Array(index),GPUBufferUsage.INDEX)
  const batch=new Float32Array(impactRecords*12)
  let visible=0,jetCount=0,youngest=Infinity
  const past=[],times=[]
  function update(state,now){
    let n=0
    youngest=Infinity
    const events=state.moments
    if(events)for(let j=events.length-1;j>=0&&n<retained;j--){
      const e=events[j]
      const age=state.elapsed-e.at
      if(e.kind!=='wreck'||age<-.003||age>1.247)continue
      const run=impactFront(e)
      if(!run)continue
      const born=now-age
      if(past[n]!==e||abs(times[n]-born)>.00024){
        const start=n*run.length
        batch.set(run,start)
        for(let k=start+3;k<start+run.length;k+=12)batch[k]+=born
        gpu.write(stream,batch.subarray(start,start+run.length),base*48+start*4)
        past[n]=e;times[n]=born
      }
      n++
      youngest=min(youngest,age)
    }
    past.length=times.length=n
    visible=n*perHit
    jetCount=visible
    if(youngest>.63)jetCount=0
    return visible
  }
  function draw(pass,film,beads){
    if(!visible)return
    if(jetCount){
      pass.setPipeline(film)
      pass.setIndexBuffer(indices,'uint16')
      pass.drawIndexed(index.length,jetCount)
    }
    pass.setPipeline(beads)
    pass.draw(6,visible*width*drops)
  }
  return {update,draw}
}
