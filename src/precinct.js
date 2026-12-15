import * as THREE from 'three'
import {url} from './atmosphere.js'

// The spatial layout is compressed and reoriented around the western approach.
// Facing the steps, Tlaloc's blue shrine is on the left, Huitzilopochtli's on
// the right. INAH's Templo Mayor site and the Met's essay inform the details.
// https://lugares.inah.gob.mx/en/node/4463
// https://www.metmuseum.org/essays/tenochtitlan-templo-mayor
const lime = 0xefe1c6, plaster = 0xf9ecd4, shadow = 0xc7b597, rock = 0x847369
const red = 0xa93e25, blood = 0x692519, indigo = 0x244653, blue = 0x287b8e
const jade = 0x448379, gold = 0xd19d52, ochre = 0xcb8236, dark = 0x343135, timber = 0x704632
const TAU = Math.PI * 2, ground = 1.6, sides = [-1, 1]

function makeRng() {
  let seed = 411
  return () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296
}

function texture(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'), w, h)
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function makeFrieze(rand) {
  return texture(512, 128, (ctx, w, h) => {
    // Stepped fret repeated along projecting cornices.
    ctx.fillStyle = '#852821'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#dfa45d'
    ctx.fillRect(0, 4, w, 120)
    ctx.fillStyle = '#403737'
    ctx.fillRect(0, 11, w, 106)
    ctx.fillStyle = '#a44429'
    ctx.fillRect(0, 15, w, 96)
    ctx.strokeStyle = '#f3deac'
    ctx.lineWidth = 14
    for (let x = -128; x < w; x+=128) {
      ctx.beginPath()
      for (const [u, v] of [[-8, 97],[16, 97],[16,70],[41,70],[41,32],[113,32],[113,96],[71,96],[71,64],[91,64]]) ctx.lineTo(x+u,v)
      ctx.stroke()
    }
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = i%2 ? '#dfc49025' : '#50231b30'
      ctx.fillRect(rand()*w,rand()*h,rand()*4,rand()**4*14)
    }
  })
}

function makeBanner(rand, isBlue) {
  return texture(128, 512, ctx => {
    ctx.fillStyle = isBlue ? '#12657f' : '#ab2818'
    ctx.fillRect(0,0,128,512)
    ctx.fillStyle = isBlue ? '#459785' : '#d35628'
    ctx.fillRect(10,0,108,512)
    ctx.fillStyle = '#ecb557'
    for (const i of [15,108]) ctx.fillRect(i,0,5,512)
    for (const i of [22,34,415,427]) ctx.fillRect(0,i,128,5)
    ctx.strokeStyle = '#ffedc4'
    ctx.lineWidth = 9
    for (const y of [112,220,328]) {
      ctx.beginPath()
      ctx.moveTo(64,y-42)
      ctx.lineTo(102,y)
      ctx.lineTo(64,y+42)
      ctx.lineTo(26,y)
      ctx.closePath()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(64, y, 12, 0, TAU)
      ctx.fill()
    }
    for (let j=0; j<7; j++) ctx.fillRect(j*18+7,451,8,60)
    for(let j=0; j<128; j++) {
      const fringe = (j+4)%18<6 ? 52 : Math.floor(rand()*25)
      ctx.clearRect(j,512-fringe,1,fringe)
    }
    for (let i=0; i<3900; i++) {
      ctx.fillStyle = i%2 ? '#42181724' : '#ffd98e23'
      ctx.fillRect(rand()*128,rand()*512,1,rand()*11)
    }
  })
}

// Shapes are collected into a handful of meshes. A face carries its own local
// UVs so the courses of stone, stair treads and lintels all keep their scale.
function makeBatch(material, name) {
  const positions = [], indices = [], colors = [], uvs = [], margins=[]
  const color = new THREE.Color()
  return {
    face(verts, shade, uv, occlusion) {
      const idx = positions.length / 3
      color.setHex(shade)
      const measure=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])
      const w=measure(verts[0],verts[1]),h=measure(verts[0],verts.at(-1))
      for (let i = 0; i < verts.length; i++) {
        const a = occlusion ? occlusion[i] : 1
        positions.push(...verts[i])
        colors.push(color.r*a, color.g*a, color.b*a)
        uvs.push(uv[i*2], uv[i*2+1])
        const right=i===1||i===2, top=i>1
        margins.push(right?w:0,right?0:w,top?h:0,top?0:h)
      }
      indices.push(idx, idx+1, idx+2)
      if (verts.length === 4) indices.push(idx, idx+2, idx+3)
    },
    build(parent, casts = true) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      geometry.setAttribute('edgeDistance', new THREE.Float32BufferAttribute(margins, 4))
      geometry.setIndex(indices)
      geometry.computeVertexNormals()
      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = name
      mesh.castShadow = casts
      mesh.receiveShadow = casts
      geometry.computeBoundingSphere()
      parent.add(mesh)
      return mesh
    }
  }
}

