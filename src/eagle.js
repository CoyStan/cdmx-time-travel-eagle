import * as THREE from 'three'

const { sin, cos, abs, PI, pow, min, max } = Math
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b,v))
const mix = (a,b,t) => a+(b-a)*t
const ease = (a,b,x) => { const t = clamp((x-a)/(b-a)); return t*t*(3-2*t) }
const damp = (a,b,k,dt) => mix(a,b,1-Math.exp(-k*dt))
const vec = (x,y,z) => new THREE.Vector3(x,y,z)
const hex = c => new THREE.Color(c)

function randomSequence() {
  let seed = 478913
  return () => ((seed=Math.imul(1664525, seed) + 1013904223 >>> 0)/4294967296)
}

// Four naturally varying examples of each tract. The shafts, emarginations,
// pigment bands and individual vanes are painted into an RGBA atlas.
function plumage(height) {
  const rand = randomSequence()
  const atlas = document.createElement('canvas')
  const W=192, H=384
  atlas.width=W*8; atlas.height=H*4
  const c=atlas.getContext('2d')
  const palette=[
    ['302723','5b5148','b49a78','907e6a','493b35','2a2426','675243'],
    ['271d19','3e332e','564943','766758','705d4e','443832','856751'],
    ['33251e','57463a','c1ab8d','d4c1ab','b6a18a','312729','625044'],
    ['24180e','39291d','482f21','4f3324','5a3923','855f3f','d3a573'],
    ['302213','462f1f','754b2f','895432','936033','b58659','ebc78f'],
    ['261b12','35271e','422c20','482e22','523425','75503b','a57d54'],
    ['412615','754723','ae6f35','bd8343','db9a49','f1c67b','ffedc4']
  ]
  for(let variant=0;variant<4;variant++) for(let tile=0;tile<8;tile++){
    c.save()
    c.translate(tile*W,variant*H)
    c.beginPath(); c.rect(0,0,W,H); c.clip()
    if(tile===7){
      c.fillStyle='#fff'; c.fillRect(0,0,W,H)
      c.restore()
      continue
    }
    const major=tile<3
    const tip=.68+rand()*.054
    const g=c.createLinearGradient(0,0,0,H)
    palette[tile].forEach((color,i) => {
      g.addColorStop([0,.24,.44,.56,tile===2?tip:.761,tile===2?tip+.037:.956,1][i],'#'+color)
    })
    c.fillStyle=g
    c.fillRect(0,0,W,H)
    if(major) for(let i=0;i<6;i++){
      const y=H*(.3+i*.086+rand()*.021)
      c.beginPath()
      c.moveTo(-5,y+20)
      c.quadraticCurveTo(W*.43,y-19,W+5,y+13)
      c.lineWidth=6+rand()*13
      c.strokeStyle = tile===2 ? 'rgba(38,19,14,.24)' : 'rgba(32,15,10,.27)'
      c.stroke()
    }
    // Uneven fading of the exposed outer vane and its worn edge.
    const f=c.createLinearGradient(0,0,W,0)
    for(const [t,a] of [[0,.03],[.03,.22],[.14,.39],[.4,.06],[.498,.11],[.515,.21],[.72,.03],[.95,.14],[1,.0]]){
      f.addColorStop(t,'rgba(12,6,4,'+a+')')
    }
    c.fillStyle=f
    c.fillRect(0,0,W,H)
    for(const side of [-1,1]){
      for(let j=0;j<405;j++){
        const y=-146+rand()*(H+146)
        const dy=(major?46:106)+rand()*24+95*clamp(y/H)**4
        c.lineWidth=rand()<.028 ? 2.8+rand()*4 : .3+rand()*1.7
        c.strokeStyle=rand()<.46 ? 'rgba(255,232,188,'+rand()*.195+')' : 'rgba(6,4,4,'+rand()*.51+')'
        c.beginPath()
        c.moveTo(W*.5,y)
        c.quadraticCurveTo(W*.5+W*side*.39,y+.48*dy,W*.5+side*W*.52,y+dy)
        c.stroke()
      }
      // Broken barbs, splits and ragged outer webs. Avoid
      // painting the shafts into these gaps.
      c.save()
      c.globalCompositeOperation='destination-out'
      for(let j=0;j<76;j++){
        const y=(j<23? .73+rand()*.36 : rand())*H
        const torn=j<(variant===0?1:variant===3?3:2)
        const x=(torn?.067:.013)+rand()*(torn?.19:.089)
        const dx=(.5-x)*W*side
        const dy=(major?102:191)*x
        c.beginPath()
        c.moveTo(W*.5+dx,y-dy)
        c.lineTo(W*.5+W*side*.54,y)
        c.lineTo(W*.5+W*side*.54,y+(torn?3+rand()*11:1+rand()*7))
        c.closePath(); c.fillStyle='#000'; c.fill()
      }
      c.restore()
    }
    const shaft=major?2.48:1.9
    for(const [width,color,shift] of [[shaft*1.88,'rgba(24,11,6,.6)',1.1],[shaft,'rgba(200,153,98,.62)',0],[shaft*.36,'rgba(255,234,196,.55)',-.78]]){
      c.fillStyle=color
      c.beginPath()
      c.moveTo(W*.5+shift-width,0)
      c.lineTo(W*.5+shift+width,0)
      c.lineTo(W*.5+shift+.15,H-.5)
      c.lineTo(W*.5+shift-.15,H-.5)
      c.fill()
    }
    c.restore()
  }
  const tex=new THREE.CanvasTexture(atlas)
  tex.colorSpace=THREE.SRGBColorSpace
  tex.anisotropy=8
  const material=new THREE.MeshStandardMaterial({
    map:tex,vertexColors:true,side:THREE.DoubleSide,roughness:.82,
    alphaTest:.46,alphaToCoverage:true
  })
  material.onBeforeCompile=program=>{
    program.uniforms.coverHeight={value:height}
    const defs=`
      varying vec3 plumeRest;
      varying vec3 plumeX;
      varying vec3 plumeY;
    `
    program.vertexShader=defs+program.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      plumeRest=position;
      mat3 plumeFrame=mat3(modelViewMatrix);
      #ifdef USE_SKINNING
        plumeFrame*=mat3(skinMatrix);
      #endif
      plumeX=normalize(plumeFrame[0]);
      plumeY=normalize(plumeFrame[1]);
    `)
    program.fragmentShader=defs+`
      uniform sampler2D coverHeight;
      float relief(vec2 p) {
        return texture2D(coverHeight,(p+vec2(1.4,.48))/vec2(2.8,1.12)).r*.34-.17;
      }
    `+program.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        vec3 L=directionalLights[0].direction;
        vec3 V=normalize(vViewPosition);
        vec3 H=normalize(L+V+vec3(0.00001));
        vec3 sun=directionalLights[0].color;
        vec3 k=vec3(dot(L,plumeX),dot(L,plumeY),dot(L,cross(plumeX,plumeY)));
        float nl=dot(L,normal);
        vec2 st=vec2(vMapUv.x*8.,(1.-vMapUv.y)*4.);
        float tile=floor(st.x);
        vec2 vane=fract(st);
        // A short shadow ray follows the moving light. Its direction is
        // expressed in the surface's own deformed frame, including each tip.
        float occlusion=0.;
        float top=smoothstep(-.14,.41,dot(normal,plumeY));
        if(k.y>-.03 && top>.01){
          float reach=.0047;
          for(int j=0;j<7;j++){
            vec3 q=plumeRest+reach*k;
            float h=relief(q.xz)-q.y;
            float soft=.0019+.06*reach;
            occlusion=max(occlusion,(1.-.053*float(j))*smoothstep(.0013,.0016+soft,h));
            reach*=1.82;
          }
          occlusion*=top*smoothstep(-.03,.17,k.y);
        }
        float visibility=1.-.81*occlusion;

        float albedo=dot(diffuseColor.rgb,vec3(.34,.51,.15));
        // Anisotropic lobe follows the projected shaft instead of the wing.
        vec3 strand=normalize(dFdx(vViewPosition)*dFdy(st.x)-dFdy(vViewPosition)*dFdx(st.x)+vec3(1.e-9));
        float hs=dot(H,strand);
        float lobe=pow(max(.0001,1.-hs*hs),14.);
        float thin=smoothstep(.405,.499,abs(vane.x-.5))+.31*smoothstep(.72,.988,vane.y);
        float rim=pow(1.-clamp(dot(normal,V),0.,1.),3.);
        vec2 sunward=plumeRest.xz+.009*k.xz;
        float fineEdge=(1.-smoothstep(-.018,-.006,relief(sunward)-plumeRest.y))*(tile==2. ? .035 : 1.);
        fineEdge*=top*smoothstep(-.18,.26,k.y)*smoothstep(-.45,.36,nl);
        float through=pow(max(0.,-dot(L,V)),3.);
        float lit=smoothstep(.002,.057,dot(reflectedLight.directDiffuse,vec3(.65,1.,.45)));
        float glint=pow(max(0.,dot(normal,H)),6.)*(.13+.87*lobe);
        float fade=smoothstep(.008,.12,albedo);
        float split=(1.-smoothstep(.006,.035,abs(vane.x-.5)))*smoothstep(.29,.81,vane.y);
        outgoingLight=reflectedLight.directDiffuse*visibility+reflectedLight.indirectDiffuse*(1.14-.34*occlusion)
          +totalSpecular*visibility*.52+diffuseColor.rgb*vec3(.142,.147,.175);
        if(tile<7.){
          vec3 velvet=mix(vec3(.29,.19,.12),vec3(.94,.73,.53),fade);
          outgoingLight+=sun*velvet*visibility*lit*glint*(.039+.067*rim);
          outgoingLight+=sun*velvet*visibility*lit*split*.007;
          outgoingLight+=sun*vec3(.95,.53,.24)*through*visibility*(.54+.46*fade)
            *(.005+.046*rim+.024*thin+.015*max(0.,-nl));
          outgoingLight+=sun*vec3(.96,.72,.41)*through*visibility*fineEdge*(.105+.23*fade);
        }
      #endif
      #include <opaque_fragment>
    `)
  }
  return material
}

