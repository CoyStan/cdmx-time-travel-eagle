import * as T from 'three'
import {random} from './city.js'
import {sun,url} from './atmosphere.js'

const TAU=Math.PI*2, spin=2.39996323
const Vec=T.Vector3
const clamp=T.MathUtils.clamp

// Each quadrant is an independent botanical texture. A single diffuse atlas
// allows the wood, leaves and reed beds to share a shader and shadow pass.
function makeAtlas() {
  const atlas=document.createElement('canvas')
  atlas.width=atlas.height=2048
  const pen=atlas.getContext('2d')
  pen.scale(2,2)
  const r=random(98137)
  function stroke(a,b,c,color,width) {
    pen.strokeStyle=color
    pen.lineWidth=width
    pen.beginPath()
    pen.moveTo(...a)
    pen.quadraticCurveTo(...b,...c)
    pen.stroke()
  }
  function leaf(x,y,theta,w,l,hue,lum,sat=38) {
    pen.fillStyle='hsl('+hue+' '+sat+'% '+lum+'%)'
    pen.beginPath()
    pen.ellipse(x,y,w,l,theta,0,TAU)
    pen.fill()
  }
  function spray(willow) {
    pen.save()
    pen.translate(willow?512:0,0)
    const tips=[]
    function sprout(x,y,X,Y,d,weight) {
      const bend=(r()-.5)*28
      if(!d) stroke([x,y],[(x+X)/2+bend,(y+Y)/2],[X,Y],'#596234',weight*1.25)
      if(d===0) {
        tips.push([X,Y,r(),.76+.45*r()])
        return
      }
      for(let i=-1; i<=1; i++) {
        const scale=i*26*d
        const px=clamp(X+(X-x)*.35+scale+(r()-.5)*36,59,453)
        const py=clamp(Y+(Y-y)*.3+(r()-.5)*65,47,365)
        sprout(X,Y,px,py,d-1,weight*.52)
      }
    }
    for(let i=0; i<14; i++) {
      const a=i*spin, k=Math.sqrt((i+.35)/14)
      sprout(256,423,256+Math.cos(a)*k*149,265+Math.sin(a)*k*128,2,4+r()*2)
    }
    tips.sort((a,b)=>a[2]-b[2])
    for (const [x,y,layer,scale] of tips) {
      const shadow=layer*19+(412-y)*.023
      for(let k=0; k<(willow?7:5); k++) {
        const a=k*spin+r()*2, d=(6+r()*35)*scale
        const dx=Math.cos(a)*d, dy=Math.sin(a)*d
        const xx=x+dx, yy=y+dy
        const drop=willow?(53+61*r()):27+22*r()
        const bend=willow?r()*18-9:Math.sin(a)*31
        const glow=r()*15
        for(let j=0; j<10; j++) {
          const t=j/10, side=j%2===0?-1:1
          const angle=side*(willow?.31:.68)+r()*.7-.45
          const u=xx+t*bend+side*5+(r()-.5)*9
          const v=yy+t*drop+(r()-.5)*12
          const light=15+glow+shadow+9*r()-(dx+dy)*.11-t*7
          if(v<13||v>490||u<14||u>498) continue
          const edge=Math.hypot((u-256)/235,(v-253)/242)
          if(edge>.937+.134*Math.sin(v*.042)+.12*Math.cos(u*.073))continue
          leaf(u,v,angle,willow?1.25+r()*1.16:1.32+r()*1.92,(willow?4.3:3.3)+r()*4.8,74+46*r(),light,12+r()*21)
        }
      }
    }
    pen.restore()
  }
  spray(false)
  spray(true)

  // Reed blades, fine arched leaves and brown seed heads.
  pen.save()
  pen.translate(0,512)
  for (let i=0; i<125; i++) {
    const x=125+r()*262, h=85+r()**1.3*374
    const lean=(x-256)*.44+(r()-.5)*85
    const w=2.4+r()*4.8
    const end=clamp(x+lean,14,496)
    const y=500-h
    const color=pen.createLinearGradient(x,501,end,y)
    const lit=r()*9
    color.addColorStop(0,'#3b4225')
    color.addColorStop(.64,'hsl('+(72+18*r())+' 36% '+(31+lit)+'%)')
    color.addColorStop(1,'hsl('+(52+28*r())+' 40% '+(47+lit)+'%)')
    pen.fillStyle=color
    pen.beginPath()
    pen.moveTo(x-w,510)
    pen.quadraticCurveTo(x+lean*.08-w,500-h*.9,end,y)
    pen.quadraticCurveTo(x+lean*.08+w,500-h*.9,x+w,510)
    pen.fill()
  }
  for(let i=0; i<12; i++) {
    const x=130+252*r(), y=42+190*r(), e=x+57*r()-26
    stroke([x,510],[x,293],[e,y],'#778447',2.3)
    stroke([e,y+29],[e-1,y+13],[e,y],i%2?'#835736':'#9d7340',4+r()*4)
  }
  pen.restore()
  pen.save()
  pen.translate(512,512)
  pen.beginPath()
  pen.rect(0,0,512,512)
  pen.clip()
  pen.fillStyle='#896c4f'
  pen.fillRect(0,0,512,512)
  for(let i=0;i<4200;i++) {
    const x=r()*512, y=r()*670-160
    const light=r()
    const tone=light<.32?'#d6be913d':light<.65?'#422d202d':'#160f0d3f'
    stroke([x,y],[x+12*r()-5,y+57],[x+r()*9-3,y+r()*145],tone,.6+r()*6)
  }
  pen.restore()
  const map=new T.CanvasTexture(atlas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=2
  return map
}

function botanicalMaterial(map,seconds,alphaMap=null) {
  const mat=new T.MeshLambertMaterial({
    map,alphaMap,side:T.DoubleSide,alphaTest:alphaMap?.39:.337,vertexColors:true,alphaToCoverage:true
  })
  mat.onBeforeCompile=shader=>{
    shader.uniforms.breeze=seconds
    shader.uniforms.direction={value:sun}
    const header='uniform vec3 direction; varying vec3 leafTint; varying float transmittance;\n'
    shader.vertexShader=header+'uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float phase=root.x*.61+root.z*.27;
      float wave=sin(breeze*1.24+phase+position.x*3.8);
      float tip=position.y*position.y;
      float gust=.67+.3*sin(breeze*.68+phase*.29);
      float flutter=sin(breeze*4.33+position.x*29.+position.z*19.+phase);
      float lean=sin(phase*3.64+position.y*3.);
      float stretch=cos(phase*.46+position.y*10.+position.x*8.);
      // The variation and bending field is shared across adjacent LODs,
      // including the detached leaf meshes. Trunks sway very little.
      transformed.x+=tip*((.023*wave+.007*flutter)*gust+.088*lean);
      transformed.z+=tip*(.016*cos(phase+breeze*1.12+position.z*4.)+.044*stretch);
      transformed.y+=position.y*(.042*stretch+.029*lean+.005*flutter*gust);
      transformed.xz*=1.+.147*stretch;
      #ifdef USE_ALPHAMAP
        transformed.x+=.002*flutter;
        float leaf=1.;
      #else
        float leaf=1.-step(.5,uv.x)*(1.-step(.5,uv.y));
      #endif
      vec3 facing=normalize((instanceMatrix*vec4(normal,0.)).xyz);
      vec3 ray=normalize((instanceMatrix*vec4(transformed,1.)).xyz-cameraPosition);
      float grazing=pow(max(dot(ray,direction),.0),4.);
      float glow=.25+.75*max(0.,facing.y);
      float outer=smoothstep(.102,.391,length(position.xz)+max(0.,position.y-.72));
      float lift=smoothstep(.27,.97,position.y);
      leafTint=vec3(1.,.815,.437)*leaf*(.26+.57*glow+.23*outer);
      transmittance=(.032+.73*grazing)*(.06+.43*outer+.39*lift);
    `)
    // Diffuse shading follows the crown, with a warm scattering lobe through
    // the thinner leaves when flying toward the low sun.
    shader.fragmentShader=header+shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=normalize(vNormal);
    `).replace('#include <envmap_fragment>',`
      outgoingLight+=leafTint*transmittance*sqrt(max(diffuseColor.rgb,vec3(0.)));
      #include <envmap_fragment>
    `)
  }
  return mat
}

