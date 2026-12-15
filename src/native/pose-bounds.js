import {STRIDE,surf} from './materials.js'

// A linear skin is contained by the convex hull of its separately
// transformed bones. Keep a small rest box per bone across *all* levels
// so a changing mesh cannot change the visibility test. Read the packed
// stream once, while it is still resident for upload.
export function poseBounds(models,vertices){
  const families=new Map()
  const p=new Float32Array(vertices.buffer,vertices.byteOffset,vertices.byteLength/4)
  const code=new Uint16Array(vertices.buffer,vertices.byteOffset,vertices.byteLength/2)
  for(const [name,m] of Object.entries(models)){
    const actor=/^actor(\d+)[0-4]$/.exec(name)
    if(!actor)continue
    let family=families.get(actor[1])
    if(!family){
      family={members:[],boxes:new Map()}
      families.set(actor[1],family)
    }
    family.members.push(m)
    for(let i=m.v*STRIDE,end=i+STRIDE*m.nv;i<end;i+=STRIDE){
      const x=p[i/4],y=p[i/4+1],z=p[i/4+2]
      const cloth=vertices[i+27]===surf.brocade
      // The turn of a hem is applied in rest space. Secondary cloth
      // changes the result after skinning, with a limit of 132 mm.
      const pad=cloth?.117:0
      const slack=cloth?.186:.129
      const joint=i/2+14
      const slots=code[joint+3]>=32768?2:4 // face has two expression indices
      let total=0
      for(let k=0;k<slots;k++){
        const word=code[joint+k]
        if(!(word&1023))continue
        total+=word&1023
        const id=word>>>10
        if(id>=32)throw Error('Actor joint outside the pose palette')
        let box=family.boxes.get(id)
        if(!box){
          box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity,0]
          family.boxes.set(id,box)
        }
        box[0]=Math.min(box[0],x-pad)
        box[1]=Math.min(box[1],y-pad)
        box[2]=Math.min(box[2],z-pad)
        box[3]=Math.max(box[3],x+pad)
        box[4]=Math.max(box[4],y+pad)
        box[5]=Math.max(box[5],z+pad)
        box[6]=Math.max(box[6],slack)
      }
      if(total!==1023)throw Error('Skin weights do not sum to one on '+name)
    }
  }
  // Keep the torso and head first. A single positive support point
  // resolves the whole test for this frustum plane.
  const boxes=[0,0,0,-1,0,0,0,0]
  for(const {members,boxes:family} of families.values()){
    for(const m of members)m.poseOffset=boxes.length/8
    for(const i of [2,4,0,7,13,10,16,...Array.from({length:32},(_,i)=>i)]){
      if(!family.has(i))continue
      const [a,b,c,x,y,z,r]=family.get(i)
      boxes.push((a+x)*.5,(b+y)*.5,(c+z)*.5,i,(x-a)*.5,(y-b)*.5,(z-c)*.5,r)
      family.delete(i)
    }
    boxes.push(0,0,0,-1,0,0,0,0)
  }
  return new Float32Array(boxes)
}