// Rasterise the overlapping feather surfaces at rest into a compact local
// elevation map. One build, no extra render passes or off-screen cameras.
function reliefMap(parts){
  const w=1600,h=640
  const values=new Uint8Array(w*h)
  const scale=w/2.8
  for(const {positions:p,indices:ix} of parts){
    for(let j=0;j<ix.length;j+=3){
      const a=ix[j]*3,b=ix[j+1]*3,c=ix[j+2]*3
      const x=(p[a]+1.4)*scale-.5,y=(p[a+2]+.48)*scale-.5
      const u=(p[b]-p[a])*scale,v=(p[b+2]-p[a+2])*scale
      const s=(p[c]-p[a])*scale,t=(p[c+2]-p[a+2])*scale
      const det=u*t-v*s
      if(abs(det)<.005) continue
      const l=Math.ceil(x+min(0,u,s)),r=Math.floor(x+max(0,u,s))
      const top=Math.ceil(y+min(0,v,t)),bottom=Math.floor(y+max(0,v,t))
      for(let py=top;py<=bottom;py++) for(let px=l;px<=r;px++){
        const l1=((px-x)*t-(py-y)*s)/det
        const l2=((py-y)*u-(px-x)*v)/det
        if(l1<0 || l2<0 || l1+l2>1) continue
        const z=p[a+1]*(1-l1-l2)+p[b+1]*l1+p[c+1]*l2
        const id=py*w+px
        values[id]=max(values[id],Math.round((z+.17)*750))
      }
    }
  }
  const map=new THREE.DataTexture(values,w,h,THREE.RedFormat)
  map.minFilter=map.magFilter=THREE.LinearFilter
  map.needsUpdate=true
  return map
}