// Near-camera foliage gets individually oriented blades. UV windows crop
// scanned leaves from Poly Haven's Island Tree 03 atlas (CC0). Each set
// travels with the live branch that carries it.
function leafGeometry(willow) {
  const p=[],n=[],c=[],index=[],uv=[],r=random(willow?751:141)
  const sprites=[[14,7,157,421],[165,10,348,413],[361,19,499,374],[524,39,670,382],[703,14,845,437],[9,587,170,1008],[203,577,363,972],[407,606,592,1013]]
  const up=new Vec(0,1,0)
  function blade(anchor,direction,span,length,tint) {
    const normal=new Vec().crossVectors(span,direction).normalize()
    if(normal.y<0)normal.negate()
    normal.add(new Vec(anchor.x,.42,anchor.z)).normalize()
    const [x0,y0,x1,y1]=sprites[Math.floor(r()*sprites.length)]
    const head=anchor.clone().addScaledVector(direction,length)
    const start=p.length/3
    for(let l=0;l<4;l++) {
      const v=l>1, right=l===1||l===2, pos=(v?head:anchor).clone().addScaledVector(span,right?1:-1)
      const light=tint*(v?1.05:.68)
      p.push(pos.x,pos.y,pos.z)
      c.push(1.1*light,1.23*light,1.38*light)
      n.push(normal.x,normal.y,normal.z)
      uv.push((right?x1:x0)/1024,1-(v?y0:y1)/1024)
    }
    index.push(start,start+1,start+2,start,start+2,start+3)
  }
  function tuft(at,angle) {
    for(let j=0;j<5;j++) {
      const a=angle+j*spin
      const reach=.037+.068*r()
      const axis=new Vec(Math.sin(a),willow?-.86-.92*r():r()-.56,Math.cos(a)).normalize()
      const span=new Vec().crossVectors(axis,up).normalize()
      for(let t=0;t<9;t++) {
        const sign=t%2===0?1:-1
        const anchor=at.clone().addScaledVector(axis,reach*t/9)
        const direction=axis.clone().addScaledVector(span,sign*(.47+.85*r()))
        direction.y+=.66*r()-.41
        direction.normalize()
        const side=span.clone().addScaledVector(up,r()-.53)
        const length=(willow?.036:.029)*(.61+r()*.67)
        side.normalize().multiplyScalar(length*(willow?.129:.224))
        blade(anchor,direction,side,length,.91+r()*.83)
      }
    }
  }
  function bake() {
    const geo=new T.BufferGeometry()
    for(const [key,arr,s] of [['position',p,3],['normal',n,3],['color',c,3],['uv',uv,2]]) geo.setAttribute(key,new T.Float32BufferAttribute(arr,s))
    geo.setIndex(index)
    return geo
  }
  return {tuft,bake}
}

