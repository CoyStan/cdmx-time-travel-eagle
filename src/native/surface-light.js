// A change of daylight loads new radiance. Each run reprojects
// its cascades, ground radiance, horizon and reflected sky from that sun.
import {vec3} from 'gl-matrix'
export function sunlight(query=''){
  const selection=new URLSearchParams(query).get('sun')
  const daylight=typeof __EAGLE_DAYLIGHT__!=='undefined'&&__EAGLE_DAYLIGHT__
  // World-space sun vectors measured in the packed Blender scenes. Each
  // flight keeps one direction through all views, altitude and weather.
  const key=selection??(daylight?'high':'low')
  const v=key==='comal'?[-0.250137717,0.681998372,0.687247694]:
          key==='copal'?[-0.47935259,0.61341602,0.62764794]:
          key==='bridge'?[-.19600476,.61341602,-.76505095]:
          key==='lake'?[-.63485396,.61341602,.46976721]:
          key==='court'?[-.78282237,.61341602,-.10445081]:
          key==='high'?[-.37076986,.61341602,-.69731665]:[-.426,.169,-.86]
  return vec3.normalize(vec3.create(),v)
}
export function validateIrradiance(field){
  if(!(field instanceof Uint32Array)||field.length<4||![0x31454741,0x32454741,0x33454741].includes(field[0])||field[1]!==field.length||
      field[2]>32||4+8*field[2]>field.length||(field[2]&&(!field[3]||field[3]>4096)))
    throw Error('Incomplete surface-light field')
  let end=4+8*field[2]
  for(let i=0;i<field[2];i++){
    const p=4+i*8
    const [n,w,m,h,base]=field.subarray(p+3,p+8)
    if(n<2||n>16||!w||!m||!h||base<end||base+6*w*m*h>field.length)throw Error('Invalid lighting tile range')
    end=base+6*w*m*h
  }
  return {regions:field[2],paths:field[3],bytes:field.byteLength}
}
// Colour-match the precomputed indirect energy to the current sky and
// direct illuminant. R,G,B are stored as square-root radiances. A small
// lookup avoids repeating the same spectral solve in every fragment.
// Only change the intensity word. Preserve masks, path length, normals,
// gradients and the solar portion used for moving cloud shadows.
function spectrum(high){
  const sky=high?[.792,1.019,1.247]:[.921,1.05,1.218]
  const sun=high?[1.239,1.211,1.248]:[1.177,1.126,1.057]
  const powers=sky.map((start,j)=>Float32Array.from({length:256},(_,w)=>Math.sqrt(start+(sun[j]-start)*w/255)))
  return (value,direct)=>{
    const r=Math.min(255,Math.round((value&255)*powers[0][direct]))
    const g=Math.min(255,Math.round((value>>>8&255)*powers[1][direct]))
    const b=Math.min(255,Math.round((value>>>16&255)*powers[2][direct]))
    return (value&0xff000000)|r|(g<<8)|(b<<16)
  }
}
// Keep only one sun solution on the GPU. The gradient restores variation
// below the chart sample spacing. Eight bytes per occupied surface point,
// including depth, angular response, solar energy and sky aperture.
export function activeSurfaces(source,high,calibrate=false){
  const match=calibrate?spectrum(high):null
  validateIrradiance(source)
  if(source[0]!==0x32454741)return source
  const first=4+8*source[2],target=new Uint32Array(source.length)
  target.set(source.subarray(0,first));target[0]=0x33454741
  let dest=first
  for(let i=4;i<first;i+=8){
    const [n,w,m,h,start]=source.subarray(i+3,i+8)
    const size=6*w*m*h
    const top=i+8<first?source[i+15]:source.length
    const index=dest
    target[i+7]=dest
    dest+=size
    let used=start+size
    for(let k=0;k<size;k++){
      const page=source[start+k]
      if(!page)continue
      if(page<start+size||page+n>top)throw Error('Invalid page in irradiance map')
      const base=dest
      target[index+k]=base
      dest+=n
      let at=page+n
      for(let j=0;j<n;j++){
        const row=source[page+j],mask=row&65535
        if(page+(row>>>16)!==at||(mask>>>n)!==0)throw Error('Invalid row in irradiance map')
        target[base+j]=((dest-base)<<16)|mask
        for(let bits=mask;bits;bits&=bits-1){
          const low=source[at++],mid=source[at++],gradients=source[at++]
          const slope=high?gradients>>>16:gradients&65535
          const value=high?((low&0xff000000)|(mid&0xffffff)):low
          target[dest++]=match?match(value,(slope>>>12)*17):value
          target[dest++]=(mid&0xff000000)|(((slope>>>12)*17)<<16)|(((slope>>>6)&63)<<8)|(slope&63)
        }
      }
      if(at>top)throw Error('Truncated irradiance page')
      used+=at-page
    }
    if(used!==top)throw Error('Incomplete irradiance region')
  }
  target[1]=dest
  return target.subarray(0,dest)
}
export function incident(gpu,pack){
  const field=pack.indirect||new Uint32Array([0x31454741,4,0,0])
  gpu.info.surfaceLight=validateIrradiance(field)
  const buffer=gpu.buffer('Traced courtyard irradiance',field,GPUBufferUsage.STORAGE)
  delete pack.indirect
  return buffer
}
// Both skies share the scene and the distances to its walls. Only upload
// the selected angular distribution. The other can be released at load.
export function activeSky(source,high,calibrate=false){
  const match=calibrate?spectrum(high):null
  const compact=source?.[0]===0x31434742
  if(!(source instanceof Uint32Array)||source.length<4||(!compact&&source[0]!==0x31434741)||
      source[1]!==source.length||source[2]>32||4+8*source[2]>source.length||(source[2]&&(!source[3]||source[3]>4096)))
    throw Error('Invalid directional lighting')
  const first=4+8*source[2]
  const patterns=compact?source[first]:0
  const head=compact?first+1+9*patterns:first
  const stride=compact?3:11
  if((compact&&(!patterns||patterns>65536||head>source.length))||(source.length-head)%stride)
    throw Error('Directional lighting sample length')
  const words=first+6*((source.length-head)/stride)
  if(words>32*1024*1024)throw Error('Oversized directional lighting')
  const target=new Uint32Array(words)
  target.set(source.subarray(0,first))
  target[1]=target.length
  let at=first,end=head
  for(let i=4;i<first;i+=8){
    const [n,w,m,h,start]=source.subarray(i+3,i+8)
    if(n<2||n>16||!w||!m||!h||start!==end||end+stride*w*m*h>source.length)throw Error('Invalid directional field extent')
    end+=stride*w*m*h
    target[i+7]=at
    for(let j=start;j<end;j+=stride){
      target[at++]=source[j]
      if(compact){
        const key=(source[j+1]>>>24)+((source[j+2]>>>24)<<8)
        if(key>=patterns)throw Error('Missing lighting pattern')
        const pattern=first+1+9*key
        const src=pattern+(high?5:1)
        target[at++]=(source[j+(high?2:1)]&0xffffff)|(source[pattern]<<24)
        for(let k=0;k<4;k++)target[at++]=source[src+k]
      }else{
        const src=j+(high?6:1)
        for(let k=0;k<5;k++)target[at++]=source[src+k]
      }
      if(match){
        const depth=target[at-1]>>24
        const weight=Math.round(193.29*(1-Math.max(0,depth/127)))
        target[at-5]=match(target[at-5],weight)
      }
    }
  }
  if(end!==source.length)throw Error('Unclaimed angular samples')
  return target
}
export function compass(gpu,pack){
  const field=pack.compass||new Uint32Array([0x31434741,4,0,0])
  gpu.info.compass={regions:field[2],paths:field[3],bytes:field.byteLength}
  const buffer=gpu.buffer('Directional light for moving surfaces',field,GPUBufferUsage.STORAGE)
  delete pack.compass
  return buffer
}