// Combine geometry into five draw calls. Each movable sheet can blend between
// two joints. The same transforms therefore reach depth, reflection and colour passes.
class Surface {
  constructor() {
    this.positions=[]; this.uv=[]; this.colors=[]; this.indices=[]
    this.joints=[]; this.weights=[]; this.bones=[]
  }
  bone(x=0,y=0,z=0){
    const b = new THREE.Bone()
    b.position.set(x,y,z)
    this.bones.push(b)
    return b
  }
  grid(across,along,tile,fn,reverse=false) {
    const nx=across+1, variant=(this.indices.length/6*7+this.positions.length/3*3)%4
    for(let j=0;j<=along;j++) for(let i=0;i<=across;i++){
      const u=i/across, v=j/along
      const [x,y,z,c,bi=this.joint ?? 0,bj=0,t=0]=fn(u,v,i,j)
      const k=this.positions.length/3
      this.positions.push(x,y,z)
      this.colors.push(c.r,c.g,c.b)
      this.uv.push((tile+.027+u*.946)/8,1-(variant+.01+v*.98)/4)
      if(this.bones.length){
        this.joints.push(bi,bj,0,0)
        this.weights.push(1-t,t,0,0)
      }
      if(i && j){
        if(reverse) this.indices.push(k-nx-1,k-nx,k, k-nx-1,k,k-1)
        else this.indices.push(k-nx-1,k,k-nx, k-nx-1,k-1,k)
      }
    }
  }
  mesh(material) {
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    let mesh
    if(this.bones.length){
      geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(this.joints,4))
      geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(this.weights,4))
      mesh=new THREE.SkinnedMesh(geo,material)
      for(const bone of this.bones) if(!bone.parent) mesh.add(bone)
      mesh.bind(new THREE.Skeleton(this.bones))
    } else mesh = new THREE.Mesh(geo,material)
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    return mesh
  }
}

// Leading edge, crown and trailing edge of the arm and hand.
const stations=[
  [0, -.175,.208,.067], [.16,-.153,.294,.072],
  [.32,-.136,.341,.057], [.535,-.198,.32,.05],
  [.67,-.254,.272,.041],[.795,-.246,.274,.034],
  [.94,-.207,.32,.022],[1.11,-.172,.32,.01],[1.35,-.15,.15,.0]
]
function wingProfile(x){
  let n=1
  while(n<stations.length-1 && stations[n][0]<x) n++
  const a=stations[n-1],b=stations[n],before=stations[max(0,n-2)],after=stations[min(stations.length-1,n+1)]
  const length=b[0]-a[0], t=clamp((x-a[0])/length)
  const spline=k=>mix(a[k],b[k],t*t*(3-2*t))
    +length*t*(1-t)*((1-t)*(b[k]-before[k])/(b[0]-before[0])-t*(after[k]-a[k])/(after[0]-a[0]))
  return [spline(1),spline(2),spline(3)]
}
function airfoil(x,z){
  const [front,back,h]=wingProfile(x)
  const chord=clamp((z-front)/(back-front))
  return h*(.2+.78*sin(PI*pow(chord,.59))) - chord**2*.027
}

const spanStart=.058, step=.077, last=17
const fingers=[
  // root, tip, width, individual upward curl
  [.795,-.203, 1.118,-.189, .063,.097],
  [.799,-.181, 1.25,-.114, .084,.082],
  [.792,-.168, 1.309,-.015, .099,.067],
  [.77,-.148, 1.321,.106, .109,.059],
  [.745,-.112, 1.295,.23, .105,.038],
  [.721,-.09, 1.201,.318, .107,.018],
  [.706,-.071, 1.103,.353, .119,.008],
  [.688,-.051, .998,.34, .123,.003],
  [.674,-.032, .91,.318, .125,.0],
  [.657,-.013, .842,.299, .119,0],
  [.632,-.006, .769,.288, .104,0]
]