// A geometry builder for an individual plant. Curved branchlets point in
// different directions, shading from deep interiors to silvery sunlit tips.
function model() {
  const positions=[],colors=[],normals=[],uv=[],index=[]
  const col=new T.Color()
  function node(p,n,tex,u,v,c,light) {
    positions.push(p.x,p.y,p.z)
    normals.push(n.x,n.y,n.z)
    col.set(c).multiplyScalar(light)
    colors.push(col.r,col.g,col.b)
    uv.push((tex%2)*.5+.005+u*.49,tex<2?.505+v*.49:.005+v*.49)
  }
  function stem(a,b,r0,r1,n=5) {
    const axis=b.clone().sub(a).normalize()
    const across=new Vec(0,0,1).cross(axis).normalize()
    const out=new Vec().crossVectors(axis,across).normalize()
    const start=positions.length/3
    for(let j=0;j<=n;j++) {
      const t=j/n*TAU
      const normal=across.clone().multiplyScalar(Math.cos(t)).addScaledVector(out,Math.sin(t))
      node(a.clone().addScaledVector(normal,r0),normal,3,j/n,0,0xfff4de,.56+Math.min(1,a.y*3)*.46)
      node(b.clone().addScaledVector(normal,r1),normal,3,j/n,1,0xf9f0dd,1)
      if(j) {
        const q=start+2*j-2
        index.push(q,q+2,q+3,q+3,q+1,q)
      }
    }
  }
  function spray(center,width,height,angle,tilt,tex,gain,fold,twist=0) {
    const axis=new Vec(Math.cos(angle),0,-Math.sin(angle))
    const up=new Vec(Math.sin(angle)*Math.sin(tilt),Math.cos(tilt),Math.cos(angle)*Math.sin(tilt))
    const face=new Vec().crossVectors(axis,up)
    axis.applyAxisAngle(face,twist)
    up.applyAxisAngle(face,twist)
    const start=positions.length/3,reed=tex===2
    const place=(u,v,arc)=>{
      const point=center.clone().addScaledVector(axis,(u-.5)*width)
        .addScaledVector(up,(v-.5)*height).addScaledVector(face,arc)
      const normal=new Vec(point.x,point.y-(reed?.04:.51),point.z)
      normal.y=normal.y*.82+.157
      normal.addScaledVector(face,.044).normalize()
      const light=reed?gain*(.59+v*.55):gain*(.4+clamp((point.y-.28)*1.15,0,.84)+v*.13)
      node(point,normal,tex,u,v,0xfafffa,light)
    }
    place(0,0,0);place(1,0,0);place(1,1,0);place(0,1,0)
    if(fold) {
      place(.5,.5,fold)
      for(let i=0;i<4;i++)index.push(start+i,start+(i+1)%4,start+4)
    } else index.push(start,start+1,start+2,start,start+2,start+3)
  }
  function bake() {
    const geo=new T.BufferGeometry()
    for(const [name,arr,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uv,2]]) {
      geo.setAttribute(name,new T.Float32BufferAttribute(arr,size))
    }
    geo.setIndex(index)
    return geo
  }
  return {stem,spray,bake}
}