export function createPrecinct(scene, addSolid, workshop=null) {
  const parent = new THREE.Group()
  parent.name = 'Sacred precinct'
  scene.add(parent)
  const rand = makeRng()
  const loader=new THREE.TextureLoader()
  function load(name,linear=false) {
    const map=loader.load(url(name))
    map.wrapS=map.wrapT=THREE.RepeatWrapping
    map.anisotropy=4
    if(!linear)map.colorSpace=THREE.SRGBColorSpace
    return map
  }
  const chalk=load('white_plaster_02'),blocks=load('old_stone_wall_02')
  const wear=load('plastered_stone_wall_diff')
  const relief=load('plastered_stone_wall_nor_gl',true)
  const stoneRelief=load('old_stone_wall_02_nor_gl',true)
  const reedRoof=load('thatch_roof_angled')
  function matte(map) {
    const stone=map===blocks, woven=map===reedRoof, painted=map===chalk
    const material = new THREE.MeshStandardMaterial({
      map, vertexColors:true, roughness:.92,
      normalMap:stone?stoneRelief:relief,
      normalScale:new THREE.Vector2().setScalar(stone?.71:woven?.12:.51)
    })
    const exposure=stone?[2.74,3.42,4.36]:painted?[2.77,2.93,3.44]:woven?[8.6,8.3,7.7]:[1,1,1]
    material.onBeforeCompile = shader => {
      shader.uniforms.erosion={value:wear}
      shader.uniforms.volcanic={value:blocks}
      shader.uniforms.gain={value:new THREE.Vector3(...exposure)}
      const varying='varying vec3 worldP;varying vec3 axis;varying vec4 border;\n'
      shader.vertexShader='attribute vec4 edgeDistance;\n'+varying+shader.vertexShader
      shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',`
        worldP=position;
        axis=abs(normal);
        border=edgeDistance;
        #include <fog_vertex>
        #ifdef USE_FOG
          vFogDepth *= mix(.79, 1., smoothstep(270.,660.,vFogDepth));
        #endif
      `)
      shader.fragmentShader=varying+'uniform sampler2D erosion; uniform sampler2D volcanic; uniform vec3 gain;\n'+shader.fragmentShader
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        // Runoff follows gravity across the painted courses. Wear catches
        // hand-cut edges and exposes aggregate at the base of tall surfaces.
        vec2 sheet=axis.y>.78?worldP.xz:vec2(axis.x>axis.z?worldP.z:worldP.x,worldP.y);
        vec2 sides=min(border.xz,border.yw);
        float distEdge=min(sides.x,sides.y);
        float crack=texture2D(erosion,sheet*.154+vec2(.453,.197)).g*18.35;
        float macro=texture2D(erosion,mat2(.68,.73,-.73,.68)*sheet*.046).r*16.98;
        float striae=texture2D(erosion,sheet*vec2(.623,.084)).g*18.35;
        float vertical=1.-smoothstep(.4,.98,axis.y);
        float edge=1.-smoothstep(.005,.087,distEdge);
        float salt=1.-smoothstep(.02,.64,border.z);
        float damp=vertical*salt*(1.-smoothstep(.56,1.39,striae));
        float seam=vertical*(1.-smoothstep(0.,.25,border.w));
        float wearField=.57*crack+.27*macro+.16*striae-.064*edge-.076*damp;
        vec3 patina=texture2D(volcanic,sheet*.29+vec2(.2,.85)).rgb;
        float injury=1.-smoothstep(.59,.76,wearField);
        vec3 pigment=diffuseColor.rgb*gain;
        pigment*=clamp(-.06+.53*crack+.33*macro+.27*striae,.36,1.26);
        pigment=mix(pigment,mix(patina,vec3(.49,.41,.34),.25),clamp(injury*.66+edge*.075,0.,1.));
        pigment*=1.-.42*damp-.29*seam-.092*vertical*salt;
        diffuseColor.rgb=pigment;
      `)
    }
    return material
  }
  const wash = makeBatch(matte(chalk), 'Burnished stucco')
  const strawFinish=makeBatch(matte(reedRoof),'Woven reeds')
  const masonry = makeBatch(matte(blocks), 'Stonework')
  // Subpixel stair treads can flicker heavily during a dive. Flatten each
  // midpoint onto its own stair's pitch at distance, keeping the edge fixed.
  const stepMaterial=matte(blocks)
  const baseShader=stepMaterial.onBeforeCompile
  stepMaterial.onBeforeCompile = shader => {
    baseShader(shader)
    shader.vertexShader='attribute float apex;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      float blend=smoothstep(76.,181.,length(position-cameraPosition));
      float courseShade=.83+.061*cos((position.y-4.)*5.1836)+.029*sin(position.y*2.5918);
      vColor.rgb=mix(vColor.rgb,mix(vColor.rgb,vec3(.76,.715,.661),.77)*courseShade,blend);
    `).replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal=normalize(mix(objectNormal,vec3(0.,.67755,.73548),blend));
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed+=blend*apex*vec3(0.,-.151515,-.13958);
    `)
  }
  const mainSteps=makeBatch(stepMaterial,'Grand stairways')
  const stepFlags=[]
  const fret = makeBatch(matte(makeFrieze(rand)), 'Painted cornices')
  const shadowMap = texture(128,128,(ctx,w,h) => {
    ctx.fillStyle='white'
    ctx.fillRect(0,0,w,h)
    ctx.globalCompositeOperation='destination-in'
    for(const axis of [[w,0],[0,h]]) {
      const falloff = ctx.createLinearGradient(0,0,...axis)
      for(const x of [0,.04,.11,.19,.81,.89,.96,1]) falloff.addColorStop(x, 'rgba(0,0,0,'+ Math.min(1, Math.min(x,1-x)**2 * 30) +')')
      ctx.fillStyle = falloff
      ctx.fillRect(0,0,w,h)
    }
  })
  const occlusion = makeBatch(new THREE.MeshBasicMaterial({
    map:shadowMap, transparent:true, color:0x332015, opacity:.43,
    depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2,polygonOffsetUnits:-1
  }), 'Contact occlusion')
  const smokeSources = [], bannerSources = [[],[]]
  let originX=0, originZ=0, cs=1, sn=0
  function place(x,z,quarterTurns=0) {
    originX=x
    originZ=z
    cs=Math.round(Math.cos(quarterTurns * Math.PI/2))
    sn=Math.round(Math.sin(quarterTurns * Math.PI/2))
  }
  function v(x,y,z) {
    return [originX+x*cs+z*sn, y, originZ+z*cs-x*sn]
  }
  function solid(x,z,w,d,y) {
    const a=v(x-w/2,y,z-d/2), b=v(x+w/2,y,z+d/2)
    addSolid(Math.min(a[0],b[0]),Math.min(a[2],b[2]),Math.max(a[0],b[0]),Math.max(a[2],b[2]),y)
  }
  const unitUV=[0,0,1,0,1,1,0,1]
  function ao(x,y,z,w,d,margin=.8) {
    const r=w/2+margin, f=d/2+margin
    y+=.012
    occlusion.face([v(x-r,y,z+f),v(x+r,y,z+f),v(x+r,y,z-f),v(x-r,y,z-f)],0xffffff,unitUV)
  }
  function rectUV(w,h) {
    const x=rand(), y=rand()
    return [x,y,x+w/4.78,y,x+w/4.78,y+h/4.78,x,y+h/4.78]
  }
  function course(x,y,z,w,h,d,c,mat=wash,insetX=0,insetZ=insetX,offsetZ=0,dim=.74) {
    const rx=w/2, rz=d/2, tx=rx-insetX,tz=rz-insetZ
    const a=v(x-rx,y,z+rz), b=v(x+rx,y,z+rz), e=v(x+rx,y,z-rz), f=v(x-rx,y,z-rz)
    const g=v(x-tx,y+h,z+tz+offsetZ), k=v(x+tx,y+h,z+tz+offsetZ)
    const l=v(x+tx,y+h,z-tz+offsetZ), m=v(x-tx,y+h,z-tz+offsetZ)
    const tint = [dim,dim,1,1]
    for(const [p,q,r,s,len] of [[a,b,k,g,w],[b,e,l,k,d],[e,f,m,l,w],[f,a,g,m,d]]) {
      const uv = mat===fret ? [0,0,Math.round(len/h/4),0,Math.round(len/h/4),1,0,1] : rectUV(len,h)
      mat.face([p,q,r,s],c,uv,tint)
    }
    if(mat!==fret) {
      mat.face([g,k,l,m],c,rectUV(w,d))
      if(y>ground+.05) mat.face([f,e,b,a],c,rectUV(w,d),[.45,.45,.45,.45])
    }
  }
  function cylinder(x,y,z,bottom,top,h,c,n=16,mat=wash,twist=0) {
    const rim=(r,height,a)=>v(x+r*Math.sin(a),height,z+r*Math.cos(a))
    const du=bottom*TAU/7/n
    for (let i=0; i<n; i++) {
      const a=TAU*i/n+twist, b=TAU*(i+1)/n+twist
      const r=rim(bottom,y,a), s=rim(bottom,y,b), u=rim(top,y+h,b), t=rim(top,y+h,a)
      const uv=mat===fret ? [i*.25,0,i*.25+.25,0,i*.25+.25,1,i*.25,1] : [i*du,0,(i+1)*du,0,(i+1)*du,h/7,i*du,h/7]
      mat.face([r,s,u,t],c,uv,[.72,.72,1,1])
      if (top>0 && mat!==fret) {
        mat.face([t,u,v(x,y+h,z)],c,[top*Math.sin(a)/7,top*Math.cos(a)/7,top*Math.sin(b)/7,top*Math.cos(b)/7,0,0])
      }
    }
  }
  function disc(x,y,z,r,c,depth=.15,n=14) {
    for(let i=0; i<n; i++) {
      const a=TAU*i/n, b=TAU*(i+1)/n
      const ring=(a,d)=>v(x+r*Math.cos(a),y+r*Math.sin(a),z+d)
      wash.face([ring(a,depth),ring(b,depth),v(x,y,z+depth)],c,[.08,.08,.12,.1,.12,.12])
      wash.face([ring(a,0),ring(b,0),ring(b,depth),ring(a,depth)],c,rectUV(r,depth),[.51,.51,1,1])
    }
  }
  function carving(x,y,z,rx,ry,rz,c,n=10) {
    const point=(a,t)=>v(x+rx*Math.sin(a)*Math.cos(t),y+ry*Math.sin(t),z+rz*Math.cos(a)*Math.cos(t))
    const half=n/2
    for(let j=0; j<half; j++) for(let i=0; i<n; i++) {
      const a=i*TAU/n,b=(i+1)*TAU/n,t=Math.PI*(j/half-.5),w=t+Math.PI/half
      const corners=[point(a,t),point(b,t),point(b,w),point(a,w)]
      const factor=.61+.38*j/half
      if(j===0) corners.splice(1,1)
      if(j===half-1) corners.pop()
      wash.face(corners,c,rectUV(rx,ry),[factor,factor,factor+.1,factor+.1])
    }
  }
  function banner(x,y,z,size,c) {
    ao(x,y,z,1.3*size,1.3*size)
    course(x,y,z,1.22*size,.8*size,1.22*size,rock,masonry,.17*size)
    course(x,y+.8*size,z,1.04*size,.21*size,1.04*size,c)
    cylinder(x,y+size,z,.105*size,.075*size,9.05*size,timber,7)
    cylinder(x,y+9.93*size,z,.2*size,.15*size,.39*size,gold,8)
    course(x,y+9.56*size,z,2.24*size,.106*size,.102*size,timber)
    const p=v(x,y+9.6*size,z+.12)
    const stage=workshop?Math.abs(Math.sin(p[0]*15.046+p[2]*3.174+y*6.44)):rand()
    bannerSources[Number(c===blue)].push({position:p,size,cs,sn,phase:stage*TAU})
  }
  function brazier(x,y,z,size=1) {
    ao(x,y,z,size*1.8,size*1.8)
    course(x,y,z,1.92*size,.32*size,1.92*size,rock,masonry,.11*size)
    for(const [offset,bottom,top,h,c] of [
      [.32,.79,.54,.22,red],[.54,.52,.44,.61,shadow],[1.15,.57,.57,.12,blood],
      [1.27,.48,.94,.56,rock],[1.83,.95,.97,.13,red],[1.96,.85,.85,.035,dark]
    ]) cylinder(x,y+offset*size,z,bottom*size,top*size,h*size,c,12)
    smokeSources.push({position:v(x,y+1.96*size,z),size})
  }
  function stairs(x,y,z,width,height,run,rail=1.2,count=0,c=lime) {
    // Stair fronts all follow one pitch. Their railings form swept solids.
    const n=count || Math.round(height/.3)
    const pigment=height>30 && x<0 ? blue : red
    const rise=height/n, tread=run/n
    for(let i=0; i<n; i++) {
      const h=y+i*rise, f=z-i*tread, a=x-width/2, b=x+width/2
      const tone=rand()<.073 ? shadow : c
      const face=[v(a,h,f),v(b,h,f),v(b,h+rise,f),v(a,h+rise,f)]
      const landing=[v(a,h+rise,f),v(b,h+rise,f),v(b,h+rise,f-tread),v(a,h+rise,f-tread)]
      if(height>30&&workshop)continue
      if(height>30) {
        // Staggered blocks with hand-worn leading edges. The two halves of
        // each riser share the same cut so there are no cracks as LOD changes.
        let u=a, prev=h+rise, prevZ=f
        while(u<b-.001) {
          const m=Math.min(b,u+.89+rand()*.79)
          const end=b-m<.37?b:m
          const top=h+rise-.004-rand()*.018
          const lip=f-.004-rand()*.019
          const center=Math.abs((u+end)*.5-x)/(width*.5)
          const pit=1-.34*center*center
          const tint=pit*(.9+rand()*.16)
          const n0=v(u,prev,prevZ), n1=v(end,top,lip)
          mainSteps.face([v(u,h,f),v(end,h,f),n1,n0],tone,rectUV(end-u,rise),[.69*tint,.68*tint,tint,1.08*tint])
          mainSteps.face([n0,n1,v(end,h+rise,f-tread),v(u,h+rise,f-tread)],tone,rectUV(end-u,tread),[1.26*tint,1.2*tint,tint*.84,tint*.8])
          stepFlags.push(0,0,1,1,1,1,0,0)
          prev=top
          prevZ=lip
          u=end
        }
      } else {
        masonry.face(face,tone,rectUV(width,rise),[.54,.54,.93,.93])
        wash.face(landing,tone,rectUV(width,tread),[1,1,.75,.75])
      }
    }
    for (const sign of sides) {
      if(height>30 && x<0 && sign>0) continue
      const mid=x+sign*(width+rail)/2, a=mid-rail/2, b=mid+rail/2
      const bottom=y+.36*rail, top=bottom+height
      const p=v(a,bottom,z), q=v(b,bottom,z), r=v(b,top,z-run), s=v(a,top,z-run)
      const A=v(a,y,z), B=v(b,y,z), D=v(a,y,z-run), C=v(b,y,z-run)
      wash.face([p,q,r,s],plaster,rectUV(rail,Math.hypot(run,height)))
      wash.face([A,B,q,p],c,rectUV(rail,rail*.36))
      masonry.face([B,C,r,q],c,rectUV(run,height),[.54,.54,.95,.95])
      masonry.face([D,A,p,s],c,rectUV(run,height),[.54,.54,.95,.95])
      if(workshop&&height>30)continue
      const h=bottom+(height>30?.185:.068), inset=.149*rail
      wash.face([v(a+inset,h,z),v(b-inset,h,z),v(b-inset,h+height,z-run),v(a+inset,h+height,z-run)],pigment,rectUV(rail,run))
      if(height>30) {
        for(const edge of [a+.2*rail,b-.2*rail]) {
          const low=h+.03
          wash.face([v(edge-.042,low,z),v(edge+.042,low,z),v(edge+.042,low+height,z-run),v(edge-.042,low+height,z-run)],gold,rectUV(.09,run))
        }
        // Hand-cut edging stones sit proud of the limewashed rail. Their
        // shadow breaks up the long line of the stair in grazing light.
        for(const edge of [a+.135,b-.135]) for(let j=0;j<41;j++) {
          const q=j/41, t=(j+1)/41, lift=.168+rand()*.045
          const p0=z-q*run, p1=z-t*run+.024, k=bottom+height*q, l=bottom+height*t-.026
          const m=edge-.127, n=edge+.127
          const Q=[v(m,k+lift,p0),v(n,k+lift,p0),v(n,l+lift,p1),v(m,l+lift,p1)]
          masonry.face(Q,plaster,rectUV(.28,1.38))
          wash.face([v(n,k,p0),v(n,l,p1),Q[2],Q[1]],shadow,rectUV(1.38,lift))
          wash.face([v(m,l,p1),v(m,k,p0),Q[0],Q[3]],shadow,rectUV(1.38,lift))
          wash.face([v(m,k,p0),v(n,k,p0),Q[1],Q[0]],lime,rectUV(.28,lift))
        }
        for(let j=1;j<10;j++) {
          const q=j/10, low=h+.044+height*q, at=z-q*run
          const slope=height/run
          for(const [m,r,pig] of [[0,.54,shadow],[.023,.375,gold],[.043,.202,pigment]]) {
            const yy=low+m
            wash.face([v(mid-r,yy,at),v(mid,yy-r*slope,at+r),v(mid+r,yy,at),v(mid,yy+r*slope,at-r)],pig,rectUV(r,r))
          }
        }
      }
      course(mid,y+height,z-run-.72*rail,rail*1.12,.54*rail,rail*1.44,pigment)
      course(mid,y+height+.54*rail,z-run-.72*rail,rail*1.19,.12*rail,rail*1.5,plaster)
    }
    if(workshop&&height>30)return
    for(let i=0; i<n; i+=3) {
      const end=Math.min(n,i+3)
      solid(x,z-(i+end)*tread/2,width+2*rail,(end-i)*tread,y+end*rise+.21*rail)
    }
  }

  // Projecting heads at the foot of the stairways. Carved brow, nostrils,
  // curved fangs and a collar of polychrome scales are visible from above.
  function serpent(x,y,z,s,c) {
    if(workshop){workshop.head(v(x,y,z+(s>1?.891:.72)*s),Math.atan2(sn,cs),s,c);return}
    const body=(dx,dy,dz,w,h,d,color,bevel=0) => course(x+dx*s,y+dy*s,z+dz*s,w*s,h*s,d*s,color,wash,bevel*s)
    const eye=(dx,dy,dz,r,color,depth) => disc(x+dx*s,y+dy*s,z+dz*s,r*s,color,depth*s)
    ao(x,y,z+.48*s,2.9*s,4.3*s)
    body(0,0,0,2.72,.66,3.5,shadow,.12)
    body(0,.56,-.88,2.78,1.54,1.91,c,.23)
    body(0,.55,.96,2.2,.58,1.86,blood,.04)
    body(0,1.1,.68,2.84,.61,2.77,c,.11)
    body(0,1.71,1.28,2.4,.49,1.52,c,.19)
    const relief=(dx,dy,dz,rx,ry,rz,tone)=>carving(x+dx*s,y+dy*s,z+dz*s,rx*s,ry*s,rz*s,tone)
    body(0,.53,2.02,.69,.13,1.44,red)
    relief(0,.46,.52,1.47,.42,1.66,shadow)
    relief(0,1.66,.98,1.38,.57,1.27,c)
    relief(0,1.38,1.86,1.4,.26,.54,c)
    for(let j=0; j<4; j++) {
      for(const k of [-1,0,1]) relief(k*.53,2.06+.095*Math.sin(j*.93),1.74-j*.43,.28,.13,.34,j%2===0?c:shadow)
    }
    for (const i of sides) {
      body(i*.98,1.51,.11,.68,.67,.9,dark,.03)
      eye(i*.99,1.92,.58,.34,gold,.12)
      eye(i*.99,1.92,.7,.19,dark,.11)
      body(i*.92,2.1,-.14,1.16,.35,1.98,shadow,.1)
      relief(i*.5,1.95,2.09,.38,.32,.31,c)
      eye(i*.5,1.95,2.36,.164,dark,.082)
      relief(i*1.14,2.21,.44,.44,.48,.47,c)
      eye(i*1.14,2.16,.86,.3,dark,.11)
      eye(i*1.14,2.16,.96,.23,gold,.10)
      eye(i*1.14,2.16,1.05,.13,dark,.085)
      cylinder(x+i*.97*s,y+.54*s,z+2.08*s,.045*s,.243*s,.82*s,plaster,8)
      for(let tooth=0; tooth<3; tooth++) {
        cylinder(x+i*(.21+tooth*.24)*s,y+.93*s,z+2.13*s,.043*s,.144*s,.38*s,plaster,8)
      }
      body(i*.18,.51,2.8,.22,.12,.52,red,.03)
      for(let k=0; k<4; k++) {
        body(i*1.25,.59,1.39-.42*k,.16,.55,.22,plaster)
        body(i*(1.23+.04*k),1.36-.17*k,-.34-.39*k,.53,1.02,.32,k%2?gold:c,.09)
      }
    }
  }

  function offering(x,y,z,s,finish) {
    ao(x,y,z,s,s,.32)
    // Terracotta vessels. Inset dark mouths, slip-painted rims and flowers.
    for (const [a,b,h,d,col] of [[.27,.436,.34,0,finish],[.436,.443,.071,.34,plaster],
      [.443,.23,.21,.41,finish],[.23,.225,.14,.62,finish],[.27,.27,.067,.76,gold],[.23,.23,.008,.827,dark]]) {
      cylinder(x,y+d*s,z,a*s,b*s,h*s,col,10)
    }
    if(rand()>.38) for(let j=0;j<5;j++) {
      const a=j*2.4
      carving(x+.146*Math.sin(a)*s,y+(.87+.063*rand())*s,z+.146*Math.cos(a)*s,
        .099*s,.12*s,.099*s,j%3===0?0xc75b12:0xe7ad33,6)
    }
  }
  function sanctuary(x,y,z,s,c,elaborate) {
    const isBlue=c===blue
    const deep=isBlue ? indigo : blood
    const wall=(xo,yo,zo,w,h,d,color,mat=wash,bevel=0) => course(x+xo*s,y+yo*s,z+zo*s,w*s,h*s,d*s,color,mat,bevel*s)
    const disk=(xo,yo,zo,r,col,d)=>disc(x+xo*s,y+yo*s,z+zo*s,r*s,col,d*s)
    ao(x,y,z,20*s,17*s,2.9*s)
    wall(0,0,0,20,.76,16.8,rock,masonry,.32)
    wall(0,.76,0,19.55,.39,16.4,deep)
    wall(0,1.15,0,19.91,.34,16.72,plaster)
    // Recessed, roofed inner chamber with lintel and jambs.
    wall(0,1.49,-2.9,18.7,6.9,9.87,c)
    wall(0,1.5,2.09,9.1,6.89,.11,0x251e20)
    wall(0,2,2.15,6.4,6,.08,0x171318)
    wall(0,1.49,4,10,.045,7.45,0x786252)
    wall(0,1.54,3.1,5.16,.42,1.78,0x3d2b20)
    wall(0,1.96,3.1,4.69,.74,1.54,0x543626)
    wall(0,2.7,3.1,5.14,.173,1.86,0x886444)
    wall(0,2.87,2.82,2.87,3.53,.89,0x352720)
    for(let k=-3;k<=3;k++) {
      const shade=k===0?ochre:0x715241
      disk(k*.31,5.23-Math.abs(k)*.188,3.33,.263,shade,.12)
      disk(k*.31,5.23-Math.abs(k)*.188,3.43,.107,deep,.091)
      wall(k*.73,7.62,7.16,.128,.79,.17,0x453326)
    }
    for(const sign of sides) {
      wall(1.75*sign,2.9,3.2,.39,3.14,.48,0x322826)
      wall(1.75*sign,5.96,3.2,.624,.22,.72,0x6c4637)
      wall(2.33*sign,1.54,4.63,.88,.9,.83,0x493429)
      if(elaborate)brazier(x+sign*2.36*s,y+2.44*s,z+4.63*s,.52*s)
    }
    for(const i of sides) {
      wall(i*6.67,1.49,4.92,5.36,6.88,5.94,c)
      wall(i*6.67,1.49,4.92,5.4,1.05,6.03,deep)
      wall(i*6.67,2.54,4.92,5.46,.28,6.08,plaster)
      wall(i*4.27,1.49,7.94,.69,6.86,.5,lime)
      wall(i*9.07,2.81,7.94,.43,5.62,.11,lime)
      wall(i*5.21,1.49,8.15,.69,6.86,.71,deep)
      wall(i*5.21,1.49,8.15,.83,1,.83,gold)
      wall(i*5.21,7.51,8.15,1.04,.82,.92,gold)
      for(let n=0; n<4; n++) {
        const centerX=i*7.25, centerY=3.76+n*1.28
        wall(centerX,centerY-.57,7.96,2.66,.136,.17,shadow)
        disk(centerX,centerY,7.94,.478,deep,.27)
        disk(centerX,centerY,8.21,.364,gold,.137)
        disk(centerX,centerY,8.347,.22,c,.1)
        disk(centerX,centerY,8.44,.138,deep,.088)
        for(const q of sides) {
          wall(centerX+q*.794,centerY-.315,7.956,.255,.64,.242,plaster)
          wall(centerX+q*.967,centerY-.16,7.98,.306,.31,.274,shadow)
          disk(centerX+q*1.116,centerY,8.073,.194,deep,.149)
          disk(centerX+q*1.116,centerY,8.21,.099,gold,.141)
        }
      }
      for (let k=0; k<7; k++) {
        wall(i*9.38,3,-6.6+k*2.22,.11,5,1.1,deep)
        wall(i*9.42,3.6,-6.6+k*2.22,.15,3.86,.34,plaster)
      }
    }
    wall(0,8.34,0,19.26,.51,16.32,deep)
    // Richly pigmented returns and darting bands of shade at cornice level.
    wall(0,8.79,0,19.85,.08,17.24,shadow)
    if(!workshop||!elaborate){
    wall(0,9.42,0,20.35,.14,17.51,deep)
    wall(0,10.81,0,20.83,.115,17.98,gold)
    wall(0,11.29,0,21.23,.12,18.22,0x583833)
    wall(0,11.75,0,21.1,.096,18.17,shadow)
    wall(0,15.73,0,17.53,.23,14.47,deep)
    wall(0,16.19,0,17.89,.091,14.59,0x6e4434)
    }
    for(const sign of sides) {
      for(let j=0;j<3;j++) {
        wall(sign*5.23,2.58+2.18*j,8.165,.845,.158,.88,shadow)
        wall(sign*5.23,2.75+2.18*j,8.165,.88,.077,.86,gold)
      }
      if(!workshop||!elaborate)for(let j=-5;j<=5;j++) {
        wall(j*1.76,11.43,sign*9.05,1.731,.302,.22,plaster,masonry,.018)
      }
    }
    // Painted lintel and a few transverse beam ends under the eaves.
    for(let k=-7; k<=7; k++) {
      wall(k*1.25,8.21,8.33,.64,.53,.78,timber)
      wall(k*1.25,8.3,8.74,.47,.36,.09,deep)
      if(elaborate) disk(k*1.25,8.46,8.78,.107,gold,.14)
    }
    wall(0,8.85,0,19.96,.72,16.95,plaster)
    if(!workshop||!elaborate){
    wall(0,9.57,0,20.1,1.31,17.02,0xffffff,fret)
    wall(0,10.88,0,20.62,.5,17.7,deep)
    wall(0,11.38,0,20.97,.4,18.01,plaster)
    wall(0,11.78,0,18.9,4.15,15.6,c,wash,.94)
    wall(0,15.93,0,17.35,.32,14.04,lime)
    wall(0,16.25,0,17.67,.59,14.51,deep)
    wall(0,16.84,0,18.21,.32,15.01,plaster)
    // Crest and painted crown. Rain bands and white medallions distinguish
    // the two shrines even when passing high above the main plaza.
    if (isBlue) {
      for(let n=0; n<3; n++) {
        const q=n*1.33
        wall(0,11.88+q,0,18.98-q*.45,.32,15.68-q*.45,plaster,wash,.085)
      }
    } else {
      for(let n=-4; n<=4; n++) for(let j=0; j<2; j++) {
        disk(n*1.84+.34*j,12.84+j*1.89,7.48-.43*j,.62,plaster,.31)
        disk(n*1.84+.34*j,12.84+j*1.89,7.78-.43*j,.28,blood,.06)
      }
      for (const i of sides) for(let n=-3; n<=3; n++) for(let j=0; j<2; j++) {
        wall(i*(9.08-.42*j),12.31+1.83*j,n*1.86, .48,.97,.97,plaster)
      }
    }
    for(let i=-3; i<=3; i++) {
      for(const sign of sides) {
        const x0=i*2.57, z0=sign*6.64
        wall(x0,17.16,z0,1.54,.43,1.32,c)
        wall(x0,17.59,z0,1.04,.61,.98,plaster,wash,.16)
        if(isBlue) wall(x0,18.2,z0,.81,.35,.81,blue)
        else wall(x0,18.2,z0,.71,.63,.71,red,wash,.29)
      }
    }
    for (const i of sides) {
      wall(i*8.39,17.16,0,.55,.33,12,c)
      for(let n=-2; n<=2; n++) wall(i*8.39,17.49,n*2.21,1.13,.67,1.08,plaster,wash,.24)
    }
    }
    for(let i=0; i<5; i++) wall(0,i*.3,9.67-i*.31,7.7,.3,.33,plaster,masonry)
    if(!workshop||!elaborate)solid(x,z,20*s,17*s,y+18.51*s)
    if(elaborate) {
      for(const i of sides) {
        brazier(x+i*7.39*s,y,z+11.62*s,1.16*s)
        banner(x+i*9.15*s,y,z+10.38*s,1.33*s,c)
      }
      wall(0,0,12.31,3.38,.54,2.27,shadow,masonry,.21)
      wall(0,.54,12.31,2.88,.65,1.95,deep)
      wall(0,1.19,12.31,3.36,.23,2.25,rock)
      wall(0,.957,12.31,2.976,.15,2,gold)
      for(const i of sides) {
        for(let j=0; j<3; j++) {
          offering(x+i*(4.34+j*.78)*s,y,z+(9.54+.51*rand())*s,(.61+rand()*.45)*s,j%2?red:ochre)
        }
        offering(x+i*1.09*s,y+1.42*s,z+12.31*s,.71*s,red)
      }
      for(let j=0; j<16;j++) {
        const a=j*2.39996, radius=.62*rand()
        carving(x+Math.sin(a)*radius*s,y+(1.52+.155*rand())*s,z+(12.31+Math.cos(a)*radius)*s,
            .15*s,.098*s,.166*s,j%3===0?0xb45221:0xcc8528,6)
      }
    }
  }

  function terrace(x,y,z,w,h,d,bevel,c=lime,lip=red,detail=false) {
    ao(x,y,z,w,d,Math.min(h*.42,3))
    course(x,y,z,w,.09*h,d,rock,masonry,.08)
    const a=w-.13, b=d-.13
    course(x,y+.09*h,z,a,h*.71,b,c,wash,bevel,bevel,0,.49)
    const f=a-2*bevel, g=b-2*bevel
    course(x,y+.8*h,z,f+.22,.044*h,g+.22,blood)
    course(x,y+.844*h,z,f+.34,.084*h,g+.34,detail ? 0xffffff : lip,detail ? fret : wash)
    course(x,y+.928*h,z,f+.69,.072*h,g+.69,plaster,masonry)
    if(h>4) {
      course(x,y+.776*h,z,f+.55,.029*h,g+.55,0x6f4834,masonry)
      course(x,y+.83*h,z,f+.57,.031*h,g+.57,shadow,masonry)
      course(x,y+.922*h,z,f+.54,.017*h,g+.54,gold)
      // Individually cut capstones on the projecting terrace edges.
      const count=Math.ceil(f/1.65)
      for(const side of sides) for(let k=0;k<count;k++) {
        const stone=f/count
        course(x-f*.5+stone*(k+.5),y+.961*h,z+side*(g*.5+.32),stone-.021,h*(.037+.005*rand()),.41,rand()<.18?shadow:plaster,masonry,.026)
      }
    }
    solid(x,z,w,d,y+.81*h)
    solid(x,z,f+.69,g+.69,y+h)
    return y+h
  }

  // Great platform, four sloping bodies and the two summit sanctuaries.
  place(0,0)
  let level=terrace(0,ground,-48.9,100,2.4,84.6,.65,shadow,red,true)
  stairs(0,ground,-4.28,workshop?53.84:49.2,2.4,3.34,1.3,9)
  for (let j=0; j<4; j++) {
    const w=94-j*10, front=-20.6-9.15*j, back=-88+j*5.6
    const z=(front+back)/2, d=front-back
    level=terrace(0,level,z,w,10,d,2.12,lime,red,j===3)
    // White plinth, russet band and a polychrome dado on the western stairs.
    for(const side of sides) {
      const width=w/2-26.38, z0=front-.15, base=level-9.11
      const slope=2.12/7.1
      for(const [bottom,top,c] of [[0,1.26,side<0?blue:red],[1.26,1.55,plaster],[1.55,1.75,blood]]) {
        const low=z0-.01-bottom*slope,high=z0-.01-top*slope
        const a=side*25.2,b=side*(w*.5-.31-bottom*slope),e=side*(w*.5-.31-top*slope)
        const quad=[v(a,base+bottom,low+.17),v(b,base+bottom,low+.17),v(e,base+top,high+.17),v(a,base+top,high+.17)]
        if(side<0) quad.reverse()
        wash.face(quad,c,rectUV(width,top-bottom))
      }
    }
    // Projecting pairs of stone tenons catch light along the pyramid sides.
    for(let i=0; i<Math.floor(d/2)-4; i++) for(const s of sides) {
      for(const k of [0,1]) {
        course(s*(w/2-1.29-.22*k),level-4.52+k*.98,back+4.5+i*2,.72,.38,.42,shadow,masonry)
      }
    }
    for(let i=0; i<Math.floor(w/2)-4; i++) {
      course(i*2-w/2+4.4,level-4,back+1.38,.39,.42,.93,shadow,masonry)
    }
  }
  if(workshop){
    // The last tread dies into the deck at z = -46.67. Its masonry
    // core continues down to the terrace and back under the coping.
    course(0,level-10.017,-48.967,52.039,9.634,4.594,lime)
    course(0,level-.39,-48.968,52.052,.39,4.596,plaster,masonry)
    solid(0,-48.967,52.052,4.594,level)
  }else{
    course(0,level-.72,-47.61,53.8,.72,4.32,plaster,masonry)
    solid(0,-47.61,53.8,4.32,level)
  }
  for (const sign of sides) {
    const c=sign<0 ? blue : red
    stairs(sign*12,4,-9.82,21.46,40,36.85,2.54,132,plaster)
    sanctuary(sign*12,level,-61.12,1,c,true)
    serpent(sign*24,4,-10.05,1.37,sign<0?blue:ochre)
    if(sign===1) serpent(0,4,-10.05,1.4,jade)
    if(workshop)banner(sign*45.22,4,-17.34,1.52,c)
    else for(const offset of [31,42]) {
      brazier(sign*offset,4,-12.25,1.54)
      banner(sign*offset,4,-17.1,1.7,c)
    }
    for(let i=0; i<4; i++) {
      const x=sign*(44.1-5*i)
      brazier(x,14+i*10,-24-9.15*i,1.18)
    }
    if(!workshop)for(let i=0; i<7; i++) {
      const x=sign*(27.8+i*3)
      course(x,4,-9.6,2.14,.56,2.3,rock,masonry,.17)
      course(x,4.56,-9.6,1.83,.99,1.96,c,wash,.23)
      course(x,5.55,-9.6,1.27,.42,1.44,lime,wash,.12)
      disc(x,5.061,-8.77,.395,blood,.222)
      disc(x,5.061,-8.56,.275,plaster,.088)
      disc(x,5.061,-8.49,.128,c===blue?indigo:blood,.113)
      for(const side of sides) course(x+side*.54,4.75,-8.674,.167,.59,.18,shadow)
    }
  }

  // The small frog altar on the rain-god side and an inset circular stone.
  // Silhouettes and colors are interpretations, not replicas of the reliefs.
  course(-12,4,-8.42,4.55,.32,2.01,rock,masonry,.14)
  course(-12,4.32,-8.42,4.12,.32,1.83,blue)
  course(-12,4.64,-8.42,4.36,.17,1.99,plaster)
  for(const i of sides) {
    const x=-12+i*1.18
    carving(x,5.1,-8.62,.42,.34,.53,jade)
    carving(x,5.21,-8.22,.52,.28,.43,jade)
    for(const j of sides) {
      carving(x+j*.35,5.35,-8.16,.18,.18,.24,indigo,8)
      disc(x+j*.35,5.34,-7.94,.101,gold,.05)
      carving(x+j*.38,5,-8.71,.24,.21,.42,jade,8)
      carving(x+j*.31,4.93,-8.07,.14,.12,.32,jade,8)
    }
  }
  cylinder(12,4,-8.52,1.54,1.51,.15,rock,40)
  cylinder(12,4.15,-8.52,1.43,1.4,.065,blood,40)
  cylinder(12,4.215,-8.52,1.11,1.08,.048,shadow,36)
  for(let j=0; j<18; j++) cylinder(12+1.27*Math.cos(j*TAU/18),4.215,-8.52+1.27*Math.sin(j*TAU/18),.086,.074,.071,gold,8)

  function pyramid(size,c) {
    let y=ground
    const step=5.4*size
    for(let j=0; j<3; j++) {
      const front=(14.5-j*4.55)*size, back=(-21+j*3.6)*size
      y=terrace(0,y,(front+back)/2,(42-j*8.8)*size,step,front-back,1.25*size,plaster,c,j===0)
    }
    stairs(0,ground,21.1*size,11.5*size,step*3,17.2*size,1.47*size)
    sanctuary(0,y,-5.24*size,.72*size,c,false)
    for(const i of sides) {
      serpent(i*6.51*size,ground,21*size,.72*size,c)
      brazier(i*9.94*size,y,2.35*size,.84*size)
      for(let j=0; j<2; j++) banner(i*(17.4-j*4.4)*size,ground+(j+1)*step,(12.11-j*4.55)*size,1.16*size,c)
    }
  }
  place(76,-43,-1)
  pyramid(.91,red)
  place(44,51,2)
  pyramid(1.08,red)

  // Ehecatl's circular sanctuary breaks the rectangular skyline. Alternating
  // roof bundles create shadows between courses of reeds.
  place(-44,59,2)
  ao(0,ground,0,37,37,4)
  for(let k=0; k<3; k++) {
    const y=ground+4.42*k, r=21.8-3.34*k
    cylinder(0,y,0,r,r-1.72,3.52,lime,48)
    cylinder(0,y+3.52,0,r-1.72,r-1.72,.52,red,48)
    cylinder(0,y+4.04,0,r-1.56,r-1.56,.38,plaster,48,masonry)
    for(let j=-3; j<=3; j++) {
      const w=2 * Math.sqrt(r*r-Math.pow(Math.max(0,Math.abs(j)-.5)*r/3.5,2))
      solid(0,j*r/3.5,w,r/3.5,y+4.42)
    }
  }
  const platform=ground+13.26
  stairs(0,ground,27,11.8,13.26,14.7,1.42)
  cylinder(0,platform,-1,9.69,9.13,1.08,rock,32,masonry)
  cylinder(0,platform+1.08,-1,9.13,9.13,6.78,red,32)
  cylinder(0,platform+1.62,-1,9.23,9.23,1.25,0xffffff,32,fret)
  cylinder(0,platform+7,-1,9.27,9.27,.86,lime,32)
  for(const i of sides) {
    serpent(i*6.7,ground,26.4,.84,jade)
    banner(i*9,platform,7,1.12,jade)
    brazier(i*6,platform,10,.91)
    course(i*2.89,platform,8.33,1.06,7,1.74,jade)
    course(i*2.89,platform+5.83,8.33,1.42,.99,2.04,gold)
  }
  course(0,platform+.11,8.23,4.82,6.79,.44,dark)
  course(0,platform+6.82,8.3,7.5,.56,2.14,blood)
  solid(0,-1,18.4,18.4,platform+9)
  const straw=[0xba833e,0x926231,0xbd8e4b,0x99713d]
  for(let j=0; j<4; j++) {
    const r=11.75-j*2.76, h=platform+7.67+j*3.5, k=r-3.27
    cylinder(0,h,-1,r,k,3.61,straw[0],48,strawFinish)
    solid(0,-1,1.73*r,1.73*r,h+3.52)
    for(let m=0; m<172; m++) {
      const a=m*TAU/172,b=(m+.98)*TAU/172,rough=rand()*.39
      const point=(t,d,height)=>v(Math.sin(t)*d,height,Math.cos(t)*d-1)
      strawFinish.face([point(a,r+rough,h-rough),point(b,r+rough,h-rough),point(b,k+.18,h+3.61),point(a,k+.18,h+3.61)],straw[Math.floor(rand()*4)],rectUV(.11,4),[.96,.94,.5,.38])
    }
  }
  cylinder(0,platform+21.6,-1,.62,.35,2.17,timber,12)
  cylinder(0,platform+23.6,-1,.53,.032,1.6,gold,12)
  solid(0,-1,2.4,2.4,platform+25.2)

  function hall(w,d,accent,columns) {
    const y=terrace(0,ground,0,w,1.92,d,.47,shadow,red)
    stairs(0,ground,d/2+1.91,w*.51,1.92,3,.9,7)
    const width=w-3.6, depth=d-3.7
    course(0,y,-3,width,5.4,depth-6,lime)
    course(0,y,-3,width+.09,1.22,depth-5.87,accent)
    for(let i=0; i<columns; i++) {
      const x=(i/(columns-1)-.5)*(width-1)
      const z=depth/2-.6
      ao(x,y,z,1.7,1.7)
      course(x,y,z,1.42,.61,1.42,rock,masonry,.15)
      course(x,y+.61,z,.98,4.42,.98,accent)
      course(x,y+1.42,z,1.08,.23,1.08,lime)
      course(x,y+4.44,z,1.14,.62,1.14,lime)
      course(x,y+5.02,z,1.58,.41,1.58,timber)
      if (i===columns-1) continue
      const mid=x+(width-1)/(columns-1)/2
      course(mid,y,depth/2-5.93,2.32,4.12,.18,dark)
      course(mid,y+4.09,depth/2-5.94,2.71,.34,.48,timber)
    }
    course(0,y+5.4,0,width+1.11,.51,depth+1.24,timber)
    course(0,y+5.91,0,width+1.22,1.06,depth+1.35,0xffffff,fret)
    course(0,y+6.97,0,width+1.67,.31,depth+1.66,plaster)
    for (const i of sides) {
      course(0,y+7.28,i*(depth/2+.11),width+.71,.69,.53,accent)
      course(i*(width/2+.11),y+7.28,0,.53,.69,depth-.34,accent)
      banner(i*(w/2-2.24),y,d/2-1.19,.84,accent)
      for(let q=0; q<columns*2; q++) {
        course((q/(2*columns-1)-.5)*width,y+7.97,i*(depth/2+.11),.89,.72,.52,lime,wash,.15)
      }
    }
    solid(0,0,width+1.67,depth+1.66,y+8.22)
  }
  place(-80,-50,1)
  hall(74,28,red,13)
  place(79,-83,0)
  hall(44,21,blue,8)
  place(-85,55,1)
  hall(74,19,blue,12)
  place(81,57,-1)
  hall(76,20,red,12)
  place(42,87,2)
  hall(45,18,red,9)

  // Low exterior enclosure, gaps 27 metres across on the four main axes.
  for(let k=0; k<4; k++) {
    place(0,0,k)
    for(const i of sides) {
      const mid=i*60.7
      ao(mid,ground,106.82,93.2,3.02)
      course(mid,ground,106.82,93.2,2.68,3.02,shadow,masonry,.57)
      course(mid,ground+2.68,106.82,93.2,.31,2.09,red)
      course(mid,ground+2.99,106.82,93.37,.22,2.33,plaster)
      solid(mid,106.82,93.2,3.02,ground+3.41)
      for(let j=0; j<28; j++) {
        const x=i*(16.21+j*3.24)
        course(x,ground+3.21,106.82,1.31,.58,1.26,blood)
        course(x,ground+3.79,106.82,1.03,.72,1.08,lime,wash,.23)
      }
      terrace(i*16.3,ground,106.82,5.31,4.62,5.22,.43)
      banner(i*16.3,ground+4.62,106.82,1.31,i<0 ? blue : red)
      brazier(i*13.35,ground,102.7,1.12)
      for(const a of [28,55,84]) banner(i*a,ground+3.21,106.82,.89,red)
    }
    terrace(106.82,ground,106.82,5.71,4.95,5.71,.37)
    brazier(106.82,ground+4.95,106.82,1.37)
  }
  place(0,0)
  // Height controls the flying clearance under the fabric. Keep the
  // chosen lengths independent of any revisions to the masonry UVs.
  const standards=[[1.2721,1.2279,1.1879,1.3099],[1.292,1.2028,1.168,1.2329]]
  for (const i of sides) for(const [j,z] of [22,43,64,85].entries()) {
    banner(i*15.6,ground,z,workshop?standards[Number(i>0)][j]:1.16+.16*rand(),i===-1 ? blue : red)
    for(let j=0;j<3;j++) offering(i*(14.83+.88*j),ground,z+1.15+.2*rand(),.57+.5*rand(),j%2===0?red:rock)
  }

  wash.build(parent)
  strawFinish.build(parent)
  masonry.build(parent)
  if(!workshop){
    const stepMesh=mainSteps.build(parent)
    stepMesh.geometry.setAttribute('apex',new THREE.Float32BufferAttribute(stepFlags,1))
  }
  fret.build(parent)
  const contacts = occlusion.build(parent,false)
  contacts.renderOrder = -2

  const pennants = bannerSources.map((origins,k) => makePennants(origins,makeBanner(rand,k===1),parent))
  const incense = makeIncense(parent,smokeSources,rand)
  return function update(time,cameraPosition) {
    const d = Math.hypot(cameraPosition.x,cameraPosition.z)
    parent.visible = d < 1510
    if(!parent.visible) return
    for(const group of pennants) group.update(time,d)
    incense(time,d)
    contacts.visible = d < 600
  }
}