function wings(surface, rand, hand) {
  for(const sign of [-1,1]){
    const start=surface.bones.length
    const arm=[], tips=[]
    for(let i=0;i<=last;i++) arm.push(surface.bone(sign*(spanStart+step*i),0,-.092))
    for(let i=0;i<7;i++) tips.push(surface.bone(sign*(spanStart+step*12),0,-.092))
    hand.push({sign,arm,tips})
    function vertex(x,y,z,value,f=-1) {
      const along=clamp((x-spanStart)/step,0,last-.001)
      const i=Math.floor(along)
      let skin=[start+i,start+i+1,along-i]
      if(f>=0 && f<7 && along>11){
        skin=[start+11,start+last+1+f,ease(11,13,along)]
      }
      return [x*sign,y,z,value.isColor?value:new THREE.Color(value,value,value),...skin]
    }

    // Rounded leading edge, tapering to a thin flight surface.
    surface.grid(20,34,7,(u,v)=>{
      const a=u*2*PI
      const x=.028+v*.892
      const [front,back,h]=wingProfile(x)
      const chord=(1-cos(a))*.5, span=mix(.56,.38,ease(.59,.92,x))
      const z=mix(front,back,chord*span)
      const y=h*(.06+.66*sin(a)+.055*chord)*mix(1,.11,ease(.78,.92,x))
      return vertex(x,y,z,hex(0x302118))
    },sign>0)

    // Short feathers wrap around the front of the wing.
    for(let j=0;j<39;j++){
      const x0=.041+j*.022
      const shade=.52+rand()*.31
      surface.grid(4,8,5,(u,t)=>{
        const du=2*u-1
        const x=x0+.028*t+du*.021*(1-.989*t**5)**.5
        const [front,back,h]=wingProfile(x)
        const a=.89*PI*(.5-t)
        const r=h*.62*(1-.17*du*du)
        const y=h*.07+sin(a)*r
        const z=front+(back-front)*(.141-.164*cos(a))
        return vertex(x,y,z,shade)
      },sign<0)
    }
    // Feather planes have a cambered crown, asymmetric vanes, a pinched
    // outer web on the separated fingers, and a small curling tip.
    function quill(x0,z0,x1,z1,width,tile,lift,tone,bend=0,f=-1,curl=0){
      const dx=x1-x0, dz=z1-z0
      const len=Math.hypot(dx,dz)
      const major=tile<2, primary=f>=0
      const angleOffset=rand()*.045-.022
      const col=tone*(.69+.53*rand())
      const worn=rand(), skew=rand()-.5
      const underside=lift<0
      surface.grid(major?8:4,major?20:8,tile,(u,v)=>{
        const t=v+.32*v*(1-v)
        const du=2*u-1
        const notch=primary ? 1-(.38+.128*worn)*ease(.43,.7,t)*clamp((8-f)/3):1
        const tipWidth=(1-.998*pow(t,major?(primary?10:14):6))**.54
        const vane=(.32+.68*ease(0,.32,t))*tipWidth
        const fringe=1+.048*sin(t*63+worn*23+du*4)+.029*sin(t*35+du*2-worn*8)
        const w=width*.5*du*vane*notch*(1-(primary?.36:.14)*du)*fringe
        const bow=bend*sin(t*PI)+angleOffset*t*(1-t)+(.013*skew)*t*t
        const x=x0+dx*t+dz/len*(w+bow)
        const z=z0+dz*t-dx/len*(w+bow)
        let y=airfoil(x,z)+lift+curl*pow(t,2.8)+.008*skew*t
        y+= ((1-du*du)*width*(major?.044:.051)+du*width*(primary?.074:.034))*tipWidth
        y+=major ? -.005*sin(PI*t) : .002*sin(PI*t)
        if(underside) y=-airfoil(x,z)*.62+lift-.004*(1-du*du)
        const baseAO=major?.31+.69*ease(.4,.8,t):.48+.52*ease(.22,.77,t)
        const shadeAO=1-.33*ease(.07,.79,-du)*ease(0,.58,t)
        const scale=col*baseAO*shadeAO
        return vertex(x,y,z,scale,f)
      },sign<0)
    }
    for(let i=0;i<fingers.length;i++){
      const [x,z,tx,tz,w,y]=fingers[i]
      const molt=i===6 && sign===1?.038:0
      quill(x,z,tx-molt+rand()*.019-.009,tz+rand()*.016-.008,w,0,0, .87+.2*rand(),.032-.007*rand(),i,y)
    }
    for(let i=0;i<16;i++){
      const t=i/15
      const x=.096+.622*t+.008*(rand()-.5)
      const [front,back]=wingProfile(x)
      const abraded=i===(sign===-1?7:4)?.024:0
      const z=back+.007*sin(t*PI)+rand()*.021-abraded
      quill(.061+.569*t,front+.089,x,z,.092,1,.0002,.74+.27*t,.016+.013*sin(5*t))
    }
    // Rows follow the elbow and wrist rather than forming straight stripes.
    for(let row=0;row<5;row++){
      const count=[21,26,32,40,52][row]
      for(let i=0;i<count;i++){
        const t=(i+.2+rand()*.36)/count
        const x=.053+t*(.99-row*.031)
        const [lead,trail]=wingProfile(x)
        const reach=[.617,.492,.34,.23,.136][row]
        const handPart=ease(.67,1.05,x)
        const z=mix(lead,trail,reach*(1-.59*handPart))+.021*sin(t*12+row*.68)+.043*(rand()-.5)
        const x0=x-.016-.227*handPart-.073*sin(PI*t)
        const z0=mix(wingProfile(x0)[0],z,[.194,.16,.091,.036,.005][row])
        const width=(1.89+.38*rand())/count
        const color=row===0?(rand()>.26?3:5):row<3 && rand()>.42?4:5
        const shade=(.56+.32*sin(t*PI))*(1-.16*handPart)*(.79+.25*rand())
        quill(x0,z0,x,z,width,color,.005+row*.0037,shade,.008*rand())
        if(row===0) quill(x0,z0+.012,x,z+.024,width,3,-.005,.93,.005)
        if(row===2) quill(x0,z0,x,z+.029,width,5,-.009,.87,.004)
      }
    }
    // Scapulars sweep aft from the shoulder, bridging the mantle and arm.
    for(let row=0;row<3;row++){
      const count=7+3*row
      for(let i=0;i<count;i++){
        const u=i/count
        const x0=.028+u*.128, z0=-.145+.018*rand()
        const tx=.085+u*(.187+.024*row), tz=.283-.075*u-.091*row+.036*(rand()-.5)
        const width=(.047+rand()*.015)*(1-.08*row)
        const shade=.78+.49*rand()
        const tile=rand()>(row===2?.61:.82)?3:5
        surface.grid(4,9,tile,(v,t)=>{
          const du=v*2-1
          const x=mix(x0,tx,t)+.028*sin(t*PI)+du*width*.5*(1-.998*t**5)**.6
          const z=mix(z0,tz,t)
          const base=airfoil(x,z)
          const y=base+.015+.0047*row+.007*sin(t*PI)-.0023*du*du-.016*t**3
          return vertex(x,y,z,shade*(.48+.52*t)*(1-.24*du*du))
        },sign<0)
      }
    }
    // Alula at the leading edge of the wrist.
    for(let i=0;i<4;i++){
      quill(.59,-.192+i*.01,.843-.009*i,-.233+.017*i,.041,5,.017+i*.001,.86,.009)
    }
  }
}

