// Compound sprays at medium range. Each branch grows from the same
// centreline that the woody geometry terminates on. The pigment and
// tangent-space inclination atlases share every shoot and leaf edge.
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {specimens as charts} from './leaflets.mjs'
import {random} from '../../src/native/math.js'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const {sin,cos,PI,floor,min,max,abs,hypot,pow,round}=Math
const clamp=x=>min(1,max(0,x))
const sat=x=>clamp(x)*255
const size=2048,tileSize=size/4
const tau=2*PI
async function specimens(){
  const stem='public/env/island_tree_03_leaves_'
  const c=createCanvas(128*5,256*2),ctx=c.getContext('2d')
  const images=await Promise.all(['diff','alpha'].map(k=>loadImage(stem+k+'.jpg')))
  return images.map(im=>{
    ctx.drawImage(im,0,0,c.width,c.height)
    return ctx.getImageData(0,0,c.width,c.height).data
  })
}
export async function herbarium(){
  const [source,alpha]=await specimens()
  const sheet=createCanvas(size,size),trace=createCanvas(size,size)
  const front=sheet.getContext('2d'),shape=trace.getContext('2d')
  const colors=front.createImageData(size,size),normals=shape.createImageData(size,size)
  const paint=colors.data,profile=normals.data
  const depth=new Float32Array(size*size).fill(-1e4)
  for(let i=0;i<profile.length;i+=4){
    profile[i]=profile[i+1]=128;profile[i+2]=127;profile[i+3]=255
  }
  const r=random(57917),R=(a,b)=>a+(b-a)*r()
  for(let tile=0;tile<16;tile++){
    const willow=tile>=4&&tile<8,fern=tile>=8&&tile<12,warm=tile>=12
    const kind=tile%4
    const X=(tile%4)*tileSize,Y=floor(tile/4)*tileSize
    function put(x,y,z,nx,ny,b,red,green,blue,a){
      if(x<4||x>=508||y<5||y>=507||a<=.014)return
      const j=(Y+y)*size+x+X,i=j*4
      if(z<depth[j]&&paint[i+3]>167)return
      const back=paint[i+3]/255*(1-a)
      const coverage=a+back
      const t=a/coverage,s=1-t
      paint[i]=red*t+s*paint[i];paint[i+1]=green*t+s*paint[i+1];paint[i+2]=blue*t+s*paint[i+2]
      paint[i+3]=sat(coverage)
      profile[i]=sat(.5+.5*nx)*t+profile[i]*s
      profile[i+1]=sat(.5+.5*ny)*t+profile[i+1]*s
      profile[i+2]=sat(b)*t+profile[i+2]*s
      if(a>.46)depth[j]=z
    }
    function twig(x,y,z,u,v,w,diameter,year){
      const dx=u-x,dy=v-y,dz=w-z,len=hypot(dx,dy)
      const radius=diameter*.5
      const ax=dx/len,ay=dy/len
      for(let a=floor(min(x,u)-radius-1);a<=max(x,u)+radius;a++){
        for(let b=floor(min(y,v)-radius-1);b<=max(y,v)+radius;b++){
          const t=min(len,max(0,(a-x)*ax+(b-y)*ay))
          const k=(a-x)*ay-(b-y)*ax
          const h=hypot(a-x-t*ax,b-y-t*ay)
          const coverage=clamp(.673+radius-h)
          if(!coverage)continue
          const edge=k/(.51+radius)
          const gain=(.83+.36*year)*(1.-.25*abs(edge))
          put(a,b,z+t/len*dz,ay*edge,-ax*edge,.034,146*gain,104*gain,59*gain,coverage)
        }
      }
    }
    // For each leaflet, project a small turned and cambered sheet.
    // Curl, the fold at the midrib and opposite twists at the tip are
    // preserved separately from pigment. No baked-in sun direction.
    function leaf(x,y,z,angle,len,w,vigor,pitch){
      const id=floor(r()*8)
      const [left,top,right,bottom]=charts[id]
      const curve=R(-.126,.116)*len
      const roll=R(-1.02,.997),incline=pitch+R(-.36,.41)
      const bend=R(-.37,.333),twist=R(-.84,.78)
      const ca=cos(angle),sa=sin(angle)
      const stem=len*.092,along=len*(.783+.217*cos(incline))
      const half=w*.5
      const breadth=half*(.234+.789*cos(roll))
      const midX=x+sa*along*.503,midY=y-ca*along*.503
      const halfX=abs(sa)*along*.51+abs(ca)*(breadth+abs(curve))+1.
      const halfY=abs(ca)*along*.51+abs(sa)*(breadth+abs(curve))+1.
      const active=R(.89,1.05)*vigor
      const rose=R(.88,1.17)*(warm?1.059:willow?.922:1.)
      const silver=R(.87,1.14)*(willow?1.16:1.)
      const shift=(warm?R(-.15,.09):R(-.12,.06))+.031*kind
      const loss=R(.81,1.06)
      twig(x,y,z,x+sa*stem*1.5,y-ca*stem*1.5,z+sin(incline)*stem*1.5,fern?.82:1.7,.48)
      for(let j=floor(midY-halfY);j<=midY+halfY;j++){
        for(let i=floor(midX-halfX);i<=midX+halfX;i++){
          const t=((i-x)*sa-(j-y)*ca)/along
          if(t<.061||t>=1)continue
          const bow=4*t*(1-t)
          const u=((i-x)*ca+(j-y)*sa-curve*bow)/breadth
          if(abs(u)>1)continue
          const tip=(t-.061)/.939
          // Fine paired blades on the cypress, narrow alternate blades
          // on the ahuejote. The broad leaves retain the scanned bites.
          const lancet=fern?.84:willow?.64:.42
          const width=pow(max(.0001,4*tip*(1-tip)),lancet)
          const s=abs(u)/max(.051,width)
          let opacity=clamp(.58+(1-s)*breadth*width)
          if(opacity<.014)continue
          const px=floor((left+(right-left)*(.5+.469*u))*640)
          const py=floor((bottom+(top-bottom)*(.107+.881*tip))*512)
          let pixel=(py*640+px)*4
          if(!fern&&!willow)opacity*=clamp((alpha[pixel]-35)/174)
          if(opacity<.009)continue
          // Address the nearest part of the scan at the physical margin.
          if(alpha[pixel]<112)pixel=(py*640+floor((left+right)*320))*4
          const camber=.37*u-.291*Math.sign(u)
          const rib=1.-clamp(abs(u-.027*sin(t*7))*18)
          const vein=1.-clamp(abs(sin(t*43.-abs(u)*2.77))*10)
          const q=sin(roll+twist*(t-.4))+.56*camber
          const h=sin(incline)-bend*(2*t-1)
          const lenN=1/hypot(q,h,.92)
          const nx=(-q*ca-h*sa)*lenN,ny=(-q*sa+h*ca)*lenN
          const ink=active*(.861+.139*t+.103*vein+.224*rib)*(1-.09*s)
          const c0=max(56,source[pixel]),c1=max(79,source[pixel+1]),c2=max(24,source[pixel+2])
          const red=(c0*1.54+7+shift*39)*rose*ink
          const green=(c1*1.58+9)*ink
          const blue=(c2*1.62+13-shift*11)*silver*ink
          const thickness=(.752-.244*rib-.11*vein+.183*t)*loss
          put(i,j,z+sin(incline)*t*along-bend*bow*along*.25+q*u*half,nx,ny,thickness,red,green,blue,opacity)
        }
      }
    }
    const height=R(302,333),steps=fern?12:10+kind
    function shoot(x,y,z,angle,len,width,count,order){
      const turn=R(-.033,.038),slope=R(-.283,.26)
      const stations=[]
      for(let k=1;k<=count;k++){
        angle+=R(-.086,.093)+turn
        const nextX=x+sin(angle)*len/count,nextY=y-cos(angle)*len/count
        const nextZ=z+(slope+R(-.103,.099))*len/count
        twig(x,y,z,nextX,nextY,nextZ,width*(1-.683*k/count),order*.41+k/count*.29)
        x=nextX;y=nextY;z=nextZ
        stations.push([x,y,z,angle])
      }
      for(let k=0;k<stations.length;k++){
        const side=k%2?-1:1,[u,v,h,a]=stations[k],t=(k+1)/count
        if(!order){
          if(k===0)continue
          const length=R(119,208)*(1.248-.934*t)
          const opening=fern?1.351:willow?.728:.947
          shoot(u,v,h,a+(k===count-1?0:side*R(.74,1.24)*opening),length,width*.47,
            fern?round(15+length*.084):willow?18:8+kind,1)
          continue
        }
        const opening=R(.512,1.182)*(1.27-.553*t)
        const age=R(.891,1.139)*(1.+.124*t)
        const length=(fern?R(17,35):willow?R(39,75):R(43,82))*(1-.27*t)
        const breadth=length*(fern?.146:willow?R(.132,.205):R(.35,.581))
        const phyllotaxis=tau*k*.38196
        const tilt=sin(phyllotaxis)*.625
        leaf(u,v,h,a+opening*side,length,breadth,age,tilt)
        if(fern)leaf(u,v,h,a-opening*side,length*.953,breadth,age,-tilt)
      }
    }
    shoot(256,499,0,R(-.091,.073),height,R(5.5,8.46),steps,0)
  }
  front.putImageData(colors,0,0);shape.putImageData(normals,0,0)
  return {image:sheet,relief:trace}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {image,relief}=await herbarium()
  const dir=(process.argv[2]||'public/art')+'/'
  writeFileSync(dir+'canopy.webp',image.toBuffer('image/webp',97))
  writeFileSync(dir+'trace_canopy.webp',relief.toBuffer('image/webp',97))
  const data=image.getContext('2d').getImageData(0,0,size,size).data
  for(let k=0;k<4;k++){
    let sum=0
    for(let p=k*size*size;p<(k+1)*size*size;p+=4)sum+=data[p+3]
    console.log('Row',k,'coverage',sum/255*4/(size*size))
  }
}
