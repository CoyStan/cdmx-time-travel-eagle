import * as T from 'three'
import library from './waterfront-data.js'

// The source meshes for these instanced assets live in art/Waterfront.blend.
function asset([size,raw],stone){
  const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
  const b=new DataView(bytes.buffer)
  const p=[],n=[],uv=[],col=[]
  for(let i=0;i<size;i+=10){
    const x=b.getInt16(i,true)*.001,y=b.getInt16(i+2,true)*.001,z=b.getInt16(i+4,true)*.001
    p.push(x,y,z)
    const a=b.getInt8(i+6),h=b.getInt8(i+7),d=b.getInt8(i+8)
    n.push(a/127,h/127,d/127)
    const up=Math.abs(h)>88,left=Math.abs(a)>88
    const f=stone?.71:.39
    uv.push((left?z:x)*f,(up?z:y)*f)
    let k=b.getUint8(i+9)/150
    if(stone)col.push(k*1.02,k*1.06,k*1.16)
    else col.push(k*1.55,k*1.24,k*.95)
  }
  const geo=new T.BufferGeometry()
  for(const [key,data,count] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',col,3]])
    geo.setAttribute(key,new T.Float32BufferAttribute(data,count))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,size),1))
  return geo
}

export function quays(scene,islands,bridges,materials,rng){
  const modules={}
  const node=new T.Object3D()
  const blocks=new Map()
  for(const [name,entry] of Object.entries(library)){
    const stone=name.startsWith('Basalt')
    const mesh=new T.InstancedMesh(asset(entry,stone),materials[stone?'stone':'wood'].mat,stone?210:120)
    mesh.receiveShadow=true
    mesh.castShadow=!stone
    mesh.frustumCulled=false
    mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    modules[name]=mesh
    scene.add(mesh)
  }
  const cell=(x,z)=>Math.floor(x/52)+Math.floor(z/52)*256
  function add(name,x,z,angle,sx=1){
    const key=cell(x,z)
    if(!blocks.has(key))blocks.set(key,[])
    blocks.get(key).push({mesh:modules[name],x,z,angle,sx,r2:name==='Span'?17424:name==='Steps'?8100:4556})
  }
  for(const [x,z,w,l,field,lane] of islands){
    if(field||lane)continue
    for(let i=0;i<4;i++){
      const a=i*Math.PI*.5,c=Math.cos(a),s=Math.sin(a)
      const d=(i%2?w:l)*.5,width=i%2?l:w
      const count=Math.round(width/6),step=width/count
      for(let j=0;j<count;j++){
        const m=(j+.5)*step-width*.5
        const xx=x+s*d+c*m,zz=z+c*d-s*m
        add('Basalt'+Math.floor(rng()*3),xx,zz,a,step/6)
        const k=rng()
        if(k<.39)add('Fenders',xx,zz,a,step/6)
        else if(k>.876&&j>0&&j<count-1&&Math.abs(m)>7&&i!==3)add('Steps',xx,zz,a)
      }
    }
  }
  for(const b of bridges)add('Span',b.x,b.z,b.rot?Math.PI*.5:0,b.span/16)
  let lastX=1e4,lastZ=1e4,lastY=1e4
  return p=>{
    if((lastX-p.x)**2+(lastZ-p.z)**2+(lastY-p.y)**2<16)return
    lastX=p.x;lastZ=p.z;lastY=p.y
    for(const mesh of Object.values(modules))mesh.count=0
    const center=cell(p.x,p.z)
    if(p.y<146)for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      const list=blocks.get(center+i+j*256)
      if(!list)continue
      for(const {x,z,sx,angle,mesh,r2} of list){
        if((x-p.x)**2+(z-p.z)**2+p.y*p.y>r2||mesh.count>=mesh.instanceMatrix.count)continue
        node.position.set(x,0,z)
        node.rotation.y=angle
        node.scale.set(sx,1,1)
        node.updateMatrix()
        mesh.setMatrixAt(mesh.count++,node.matrix)
      }
    }
    for(const mesh of Object.values(modules)){
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
    }
  }
}

export {asset}
