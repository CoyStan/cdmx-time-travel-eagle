import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const src='output/sculpt/quarry/'
const target=process.argv.includes('--trial')?'output/sculpt/trial/':'public/env/'
mkdirSync(target,{recursive:true})
let total=0
for(const line of readFileSync('scripts/materials/manifest.sha256','utf8').trim().split('\n')){
  const [file,hash]=line.split(' ')
  const data=readFileSync(src+file)
  if(createHash('sha256').update(data).digest('hex')!==hash)throw Error('Unexpected material '+file)
  const img=await loadImage(data)
  const arm=file.endsWith('_arm.jpg'),albedo=file.endsWith('_diff.jpg')
  const size=arm?768:1024
  const cv=createCanvas(size,size),ctx=cv.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,0,0,size,size)
  if(file==='gravel_ground_01_nor_gl.jpg'){
    // This one JPG has a mean of about 184 on the two tangent axes.
    // Undo the display curve and remove the residual bias in the sample,
    // so the lighting on flat ground doesn't flip with the road heading.
    const pixels=ctx.getImageData(0,0,size,size),a=pixels.data
    const curve=Float32Array.from({length:256},(_,i)=>Math.pow(i/255,2.2))
    let x=0,y=0
    for(let i=0;i<a.length;i+=4){x+=curve[a[i]];y+=curve[a[i+1]]}
    x=x/(size*size);y=y/(size*size)
    for(let i=0;i<a.length;i+=4){
      const u=curve[a[i]]-x,v=curve[a[i+1]]-y,w=curve[a[i+2]]-.5
      const inverse=127.5/Math.max(.06,Math.hypot(u,v,w))
      a[i]=127.5+u*inverse;a[i+1]=127.5+v*inverse;a[i+2]=127.5+w*inverse
    }
    ctx.putImageData(pixels,0,0)
  }
  const raw=cv.toBuffer('image/webp',arm?86:albedo?91:94)
  if(albedo){
    const b=ctx.getImageData(0,0,size,size).data
    const sum=[0,0,0],n=size*size
    for(let j=0;j<b.length;j+=4)for(let i=0;i<3;i++)sum[i]+=Math.pow((b[j+i]/255+.055)/1.055,2.4)/n
    console.log(file,sum.map(c=>c.toFixed(4)))
  }
  writeFileSync(target+file.replace('.jpg','.webp'),raw)
  total+=raw.length
}
console.log((total/1048576).toFixed(2),'MiB')
