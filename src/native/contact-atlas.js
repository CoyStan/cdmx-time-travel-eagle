// Precomputed diffuse transfer at the base of fixed objects. Use one
// layer for each drawing, irrespective of the number of copies in town.
// All anchors live in the art coordinate frame, before the camera moves.
export function contactAtlas(pack,bin){
 const size=new DataView(bin).getUint32(0,true)
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(bin,4,size)))
 const n=meta.size,count=meta.plates.length
 const pixels=new Uint8Array(bin,(size+7)&~3)
 if(pack.contacts||n!==128||!count||count>192||meta.version!==1||pixels.length!==n*n*count*4)
   throw Error('Invalid local transfer')
 for(const [index,{id,span}]of meta.plates.entries()){
   const m=pack.models[id]
   if(!m||m.groundPlane||m.from||span.length!==5||span.some(s=>!Number.isFinite(s))||span[2]<=0||span[3]<=0)
     throw Error('Transfer must match its own drawing '+id)
   m.groundPlane=[span[0]+.5*span[2],span[4],span[1]+.5*span[3],.5*span[2],.5*span[3],index+1]
 }
 pack.contacts={n,count,pixels}
}
export function contactArea(target,plane,values,o){
 const [x,y,z,rx,rz,id]=plane
 const w=Math.hypot(values[o],values[o+8]),d=Math.hypot(values[o+2],values[o+10])
 if(!(w>0&&d>0))throw Error('Missing axis for contact')
 // Object columns map local X to (c,-s) and local Z to (s,c).
 target.push(values[o+3]+x*values[o]+z*values[o+2],
     values[o+7]+values[o+5]*y,values[o+11]+x*values[o+8]+z*values[o+10],
     w*rx,d*rz,values[o]/w,-values[o+8]/w,id)
}
export function uploadContacts(device,pack){
 const {n=1,count=1,pixels=new Uint8Array(4)}=pack.contacts||{}
 const levels=Math.min(6,1+Math.log2(n))
 const tex=device.createTexture({label:'Local ground transfer',size:[n,n,count],format:'rgba8unorm',
       usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST,mipLevelCount:levels})
 let data=pixels
 for(let k=0;k<levels;k++){
   const w=n>>k
   device.queue.writeTexture({texture:tex,mipLevel:k},data,{bytesPerRow:w*4,rowsPerImage:w},[w,w,count])
   if(k===levels-1)break
   const dest=new Uint8Array(data.length/4)
   let o=0
   for(let row=0;row<count*w;row+=2){
     for(let col=0;col<w;col+=2){
       const a=(w*row+col)*4,b=a+4*w
       for(let j=0;j<4;j++)dest[o++]=(data[a+j]+data[a+j+4]+data[b+j]+data[b+j+4]+2)>>2
     }
   }
   data=dest
 }
 delete pack.contacts
 return tex.createView({dimension:'2d-array'})
}
