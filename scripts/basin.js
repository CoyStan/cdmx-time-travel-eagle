// Rebuild a polar heightfield from the Terrain Tiles Terrarium RGB elevation data.
import { PNG } from 'pngjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const dir=path.join(os.tmpdir(),'mexica-relief')
fs.mkdirSync(dir,{recursive:true})
const {PI,cos,sin,sqrt,floor}=Math
const tiles=new Map()
for(let x=227;x<=232;x++)for(let y=453;y<=458;y++){
  const file=x+'-'+y+'.png'
  const cached=path.join(dir,file)
  if(!fs.existsSync(cached)){
    const r=await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/'+x+'/'+y+'.png')
    if(!r.ok)throw new Error('Elevation tile not available '+file)
    fs.writeFileSync(cached,Buffer.from(await r.arrayBuffer()))
  }
  tiles.set(x*1024+y,PNG.sync.read(fs.readFileSync(cached)).data)
}
const x0=230.02453333333*256,y0=455.62655141138*256
const pixel=40075016.7/262144*cos(19.435*PI/180)
function read(x,y){
  const data=tiles.get((x>>8)*1024+(y>>8))
  if(!data)throw new Error('Missing tile '+x+' '+y)
  const k=((x&255)+256*(y&255))*4
  return data[k]*256+data[k+1]+data[k+2]/256-32768
}
function elevation(east,south){
  const x=x0+east/pixel,y=y0+south/pixel
  const i=floor(x),j=floor(y)
  return (read(i,j)*(i+1-x)+read(i+1,j)*(x-i))*(j+1-y)+(read(i,j+1)*(i+1-x)+read(i+1,j+1)*(x-i))*(y-j)
}
const count=2048,steps=242
const map=Buffer.alloc(count*steps*2)
let max=-Infinity
for(let i=0;i<count;i++)for(let j=0;j<steps;j++){
  const a=i*2*PI/count,q=j/(steps-1)
  const radius=11700+q*70700
  const east=radius*cos(a),south=radius*sin(a)
  const h=elevation(east,south)
  max=Math.max(max,h)
  map.writeUInt16LE(Math.round(h),2*(i*steps+j))
}
console.log('Basin elevation',elevation(0,0),'highest point',max)
fs.writeFileSync('src/basin-data.js','// Mapzen terrain tiles, SRTM and GMTED2010. Rebuild with scripts/basin.js.\nexport const count='+count+',steps='+steps+'\nexport const heights=new Uint16Array(Uint8Array.from(atob("'+map.toString('base64')+'"),c=>c.charCodeAt(0)).buffer)\n')
