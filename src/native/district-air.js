// Slow entrainment beyond the individually ray-marched flames and steam.
// The grid is built from the city's actual fire locations. Each source
// contributes a different cross section as the plume cools, spreads and
// bends with the lake breeze. Store ash and water separately so they can
// have different phase functions and colours against the light.
import {random} from './math.js'
const {max,min,exp,floor,ceil,sin,cos}=Math
function deposit(city,n,layers,store,originX,originZ){
  let sources=0
  function emit(x,y,z,r,kind,kx=0,kz=0){
    if(!Number.isFinite(x+y+z+r+kx+kz)||r<=0||kind==='embers')return
    if(y>76||Math.abs(x-originX)>n*2-11||Math.abs(z-originZ)>n*2-11)return
    const rng=random(Math.imul(69317,Math.round(x*631.23))^Math.imul(5363,Math.round(z*505.09)))
    const steam=kind==='steam',domestic=kind==='vent'||kind==='ridge',strong=!steam&&!domestic
    const rate=.62+rng()*.814
    const life=(steam?10:strong?18.2:21.8)*rate
    const spread=(.118+rng()*.148)*(strong?.866:1)
    const density=(steam?.464:strong?.618:.823)*(.287+rng()**2*1.188)*min(1.33,r/.424)
    const wind=(1.046+rng()*.517)/rate
    const cross=rng()*.462-.247
    const phase=rng()*6.28
    sources++
    for(let j=max(0,floor(y*.5));j<layers;j++){
      const height=2*j+1-y
      if(height<0||height>life*2.31)continue
      const age=height/life
      const warm=1-exp(-height/(steam?2.7:5.58))
      const strength=density*warm*exp(-1.327*age*age)
      if(strength<.009)continue
      const push=height*wind*(.614+.708*age)
      const side=cross*height+.119*height*sin(phase+age*4.71)
      const X=(x-originX+kx+.84*push-.518*side)*.25+n*.5-.5
      const Z=(z-originZ+kz+.518*push+.84*side)*.25+n*.5-.5
      const radius=(2.37+height*spread)*.25
      const reach=ceil(radius*3)
      const edge=1/(radius*radius)
      for(let b=max(1,floor(Z)-reach);b<=min(n-2,ceil(Z)+reach);b++){
        for(let a=max(1,floor(X)-reach);a<=min(n-2,ceil(X)+reach);a++){
          const d=a-X,q=b-Z
          const along=.84*d+.518*q
          const away=.84*q-.518*d
          const dist=edge*(.548*along*along+away*away)
          if(dist>6.5)continue
          const value=249*strength*exp(-dist)
          const ash=Math.round(value*(steam?.061:1.))
          const water=Math.round(value*(steam?1.13:.16+.52*age))
          if(ash||water)store(a,b,j,ash,water)
        }
      }
    }
  }
  for(const a of city?.smoke??[])emit(...a)
  return sources
}

// Discretise at 4 m across the city and 2 m upwards. A 384² window
// is still available to the offline path tracer and independent tests.
export function districtAir(city,originX=0,originZ=0){
  const n=384,layers=40
  const field=new Uint8Array(n*n*layers*2)
  const sources=deposit(city,n,layers,(a,b,j,ash,water)=>{
    const k=(a+n*(b+j*n))*2
    field[k]=min(255,field[k]+ash)
    field[k+1]=min(255,field[k+1]+water)
  },originX,originZ)
  return {field,n,layers,sources}
}

