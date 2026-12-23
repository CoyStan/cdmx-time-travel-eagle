// @ts-check
// Build an index-only LOD from the original packed model. Accept only six
// pairs of triangles enclosing an axis-aligned solid in model space. A
// seam, an open shell or an unfamiliar primitive stays completely intact.
function closedBox(p,ids,start,base,faces){
  const origin=3*(ids[start]-base)
  const x=p[origin],y=p[origin+1],z=p[origin+2]
  let X=x,Y=y,Z=z,seen=0
  for(let f=0;f<6;f++){
    let union=0,first=0,second=0
    for(let j=0;j<6;j++){
      const k=3*(ids[start+6*f+j]-base),a=p[k],b=p[k+1],c=p[k+2]
      if(a!==x){if(X!==x&&X!==a)return false;X=a}
      if(b!==y){if(Y!==y&&Y!==b)return false;Y=b}
      if(c!==z){if(Z!==z&&Z!==c)return false;Z=c}
      const bit=1<<((a!==x?1:0)|(b!==y?2:0)|(c!==z?4:0))
      if(j<3)first|=bit
      else second|=bit
      union|=bit
    }
    // Each bit identifies a corner of the cuboid. The common edge
    // must be a diagonal, never an outside edge of the rectangle.
    const shared=first&second
    const lo=31-Math.clz32(shared&-shared),hi=31-Math.clz32(shared)
    const diagonal=lo^hi
    // The diagonal changes exactly two coordinates. The third bit
    // identifies the fixed axis, and its value selects the plane.
    const axis=7^diagonal
    if(axis!==1&&axis!==2&&axis!==4)return false
    const plane=axis===1?0x55:axis===2?0x33:0x0f
    if(union!==(lo&axis?255^plane:plane)||shared!==((1<<lo)|(1<<hi)))return false
    const face=(axis===1?0:axis===4?2:4)+Number(!!(lo&axis))
    faces[f]=face
    seen|=1<<face
  }
  if(seen!==63)return false
  for(let f=0;f<6;f++){
    if(faces[f]<2?x>X:faces[f]<4&&z>Z)faces[f]^=1
  }
  return true
}

export function horizonIndices(pack,vertices,ids,boxes){
  const q=new Int16Array(vertices.buffer,vertices.byteOffset,vertices.length/2)
  const faces=new Uint8Array(6),quadrants=[5,10,3,12,15,15]
  const pages=pack.heroes.flatMap(h=>h.pages)
  const lists=[]
  let base=0,size=0
  for(const box of boxes){
    const {hero,first,count}=box
    if(!hero)break
    const n=hero.vertices
    if(n>65536){base+=n;continue}
    const p=new Float32Array(3*n)
    for(let j=0;j<n;j++){
      const k=(base+j)*8,page=pages[-q[k+3]-1]
      for(let a=0;a<3;a++)p[j*3+a]=page[a]+(q[k+a]+32768)*page[3]
    }
    const mask=new Uint8Array(count/3).fill(15)
    let removed=0
    for(let j=0;j<=count-36;j+=3){
      if(!closedBox(p,ids,first+j,base,faces))continue
      for(let f=0;f<6;f++){
        const k=j/3+2*f
        mask[k]=mask[k+1]=quadrants[faces[f]]
      }
      removed+=12;j+=33
    }
    // Avoid four copies of a list that saves very little work.
    if(removed>=count*.05&&removed>0){
      box.lod={first:size,count:count-removed,base}
      for(let side=0;side<4;side++){
        const list=new Uint16Array(count-removed)
        let k=0
        for(let j=0;j<count;j+=3)if(mask[j/3]&(1<<side)){
          list[k++]=ids[first+j]-base
          list[k++]=ids[first+j+1]-base
          list[k++]=ids[first+j+2]-base
        }
        lists.push(list);size+=list.length
      }
    }
    base+=n
  }
  const indices=new Uint16Array(size+(size%2))
  let offset=0
  for(const list of lists){indices.set(list,offset);offset+=list.length}
  return indices
}