function treeShape(willow) {
  const base=model(),detail=model(),twig=model(),leaf=leafGeometry(willow)
  const r=random(willow?1519:1454)
  const width=willow?.193:.353, bottom=willow?.324:.356
  const start=new Vec(0,-.013,0),knot=new Vec(.031,.286,.026),high=new Vec(-.034,.724,.057)
  base.stem(start,knot,willow?.022:.032,.018,7)
  base.stem(knot,high,.018,.004,4)
  for(let k=0; k<5; k++) {
    const angle=k*spin
    twig.stem(new Vec(.006,.088,.004),new Vec(Math.sin(angle)*.057,-.008,Math.cos(angle)*.057),.016,.009,4)
  }
  // Large, irregular tufts preserve body and parallax from a distance.
  for(let i=0; i<13; i++) {
    const a=i*spin, q=(i+.5)/13
    const radius=Math.sqrt(Math.sin(q*Math.PI))*width*(.52+r()*.39)
    const center=new Vec(Math.sin(a)*radius,bottom+.125+q*(.74-bottom),Math.cos(a)*radius)
    const gain=.82+.43*r()
    base.spray(center,width*(.98+r()*.66),willow?.411:.305,a+r()-.5,-.43+r()*.87,willow,gain,i%2?.049:0,r()*.55-.27)
  }
  // Overhead sprays keep the canopy full when the eagle looks straight down.
  for(let i=0; i<3; i++) {
    const a=i*2.0944
    base.spray(new Vec(Math.sin(a)*width*.34,.77+.05*i,Math.cos(a)*width*.34),
      width*1.36,width*1.4,a,1.21,willow,.96,.057)
  }
  for(let i=0; i<12; i++) {
    const q=i/12,a=i*spin+r()*.35
    const branchRoot=knot.clone().lerp(high,q*.95)
    const radius=width*(.51+.45*Math.sin((q+.1)*Math.PI))*(.74+.53*r())
    const tip=new Vec(Math.sin(a)*radius,bottom+.063+q*(.88-bottom),Math.cos(a)*radius)
    const elbow=branchRoot.clone().lerp(tip,.48)
    elbow.y-=(r()-.22)*.059
    elbow.x+=.022*r()
    detail.stem(branchRoot,elbow,.009-.003*q,.005,3)
    twig.stem(elbow,tip,.005,.0019,3)
    const theta=a+(r()-.5)*1.71
    const w=width*(.91+r()*.32), h=(willow?.264:.224)*(.88+r()*.32)
    detail.spray(tip,w,h,theta,1.36*r()-.73,willow,.81+.32*r(),.047,r()*.84-.42)
    for(let k=-2;k<=2;k++) {
      const angle=theta+k*1.44+r()*.54
      const end=tip.clone().add(new Vec(.078*Math.sin(angle),r()*.159-.06,.078*Math.cos(angle)))
      if(k%2)twig.stem(tip,end,.003,.0011,3)
      leaf.tuft(end,angle)
      twig.spray(end,w*.61,h*.73,angle,r()*1.2-.55,willow,.79+.36*r(),.021,1.62*r()-.81)
    }
  }
  return [base.bake(),detail.bake(),twig.bake(),leaf.bake()]
}

