// @ts-check
// Invert the landmark delta planes into the destination vertex buffer.
// The rest of the city and all triangle lists use the original Meshopt codecs.
export function unpackCity(decoder,city,data,vertices,indices){
  const {stride,nv,ni,bytes:[p,v,i,b]}=city
  if(stride!==16||data.length!==p+v+i+b)throw Error('Update the modern city pack')
  const words=new Uint16Array(vertices.buffer,vertices.byteOffset,p/2),count=p/stride
  for(let a=0;a<8;a++){
    const start=2*a*count
    let value=0
    for(let j=0;j<count;j++){
      const k=start+j,code=data[k]|data[k+count]<<8
      value+=(code>>>1)^-(code&1)
      words[8*j+a]=value
    }
  }
  decoder.decodeVertexBuffer(vertices.subarray(p),nv-count,stride,data.subarray(p,p+v))
  decoder.decodeIndexBuffer(indices,ni,4,data.subarray(p+v,p+v+i))
  return unpackBoxes(decoder,city,data)
}

export function unpackBoxes(decoder,{boxCount,bytes},data){
  const boxes=new Int32Array(boxCount*5)
  decoder.decodeVertexBuffer(new Uint8Array(boxes.buffer),boxCount,20,data.subarray(-bytes[3]))
  return boxes
}

// Keep triangle order and the provoking vertex's attributes intact. Reuse
// recently referenced vertices only on a match of all 16 bytes, including
// transform page, pigment, octahedral normal and panel code.
export function reuseVertices(batches,vertices,indices){
  const v=new Uint32Array(vertices.buffer,vertices.byteOffset,vertices.byteLength/4)
  const slots=new Int32Array(512)
  for(const [,,,start,count] of batches){
    slots.fill(-1)
    for(let i=start;i<start+count;i++){
      const a=indices[i]*4
      const hash=(Math.imul(v[a],0x9e3779b1)^Math.imul(v[a+1],0x85ebca6b))>>>23
      const b=slots[hash]
      if(a===b)continue
      if(b>=0&&v[a]===v[b]&&v[a+1]===v[b+1]&&v[a+2]===v[b+2]&&v[a+3]===v[b+3])indices[i]=b/4
      else slots[hash]=a
    }
  }
}
