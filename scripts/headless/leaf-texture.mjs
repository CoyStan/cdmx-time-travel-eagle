// Read only the supplied canopy atlas. Match close-range alpha rejection
// in coverage.wgsl at the centre of its temporal dither.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
process.env.DISABLE_SYSTEM_FONTS_LOAD='1'
const {createCanvas,loadImage}=await import('@napi-rs/canvas')
export async function leafAtlas(){
  const file=readFileSync('public/art/canopy.webp')
  const image=await loadImage(file)
  const {width,height}=image
  assert.equal(width,height)
  const ctx=createCanvas(width,height).getContext('2d')
  ctx.drawImage(image,0,0)
  const pixels=ctx.getImageData(0,0,width,height).data
  const look=(u,v)=>pixels[((v*width+u)*4)+3]/255
  function linear(u,v){
    const x=Math.floor(u-.5),y=Math.floor(v-.5)
    const a=u-x-.5,b=v-y-.5
    return (1-b)*((1-a)*look(x,y)+a*look(x+1,y))+b*((1-a)*look(x,y+1)+a*look(x+1,y+1))
  }
  const hash=createHash('sha256').update(file).digest('hex')
  function visit(x0,y0,x1,y1,add){
    // The sculpt file stores the flipped V coordinate of the mesh.
    const a=width*x0,b=width*x1,c=height*y0,d=height*y1
    assert.ok(a<b&&c>d)
    for(let y=Math.ceil(d-.5);y+.5<=c;y++)for(let x=Math.ceil(a-.5);x+.5<=b;x++){
      if(look(x,y)<.381)continue
      add((x+.5-a)/(b-a),(y+.5-c)/(d-c),x,y)
    }
  }
  return {width,height,hash,visit,look,linear}
}
