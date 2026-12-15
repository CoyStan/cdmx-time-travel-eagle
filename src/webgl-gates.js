import * as T from 'three'
export function webglGates(scene){
  const gates=new T.Group();scene.add(gates)
  const meshes=[]
  for(let i=0;i<3;i++){
    const m=new T.Group()
    m.add(new T.Mesh(new T.TorusGeometry(1,.018,8,80),new T.MeshBasicMaterial({color:new T.Color(3.2,1.66,.34),transparent:true,opacity:i?.46:.98})))
    const deco=new T.Mesh(new T.TorusGeometry(1.048,.006,5,80),new T.MeshBasicMaterial({color:0xffecad,transparent:true,opacity:i?.18:.87}))
    m.add(deco)
    const mark=new T.OctahedronGeometry(.064)
    for(let j=0;j<16;j++){
      const tick=new T.Mesh(mark,deco.material)
      tick.position.set(sin(j*PI/8),cos(j*PI/8),0);tick.scale.setScalar(j%4?.37:1)
      m.add(tick)
    }
    gates.add(m);meshes.push(m)
  }
  return meshes
}