// The city can extend 4096 m either side of the datum. A full volume
// would be 320 MiB, mostly zero. Store occupied bricks in groups of
// 32 x 32. Each 8 x 8 x 4 brick carries one extra plane on its positive
// faces, edges and corner, so a single filtered lookup crosses a seam.
// The first ten RG8 layers map world coordinates to brick indices.
const width=32*9,slab=width*width
export function chimneyAtlas(city){
  const directory=new Uint16Array(256*256*10)
  let used=0
  const rows=[]
  function write(code,x,z,h,ash,water){
    let id=directory[code]
    if(id===0){
      if(used>=65535)throw Error('Chimney field exhausted')
      if((used&1023)===0)rows.push(new Uint8Array(slab*5*2))
      id=++used
      directory[code]=id
    }
    const address=id-1
    const row=rows[address>>>10]
    const k=(x+9*(address&31)+width*(z+9*((address>>>5)&31))+slab*h)*2
    row[k]=min(255,row[k]+ash)
    row[k+1]=min(255,row[k+1]+water)
  }
  function fill(a,b,j,ash,water){
    const x=a&7,z=b&7,h=j&3
    // A node at a shared corner can be read from eight different cells.
    const code=(a>>>3)+((b>>>3)<<8)+((j>>>2)<<16)
    write(code,x,z,h,ash,water)
    if(x===0)write(code-1,8,z,h,ash,water)
    if(z===0){
      write(code-256,x,8,h,ash,water)
      if(x===0)write(code-257,8,8,h,ash,water)
    }
    if(h!==0||j===0)return
    const down=code-65536
    write(down,x,z,4,ash,water)
    if(x===0)write(down-1,8,z,4,ash,water)
    if(z===0){
      write(down-256,x,8,4,ash,water)
      if(x===0)write(down-257,8,8,4,ash,water)
    }
  }
  const sources=deposit(city,2048,40,fill,0,0)
  const header=new Uint8Array(slab*10*2)
  for(let i=0;i<directory.length;i++){
    const value=directory[i]
    if(!value)continue
    const idx=((i&255)+width*((i>>>8)&255)+slab*(i>>>16))*2
    header[idx]=value&255
    header[idx+1]=value>>>8
  }
  const layers=10+rows.length*5
  return {header,rows,n:width,layers,used,sources,bytes:layers*slab*2}
}
// Smoke which has lost its buoyancy is carried across several streets.
// Sample a steady sequence of puffs under a capping inversion. Long
// plumes spread downwind and eventually mix with the cool air. This
// field shares the same texture as the close turbulence. Its broad cells
// still resolve sources between the longest steps through the valley.
const levels=8
export function roofMist(city){
  const field=new Float32Array(2*slab*levels)
  const port=city?.plan?.id
  const sea=port==='venice',north=port==='london'
  const span=28,rise=14
  for(const [x,y,z,r,kind,kx=0,kz=0] of city?.smoke??[]){
    if(!Number.isFinite(x+y+z+r+kx+kz)||r<=0||kind==='embers'||y>76)continue
    const steam=kind==='steam',vent=kind==='vent'||kind==='ridge'
    const g=random(Math.imul(25897,Math.round(x*631.23))^Math.imul(3733,Math.round(z*505.09)))
    const draw=.523+.913*g()
    const fuel=north?2.013:sea?.923:vent?1.236:1.783
    const warm=steam?.437:vent?1:1.176
    const charge=(.317+1.451*g()**2)*min(1.572,r/.45)*warm*fuel
    const albedo=steam?1.:min(.972,(north?.124:sea?.531:.69)*(.31+1.413*g()))
    const slope=.439+.39*g()
    // Buoyant rise followed by dispersion along the shear.
    for(let b=0;b<7;b++){
      const age=(b+.5)/7,dist=age*(north?274:189)
      const height=y+2.7+draw*(1.-exp(-age*5.391))*(north?34:sea?21:25)
      const X=(x+kx+dist)/span+width*.5-.5
      const Z=(z+kz+slope*dist)/span+width*.5-.5
      const Y=height/rise-.5
      const R=(22+age*47)/span
      const U=(9.04+age*17.1)/rise
      const q=charge*(.221+.826*exp(-age*age*2.04))/(R*R*U)
      const cross=1/(R*R),along=cross/(2.63+2.16*age),lum=1/(U*U)
      const dx=ceil(3.73*R),dy=ceil(2.18*U)
      for(let h=max(0,floor(Y)-dy);h<=min(levels-1,ceil(Y)+dy);h++){
        const dh=lum*(h-Y)*(h-Y)
        for(let j=max(1,floor(Z)-dx);j<=min(width-2,ceil(Z)+dx);j++){
          const v=j-Z
          for(let i=max(1,floor(X)-dx);i<=min(width-2,ceil(X)+dx);i++){
            const u=i-X
            const longitudinal=.84*u+.518*v
            const across=.84*v-.518*u
            const path=dh+longitudinal*longitudinal*along+across*across*cross
            if(path>5.69)continue
            const weight=q*exp(-path)
            const index=2*(h*slab+width*j+i)
            field[index]+=weight*(1.-albedo)
            field[index+1]+=weight*albedo
          }
        }
      }
    }
  }
  const air=new Uint8Array(field.length)
  for(let i=0;i<air.length;i++)air[i]=Math.round(255*(north?.457:sea?.563:.296)*(1.-exp(-field[i]*.868)))
  return air
}
export function suspension(gpu,city){
  const {device}=gpu
  const {header,rows,n,layers,used,sources,bytes}=chimneyAtlas(city)
  const roof=roofMist(city)
  const texture=device.createTexture({label:'Above the fires',size:[n,n,layers+levels],dimension:'3d',format:'rg8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  const upload=(array,z,h)=>device.queue.writeTexture({texture,origin:[0,0,z]},array,{bytesPerRow:2*n,rowsPerImage:n},[n,n,h])
  upload(header,0,10)
  rows.forEach((array,i)=>upload(array,10+5*i,5))
  upload(roof,layers,levels)
  gpu.info.smokeColumn={sources,dimensions:[n,n,layers+levels],bytes:bytes+roof.length,used,mixedBytes:roof.length}
  return texture
}