function makePennants(origins,map,parent) {
  const geometry = new THREE.PlaneGeometry(1,1,9,15)
  geometry.translate(0,-.5,0)
  const material = new THREE.MeshStandardMaterial({map, side:THREE.DoubleSide,roughness:1,alphaTest:.46})
  const clock = {value:0}
  material.onBeforeCompile = shader => {
    shader.uniforms.seconds=clock
    shader.vertexShader='uniform float seconds; attribute float phase;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float a=seconds*3.2+position.y*4.+phase+position.x*1.4;
      objectNormal=normalize(vec3(position.y*(.5*cos(a)+.29*cos(2.2*a)),.23-.12*position.y*cos(a),1.));
    `)
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float fall=-position.y;
      float wave=seconds*3.2-fall*4.+phase+position.x*1.4;
      transformed.z+=fall*(.26+.22*sin(wave)+.094*sin(2.2*wave)+.061*cos(position.x*24.+fall*4.+phase));
      transformed.y+=fall*fall*(.08+.073*cos(wave+.74));
      transformed.x+=fall*(.49+.29*cos(wave*.7));
    `)
  }
  const mesh = new THREE.InstancedMesh(geometry,material,origins.length)
  mesh.name='Cotton banners'
  const obj = new THREE.Object3D()
  origins.forEach(({position,size,cs,sn},i) => {
    obj.position.set(...position)
    obj.rotation.y=Math.atan2(sn,cs)
    obj.scale.set(1.78*size,5.74*size,4*size)
    obj.updateMatrix()
    mesh.setMatrixAt(i,obj.matrix)
  })
  geometry.setAttribute('phase',new THREE.InstancedBufferAttribute(new Float32Array(origins.map(o=>o.phase)),1))
  parent.add(mesh)
  return {update(time,d) {clock.value=time;mesh.visible=d<920}}
}

