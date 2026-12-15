import * as T from 'three'
import {url} from './atmosphere.js'

// Neighbourhood sanctuaries. The original massing in city.js is the inner
// structure. These additional skins, terraces and courtyards follow its
// varying heights and have their own colliders where the silhouette changes.
export function shrines(scene,city,addSolid){
  const ground=1.6, sides=[-1,1], tau=Math.PI*2
  const shell=0xefe0bc, lime=0xfff2db, ochre=0xd99a48, basalt=0x716659
  const dark=0x38241d, red=0xb54731, deep=0x792e22, jade=0x317374, blue=0x386a85
  const pigments=[red,jade,deep,blue,0xbc5d2b,0x78362a]
  let ox=0,oz=0,seed=645
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const pos=[],uv=[],col=[],idx=[]
  const tone=new T.Color()
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
  function face(tint,a,b,c,d,shadow=.69) {
    const base=pos.length/3
    const u=rand(),v=rand(),w=dist(a,b)*.231,h=dist(a,d)*.231
    uv.push(u,v,u+w,v,u+w,v+h,u,v+h)
    tone.set(tint).multiplyScalar(2.69+rand()*.41)
    for(const p of [a,b,c,d]) {
      pos.push(ox+p[0],p[1],oz+p[2])
      const light=p===a||p===b?shadow:1
      col.push(tone.r*light,tone.g*light,tone.b*light)
    }
    idx.push(base,base+1,base+2,base,base+2,base+3)
  }
  function mass(x,y,z,w,h,d,tint,bevel=0,open=false) {
    const corners=(level,half,depth)=>[[x-half,level,z+depth],[x+half,level,z+depth],[x+half,level,z-depth],[x-half,level,z-depth]]
    const foot=corners(y,w/2,d/2)
    const top=corners(y+h,w/2-bevel,d/2-bevel)
    for(let i=0;i<4;i++){
      const k=(i+1)%4
      face(tint,foot[i],foot[k],top[k],top[i],h>1?.49:.69)
    }
    if(!open)face(tint,...top,1)
  }
  function solid(x,z,w,d,top) {
    addSolid(ox+x-w/2,oz+z-d/2,ox+x+w/2,oz+z+d/2,top)
  }
  function pot(x,y,z,s,paint){
    mass(x,y,z,1.31*s,.29*s,1.31*s,basalt,.07*s)
    mass(x,y+.29*s,z,.83*s,.69*s,.83*s,paint,.153*s)
    const n=8
    const point=(j,h,r)=>[x+s*r*Math.cos(tau*j/n),y+s*h,z+s*r*Math.sin(tau*j/n)]
    for(let i=0;i<n;i++){
      face(basalt,point(i+1,.98,.33),point(i,.98,.33),point(i,1.46,.632),point(i+1,1.46,.632))
      face(ochre,point(i+1,1.46,.632),point(i,1.46,.632),point(i,1.55,.64),point(i+1,1.55,.64))
      face(dark,point(i+1,1.55,.64),point(i,1.55,.64),point(i,1.57,0),point(i+1,1.57,0))
    }
  }
  function inlay(x,y,z,r,paint) {
    face(paint,[x-r,y,z],[x,y-r,z],[x+r,y,z],[x,y+r,z])
    face(ochre,[x-r*.49,y,z+.016],[x,y-r*.49,z+.016],[x+r*.49,y,z+.016],[x,y+r*.49,z+.016])
  }
  function sideCourt(sign,paint,long){
    const x=sign*15.32,z=-2.81
    mass(x,ground,z,4.71,.42,long,shell,.121)
    mass(x,ground+.42,z,4.34,.265,long-.22,paint)
    mass(x+sign*1.54,ground+.685,z,.59,3.05,long-.61,shell)
    for(let k=0;k<6;k++) {
      const zz=z+(k/5-.5)*(long-1.31)
      mass(x-sign*1.42,ground+.685,zz,.77,.41,.77,basalt,.079)
      mass(x-sign*1.42,ground+1.095,zz,.52,2.39,.52,paint)
      mass(x-sign*1.42,ground+3.485,zz,.75,.32,.75,ochre)
    }
    mass(x,ground+3.77,z,4.65,.33,long,dark)
    mass(x,ground+4.09,z,4.92,.28,long+.21,shell)
    mass(x,ground+4.36,z,4.69,.34,long-.05,paint)
    mass(x,ground+4.71,z,4.34,.13,long-.4,basalt)
    mass(x,ground+4.84,z,4.02,.08,long-.72,shell)
    solid(x,z,4.92,long+.21,ground+4.92)
  }
  for(let i=0;i<city.towers.length;i++) {
    const [x,top,z]=city.towers[i]
    ox=x
    oz=z
    const y=top-7.55,h=y-ground
    const paint=pigments[i%pigments.length], accent=i%2===0?deep:jade
    const cap=i%3
    // Sloping talud with four stone-footed landings and stepped cornices.
    for(let k=0;k<4;k++) {
      const base=ground+k*h*.25, rise=h*.25
      const w=24-k*3.5+.38+(3-k)*.43, roof=w-2.28
      mass(0,base,0,w,.27,w,basalt,.071,true)
      mass(0,base+.272,0,w-.116,.41,w-.116,k%2?accent:paint,.119,true)
      mass(0,base+.68,0,w-.349,rise-1.32,w-.349,k%2?0xe2d3bc:lime,1.132,true)
      mass(0,base+rise-.649,0,roof-.064,.15,roof-.064,deep,0,true)
      mass(0,base+rise-.502,0,roof+.08,.241,roof+.08,k%2?shell:paint,0,true)
      mass(0,base+rise-.27,0,roof+.39,.266,roof+.39,lime)
      solid(0,0,w,w,base+rise)
      for(const side of sides) {
        for(let p=-2;p<=2;p++) {
          const loc=p*roof*.159
          mass(side*(w/2-.61),base+rise*.57,loc,.54,.267,.34,basalt)
          mass(loc,base+rise*.57,-w/2+.61,.34,.267,.54,basalt)
        }
      }
    }

    // Continuous stringers aligned to the existing 32 individual treads.
    for(const side of sides) {
      const left=side*3.067-.481,right=left+.962,f=15.68,b=6.032
      const low=ground+h/32+.342, high=y+.352
      face(shell,[left,low,f],[right,low,f],[right,high,b],[left,high,b],1)
      face(shell,[right,ground,f],[right,ground,b],[right,high,b],[right,low,f])
      face(shell,[left,ground,b],[left,ground,f],[left,low,f],[left,high,b])
      face(lime,[left,ground,f],[right,ground,f],[right,low,f],[left,low,f])
      face(paint,[left+.153,low+.048,f],[right-.153,low+.048,f],
        [right-.153,high+.048,b],[left+.153,high+.048,b])
      mass(side*3.068,y,5.62,1.15,.62,1.22,paint)
      mass(side*3.068,y+.62,5.62,1.25,.18,1.31,lime)
      for(let j=0;j<8;j++)solid(side*3.07,f-(j+.5)*(f-b)/8,1,(f-b)/8,low+(j+1)*(high-low)/8)
      for(const u of [[1.76,.43,shell],[1.49,.41,paint],[1.27,.41,accent]]){
        const [w,hh,col]=u
        const yy=ground+(1.76-w)*1.67
        mass(side*3.06,yy,15.49,w,hh,w*1.19,col,.067)
      }
      inlay(side*3.06,ground+.74,16.41,.312,lime)
      pot(side*5.29,ground,14.42,1.12,paint)
      pot(side*4.16,y,4.07,.89,accent)
      if((i+side+1)%3!==0)sideCourt(side,paint,12.96+rand()*3.14)
    }

    // A raised painted sanctuary over a dark stone skirt.
    mass(0,y,0,9.27,.38,7.34,basalt,.119)
    mass(0,y+.38,0,8.88,.28,6.93,accent)
    mass(0,y+.66,0,8.97,.17,7.03,lime)
    mass(0,y+.83,0,8.42,3.93,6.52,paint)
    mass(0,y+.851,3.397,3.37,3.48,.35,dark)
    mass(0,y+.864,3.61,2.97,3.318,.113,0x181212)
    for(let j=0;j<3;j++)mass(0,y+.284*j,4.39-j*.313,3.48,.281,.341,shell)
    for(const s of sides) {
      mass(s*1.87,y+.82,3.52,.478,3.58,.545,lime)
      mass(s*2.23,y+.82,3.52,.201,3.58,.47,ochre)
      mass(s*3.98,y+.82,3.34,.35,3.74,.198,lime)
      for(let j=0;j<3;j++){
        mass(s*3.06,y+.94+j*1.16,3.33,1.39,.129,.143,shell)
        inlay(s*3.06,y+1.54+j*1.16,3.371,.412,lime)
      }
      for(let j=-2;j<=2;j++){
        mass(s*4.217,y+1.18,j*1.14,.141,3.11,.542,accent)
        mass(s*4.292,y+1.57,j*1.14,.067,2.37,.219,lime)
      }
    }
    for(let j=-3;j<=3;j++){
      mass(j*1.069,y+1.01,-3.29,.613,3.35,.154,accent)
      inlay(j*1.065,y+5.09,3.71,.349,lime)
      mass(j*1.07,y+4.23,3.55,.41,.46,.65,dark)
    }
    mass(0,y+4.54,0,8.81,.23,6.99,lime)
    mass(0,y+4.77,0,8.95,.742,7.19,accent)
    mass(0,y+5.51,0,9.35,.183,7.42,ochre)
    mass(0,y+5.68,0,9.51,.36,7.68,lime)
    mass(0,y+6.04,0,9.52,.15,7.67,dark)
    mass(0,y+6.19,0,9.66,.273,7.84,lime)
    // Three silhouettes break the repetition as more temples come into view.
    const extra=[1.92,2.62,1.07][cap]
    mass(0,y+6.46,0,8.88,extra,6.91,paint,.477)
    const edge=y+6.46+extra
    mass(0,edge,0,8.17,.17,6.24,lime)
    mass(0,edge+.17,0,8.26,.314,6.35,accent)
    mass(0,edge+.485,0,8.53,.188,6.65,lime)
    if(cap===1) {
      for(let j=0;j<3;j++)mass(0,y+6.61+j*.83,0,8.9-j*.31,.237,6.94-j*.31,shell,.031)
    } else {
      for(let j=-3;j<=3;j++) {
        const front=3.38
        inlay(j*1.12,y+6.46+extra*.5,front,.44,lime)
      }
    }
    for(const sign of sides)for(let j=-3;j<=3;j++){
      const px=j*1.27,pz=sign*2.91
      mass(px,edge+.671,pz,.7,.29,.677,paint,.056)
      mass(px,edge+.96,pz,.53,cap===2?.61:.427,.529,shell,cap===2?.056:.193)
    }
    solid(0,0,8.86,7.03,edge+1.43)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const loader=new T.TextureLoader()
  const load=name=>{
    const tex=loader.load(url(name))
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=4
    return tex
  }
  const map=load('white_plaster_02')
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshStandardMaterial({map,normalMap:load('plastered_stone_wall_nor_gl'),
    normalScale:new T.Vector2(.59,.59),vertexColors:true,roughness:.95})
  const mesh=new T.Mesh(geo,material)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='Neighbourhood shrine arcades and painted facades'
  scene.add(mesh)
}
