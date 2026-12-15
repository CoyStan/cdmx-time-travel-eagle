// Read the dimensions of the original four platforms in src/precinct.
// The low deck, stair, polychrome wall, friezes, solids and actors stay in place.
export function templeCourses() {
  const levels=[]
  for(let j=0;j<4;j++) {
    const w=94-j*10,front=-20.6-9.15*j,back=-88+5.6*j
    const d=front-back,z=(front+back)*.5,y=4+j*10
    const lip=w-.13-4.24,run=d-.13-4.24
    const stones=[]
    for(let i=0;i<Math.floor(d/2)-4;i++)for(const side of [-1,1])for(const k of [0,1]){
      stones.push({x:side*(w/2-1.29-.22*k),y:y+5.48+.98*k,z:back+4.5+i*2,
        w:.72,h:.38,d:.42,profile:k,yaw:side*Math.PI/2})
    }
    for(let i=0;i<Math.floor(w/2)-4;i++){
      stones.push({x:i*2-w/2+4.4,y:y+6,z:back+1.38,w:.39,h:.42,d:.93,profile:2,yaw:Math.PI})
    }
    const shelves=[
      {x:0,y:y+7.76,z,w:lip+.55,h:.29,d:run+.55,profile:3},
      {x:0,y:y+8.30,z,w:lip+.57,h:.31,d:run+.57,profile:4}]
    levels.push({y,w,d,z,back,front,lip,run,stones,shelves})
  }
  return levels
}

// Reject a different sculpt before changing a single triangle. The authoring
// tool duplicates corners to split normals and UVs. Identify the surfaces by
// their positions, not by their order in a particular copy of sculpt.bin.
export function locateBlocks(model,v,e,blocks) {
  const f=new Float32Array(v.buffer,v.byteOffset,v.byteLength/4)
  const mm=a=>Math.round(Math.fround(a)*1000)
  const hash=(x,y,z)=>(mm(x)*60001+mm(y))*240001+mm(z)
  const corners=new Map()
  for(let i=0;i<blocks.length;i++){
    const {x,y,z,w,h,d}=blocks[i]
    for(const a of [-.5,.5])for(const b of [0,1])for(const c of [-.5,.5]){
      const key=hash(x+a*w,y+b*h,z+c*d)
      if(corners.has(key))throw Error('Coincident terrace markers')
      corners.set(key,i+1)
    }
  }
  const panel=new Uint16Array(model.nv)
  for(let i=0,k=10*model.v;i<model.nv;i++,k+=10){
    if(f[k+1]<9||f[k+1]>44||f[k+2]<-89||f[k+2]>-19||Math.abs(f[k])>48)continue
    panel[i]=corners.get(hash(f[k],f[k+1],f[k+2]))||0
  }
  const match=new Uint16Array(blocks.length),cut=[]
  for(let j=model.e,stop=j+model.ne;j<stop;j+=3){
    const group=panel[e[j]]
    if(group&&group===panel[e[j+1]]&&group===panel[e[j+2]]){
      match[group-1]++
      cut.push(j)
    }
  }
  const bad=match.findIndex(n=>n!==12)
  if(bad>=0)throw Error('Incompatible precinct block '+bad+' ('+match[bad]+'/12 triangles)')
  return cut
}
export function cutMasonry(pack,v,e) {
  const model=pack.models.Stonework
  const blocks=templeCourses().flatMap(p=>p.stones.concat(p.shelves))
  const cuts=locateBlocks(model,v,e,blocks)
  const end=model.e+model.ne
  let write=cuts[0],read=write
  for(const offset of cuts){
    if(offset>read){
      e.copyWithin(write,read,offset)
      write+=offset-read
    }
    read=offset+3
  }
  if(read<end)e.copyWithin(write,read,end)
  model.ne-=3*cuts.length
  return cuts.length
}
