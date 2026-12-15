import {spawnSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas} from '@napi-rs/canvas'
import {STRIDE,surf} from '../../src/native/materials.js'
const cache='output/sculpt/transfer/'
const hash=buf=>createHash('sha256').update(buf).digest('hex').slice(0,24)
const run=(cmd,args,options={})=>{
  const task=spawnSync(cmd,args,{maxBuffer:67108864,...options})
  if(task.error||task.status!==0)throw Error(String(task.error||task.stderr||task.status))
  return task.stdout
}
const opacity=new Map()
export function opacityMask(layer,image){
  if(![surf.plumage,surf.down,surf.hair,surf.eyes,surf.cotton,surf.home].includes(layer))return
  const ctx=createCanvas(1024,1024).getContext('2d')
  ctx.drawImage(image,0,0,1024,1024)
  const data=ctx.getImageData(0,0,1024,1024).data
  const mask=Buffer.alloc(4+1024*1024)
  let cut=false
  mask.writeUInt32LE(layer)
  for(let i=0;i<1024*1024;i++){
    mask[4+i]=data[4*i+3]
    if(mask[4+i]<109)cut=true
  }
  if(cut)opacity.set(layer,mask)
}
export function transfer(models,vertices,elements,district=false){
  const src='scripts/lights/transfer.cpp',key=hash(readFileSync(src))
  mkdirSync(cache,{recursive:true})
  const binary=cache+'trace-'+key
  function bake(list,range,epsilon,samples,layers){
    let nv=0
    const streams=[],indices=[]
    for(const name of list){
      const i=models.indexOf(name)
      if(i<0)throw Error('Missing surface '+name)
      streams.push(vertices[i])
      const offset=nv
      const bytes=elements[i]
      const source=new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
      const values=Uint32Array.from(source,v=>{
        if(v>=vertices[i].length/STRIDE)throw Error('Invalid element in '+name)
        return v+offset
      })
      indices.push(Buffer.from(values.buffer))
      nv+=vertices[i].length/STRIDE
    }
    const masks=layers.map(i=>opacity.get(i)).filter(Boolean)
    const header=Buffer.alloc(24)
    header.writeUInt32LE(nv,0)
    header.writeUInt32LE(indices.reduce((a,b)=>a+b.length/4,0),4)
    header.writeUInt32LE(samples,8)
    header.writeUInt32LE(masks.length,12)
    header.writeFloatLE(range,16)
    header.writeFloatLE(epsilon,20)
    const input=Buffer.concat([header,...masks,...streams,...indices])
    const name=cache+key+'-'+hash(input)+'.bin'
    if(!existsSync(name)){
      if(!existsSync(binary))run(process.env.CXX||'c++',['-std=c++17','-O3','-ffast-math','-pthread',src,'-o',binary])
      const start=Date.now()
      const out=run(binary,[],{input})
      if(out.length!==nv*4)throw Error('Incomplete bake for '+list[0])
      writeFileSync(name,out)
      console.log('Baked',list[0],(2*nv*samples/1e6).toFixed(2),'M rays in',(Date.now()-start)/1000,'s')
    }
    const packed=readFileSync(name)
    let off=0
    for(const data of streams){
      for(let i=0;i<data.length;i+=STRIDE){
        data.writeUInt32LE(packed.readUInt32LE(off),i+36);off+=4
      }
    }
  }
  if(district){
    for(const name of models){
      if(name.startsWith('dugout'))bake([name],.381,.00147,40,[])
      if(name.startsWith('yard_')&&!/^yard_(coping|cap|bundles)/.test(name))bake([name],.491,.0013,48,[])
      if(name.startsWith('terrace_'))bake([name],.31,.0012,40,[])
      if(name.startsWith('eave'))bake([name],.311,.0023,44,[])
      if(name.startsWith('dwelling_')&&!name.endsWith('L'))bake([name],.244,.0011,31,[])
      if(name.startsWith('arcade_')&&!name.startsWith('arcade_band'))bake([name],.586,.00145,52,[])
      if(name.startsWith('coatl_'))bake([name],1.18,.0047,48,[])
      if(name.startsWith('trade_')&&!name.endsWith('_small'))bake([name],name.startsWith('trade_bay')?.441:.133,.000616,36,[])
    }
    return
  }
  if(models.includes('mantle'))bake(['mantle','wings','feet','tail','head'],.069,.000338,74,[surf.plumage,surf.down])
  for(const name of models){
    if(name.startsWith('actor'))bake([name],.194,.00112,36,[surf.hair,surf.eyes])
    if(name.startsWith('dugout')||name.startsWith('stall'))bake([name],.447,.00225,30,[surf.cotton])
  }
}
