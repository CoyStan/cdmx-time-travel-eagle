import {fibers} from './filaments.mjs'
import {dermis} from './dermis.mjs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {random} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'

export const styles=['short01','ponytail01','short03','braid01']
const draw=name=>loadImage('art/mh/'+name+'.png')
async function sheet(names){
  const side=768
  const out=createCanvas(side*2,side*2)
  const ctx=out.getContext('2d')
  const inputs=await Promise.all(names.map(draw))
  for(let i=0;i<inputs.length;i++)ctx.drawImage(inputs[i],(i%2)*side,Math.floor(i/2)*side,side,side)
  return {image:out}
}

function weave(){
  const size=1536
  const map=createCanvas(size,size)
  const c=map.getContext('2d'),r=random(1492)
  c.fillStyle='#f4ebd9'
  c.fillRect(0,0,size,size)
  c.globalAlpha=.11
  for(let k=0;k<size;k+=3){
    c.fillStyle=k%2?'#493323':'#fffdf7'
    c.fillRect(k,0,1+r(),size)
    c.fillStyle=k%4?'#fff5eb':'#211406'
    c.fillRect(0,k,size,1+r())
  }
  for(let n=0;n<9000;n++){
    c.fillStyle=n%3?'#231b12':'#f6eee1'
    const x=r()*size,y=r()*size,h=1+r()
    if(n%2)c.fillRect(x,y,r()*24,h)
    else c.fillRect(x,y,h,r()*24)
  }
  c.globalAlpha=.973
  for(const flip of [true,false]){
    c.save()
    if(flip){c.translate(0,size);c.scale(1,-1)}
    const width=flip?1:.6
    c.scale(1,width)
    for(const [y,h,c0] of [[7,8,'#92452c'],[19,6,'#3b2618'],[32,64,'#74301f'],[105,8,'#b05a2a'],[118,7,'#59281f']]){
      c.fillStyle=c0;c.fillRect(0,y,size,h)
    }
    c.strokeStyle='#ffe8b7';c.lineWidth=8
    for(let i=-1;i<16;i++){
      c.save();c.translate(i*96,64)
      c.beginPath();c.moveTo(0,24);c.lineTo(48,-24);c.lineTo(96,24)
      c.lineTo(148,-24);c.stroke()
      c.beginPath();c.moveTo(31,18);c.lineTo(48,1);c.lineTo(65,18);c.stroke()
      c.restore()
    }
    c.restore()
  }
  return {image:map}
}
// The CC0 meshes arrive with diffuse maps. Separate fine relief from
// broad colour and model a slightly drier, rougher surface in creases.
// Keep vein and lip colour in pigment, outside of the height estimate.
function complexion(source,adult,seed){
  const side=1024,rng=random(seed)
  const relief=createCanvas(side,side),ctx=relief.getContext('2d')
  ctx.drawImage(source,0,0,side,side)
  const bits=ctx.getImageData(0,0,side,side)
  const h=new Float32Array(side*side),out=bits.data
  for(let i=0;i<h.length;i++){
    const k=4*i
    h[i]=(.56*out[k]+.37*out[k+1]+.07*out[k+2])/255
  }
  const t=(x,y)=>h[(x&1023)+((y&1023)<<10)]
  const slope=(u,v)=>Math.max(-.278,Math.min(.278,(u-v)*(adult?.96:.782)))
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=x+y*side,k=4*i
    const a=t(x-1,y),b=t(x+1,y),c=t(x,y-1),d=t(x,y+1)
    const near=(a+b+c+d)*.25
    const wide=(t(x,y-4)+t(x,y+4)+t(x+4,y)+t(x-4,y))*.25
    const fold=Math.min(.25,Math.max(0.,.55*near+.45*wide-h[i]))
    const pore=(.031+fold*.43)*(adult?1.4:1)
    out[k]=128+255*(slope(a,b)+pore*(rng()-.5))
    out[k+1]=128+255*(slope(c,d)+pore*(rng()-.5))
    out[k+2]=122+17*(rng()-.5)+69*fold+(adult?8:0)-19*(h[i]-wide)
    out[k+3]=255-261*fold
  }
  ctx.putImageData(bits,0,0)
  return relief
}
export async function tapestries(paint,dir){
  if(!process.env.REUSE_FACIAL_MAPS)dermis(dir)
  let index=0
  for(const old of [false,true])for(const sex of ['male','female']){
    const name=(old?'middleage':'young')+'_lightskinned_'+sex+'_diffuse'+(old?2:3)
    const source=await draw(name)
    const canvas=createCanvas(1536,1536)
    canvas.getContext('2d').drawImage(source,0,0,1536,1536)
    paint(surf.face0+index++,{image:canvas,relief:complexion(canvas,old,2789+index*239)},96)
  }
  paint(surf.eyes,await sheet(['brown_eye','eyebrow001','eyelashes01']),97)
  paint(surf.hair,fibers(),96)
  paint(surf.loom,weave(),95)
}
