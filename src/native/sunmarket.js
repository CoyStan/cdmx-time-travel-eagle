// Blender metre coordinates and a local irradiance field at each original
// control point. Four distance tiers share all corners. A crack through a
// slipped pot duplicates only its boundary, with a new rigid joint there.
import {STRIDE,role} from './materials.js'

export function sunmarket(pack,buffer,v0=0,e0=0,cpu=false){
  const size=new DataView(buffer).getUint32(0,true)
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size)))
  const {version,step,unit,model,min,max,nv,ne,swept,lengths,form}=header
  const offset=(size+7)&~3
  if(version!==1||lengths.length!==4||lengths.reduce((a,b)=>a+b)!==ne||
     offset+nv*24+ne*4+swept*4!==buffer.byteLength||form.parts.length>=512||form.groups.length>=24)
    throw Error('Invalid transfer from the flower quay')
  const word=new Int16Array(buffer,offset,12*nv)
  const forms=['','_mid','_low','_small']
  let at=e0
  for(let layer=0;layer<4;layer++){
    const name=model+forms[layer]
    if(pack.models[name])throw Error('Duplicate market '+name)
    pack.models[name]={name,behavior:role.trade,cutout:false,min,max,nv,v:v0,e:at,ne:lengths[layer]}
    at+=lengths[layer]
  }
  // Retain only the contact surface on the CPU. Independent parts carry
  // the same indices in the visual stream and the wing sweep.
  const source=new Uint32Array(buffer,offset+24*nv+4*ne,swept)
  const lookup=new Int32Array(nv)
  const faces=new Uint32Array(swept),points=new Float32Array(swept*3)
  let k=0
  for(let i=0;i<swept;i++){
    const index=source[i]
    if(index>=nv)throw Error('Out of range market collision')
    let id=lookup[index]
    if(!id){
      const j=index*12
      points[3*k]=word[j]/step
      points[3*k+1]=word[j+1]/step
      points[3*k+2]=word[j+2]/step
      id=lookup[index]=++k
    }
    faces[i]=id-1
  }
  const {parts,groups}=form
  for(const g of groups)g.parts=[]
  for(const part of parts){
    if(!groups[part.group]||parts[part.id]!==part||part.end>swept||part.start>=part.end)
      throw Error('Missing fragment on the flower quay')
    groups[part.group].parts.push(part)
  }
  const light=parts.filter(p=>p.bloom||p.kind==='herb'&&groups[p.group].kind==='basket')
  pack.stock[model]={p:points.slice(0,3*k),faces,parts,groups,light,layers:4,flex:new Float32Array(0)}
  if(cpu)return
  const vertices=new Uint8Array(nv*STRIDE),f=new Float32Array(vertices.buffer)
  const h=new Int16Array(vertices.buffer),rgba=new Uint32Array(vertices.buffer)
  const packed=new Uint32Array(buffer,offset,6*nv)
  const indices=new Uint32Array(buffer,offset+24*nv,ne)
  for(let i=0,j=0,o=0;i<nv;i++,j+=12,o+=10){
    f[o]=word[j]/step
    f[o+1]=word[j+1]/step
    f[o+2]=word[j+2]/step
    h[o*2+6]=word[j+3]
    h[o*2+7]=word[j+4]
    f[o+4]=word[j+7]/unit
    f[o+5]=word[j+8]/unit
    h[o*2+12]=word[j+5]
    h[o*2+13]=word[j+6]
    h[o*2+17]=word[j+9]
    rgba[o+9]=packed[6*i+5]
  }
  let prior=0
  for(let i=0;i<ne;i++){
    prior=(prior+indices[i])>>>0
    if(prior>=nv)throw Error('Invalid corner at the flower quay')
    indices[i]=prior
  }
  return {vertices,indices,v0,e0}
}

// Keep the rigid obstructions on the poles and boards. The fragile goods
// use individual swept meshes. A line beneath the hem stays flyable.
export function coverFlowers(surface,x,z,yaw,w,h,d){
  const s=Math.sin(yaw),c=Math.cos(yaw)
  const point=(u,v)=>[x+c*w*u+s*d*v,z-s*w*u+c*d*v]
  const block=(u,y,v,l,k,r,kind)=>{
    const [a,b]=point(u,v)
    surface.block(a,1.618+h*y,b,l*w,k*h,r*d,yaw,kind)
  }
  block(0,0,.319,3.447,.708,.903,'trestle')
  // North-west post steps back to the board. Its rail slopes back to
  // the corner. Keep the actual crossbar and lifted hem above the cut.
  for(const [u,v] of [[-1.49,.082],[-1.98,-1.346],[1.98,.586],[1.98,-1.346]]){
    const [a,b]=point(u,v)
    surface.post(a,1.618,b,.057,(v>0?2.852:3.184)*h)
  }
  for(const u of [-1.28,0,1.42]){
    const centre=u===0,back=u<0
    const bottom=centre?2.644:2.597
    block(u,bottom,back?-.623:centre?-.58:-.403,back?1.189:1.42,.306,back?1.623:centre?1.617:1.989,'shade')
    block(back?-1.061:u,centre?2.582:2.464,back?.181:centre?.14:.44,back?.981:1.42,.284,.297,'cloth')
  }
}
