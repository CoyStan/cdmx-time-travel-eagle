// Diagnostic only. Rasterise the exact packed skinning supports, coloured
// by shaft number, without lighting, textures, transparency or the soft
// coverts' GPU deflections. Reveals crossing tips and wrist inversions
// which are hard to pick out in a fully lit dark wing.
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {raptor} from '../../src/native/raptor.js'
import {STRIDE} from '../../src/native/materials.js'
import {mat4} from 'gl-matrix'
const {sin,cos,abs,min,max,ceil,floor,PI,hypot}=Math
const data=gunzipSync(readFileSync(process.argv[2]||'public/art/sculpt.bin.gz'))
const size=data.readUInt32LE(0),offset=(size+7)&~3
const {models,nv,ne}=JSON.parse(data.toString('utf8',4,4+size))
const ref=new Uint32Array(data.buffer,data.byteOffset+offset+nv*STRIDE,ne)
const palette=[0xe66164,0xf28958,0xeba234,0xadd274,0x60c699,0x58cbce,0x6fb0df,0x8692e5,0xb37cdc,0xd281b8,0xf1ad99]
const parts=['tail','feet','wings','mantle','head']
const maxVertices=max(...parts.map(p=>models[p].nv))
const X=new Float32Array(maxVertices),Y=new Float32Array(maxVertices),Z=new Float32Array(maxVertices)
const colors=new Uint32Array(maxVertices)
const W=502,H=292
const canvas=createCanvas(W*3,H*5),out=canvas.getContext('2d')
const axes=[[0,1,.001],[0,.365,1],[.96,.14,.37]]
const projection=mat4.create()
const img=out.createImageData(W,H)
const depth=new Float32Array(W*H)
const rgba=new Uint32Array(img.data.buffer)
function paintPart(model,bones,scale){
  const mesh=models[model],{v,e,ne,nv,grids}=mesh
  let stop=0,grid=-2,q=-1,hue=0
  for(let i=0,j=offset+v*STRIDE;i<nv;i++,j+=STRIDE){
    if(i===stop){
      grid+=2
      const w=abs(grids[grid]),h=grids[grid+1]
      stop+=(w+1)*(h+1)
      if(model==='wings'){
        if(w===10&&h===27)q++
        const ray=q%27
        hue=w===7?0x38252f:w===10?(palette[ray]||((ray%2)?0xf2c776:0xc88146)):0xb8bdc6
      }else hue=model==='feet'?0xd09937:model==='tail'?0x90c4c0:model==='head'?0xe5c068:0xbda999
    }
    const a=16*data.readInt16LE(j+28),b=16*data.readInt16LE(j+30),s=data.readInt16LE(j+32)/16384
    const x=data.readFloatLE(j),y=data.readFloatLE(j+4),z=data.readFloatLE(j+8)
    function pos(n){
      const r=a+n,l=b+n
      const u=x*bones[r]+y*bones[r+4]+z*bones[r+8]+bones[r+12]
      return u+s*(x*bones[l]+y*bones[l+4]+z*bones[l+8]+bones[l+12]-u)
    }
    const L=pos(0),M=pos(1),N=pos(2)
    X[i]=L*scale+W*.5;Y[i]=H*.521-M*scale;Z[i]=N*scale
    colors[i]=hue
  }
  for(let i=e;i<e+ne;i+=3){
    const a=ref[i],b=ref[i+1],c=ref[i+2]
    const x=X[a],y=Y[a],z=Z[a]
    const x0=max(0,ceil(min(x,X[b],X[c]))),x1=min(W-1,floor(max(x,X[b],X[c])))
    const y0=max(0,ceil(min(y,Y[b],Y[c]))),y1=min(H-1,floor(max(y,Y[b],Y[c])))
    if(x1<x0||y1<y0)continue
    const B=X[b]-x,C=X[c]-x,D=Y[b]-y,E=Y[c]-y
    const det=B*E-C*D
    if(abs(det)<.00001)continue
    const inv=1/det
    const dz=Z[b]-z,ez=Z[c]-z
    const sx=(E*dz-D*ez)*inv,sy=(B*ez-C*dz)*inv
    const light=.396+.604*max(0,(.81-.36*sx+.41*sy)/hypot(sx,sy,1))
    const rgb=colors[a]
    const col=0xff000000|floor(light*(rgb>>16))|(floor(light*((rgb>>8)&255))<<8)|(floor(light*(rgb&255))<<16)
    for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
      const t=(E*(u-x)-C*(v-y))*inv
      if(t<0||t>1)continue
      const f=(B*(v-y)-D*(u-x))*inv
      if(f<0||t+f>1)continue
      const j=v*W+u,p=z+dz*t+ez*f
      if(p>depth[j]){rgba[j]=col;depth[j]=p}
    }
  }
}
for(let i=0;i<=4;i++){
  const eagle=raptor(models.wings),tuck=i/4
  for(let j=0;j<90;j++)eagle.update(1/60,{time:9.1,speed:24,altitude:39,bank:0,pitch:0,tuck,skim:0,manual:true,load:0,phase:0,strokePower:0})
  for(let k=0;k<axes.length;k++){
    depth.fill(-Infinity)
    rgba.fill(0xff201b17)
    mat4.lookAt(projection,axes[k],[0,0,.114],[0,1,0])
    const bones=eagle.palette.slice()
    for(let a=0;a<bones.length;a+=16){
      const m=bones.subarray(a,a+16)
      mat4.multiply(m,projection,m)
    }
    const scale=k===2?274:min(268,[181,191,219,264,263][i])
    for(const model of parts)paintPart(model,bones,scale)
    out.putImageData(img,W*k,H*i)
    out.fillStyle='#f9f7f2';out.font='14px sans-serif'
    out.fillText(['Dorsal','Chase','Profile'][k]+'    '+Math.round(100*tuck)+'%',W*k+15,H*i+22)
  }
}
writeFileSync(process.argv[3]||'output/playwright/v5/fold.png',canvas.toBuffer('image/png'))
