// @ts-check
// Invert the landmark delta planes directly into the mapped vertex buffer.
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