// Cross-sections of the breast and neck. Positive Z points aft.
const hull=[
  [-.273,.018,.003,.003],[-.231,.014,.057,.056],
  [-.19,.011,.071,.069],[-.115,.002,.098,.088],[-.032,-.003,.106,.093],
  [.051,-.006,.106,.091],[.136,-.008,.091,.066],[.202,-.011,.076,.047],
  [.262,-.01,.047,.024],[.296,-.012,.002,.002]
]
const skull=[
  [-.357,.017,.008,.014],[-.348,.022,.032,.029],[-.33,.027,.043,.043],
  [-.298,.033,.052,.05],[-.274,.036,.053,.051],[-.235,.028,.055,.055],
  [-.2,.026,.055,.051],[-.164,.019,.024,.022],[-.157,.018,.001,.001]
]
function section(data,z,angle,extra=0){
  let i=1
  while(i<data.length-1 && data[i][0]<z) i++
  const a=data[i-1],b=data[i], t=clamp((z-a[0])/(b[0]-a[0]))
  return [(mix(a[2],b[2],t)+extra)*sin(angle),
    mix(a[1],b[1],t)+(mix(a[3],b[3],t)+extra)*cos(angle),z]
}
function mantle(surface,data,rand,isHead=false){
  const start=data[0][0], end=data[data.length-1][0]
  surface.grid(28,26,7,(u,t)=>[...section(data,mix(start,end,t),u*PI*2),hex(isHead?0x4b2f20:0x35251b)])
  const rows=isHead?8:13
  for(let j=0;j<rows;j++){
    const count=isHead?30:29
    for(let i=0;i<count;i++){
      const a=(i+(j%2)*.5+.35*rand())*PI*2/count
      const crown=cos(a)
      let tile=isHead?(crown>.19 && j>0?6:5):5
      if(!isHead && j<2 && crown>.31 && rand()>.44*j) tile=6
      if(!isHead && j>=8 && crown>.39 && rand()>.9) tile=3
      const z0=(isHead?-.347:-.221)+(isHead?.0166:.034)*j+rand()*.01
      const z1=min(end-.009,z0+(isHead?.054:.096)*(1+rand()*.29))
      const width=(isHead?.195:.226)*(.8+.3*rand())
      const shade=(.68+.65*rand())*(tile===6?.99:1)
      const dir=(rand()-.5)*.37
      if(isHead && j===0 && abs(crown)<.48) continue
      if(isHead && j===0 && crown>.66) tile=4
      surface.grid(4,6,tile,(u,t)=>{
        const du=u*2-1
        const w=width*du*pow(1-.997*t**4,tile===6?.8:.46)
        const angle=a+w+dir*t*t
        const h=(isHead?.011:.012)*(.16+.98*t+.13*sin(t*PI)-.29*du**2)
        const p=section(data,mix(z0,z1,t),angle,h)
        const fade=tile===6?(isHead?.98:1-.22*j):1
        const l=shade*(.57+.43*t)*(1-.3*du**2)*fade*(!isHead&&j>=8?.65:1)
        return [...p,new THREE.Color(l,l,l)]
      })
    }
  }
}
// Long, slender golden hackles lie over the break between the moving
// skull and shoulders. They taper and splay towards the shoulder blades.
function hackles(surface,rand){
  for(let row=0;row<3;row++){
    const count=22+row*3
    for(let i=0;i<count;i++){
      const f=2*i/(count-1)-1
      const a=f*1.18+.083*(rand()-.5)
      const z0=-.248-.012*row+.012*(rand()-.5)
      const z1=-.084-.041*row-.061*f*f+.032*(rand()-.5)
      const width=.009+.008*rand()
      const color=abs(f)<.8 && rand()>.14?6:4
      const shade=(.92+.44*rand())*(1-.43*abs(f))*(.79+.14*row)
      surface.grid(4,8,color,(u,t)=>{
        const du=2*u-1
        const z=mix(z0,z1,t)
        const r=ease(-.271,-.089,z)
        const x=(.042+.044*r)*sin(a)+du*width*(1-.997*t**4)**.68
        const y=.032+(.064+.006*r)*cos(a)+.0019*row+.003*sin(PI*t)-.0023*du*du-.031*(1-ease(0,.38,t))
        const value=shade*(.68+.32*t)*(1-.24*du*du)*(1-.44*r)
        return [x,y,z,new THREE.Color(value,value,value)]
      })
    }
  }
}
function oval(surface,center,size,color,angle=0){
  const [x0,y0,z0]=center,[rx,ry,rz]=size
  surface.grid(12,9,7,(u,t)=>{
    const a=u*PI*2, b=PI*(t-.5)
    const y=ry*cos(a)*cos(b), z=rz*sin(b)
    return [x0+rx*sin(a)*cos(b),y0+y*cos(angle)-z*sin(angle),z0+z*cos(angle)+y*sin(angle),hex(color)]
  })
}
function sweep(surface,points,colors,axis=vec(1,0,0)){
  const path=points.map(([x,y,z])=>vec(x,y,z))
  surface.grid(10,path.length-1,7,(u,t,i,j)=>{
    const a=u*PI*2
    const center=path[j], forward=path[min(path.length-1,j+1)].clone().sub(path[max(0,j-1)]).normalize()
    const up=forward.clone().cross(axis).normalize()
    const r=points[j][3], h=points[j][4] ?? r
    const p=center.clone().addScaledVector(axis,r*sin(a)).addScaledVector(up,h*cos(a))
    return [p.x,p.y,p.z,hex(colors[min(j,colors.length-1)])]
  })
}
function face(head){
  // Gape, hooked upper mandible, tawny cere, nostrils and deep-set amber irises.
  sweep(head,[
    [0,.005,-.328,.029,.018],[0,-.0005,-.356,.02,.01],
    [0,-.003,-.38,.012,.006],[0,.004,-.393,.002,.003]
  ],[0xbe701b,0xaa6e2d,0x524331,0x1e1917])
  sweep(head,[
    [0,.016,-.326,.03,.022],[0,.016,-.347,.024,.024],[0,.015,-.363,.018,.021],
    [0,.012,-.381,.015,.017],[0,.007,-.392,.011,.013],
    [0,-.001,-.401,.008,.01],[0,-.014,-.401,.005,.005],[0,-.025,-.394,.0005,.0006]
  ],[0xd8902b,0xf6b635,0xe4aa4a,0x78665a,0x393537,0x1d1b1c])
  for(const s of [-1,1]){
    oval(head,[s*.021,.022,-.356],[.0026,.0022,.005],0x4c321a,.26)
    oval(head,[s*.044,.035,-.321],[.007,.014,.018],0x2a170f)
    oval(head,[s*.049,.034,-.323],[.0044,.008,.009],0xc98b28)
    oval(head,[s*.052,.034,-.324],[.003,.006,.0058],0x110d0d)
    oval(head,[s*.054,.036,-.326],[.001,.00145,.0014],0xf8ecda)
    oval(head,[s*.041,.045,-.319],[.009,.005,.024],0x714325,-.21)
  }
  for(let i=0;i<9;i++){
    const a=(i-4)*.18
    head.grid(4,5,5,(u,v)=>{
      const w=(u*2-1)*.15*(1-.99*v**3)
      const z=-.349+v*.036-abs(a)*.004
      const p=section(skull,z,a+w,.003+.002*v)
      return [...p,new THREE.Color(.87,.78,.65)]
    })
  }
}
// Tucked feet stream aft. During a skim, rotate the hock and extend
// the three forward toes and the opposed hallux just below lake level.
function feet(legs) {
  const pairs=[]
  const newJoint=(p,parent)=>{
    legs.joint=legs.bones.length
    const joint=legs.bone(...p)
    if(parent) parent.add(joint)
    return joint
  }
  for(const sign of [-1,1]){
    const x=sign*.053
    const hip=newJoint([x,-.048,.068])
    oval(legs,[x,-.05,.122],[.033,.033,.068],0x402719,.16)
    for(let i=0;i<12;i++){
      const angle=i/12*PI*2
      legs.grid(4,6,5,(u,t)=>{
        const du=u*2-1
        const a=angle+du*.45*(1-.979*t**4)**.51
        const z=.072+.127*t
        const radius=.038+.008*sin(PI*t)-.013*t-.003*du*du
        return [x+sin(a)*radius,-.044-.027*t+cos(a)*radius,z,new THREE.Color(.77,.71,.63)]
      })
    }
    const hock=newJoint([0,-.022,.108],hip)
    sweep(legs,[
      [x,-.07,.163,.026],[x,-.07,.197,.024],[x,-.07,.222,.018],
      [x,-.07,.245,.013],[x,-.07,.257,.011]
    ],[0x70452a,0x644125,0x775132,0x956336,0xbc772c])
    for(let i=0;i<10;i++){
      const angle=i/10*PI*2
      legs.grid(4,5,3,(u,t)=>{
        const du=u*2-1
        const a=angle+du*.47*(1-.99*t**4)**.53
        const radius=.026-.012*t+.002*sin(PI*t)-.002*du*du
        return [x+sin(a)*radius,-.07+cos(a)*radius,.175+.072*t,new THREE.Color(.87,.83,.74)]
      })
    }
    const foot=newJoint([0,0,.082],hock)
    oval(legs,[x,-.07,.258],[.016,.012,.014],0xb87323)
    for(let i=-1;i<=1;i++){
      const offset=i*.015, z=.289-.007*abs(i)
      sweep(legs,[
        [x+offset*.56,-.076,.256,.0065],[x+offset,-.079,z-.009,.0058],
        [x+offset*1.19,-.078,z,.0058],[x+offset*1.26,-.076,z+.006,.0048],
        [x+offset*1.27,-.073,z+.012,.0042],[x+offset*1.26,-.064,z+.019,.0029],
        [x+offset*1.24,-.056,z+.021,.0016],[x+offset*1.22,-.051,z+.02,.0002]
      ],[0xbb741b,0xebad42,0xbf7d2d,0x594834,0x251d17,0x1a1411])
    }
    sweep(legs,[
      [x,-.063,.254,.007],[x,-.051,.266,.006],[x,-.045,.278,.0055],
      [x,-.047,.288,.0039],[x,-.052,.294,.002],[x,-.058,.295,.0002]
    ],[0xac6720,0xdba043,0x372d25,0x1b1612])
    pairs.push({hip,hock,foot,sign})
  }
  return (flair,time,bank)=>{
    const drop=ease(.04,.9,flair)
    for(const {hip,hock,foot,sign} of pairs){
      const angle=.548+.026*sin(time*4.55+sign)-.24*sign*bank
      hip.rotation.set(angle*drop,.12*sign*drop,0)
      hock.rotation.x=.78*ease(.02,.8,flair)
      foot.rotation.set(1.22-.39*drop,.05*sign*drop,0)
    }
  }
}