function reeds() {
  const cluster=model(),r=random(19)
  for(let i=0; i<7; i++) {
    const angle=i*spin
    cluster.spray(new Vec(Math.sin(angle)*.38,.42,Math.cos(angle)*.27),
      .97,.85+r()*.35,angle,r()*.43-.21,2,.84+.33*r(),.08,r()*.36-.18)
  }
  return cluster.bake()
}

// Curved agave rosettes along the embankments. Each sword-shaped leaf
// emerges upright and unfurls with a folded central ridge and tapered tip.
function maguey() {
  const r=random(32109),positions=[],colors=[],indices=[]
  const shade=new T.Color()
  for(let j=0;j<24;j++) {
    const angle=j*spin,dx=Math.sin(angle),dz=Math.cos(angle)
    const h=.32+.72*(j/24)+r()*.11
    const length=.94*(1-j/24)+.14*r()
    const origin=positions.length/3
    shade.setHSL(.37+r()*.043,.225+r()*.13,.19+r()*.2)
    for(let k=0;k<4;k++) {
      const f=k/3,taper=k===3?.001:.063+.038*Math.sin(Math.PI*f)
      for(let s=-1;s<=1;s++) {
        const x=dx*length*f**1.28+dz*s*taper
        const y=(1.56*f-.56*f*f)*h+(s===0?.029:0)
        const z=dz*length*f**1.28-dx*s*taper
        const gain=.29+.94*f+s*.12
        positions.push(x,y,z)
        colors.push(shade.r*gain,shade.g*gain,shade.b*gain)
      }
      if(!k)continue
      const a=origin+3*k-3
      indices.push(a,a+3,a+4,a,a+4,a+1,a+1,a+4,a+5,a+1,a+5,a+2)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function lowBush() {
  const bush=model()
  for(let i=0;i<6;i++) {
    const a=i*spin
    bush.spray(new Vec(Math.sin(a)*.29,.27+i*.048,Math.cos(a)*.31),.84,.91,a,.31+i*.098,0,1.69,.16)
  }
  return bush.bake()
}

// A shared list of transforms lets extra sprigs and twigs follow the camera
// without thousands of scene nodes or a per-frame rebuild of plant geometry.
function batch(scene,geo,mat,records,label,distance=0) {
  const mesh=new T.InstancedMesh(geo,mat,records.length)
  mesh.name=label
  mesh.castShadow=!distance
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  scene.add(mesh)
  function fill(p) {
    let n=0
    for(const item of records) {
      if(p && (item.x-p.x)**2+(item.z-p.z)**2+p.y*p.y>distance*distance) continue
      mesh.setMatrixAt(n,item.matrix)
      mesh.setColorAt(n,item.col)
      n++
    }
    mesh.count=n
    if(n) {
      for(const buffer of [mesh.instanceMatrix,mesh.instanceColor]) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0,n*buffer.itemSize)
        buffer.needsUpdate=true
      }
    }
    mesh.visible=n!==0
  }
  if(!distance) fill()
  return fill
}

function record(x,y,z,angle,w,h,d,col) {
  const mat=new T.Matrix4().makeRotationY(angle)
  mat.scale(new Vec(w,h,d))
  mat.setPosition(x,y,z)
  return {matrix:mat,x,z,col}
}

function waterPlants(scene,city,mat,layers,r) {
  const shore=[],pads=[],tone=new T.Color()
  for(const [x,z,w,l,garden,lane] of city.islands) {
    if(lane||Math.abs(x)>640||Math.abs(z)>640)continue
    for(const sign of [-1,1]) {
      if(!garden&&r()<.39)continue
      const ox=x+sign*(w*.5+.22),oz=z+(r()-.5)*(l-12)
      const count=garden?6:3+Math.floor(r()*3)
      for(let j=0; j<count; j++) {
        const xx=ox+sign*(r()*.43+.13),zz=oz+j*.96+r()*.36
        const height=(garden?1.68:1.23)*(.43+r()*.89)
        const col=new T.Color().setHSL(.19+r()*.054,.27,.69+r()*.16)
        shore.push(record(xx,.008,zz,r()*2.71,.56+r()*.74,height,.84,col))
      }
      for(let j=0; j<12; j++) {
        const px=ox+sign*(.56+1.41*r()),pz=oz+r()*4.53,radius=.078+r()**2*.2
        const y=.022+.023*r()
        tone.setHSL(.204+r()*.075,.32+r()*.16,.22+r()*.16)
        pads.push(record(px,y,pz,j,radius,1,radius*.86,tone.clone()))
      }
    }
  }
  const geo=new T.CircleGeometry(1,9,0,5.72).rotateX(-Math.PI*.5)
  const grad=[.55,.58,.45]
  for(let i=1;i<geo.attributes.position.count;i++) {
    geo.attributes.position.setY(i,.018*r())
    grad.push(1,1,.97)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(grad,3))
  const lily=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  layers.push(batch(scene,geo,lily,pads,'Lily pads',99))
  layers.push(batch(scene,reeds(),mat,shore,'Tule',198))
}

export function groves(scene,city) {
  const r=random(734),clock={value:0},mat=botanicalMaterial(makeAtlas(),clock)
  const loader=new T.TextureLoader()
  const petal=loader.load(url('island_tree_03_leaves_diff'))
  petal.colorSpace=T.SRGBColorSpace
  const silhouettes=loader.load(url('island_tree_03_leaves_alpha'))
  const fine=botanicalMaterial(petal,clock,silhouettes)
  const trees=[[],[]],bushes=[],layers=[],agave=[],shadows=[],rr=random(25639)
  for(const [x,y,z,h,kind,seed] of city.trees) {
    const theta=seed*TAU
    const w=h*(.854+.45*r())
    const tint=new T.Color()
    const shade=.607+r()*.241
    if(kind) tint.setHSL(.204+r()*.257,.21+.26*r(),shade)
    else tint.setHSL(.114+r()*.297,.23+r()*.29,shade)
    if(seed<.166)tint.setHSL(.078,.56,.594)
    trees[kind].push(record(x,y,z,theta,w,h,w*(.81+r()*.32),tint))
    if(seed>.21) {
      const v=.53+r()*.92
      const col=new T.Color().setHSL(.216+r()*.17,.28,.72+r()*.19)
      bushes.push(record(x,y+.109,z,-theta,v*1.16,v*.89,v*1.39,col))
    }
    if(seed<.38) {
      const q=.52+.77*rr()
      agave.push(record(x,y+.075,z-.57-rr()*.52,theta,q,q,q,new T.Color(0xdfe6d2)))
    }
    const margin=.91+rr()*.49
    shadows.push(record(x,y+.013,z,0,margin,1,margin+.29,new T.Color(0x362510)))
  }
  for(let i=0;i<2;i++) {
    const [body,branches,leaves,blades]=treeShape(i)
    const label=i?'Ahuejote':'Shade trees'
    batch(scene,body,mat,trees[i],label)
    layers.push(batch(scene,branches,mat,trees[i],label+' · boughs',180))
    layers.push(batch(scene,leaves,mat,trees[i],label+' · sprigs',74))
    layers.push(batch(scene,blades,fine,trees[i],label+' · leaves',39))
  }
  layers.push(batch(scene,lowBush(),mat,bushes,'Shrubs',157))
  const blades=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  layers.push(batch(scene,maguey(),blades,agave,'Maguey',64))

  // Contact occlusion keeps the roots grounded even in the shade of walls.
  const shade=document.createElement('canvas')
  shade.width=shade.height=64
  const ctx=shade.getContext('2d')
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32)
  gradient.addColorStop(0,'#ffffffff')
  gradient.addColorStop(.48,'#ffffff8a')
  gradient.addColorStop(1,'#ffffff00')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,64,64)
  const ao=new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,opacity:.74,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  layers.push(batch(scene,new T.PlaneGeometry().rotateX(-Math.PI*.5),ao,shadows,'Roots',164))
  waterPlants(scene,city,mat,layers,r)
  const last=new Vec(10000,0,0),launch=new Vec(0,33,251)
  return (time,p=launch)=>{
    clock.value=time
    if(last.distanceToSquared(p)<16)return
    last.copy(p)
    for(const layer of layers)layer(p)
  }
}

export {makeAtlas, treeShape, lowBush, reeds, maguey}