function makeIncense(parent,sources,rand) {
  const map = texture(128,128,(ctx,w,h) => {
    ctx.clearRect(0,0,w,h)
    for(let i=0;i<60;i++) {
      const a=rand()*TAU,r=rand()*37
      const p=64+r*Math.cos(a), q=64+r*Math.sin(a)
      const falloff=ctx.createRadialGradient(p,q,0,p,q,26)
      falloff.addColorStop(0,'rgba(255,255,255,.42)')
      falloff.addColorStop(1,'rgba(255,255,255,0)')
      ctx.fillStyle=falloff
      ctx.fillRect(p-26,q-26,52,52)
    }
  })
  const size=sources.length, count=23
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position',quad.attributes.position)
  geometry.setAttribute('uv',quad.attributes.uv)
  geometry.instanceCount = size*count
  const offsets=[], seeds=[]
  for (const source of sources) {
    for (let i=0; i<count; i++) {
      offsets.push(...source.position,source.size)
      seeds.push(i/count,rand())
    }
  }
  geometry.setAttribute('offset',new THREE.InstancedBufferAttribute(new Float32Array(offsets),4))
  geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(seeds),2))
  const uniforms={seconds:{value:0},mist:{value:map}}
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      uniform float seconds;
      attribute vec4 offset;
      attribute vec2 seed;
      varying vec2 st;
      varying float age;
      varying float distanceFade;
      void main(){
        age=fract(seconds*.098+seed.x+offset.x*.087+offset.z*.47);
        vec3 center=offset.xyz;
        float offsetA=offset.x*1.7+offset.z*.84;
        float plume=1.+.59*sin(offsetA);
        float ripple=age*8.+seconds*.71+offsetA;
        center.y+=age*(5.+10.*plume)*offset.w;
        center.x+=(age*age*10.+age*1.9*sin(ripple*.61)+.38*age*sin(ripple*3.))*offset.w;
        center.z+=age*(2.9*cos(ripple*1.2)+4.7*seed.y);
        center+=.52*vec3(sin(seed.y*56.),0.,cos(seed.y*34.))*age;
        vec4 mv=modelViewMatrix*vec4(center,1.);
        distanceFade=smoothstep(0.,4.,-mv.z)*(1.-smoothstep(275.,730.,-mv.z))*(.48+.4*plume);
        float rot=seed.y*6.28+age*1.95;
        mat2 turn=mat2(cos(rot),sin(rot),-sin(rot),cos(rot));
        mv.xy+=turn*position.xy*offset.w*(1.44+age*(9.+5.8*seed.y));
        gl_Position=projectionMatrix*mv;
        st=uv;
      }`,
    fragmentShader:`
      uniform sampler2D mist;
      varying vec2 st;
      varying float age;
      varying float distanceFade;
      void main(){
        float a=texture2D(mist,st).a;
        float alpha=(1.-smoothstep(.012,1.,age))*.098*smoothstep(0.,.066,age);
        a*=.6+.46*texture2D(mist,st*2.+vec2(age,.0)).a;
        vec3 pigment=mix(vec3(1.,.887,.705),vec3(.77,.74,.71),age);
        gl_FragColor=vec4(pigment,alpha*a*distanceFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const smoke=new THREE.Mesh(geometry,material)
  smoke.name='Copal smoke'
  smoke.frustumCulled=false
  parent.add(smoke)

  // A little moving light in each censer. The near core is hot, the edge
  // cooler and transparent. This is drawn as one instanced batch, with no
  // per-frame uploads or additional lights/shadows.
  const embers = new THREE.InstancedBufferGeometry()
  embers.setIndex(quad.index)
  embers.setAttribute('position',quad.attributes.position)
  embers.setAttribute('uv',quad.attributes.uv)
  embers.instanceCount = sources.length
  embers.setAttribute('offset',new THREE.InstancedBufferAttribute(
    new Float32Array(sources.flatMap(s=>[...s.position,s.size])),4
  ))
  const embersMaterial=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float seconds;
      attribute vec4 offset;
      varying vec2 st;
      varying float phase;
      varying float intensity;
      void main(){
        vec4 mv=modelViewMatrix*vec4(offset.xyz+vec3(0.,.3*offset.w,0.),1.);
        intensity=1.-smoothstep(260.,670.,-mv.z);
        phase=offset.x+offset.y+offset.z;
        mv.xy+=position.xy*offset.w*4.;
        gl_Position=projectionMatrix*mv;
        st=position.xy*2.;
      }`,
    fragmentShader:`
      uniform float seconds;
      varying vec2 st;
      varying float phase;
      varying float intensity;
      void main(){
        float n=seconds*13.+phase;
        vec2 p=st;
        p.y=.73*(p.y+.13);
        float rim=pow(max(0.,1.-length(p)),4.);
        p.x+=sin(7.*st.y+n)*.043+sin(21.*st.y-2.*n)*.071-.04*st.y;
        p.y+=cos(38.*p.x+n)*.055+sin(14.*p.x-n*.87)*.035;
        float core=(1.-smoothstep(.01,.18,length(p*vec2(1.,.77))));
        float light=(rim*.54+core*1.97)*(1.+.17*cos(n*1.6));
        gl_FragColor=vec4(vec3(1.52,.41,.061),light*intensity);
      }`
  })
  const glow=new THREE.Mesh(embers,embersMaterial)
  glow.name='Braziers'
  glow.frustumCulled=false
  parent.add(glow)
  return (seconds,d)=>{uniforms.seconds.value=seconds;smoke.visible=d<817;glow.visible=d<750}
}
