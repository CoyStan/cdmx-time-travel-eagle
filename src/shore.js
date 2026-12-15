import * as T from 'three'

// Scaled, interpretive far shore. Connect the paths across the lake with
// settlements and wooded headlands, easing the water into the relief mesh.
export function shore(scene){
  let seed=735
  const rnd=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
  const {sin,cos,PI}=Math
  const pos=[],colors=[],indices=[],color=new T.Color()
  function vertex(x,y,z,c,f){
    color.set(c).multiplyScalar(f)
    colors.push(color.r,color.g,color.b)
    pos.push(x,y,z)
    return pos.length/3-1
  }
  const reach=a=>1589+139*sin(7*a)+58*cos(13*a)+163*sin(4*a+.94)+57*cos(23*a)+21*sin(53*a)+14*sin(92*a)
  const n=1280,rows=10
  for(let i=0;i<=n;i++){
    const a=i/n*2*PI,land=reach(a),x=sin(a),z=-cos(a)
    for(let j=0;j<rows;j++){
      const t=j/(rows-1)
      const r=j===0?land-43:land+t*533+rnd()*12
      const base=j===0?-6:1.1+1.7*rnd()+t**1.7*(21+18*cos(17*a)+9*cos(53*a)+4*rnd())
      const k=vertex(x*r,base,z*r,j<2?0xa88e66:0x505537,.56+rnd()*.67)
      if(i&&j)indices.push(k-rows-1,k-rows,k,k-rows-1,k,k-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  const ground=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,
    vertexShader:`varying vec3 surface,albedo;
      void main(){
        surface=position;albedo=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 surface,albedo;
      void main(){
        vec3 ray=surface-cameraPosition;
        float front=pow(max(0.,dot(normalize(ray),normalize(vec3(-.426,.16,-.86)))),6.);
        vec3 fog=mix(vec3(.29,.425,.56),vec3(1.86,1.22,.67),.76*front);
        float weight=1.-exp(-max(0.,length(ray)-600.)*.000503);
        gl_FragColor=vec4(mix(albedo*.61,fog,weight)+vec3(1.,.81,.59)*(.13+.31*front)*exp(-max(0.,surface.y)*.04),1.);
      }`
  })
  const base=new T.Mesh(geo,ground)
  scene.add(base)
  const node=new T.Object3D()
  for(const trees of [false,true]){
    const mat=ground.clone()
    mat.vertexColors=true
    mat.vertexShader=mat.vertexShader.replace('surface=position;albedo=color;','surface=(instanceMatrix*vec4(position,1.)).xyz;albedo=instanceColor*(.65+.29*normal.y);')
      .replace('vec4(position,1.);','vec4(surface,1.);')
    const proto=trees?new T.IcosahedronGeometry(1,0):new T.BoxGeometry()
    const mesh=new T.InstancedMesh(proto,mat,trees?6400:1550)
    for(let i=0;i<mesh.count;i++){
      const a=trees?rnd()*2*PI:Math.floor(rnd()*14)*PI/7+(rnd()-.5)*.175
      const r=reach(a)+39+(trees?217:123)*rnd()
      const h=trees?4+rnd()**2*14:3+rnd()*7
      node.position.set(r*sin(a),h*.51+1,-r*cos(a))
      node.rotation.y=a+rnd()*.38
      if(trees)node.scale.set(3+rnd()*9,h,4+rnd()*6)
      else node.scale.set(6+rnd()*13,h,6+rnd()*11)
      node.updateMatrix()
      mesh.setMatrixAt(i,node.matrix)
      color.set(trees?(rnd()<.6?0x374328:0x686637):(rnd()<.25?0xbd8559:0xe3c795))
      mesh.setColorAt(i,color.multiplyScalar(.52+.58*rnd()))
    }
    scene.add(mesh)
  }
}
