// Shared with the web packer. Every generated page is decoded and checked
// against the original before it can be published.
export function unpackPage(decoder,record,bytes,out){
  let from=0,to=0
  for(const [stride,length,packed] of record.segments){
    const input=bytes.subarray(from,from+packed)
    const dest=out.subarray(to,to+length)
    if(!stride)dest.set(input)
    else if(stride===4)decoder.decodeIndexSequence(dest,length/stride,stride,input)
    else decoder.decodeVertexBuffer(dest,length/stride,stride,input)
    from+=packed;to+=length
  }
  if(from!==bytes.length||to!==out.length)throw Error('Incomplete mesh page '+record.file)
}