function tailFan(surface,rand){
  for(let i=0;i<12;i++){
    const v=i/5.5-1
    const x0=.033*v, z0=.156
    const len=.47-.018*v**2+rand()*.015
    const shade=.8+rand()*.23
    surface.bone(x0,-.014,z0)
    surface.grid(6,15,2,(u,t)=>{
      const du=2*u-1
      const width=.036*(.42+.58*ease(.04,.39,t))*(1-.996*t**14)**.52
      const x=x0+du*width
      const z=z0+len*t
      const y=-.015-.009*v*v*t-.026*t**2+(-.006*du**2+.006*du*v)*width/.035
      const value=shade*(.35+.67*ease(.28,.66,t))*(1-.37*du**2)
      return [x,y,z,new THREE.Color(value,value,value),i]
    })
  }
}

/**
 * Root points toward -Z. The caller owns flight path, attitude and time.
 * Joint angles are evaluated along the span, then integrated from the shoulder.
 * This keeps the leading edge inextensible throughout each power stroke.
 */
export function createEagle({groomed=false}={}){
  const root=new THREE.Group()
  root.name='Golden eagle'
  const frame=new THREE.Group()
  root.add(frame)
  const rand=randomSequence()
  const hand=[]
  const spread=new Surface(), body=new Surface(), head=new Surface(), tail=new Surface()
  wings(spread,rand,hand)
  mantle(body,hull,rand)
  if(!groomed)hackles(body,rand)
  // Graduated uppertail coverts obscure the joint as the rectrices fan.
  for(let row=0;row<3;row++) for(let i=0;i<=8;i++){
    const v=(i-4)/4
    const start=.137-.052*row+rand()*.024
    const end=.353-.054*v*v-.048*row+rand()*.025
    const shade=.67+.55*rand()
    const width=.017+rand()*.006
    body.grid(4,8,row===0?3:5,(u,t)=>{
      const du=2*u-1
      const x=v*(.069+.018*sin(t*PI)-.019*t*t)+du*width*(1-.998*t**6)**.49
      const z=mix(start,end,t)
      const y=.056+.021*row-.067*ease(0,1,t)-.024*v*v-.005*du*du+.022*sin(PI*t)-.028*(1-ease(0,.34,t))
      const l=shade*(.52+.48*t)*(1-.22*du*du)
      return [x,y,z,new THREE.Color(l,l,l)]
    })
  }
  const legs=new Surface()
  const extendFeet=feet(legs)
  mantle(head,skull,rand,true)
  face(head)
  tailFan(tail,rand)
  const material=plumage(reliefMap([spread,body,head]))
  const tailRoot=new THREE.Group(), neck=new THREE.Group()
  tailRoot.position.set(0,-.014,.17)
  neck.position.set(0,.017,-.213)
  const tailMesh=tail.mesh(material), headMesh=head.mesh(material)
  tailMesh.position.copy(tailRoot.position).negate()
  headMesh.position.copy(neck.position).negate()
  tailRoot.add(tailMesh)
  neck.add(headMesh)
  frame.add(body.mesh(material),spread.mesh(material),legs.mesh(material),neck,tailRoot)

  let phase=.22, power=0, swept=0, lift=0, roll=0, flair=0
  let prevPitch=0, prevBank=0, sensePitch=0, senseRoll=0
  const q=new THREE.Quaternion(), direction=vec(), point=vec()
  function update(dt,{time=0,speed=20,bank=0,pitch=0,flap=0,tuck=0,skim=0}={}){
    dt=clamp(dt,0,.09)
    const fast=ease(17,52,speed)
    swept=damp(swept,clamp(tuck),8.7,dt)
    if(power<.028 && flap>.08) phase=.215
    power=damp(power,clamp(flap)*(1-.91*swept)*(1-.68*skim),flap>power?10:5.6,dt)
    phase=(phase+dt*2*PI*(1.53+.58*power+.33*fast))%(2*PI)
    roll=damp(roll,bank,8.7,dt)
    lift=damp(lift,pitch,7.3,dt)
    flair=damp(flair,clamp(skim),11,dt)
    extendFeet(flair,time,roll)
    const rate=Math.max(.006,dt)
    sensePitch=damp(sensePitch,clamp((pitch-prevPitch)/rate,-2,2),6,dt)
    senseRoll=damp(senseRoll,clamp((bank-prevBank)/rate,-3,3),8,dt)
    prevPitch=pitch; prevBank=bank
    const gust=.021*sin(1.74*time)+.009*sin(4.91*time)+.005*sin(8.3*time)
    const load=clamp(.48*abs(roll)+.65*max(lift,0)+.24*max(sensePitch,0))

    for(const {sign,arm,tips} of hand){
      point.set(sign*spanStart,0,-.092)
      const steering=sign*(.032*senseRoll+.051*roll)
      for(let i=0;i<=last;i++){
        const x=i/last
        const elbow=ease(.09,.38,x), wrist=ease(.36,.65,x), tip=ease(.58,.94,x)
        const theta=phase-.19*elbow-.82*wrist-.43*tip
        const upstroke=ease(-.52,.64,cos(phase-.28))
        const stroke=.137+.81*sin(theta)+.093*sin(2*theta+.33)
        const camber=.227-.246*elbow+.097*wrist+.165*tip
        const breeze=gust+.012*sin(time*2.4+x*2.2+sign)+.009*sin(time*7.9-x*4+sign)*tip
        const float=camber+breeze+(.13*load+.082*flair)*(1-elbow+.53*tip)-steering*(1.1-wrist)
        let elevation=mix(float,stroke-.29*wrist*upstroke+.083*tip,power)
        elevation=mix(elevation,.11-.43*elbow+.23*wrist+.055*tip,swept)
        const fold=.079+.65*ease(0,.24,x)-.38*elbow+.98*wrist+.038*tip
        const sweep=swept*fold+.095*fast*wrist+.035*load*tip+.35*power*upstroke*wrist
          -steering*1.12*x+.017*sin(1.8*time+2*x)*tip
        const twist=.012+.075*tip+.056*fast+.049*load+steering*1.7*elbow
          +power*(.23*wrist*cos(theta)+.065*sin(theta))+.17*swept*wrist
        q.setFromEuler(arm[i].rotation.set(twist,-sign*sweep,sign*elevation,'YZX'))
        arm[i].position.copy(point)
        arm[i].scale.z=1-swept*(.37+.13*wrist)
        direction.set(sign*step,0,0).applyQuaternion(q)
        point.add(direction)
      }
      for(let j=0;j<tips.length;j++){
        // Independent tip flex lags the wrist and responds to air speed.
        const bone=tips[j], v=j/6
        bone.position.copy(arm[12].position)
        bone.scale.copy(arm[12].scale)
        bone.quaternion.copy(arm[12].quaternion)
        const wave=sin(time*(8.1+v*1.7)+j*.91+sign*.76)+.33*sin(time*22+j+sign)
        bone.rotateZ(sign*(.041*(1-v)+.021*wave*(.59+fast)+.081*power*cos(phase-v*.41)))
        bone.rotateY(sign*((v-.5)*(.27*swept+.073*fast-.062*load)+.013*sin(time*3.9+j)))
      }
    }
    const fan=clamp(.381-.176*fast+.189*load+.052*power+.035*flair+.012*sin(2*time)-.32*swept,.046,.54)
    for(let i=0;i<tail.bones.length;i++){
      const v=i/5.5-1
      tail.bones[i].rotation.set(.018*sin(time*5.1+v*1.7),fan*v+.008*sin(2.14*time+i*.52),.043*v,'YXZ')
    }
    tailRoot.rotation.set(.042-.042*swept+.13*lift+.096*sensePitch-.13*flair+.073*power*sin(phase-.98)
      +.021*sin(time*1.91),.125*roll+.034*senseRoll+.016*sin(1.36*time),-.18*roll-.056*senseRoll,'YXZ')
    neck.rotation.set(-.37*lift-.035*sin(1.61*time),.34*roll+.046*senseRoll+.074*sin(time*1.16)*sin(time*.77),-.68*roll,'YXZ')
    frame.position.y=-.031*power*sin(phase-.48)+.004*sin(time*2.53)
    frame.rotation.x=.034*power*sin(phase-1.11)+.008*sin(time*2.53)
  }
  update(0,{})
  return {root,update}
}
