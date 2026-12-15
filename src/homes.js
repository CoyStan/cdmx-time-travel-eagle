// Domestic life around the canals. Family courtyards and a mixture of humble
// and more substantial houses inform the kit. Roof uses and painted motifs
// are interpretive. See UNAM's overview of the city's domestic districts:
// https://e1.portalacademico.cch.unam.mx/alumno/historiademexico1/unidad2/culturamexica/mexicotenochtitlan
import * as T from 'three'

const PI = Math.PI, half = PI / 2, signs = [-1,1]
const paint = -1, wood = 0xaa6d41, clay = 0xb4552c, lime = 0xffefd0, reed = 0xe1ae63
const colour = new T.Color()
function generator(seed) {
  return () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0)/4294967296
}

// A single weathered material atlas for stucco, woven mats, binding, painted
// friezes, ceramic bands, timbers, dyed fabric and bundles of split reeds.
function atlas() {
  const c=document.createElement('canvas'), n=256, size=n*4, rng=generator(434)
  c.width=c.height=size
  const ctx=c.getContext('2d')
  ctx.fillStyle='#fbf6eb'
  ctx.fillRect(0,0,size,size)
  for(let index=0;index<16;index++) {
    ctx.save()
    ctx.translate(index%4*n,(index>>2)*n)
    ctx.beginPath();ctx.rect(0,0,n,n);ctx.clip()
    if(index===0){
      const noise=document.createElement('canvas')
      for(const d of [6,17,32,85]){
        noise.width=noise.height=d
        const layer=noise.getContext('2d')
        layer.fillStyle='#694f3b'
        for(let x=0;x<d;x++)for(let y=0;y<d;y++){
          layer.globalAlpha=.31*Math.pow(rng(),4)
          layer.fillRect(x,y,1,1)
        }
        ctx.drawImage(noise,0,0,n,n)
      }
    } else if(index===1 || index===2) {
      // Broad timbers or tightly tied lengths of cane.
      for(let i=0;i<n;i++) {
        const v=index===1 ? 9.8 : 3.9
        ctx.strokeStyle='rgba(79,49,18,'+(.07+.09*rng()+.16*(.5+.5*Math.sin(i/v)))+')'
        ctx.lineWidth=1+rng()*1.25
        ctx.beginPath();ctx.moveTo(i,0)
        ctx.bezierCurveTo(i+2,95,i-2,152,i+rng()*2,256)
        ctx.stroke()
      }
      if(index===2) for(let i=0;i<n;i+=8){
        ctx.fillStyle='#53352288';ctx.fillRect(i,0,1,n)
        ctx.fillStyle='#fff2cfa3';ctx.fillRect(i+1,0,2,n)
      }
    } else if(index===3) {
      for(let y=0;y<n;y+=8) for(let x=0;x<n;x+=4) {
        ctx.fillStyle=(x/4+y/8)%2 ? '#e2d4bf' : '#ffedcd'
        ctx.fillRect(x,y,3,7)
        ctx.fillStyle='#6e4e2c65';ctx.fillRect(x,y+7,4,1)
      }
    } else if(index>=4 && index<=7) {
      // Four narrow strips that can be stretched around entire wall sections.
      ctx.scale(1,5.33)
      ctx.fillStyle='#53261c';ctx.fillRect(0,0,256,48)
      ctx.fillStyle='#fff0be';ctx.fillRect(0,5,256,38)
      ctx.fillStyle='#663220';ctx.fillRect(0,8,256,32)
      ctx.strokeStyle='#fff6d7';ctx.lineWidth=4
      for(let x=0;x<256;x+=32) {
        ctx.beginPath()
        const motif=[
          [[0,33],[6,33],[6,24],[13,24],[13,14],[27,14],[27,32],[20,32],[20,23]],
          [[0,24],[16,12],[32,24],[16,36],[0,24]],
          [[0,33],[7,33],[7,23],[16,23],[16,14],[26,14],[26,33],[32,33]],
          [[0,34],[16,13],[32,34],[0,34]]
        ][index-4]
        for(const [u,v] of motif)ctx.lineTo(x+u,v)
        ctx.stroke()
        if(index===5)ctx.fillRect(x+13,21,6,6)
      }
    } else if(index>=8 && index<=13) {
      for(let y=0;y<n;y+=3){
        ctx.fillStyle='#99522b31';ctx.fillRect(0,y,n,1)
      }
      for(let x=0;x<n;x+=4){
        ctx.fillStyle='#4a341921';ctx.fillRect(x,0,1,n)
      }
      for(let s of signs) {
        ctx.save()
        if(s<0){ctx.translate(0,256);ctx.scale(1,-1)}
        ctx.fillStyle='#53201d'
        ctx.fillRect(0,4,n,5);ctx.fillRect(0,12,n,2)
        if(index!==10){
          for(let x=0;x<256;x+=16) {
            ctx.beginPath()
            ctx.moveTo(x,18);ctx.lineTo(x+8,28);ctx.lineTo(x+16,18)
            ctx.fill()
          }
          ctx.fillRect(0,32,n,3)
        }
        ctx.restore()
      }
      if(index===9 || index===11){
        for(let i=0;i<256;i+=64){
          ctx.fillStyle='#692419a9';ctx.fillRect(i+8,0,8,256)
          ctx.fillRect(i+19,0,2,256)
        }
      }
      if(index>=11){
        ctx.strokeStyle='#5e281e'
        ctx.lineWidth=6
        for(let x=0;x<256;x+=64) for(let y=64;y<=192;y+=64){
          ctx.save();ctx.translate(x+32,y);ctx.rotate(.7854)
          ctx.strokeRect(-14,-14,28,28)
          ctx.fillStyle='#7c2c19';ctx.fillRect(-6,-6,12,12);ctx.restore()
        }
      }
    } else if(index===14) {
      for(let y=0;y<n;y+=2) {
        ctx.fillStyle='rgba(75,54,32,'+rng()*.29+')'
        ctx.fillRect(0,y,n,1)
      }
    } else if(index===15) {
      for(let x=0;x<n;x+=2){
        const v=rng()
        ctx.fillStyle='rgba(67,51,35,'+(.15+.54*v)+')'
        ctx.fillRect(x,0,2,n)
        ctx.fillStyle='rgba(67,51,35,'+(.13+.42*rng())+')'
        ctx.fillRect(x,0,2,126*rng())
        ctx.fillRect(x,155+rng()*71,2,129)
      }
    }
    ctx.restore()
  }
  const data=ctx.getImageData(0,0,size,size)
  for(let i=0;i<data.data.length;i+=4) {
    const f=rng()*33-19-(rng()>.96?rng()*75:0)
    for(let k=0;k<3;k++) data.data[i+k]+=f
  }
  ctx.putImageData(data,0,0)
  const map=new T.CanvasTexture(c)
  map.anisotropy=4
  return map
}

class Kit {
  p=[]; colors=[]; uv=[]; params=[]; indices=[]
  point([x,y,z],col,tile,u,v,shade=1,flex=0) {
    const k=this.p.length/3
    this.p.push(x,y,z)
    const c=colour.setHex(col===paint?0xffffff:col)
    this.colors.push(c.r*shade,c.g*shade,c.b*shade)
    this.uv.push((tile%4+.013+u*.974)/4,1-((tile>>2)+.013+(1-v)*.974)/4)
    this.params.push(col===paint?1:0,flex)
    return k
  }
  face(a,b,c,d,col,tile=0,ao=.81) {
    const k=this.point(a,col,tile,0,0,ao)
    this.point(b,col,tile,1,0,ao);this.point(c,col,tile,1,1);this.point(d,col,tile,0,1)
    this.indices.push(k,k+1,k+3,k+1,k+2,k+3)
  }
  box(x,y,z,w,h,d,col,tile=0,cap=false) {
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h
    this.face([a,y,e],[b,y,e],[b,t,e],[a,t,e],col,tile)
    this.face([b,y,c],[a,y,c],[a,t,c],[b,t,c],col,tile)
    this.face([b,y,e],[b,y,c],[b,t,c],[b,t,e],col,tile)
    this.face([a,y,c],[a,y,e],[a,t,e],[a,t,c],col,tile)
    this.face([a,t,e],[b,t,e],[b,t,c],[a,t,c],col,tile)
    if(cap)this.face([a,y,c],[b,y,c],[b,y,e],[a,y,e],col,tile)
  }
  mat(x,y,z,w,d,col,tile=3) {
    this.face([x-w/2,y,z+d/2],[x+w/2,y,z+d/2],
      [x+w/2,y,z-d/2],[x-w/2,y,z-d/2],col,tile,1)
  }
  // Rows describe height, radius and local occlusion. Spin in the profile of
  // the neck so the dark interior of a vessel is also visible from above.
  pot(x,y,z,r,h,col,tall=true,n=9) {
    const rows=tall?
      [[0,.51,.38],[.22,.93,.69],[.55,1,1],[.78,.68,1],[.9,.47,.86],
        [.98,.55,1],[1,.49,1],[1,.36,.5],[.81,.01,.09]]:
      [[0,.66,.54],[.85,.99,.87],[1,1,1],[1,.89,.68],[.65,.01,.14]]
    for(let i=0;i<=n;i++) {
      const a=i*PI*2/n
      for(let j=0;j<rows.length;j++) {
        const [dy,radius,shade]=rows[j]
        const k=this.point([x+Math.sin(a)*r*radius,y+dy*h,z+Math.cos(a)*r*radius],
          col,tall?8:3,i/n,j/(rows.length-1),shade)
        if(i && j) {
          const m=k-rows.length
          this.indices.push(m-1,k-1,m,k-1,k,m)
        }
      }
    }
  }
  sheet(cols,rows,fn,col,tile) {
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++) {
      const u=i/cols,v=j/rows
      const [x,y,z,weight]=fn(u,v)
      const k=this.point([x,y,z],col,tile,u,v,1,weight)
      if(i&&j) this.indices.push(k-cols-2,k-cols-1,k-1,k-cols-1,k,k-1)
    }
  }
  finish() {
    const geo=new T.BufferGeometry()
    for(const [name,values,n] of [['position',this.p,3],['color',this.colors,3],['uv',this.uv,2],['surface',this.params,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(values,n))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    return geo
  }
}

// Each unique prop has a single draw call. Repack a local subset only when
// moving a few metres, leaving cloth animation to the vertex shader.
function prototype(group,material,name,range,build,cast=false,inner=0) {
  const g=new Kit()
  build(g)
  const geometry=g.finish(), placements=[]
  let mesh
  function place(x,y,z,yaw=0,w=1,h=1,d=1,col=lime) {
    placements.push({x,y,z,u:Math.sin(yaw),v:Math.cos(yaw),w,h,d,col})
  }
  place.update=(eye)=>{
    if(!placements.length)return
    if(!mesh){
      mesh=new T.InstancedMesh(geometry,material,placements.length)
      mesh.name=name
      mesh.matrixAutoUpdate=false
      mesh.frustumCulled=false
      mesh.castShadow=cast
      mesh.receiveShadow=true
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      group.add(mesh)
    }
    const a=mesh.instanceMatrix.array
    let n=0
    for(const p of placements) {
      const distance=(p.x-eye.x)**2+(p.z-eye.z)**2+(p.y-eye.y)**2
      if (distance>range*range || distance<inner*inner) continue
      const o=16*n
      a[o]=p.w*p.v;a[o+2]=-p.w*p.u;a[o+5]=p.h
      a[o+8]=p.d*p.u;a[o+10]=p.d*p.v
      a[o+12]=p.x;a[o+13]=p.y;a[o+14]=p.z
      mesh.setColorAt(n++,colour.setHex(p.col))
    }
    mesh.visible=n>0
    mesh.count=n
    if(n)for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,n*attr.itemSize)
      attr.needsUpdate=true
    }
  }
  return place
}

function curtain(g,x,y,z,w,h,tile,col=paint) {
  g.sheet(10,4,(u,v)=>[x+(u-.5)*w,y-(1-v)*h+.035*Math.cos(u*21),
    z+.067*Math.sin(5*PI*u+v)+.069*(1-v),1-v],col,tile)
}

function accessories(register) {
  const band=[4,5,6].map(tile=>register('Painted cornice',382,g=>{
    g.face([-.5,0,0],[.5,0,0],[.5,1,0],[-.5,1,0],paint,tile)
    g.face([-.5,.94,.002],[.5,.94,.002],[.5,.997,.002],[-.5,.997,.002],lime)
  }))
  const vent=register('Screened opening',242,g=>{
    g.face([-.5,0,0],[.5,0,0],[.5,.76,0],[-.5,.76,0],0x231611)
    g.box(0,-.106,.045,1.21,.12,.214,0xb58b66,1,true)
    g.box(0,.75,.054,1.31,.14,.224,wood,1,true)
    for(let i=-2;i<=2;i++)g.box(i*.177,0,.041,.045,.76,.067,0x96633c,1)
  })
  const panel=register('Woven reed screen',203,g=>{
    g.box(0,1.75,.094,1.82,.112,.174,wood,1,true)
    g.face([-.739,0,.34],[.739,0,.34],[.739,1.8,.094],[-.739,1.8,.094],0xc7995e,3)
    g.box(0,0,.34,1.56,.064,.085,wood,1,true)
    for (const s of signs)g.box(s*.694,.006,.27,.066,.07,.542,wood,1)
  })
  const textile=register('Hanging cotton',219,g=>{
    g.box(0,1.84,.163,1.86,.071,.067,wood,1,true)
    for(const s of signs)g.box(s*.818,1.82,.083,.091,.094,.365,wood,1)
    curtain(g,0,1.85,.191,1.48,1.79,11)
  })
  const pillar=register('Painted wall buttress',235,g=>{
    g.box(0,0,0,.377,1,.27,lime,0)
    g.box(0,.868,0,.521,.086,.355,paint,8,true)
    g.box(0,.003,0,.548,.145,.37,paint,0)
    g.box(0,.953,0,.542,.042,.358,lime,0)
  })
  const jars=register('Storage jars',143,g=>{
    g.pot(-.284,0,0,.307,.694,paint)
    g.pot(.236,0,.097,.197,.438,0xc37b4d,true,7)
    g.pot(.477,0,-.194,.148,.327,0x75442e,true,7)
  })
  const basket=register('Dried maize and beans',167,g=>{
    const rand=generator(74)
    g.mat(0,.025,0,2.75,1.68,0xdba65f)
    g.pot(-.818,.03,-.19,.409,.385,0xc18d51,false)
    g.pot(.727,.03,.241,.385,.411,0xbf8949,false)
    for(let j=0;j<2;j++)for(let i=0;i<14;i++){
      const a=rand()*2*PI,r=rand()*.31
      const x=(j ? .727:-.818)+r*Math.cos(a), z=(j ? .241:-.19)+r*Math.sin(a)
      const y=.363+.114*rand()
      g.box(x,y,z,.096,.09+rand()*.135,.107,j?0xe6ab32:0xb52b13,3)
    }
    for(let i=0;i<5;i++)g.box(-.42+i*.207,.039,-.37+rand()*.3,.138,.039,.545,paint,8)
  })
  const agave=register('Agave and clay vessel',148,g=>{
    g.pot(0,0,0,.335,.464,paint,true)
    const rand=generator(89)
    for(let i=0;i<16;i++) {
      const a=i*2.4,u=Math.sin(a),v=Math.cos(a),r=.23+.42*rand()
      const y=.833+rand()*.374
      g.face([.095*v,.389,-.095*u],[-.095*v,.389,.095*u],
        [r*u,y,r*v],[r*u+.108*v,.76*y,r*v-.108*u],
        i%2?0x627d44:0x70956b,1,.54)
    }
  })
  return {band,vent,panel,textile,pillar,jars,basket,agave}
}

function roofKits(register) {
  const rack=register('Drying cloth',223,g=>{
    for(const s of signs)g.box(s*1.827,0,0,.085,1.956,.085,wood,1)
    g.box(0,1.817,0,3.936,.053,.071,wood,1)
    curtain(g,-1.223,1.83,.028,.972,1.305,11)
    curtain(g,-.033,1.841,.014,1.136,1.558,8,lime)
    curtain(g,1.174,1.81,.027,.881,1.156,9,0xc38852)
  },true)
  const shade=[0,1].map(i=>register('Rooftop sunshade',309,g=>{
    const peak=i?2.109:2.292
    for(const s of signs){
      for(const q of signs){
        g.box(s*1.976,0,q*1.361,.106,peak+.093,.106,wood,1)
        g.box(s*1.976,peak-.164,q*1.361,.137,.165,.137,reed,3)
      }
      g.box(0,peak-.129,s*1.36,4.316,.131,.123,wood,1,true)
      g.box(s*1.97,peak-.131,0,.116,.141,3.092,wood,1,true)
    }
    if(i) {
      g.box(0,peak,0,4.374,.128,3.169,reed,2,true)
      for(let j=-2;j<=2;j++)g.box(0,peak+.114,j*.63,4.226,.057,.04,wood,1)
      curtain(g,-1.334,peak,-1.328,1.129,1.76,11)
    } else {
      g.sheet(14,7,(u,v)=>{
        const a=Math.sin(PI*u),b=Math.sin(PI*v)
        return [(u-.5)*4.291,peak-.113*a-.112*b+.041*Math.sin(38*u),(.5-v)*3.097,.22*a*b]
      },paint,8)
    }
    g.mat(0,.024,0,3.61,2.273,0xd1a96f)
  },true))
  const room=register('Upper room and shaded porch',545,g=>{
    g.box(0,0,-.306,4.972,2.241,3.383,0xf2d9b6)
    g.box(0,1.832,0,5.083,.249,4.283,paint,8,true)
    g.box(0,2.062,0,5.387,.281,4.603,lime,0,true)
    g.box(0,2.341,-2.087,5.198,.192,.209,lime)
    for(const s of signs){
      g.box(s*2.446,0,1.989,.227,1.996,.22,wood,1)
      g.box(s*2.44,1.55,1.989,.313,.28,.287,paint,8)
      g.box(s*2.448,2.323,0,.243,.205,4.207,lime)
      g.box(s*2.487,.826,-.337,.018,.586,.915,0x4b271a)
      g.box(s*2.523,1.394,-.336,.192,.116,1.217,wood,1,true)
      g.box(s*1.19,.893,-1.995,.831,.501,.041,0x37271a,1)
      g.box(s*1.19,1.374,-2.024,1.047,.108,.17,wood,1,true)
    }
    g.box(0,.029,1.419,1.37,1.755,.083,0x41271d)
    g.box(0,1.705,1.49,1.78,.152,.258,wood,1)
    g.mat(0,.027,1.856,1.712,.892,reed)
    curtain(g,-.18,1.75,1.55,.842,1.577,9,reed)
  },true)
  const ridge=register('Reed ridge cap',405,g=>{
    for(let s of signs) {
      g.face([-.5,0,s*.5],[.5,0,s*.5],[.5,1,0],[-.5,1,0],paint,15)
      g.face([s*.5,0,-.5],[s*.5,0,.5],[s*.5,1,.003],[s*.5,1,-.003],reed,15)
    }
    g.box(0,.939,0,1.058,.141,.117,wood,1)
    for(const x of [-.327,0,.327])for(let s of signs)
      g.face([x-.015,0,s*.51],[x+.015,0,s*.51],[x+.015,1.029,0],[x-.015,1.029,0],wood,1)
  },true)
  const beams=register('Timber beam ends',205,g=>{
    for(let j=-4;j<=4;j++)g.box(j*.114,0,0,.031,.145,.446,wood,1,true)
  })
  return {rack,shade,room,ridge,beams}
}

// Small plots between courtyard houses and rows of maize, amaranth and
// low trailing crops on the reclaimed garden strips at the edge of the lake.
function plantBeds(register,gardens) {
  const rand=generator(95168)
  const crops=['Maize','Squash','Amaranth'].map((name,k)=>[false,true].map(near=>
    register(name,near?88:221,g=>{
      const random=generator(211+k)
      const height=[1.58,.49,.978][k], radius=[.534,.547,.367][k]
      for(let i=0;i<8;i++){
        const x=(i%2-.5)*.694+random()*.148-.074
        const z=(Math.floor(i/2)-1.5)*.675+random()*.173-.084
        const h=height*(.72+random()*.43),angle=random()*6.28
        const stem=0x93a442
        if(k!==1)g.face([x-.025,0,z],[x+.025,0,z],[x+.018,h,z],[x-.018,h,z],stem,1,.42)
        const leaves=near?7:3
        for(let j=0;j<leaves;j++) {
          const t=angle+j*2.39,a=Math.cos(t),b=Math.sin(t)
          const r=radius*(.66+.38*Math.abs(Math.sin(i+3*j)))
          const w=k===0 ? .083:.135
          const y=k===1 ? .014:h*(.05+.49*((j+1)%3)*.5)
          const tip=y+h*(k===0 ? .24:.43)+.046*Math.sin(t)
          const mid=y+h*(k===0 ? .352:.723)
          const l=x+a*r*.52,m=z+b*r*.52
          const o=g.point([x,y,z],paint,0,0,0,.48)
          g.point([l-b*w,mid,m+a*w],paint,0,1,0,.85,.165)
          g.point([x+a*r,tip,z+b*r],paint,0,1,1,1.34,.462)
          g.point([l+b*w,mid,m-a*w],paint,0,0,1,1.13,.165)
          g.indices.push(o,o+1,o+3,o+1,o+2,o+3)
        }
        if(k!==1) {
          const a=k===0 ? .038:.089, c=k===0?0xead076:0xb4483e
          g.face([x-a,h*.863,z],[x+a,h*.863,z],[x+.013,h*1.09,z],[x-.013,h*1.09,z],c,1)
          if(near)g.face([x,h*.863,z-a],[x,h*.863,z+a],[x,h*1.09,z+.013],[x,h*1.09,z-.013],c,1)
        } else if(near && i%2===0){
          const bottom=g.point([x,.015,z],0xd69229,0,.5,0,.57)
          const top=g.point([x,.233,z],0xf8a942,0,.5,1)
          for(let m=0;m<=6;m++){
            const t=PI*m/3
            const q=g.point([x+.154*Math.sin(t),.126,z+.154*Math.cos(t)],0xf4a436,0,m/6,.5)
            if(m)g.indices.push(bottom,q,q-1,q-1,q,top)
          }
        }
      }
    },false,near?0:88)))
  const colors=[[0x769132,0x8b9b37,0x95a344],[0x5c8337,0x668837,0x809942],[0x799541,0x728638,0x8d9740]]
  for(const {x,y,z,w,l,vigor} of gardens){
    const kind=Math.floor(rand()*3), count=Math.max(1,Math.round(l/2.97)), rows=Math.max(1,Math.round(w/1.64))
    const length=l/count, width=w/rows
    for(let j=0;j<count;j++)for(let i=0;i<rows;i++){
      const xx=x-width*(rows-1)*.5+i*width, zz=z-length*(count-1)*.5+j*length
      const yaw=(rand()-.5)*.176+(rand()>.5?PI:0),h=vigor*(.834+rand()*.266)
      const c=colors[kind][Math.floor(rand()*3)]
      for(const part of crops[kind])part(xx,y,zz,yaw,width/1.55,h,length/2.7,c)
    }
  }
}

// A roof rises from a low, deep eave to a short bound ridge. Build both the
// courses of reeds and the visible underside, so a low pass reads as a volume.
function householdKits(register) {
  const hip=register('Hipped reed roof',610,g=>{
    const jitter=generator(13523)
    for(let side=0;side<4;side++){
      const sideEnd=side%2
      const angle=side*half,c=Math.cos(angle),s=Math.sin(angle)
      const point=(u,v,r=0,dy=0)=>{
        const a=(u-.5)*(1-(sideEnd?.965:.647)*v)
        const b=.5*(1-(sideEnd?.647:.965)*v)+r
        return [c*a+s*b,v+dy-Math.sin(v*PI)*.029,c*b-s*a]
      }
      const width=sideEnd?6:9
      for(let row=0;row<2;row++){
        const v0=row?.49:.0,v1=row?1:.532
        for(let i=0;i<=width;i++){
          const u=i/width
          const rough=(jitter()-.5)*(row?.019:.048)*(i===0 || i===width?0:1)
          const tint=.75+jitter()*.27
          for(let j=0;j<=2;j++){
            const t=j/2
            const p=point(u,v0+(v1-v0)*t,row?.004*(1-t):0,rough*(1-t))
            const k=g.point(p,paint,15,u,t,tint*(j===0?.82:j===1?.94:1))
            if(j&&i)g.indices.push(k-4,k-1,k-3,k-3,k-1,k)
          }
        }
      }
      const lo=point(0,0),hi=point(1,0)
      g.face([lo[0],-.074,lo[2]],[hi[0],-.074,hi[2]],point(1,.072),point(0,.072),paint,15,.43)
      g.face(point(.03,.53),point(.97,.53),point(.96,.545,.002),point(.04,.545,.002),0xaa804d,1)
      for(const u of [0,.49]){
        g.face(point(u-.009,.015,.003),point(u+.009,.015,.003),
          point(u+.012,.979,.004),point(u-.012,.979,.004),0x9c7648,1)
      }
    }
    g.box(0,-.087,0,.99,.082,.99,0x765739,2,true)
    g.box(0,.968,0,.422,.071,.059,0x855638,15)
    for(const s of signs)g.box(.156*s,.96,0,.013,.091,.062,0xd3aa6e,3)
  },true)
  const porch=register('Deep woven porch',303,g=>{
    for(const s of signs){
      g.box(.459*s,0,.865,.029,.899,.099,0x835731,1)
      g.box(.459*s,.004,.865,.061,.123,.177,0xae875d)
      g.box(.459*s,.74,.865,.042,.088,.126,reed,3)
    }
    g.box(0,.832,.838,1.028,.059,.132,wood,1,true)
    g.box(0,.953,.06,1.016,.057,.114,wood,1,true)
    for(let i=0;i<5;i++){
      const x=(i-2)*.226
      g.face([x, .879,.996],[x,.997,.016],[x,1.026,.016],[x,.912,.996],wood,1)
    }
    g.sheet(8,4,(u,v)=>[1.052*(u-.5),1.028-.126*(1-v)-.038*Math.sin(u*PI)
      +.005*Math.sin(u*17*PI),1.037-v*1.062,.061*(1-v)],paint,9)
    g.sheet(10,2,(u,v)=>[1.05*(u-.5),.817+.087*v+.008*Math.cos(PI*10*u)
      -.04*Math.sin(u*PI),1.035+.026*Math.sin(PI*8*u),.33*(1-v)],paint,10)
    // Partially unfurled reed blind on one end leaves a view into the shade.
    g.face([-.448,.23,.085],[-.448,.23,.806],[-.448,.89,.806],[-.448,.975,.085],0xbf9257,2)
    g.box(-.448,.218,.454,.022,.023,.772,0x885532,1,true)
    g.mat(0,.016,.46,.836,.75,0xd6b777)
  },true)
  const halfWall=register('Setback wall and vented crown',376,g=>{
    g.box(0,0,0,.98,.46,.32,paint,0)
    g.box(-.17,.439,0,.636,.351,.305,paint,0)
    g.box(-.169,.789,0,.659,.084,.375,0xe5c9a2)
    g.box(.31,.452,0,.365,.081,.357,0xe5c9a2)
    g.box(-.165,.66,0,.65,.075,.321,0xa46c41,2)
    for(let i=0;i<3;i++){
      const x=-.43+.285*i
      g.box(x,.849,0,.05,.172,.298,paint)
    }
    g.box(-.144,.997,0,.664,.085,.385,paint)
  },true)
  const eaves=register('Overhanging bound cane',284,g=>{
    for(let j=-3;j<=3;j++)g.box(.145*j,-.162,.27,.021,.122,.723,0x79502c,1,true)
    g.box(0,-.123,.466,1.03,.096,.163,wood,1,true)
    g.face([-.515,-.111,.752],[.515,-.111,.752],[.515,.107,-.048],[-.515,.107,-.048],paint,15)
    g.face([-.515,-.187,.752],[.515,-.187,.752],[.515,-.107,.752],[-.515,-.107,.752],paint,15,.64)
  },true)
  const shed=register('Open-sided reed loft',371,g=>{
    for(const x of signs) for(const z of signs) {
      g.box(x*.444,0,z*.408,.025,z<0?.78:.985,.041,0x82522d,1)
      g.box(x*.444,z<0?.63:.839,z*.408,.033,.061,.049,reed,3)
    }
    g.box(0,.71,-.412,1,.052,.046,wood,1,true)
    g.box(0,.908,.409,1,.069,.053,wood,1,true)
    g.face([-.527,1.02,.537],[.527,1.02,.537],[.527,.764,-.522],[-.527,.764,-.522],paint,15)
    g.face([-.528,.945,.537],[.528,.945,.537],[.528,1.021,.537],[-.528,1.021,.537],paint,15,.67)
    g.face([-.446,0,-.409],[.446,0,-.409],[.446,.716,-.409],[-.446,.716,-.409],0xac824e,2)
    for(const x of signs)g.face([x*.446,0,-.409],[x*.446,0,.159],[x*.446,.58,.159],[x*.446,.65,-.409],0xc4a06c,2)
    for(let j=-1;j<=1;j++)g.box(j*.311,0,-.413,.024,.735,.061,wood,1)
    g.mat(0,.022,0,.834,.702,0xd5a063)
    curtain(g,-.235,.939,.414,.32,.739,9,0xc5864f)
  },true)
  const dressing=register('Door posts and rolled mat',146,g=>{
    for(const s of signs)g.box(s*.751,0,0,.099,2.254,.095,0x80472d,1)
    g.box(0,2.065,.032,1.49,.156,.14,0xb68c59,2,true)
    for(const s of signs)g.box(s*.48,2.048,.032,.048,.192,.174,0x73482b,1,true)
    curtain(g,-.387,2.09,.068,.634,1.862,12)
    g.mat(0,.016,.294,1.508,.572,0xb98b5c)
  })
  return {hip,porch,halfWall,eaves,shed,dressing}
}

// Faint runoff below the eaves and darker damp marks where lime meets stone.
// A projected stain keeps the original masonry visible through worn patches.
function patina(group) {
  const canvas=document.createElement('canvas'), rng=generator(98431)
  canvas.width=512;canvas.height=256
  const c=canvas.getContext('2d')
  for(const side of signs){
    c.save()
    if(side<0){c.translate(0,256);c.scale(1,-1)}
    const shade=c.createLinearGradient(0,0,0,side>0?43:88)
    shade.addColorStop(0,'rgba(51,31,18,.41)')
    shade.addColorStop(1,'rgba(57,34,24,0)')
    c.fillStyle=shade;c.fillRect(0,0,512,256)
    for(let i=0;i<160;i++){
      const x=512*rng(),y=(side>0?47:80)*rng()**2,r=1+11*rng()
      c.fillStyle='rgba(59,32,11,'+(.023+.079*rng())+')'
      c.beginPath()
      c.moveTo(x-r,0);c.lineTo(x+r,0);c.lineTo(x+1,y);c.lineTo(x-1,y+1)
      c.fill()
    }
    for(let j=0;j<16;j++){
      let x=rng()*512,y=rng()*18
      c.strokeStyle='rgba(72,40,21,.27)'
      c.beginPath()
      c.moveTo(x,0)
      for(let i=0;i<6;i++)c.lineTo(x+=(rng()-.5)*14,y+=rng()*9)
      c.lineWidth=.61+rng()*.84
      c.stroke()
    }
    c.restore()
  }
  const map=new T.CanvasTexture(canvas)
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
  return prototype(group,mat,'Weathered plaster',169,g=>{
    g.face([-.5,0,0],[.5,0,0],[.5,1,0],[-.5,1,0],lime)
  })
}

export function homes(scene,houses,addSolid=()=>{},{gardens=[]}={}) {
  const district=new T.Group()
  district.name='Domestic architecture'
  scene.add(district)
  const material=new T.MeshLambertMaterial({
    vertexColors:true,map:atlas(),side:T.DoubleSide
  })
  const clock={value:0}
  material.customProgramCacheKey=()=> 'household-cloth'
  material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock
    shader.vertexShader='attribute vec2 surface; uniform float breeze;\n'+shader.vertexShader
      .replace('#include <color_vertex>','vColor=color*mix(vec3(1.),instanceColor,surface.x);')
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float drift=breeze*2.7+instanceMatrix[3].z*.7+instanceMatrix[3].x*.2;
        float wave=sin(4.*position.x+drift+position.y*2.25);
        transformed.z+=surface.y*(wave*.092+.073);
        transformed.y+=surface.y*(.049*wave+.025*sin(7.*position.x+drift*2.1));
      `)
  }
  const batches=[]
  const register=(...args)=>{
    const place=prototype(district,material,...args)
    batches.push(place)
    return place
  }
  const {band,vent,panel,textile,pillar,jars,basket,agave}=accessories(register)
  const {rack,shade,room,ridge,beams}=roofKits(register)
  const {hip,porch,halfWall,eaves,shed,dressing}=householdKits(register)
  const wear=patina(district)
  batches.push(wear)
  plantBeds(register,gardens)
  // Broad static shadows come from the city sun. These fading patches keep
  // smaller objects grounded even when they are below a single shadow texel.
  const occlusion=prototype(district,new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:`varying vec2 q;
      void main() {
        q=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 q;
      void main() {
        float f=dot(q*q,q*q);
        gl_FragColor=vec4(.047,.023,.013,.43*(1.-smoothstep(.009,1.,f)));
      }`
  }),'Roof contact',154,g=>g.mat(0,0,0,2,2,lime))
  batches.push(occlusion)
  const rng=generator(9651)
  const pick=a=>a[Math.floor(a.length*rng())], sign=()=>pick(signs)
  const fabric=[0x9f4526,0x386e78,0xe5a34f,0xac4e27,0xbfa582,0xf9e1af,0xd0945c]
  const white=new T.Color(lime)
  for(const {x,z,w,l,y,rich,thatch,trim,terrace,fronts=[1,1]} of houses) {
    const roof=y+.304, height=y-1.6
    const local=generator(Math.floor((x+571)*384321+(z+629)*73842))
    const roofStyle=local(), streetStyle=local(), sunSide=local()<.54?1:0
    const pitched=!thatch && !terrace && (roofStyle<(rich?.151:.19) || roofStyle>.793 && streetStyle<.529)
    const porchFront=(streetStyle<.405 || streetStyle>.78) && height>3.59
    const project=(a,b,ww,ll,top)=>addSolid(a-ww*.5,b-ll*.5,a+ww*.5,b+ll*.5,top)
    const paintTint=colour.setHex(trim).lerp(white,.31).getHex()
    const decorated=rich?rng()<.59:rng()<.14, raisedPosts=rich&&rng()<.36
    const pattern=pick(band)
    const beamEnds=!decorated && rng()<.63
    for(const axis of [0,1]) {
      const span=axis?w:l, depth=axis?l:w
      for(const side of signs) {
        const yaw=axis?(side>0?0:PI):side*half
        const dx=axis?0:side,dz=axis?side:0
        function wall(part,offset,yy,out=.055,ww=1,hh=1,dd=1,c=lime) {
          part(x+dx*(depth*.5+out)+dz*offset,yy,z+dz*(depth*.5+out)-dx*offset,yaw,ww,hh,dd,c)
        }
        if(local()<.79)wall(wear,0,2.255,.017,span,height-.811,1,0xaf9985)
        if(!thatch && !pitched && height>3.75 && (axis!==sunSide && local()<.48 || !porchFront && axis===sunSide && side!==fronts[axis]))
          wall(eaves,0,y-.126,.025,span+.24,1,.74+.33*local(),0xc9a269)
        if(decorated)wall(pattern,0,y-.688,.053,span,.485,1,paintTint)
        if(beamEnds)wall(beams,0,y-.368,.094,span*.929)
        if(raisedPosts)for(const s of signs)wall(pillar,s*(span*.5-.214),2.21,.071,1,height-.76,1,trim)
        // Leave the plastered portals and their existing lintels unobstructed.
        if(side===fronts[axis]){
          if(local()<.61)wall(dressing,0,1.844,.266,1,1,1,fabric[Math.floor(local()*fabric.length)])
          continue
        }
        if(axis===sunSide && porchFront){
          const ww=Math.min(span*.76,3.81+local()*3.35)
          const hh=2.68+Math.min(1.01,(height-3.6)*.39)
          const dd=.87+.572*local(),offset=(local()-.5)*(span-ww)*.79
          wall(porch,offset,1.604,.026,ww,hh,dd,fabric[Math.floor(local()*fabric.length)])
          wall(occlusion,offset,1.614,dd*.47,ww*.63,1,dd*.84)
          project(x+dx*(depth*.5+dd*.52)+dz*offset,z+dz*(depth*.5+dd*.52)-dx*offset,axis?ww:dd,axis?dd:ww,1.64+hh)
        }
        const h=2.944+Math.min(1.44,(height-3)*.43)
        for(const s of signs) {
          if(rng()<.81)wall(vent,s*span*.3,h,.056,.83+rng()*.36,.654+rng()*.24)
        }
        const style=rng()
        if(style<.30)wall(panel,0,2.421,.08,1.18,.912)
        else if(style<.61)wall(textile,0,2.54,.085,.89+.46*rng(),.96,1,pick(fabric))
        else if(style<.81)wall(vent,0,h,.061,1.553,.787)
        if(rng()<.31){
          const part=rng()<.34?agave:jars,u=span*.23*sign()
          wall(part,u,1.614,.626,.93,.984,.93,clay)
          wall(occlusion,u,1.617,.626,part===agave ? .486:.86,1,.44)
        }
      }
    }
    if(pitched) {
      const side=Math.min(w,l), axis=l>w
      const rw=w+1.09,rd=l+1.09
      const lift=Math.min(3.88,side*(.27+.098*local()))
      const color=[0xcca05e,0xc1965e,0xd7b274,0xb68f59,0xd0af77][Math.floor(local()*5)]
      hip(x,roof,z,axis?half:0,axis?rd:rw,lift,axis?rw:rd,color)
      // Four nested bounds follow the changing roof height rather than
      // lifting the bird to the ridge at the edge of the house.
      for(let i=0;i<4;i++){
        const v=i/4
        project(x,z,rw*(1-(axis?.965:.647)*v),rd*(1-(axis?.647:.965)*v),roof+lift*(v+.271))
      }
      continue
    }
    if(thatch) {
      const side=Math.min(w,l),axis=l>w
      const rw=Math.max(w,l)-side*.72+1, rd=side*.28+1
      const top=y+side*.32-.066, lift=rd*.273
      ridge(x,top,z,axis?half:0,rw,lift,rd,0xcb9c5d)
      const dx=(axis?rd:rw)/2,dz=(axis?rw:rd)/2
      addSolid(x-dx,z-dz,x+dx,z+dz,top+lift)
      continue
    }
    // Upper rooms in city.js always occupy the same rear quadrant. When a
    // household already has one, ornament it and reserve the remaining terrace.
    let freeX=sign(),freeZ=sign()
    let full=false
    if(!terrace && roofStyle>.775){
      // A long half-width shade for a work space on the family terrace.
      const a=Math.min(w*.464,7.05),b=Math.min(l*.363,4.41),h=2.14+.53*local()
      const sx=x+freeX*w*.213,sz=z+freeZ*l*.208
      shed(sx,roof,sz,freeZ>0?PI:0,a,h,b,local()<.63?0xc39b59:0xe7be7c)
      occlusion(sx,roof+.013,sz,0,a*.66,1,b*.68)
      project(sx,sz,a,b,roof+h*1.03)
      freeX=-freeX
      full=true
    }else if(terrace) {
      const u=x+w*.18,v=z-l*.15
      vent(u,roof+.461,v+l*.235+.071,0,1.16,.748)
      vent(u-w*.23-.06,roof+.46,v,-half,1.12,.72)
      if(rich)pattern(u,roof+1.276,v+l*.235+.053,0,w*.46,.302,1,paintTint)
      if(local()<.6){
        const color=local()<.54?0xb78b54:0xd7b688
        eaves(u,y+1.91,v+l*.235+.04,0,w*.46+.36,1,.78,color)
      }
      if(roofStyle<.39){
        const ww=w*.46+.53,ll=l*.47+.46
        const h=Math.min(ww,ll)*(.35+local()*.14)
        hip(u,y+2.149,v,ll>ww?half:0,Math.max(ww,ll),h,Math.min(ww,ll),0xc39c65)
        project(u,v,ww,ll,y+2.15+h*1.055)
      }
      freeX=-1;freeZ=1
    } else if(rng()<(rich ? .37:.095) && l>6.2) {
      const sx=Math.min(1.32,w*.133),sz=Math.min(1.24,l*.115)
      const u=x+freeX*w*.128,v=z+freeZ*l*.135
      room(u,roof,v,freeZ>0?PI:0,sx,1,sz,trim)
      occlusion(u,roof+.008,v,0,2.936*sx,1,2.393*sz)
      addSolid(u-2.7*sx,v-2.31*sz,u+2.7*sx,v+2.31*sz,roof+2.52)
      freeX=-freeX;freeZ=-freeZ
      full=true
    }
    if(streetStyle>.502 || terrace && local()<.32) {
      const onX=local()<.5, span=onX?w:l
      const far=local()<.5?1:-1
      const a=span*(.41+.28*local())
      const xx=x+(onX?(local()-.5)*(span-a):far*(w*.5-.16))
      const zz=z+(onX?far*(l*.5-.16):(local()-.5)*(span-a))
      const h=.804+.42*local()
      halfWall(xx,roof,zz,onX?(far===1?0:PI):far*half,a,h,1,local()<.52?0xd3af87:0xefdbb6)
      project(xx,zz,onX?a:.3,onX?.3:a,roof+h*1.08)
    }
    const roll=rng()
    if(!full) {
      const u=x+freeX*w*.242,v=z+freeZ*l*.174
      const a=Math.min(1.25,w*.092),b=Math.min(1.23,l*.125)
      if(roll<.366) {
        const type=rng()<.62?1:0
        shade[type](u,roof,v,freeZ<0?0:PI,a,1,b,pick([lime,0xe9bb71,0xe1ca9a,0xf7dca7]))
        occlusion(u,roof+.033,v,0,2.413*a,1,1.605*b)
        addSolid(u-2.16*a,v-1.55*b,u+2.16*a,v+1.55*b,roof+2.347)
      } else if(roll<.604) {
        rack(u,roof,v,0,a,.947,b,pick(fabric))
        addSolid(u-1.963*a,v-.13,u+1.963*a,v+.13,roof+1.86)
      } else if(roll<.836) {
        basket(u,roof,v,0,1,1,1,pick(fabric))
        occlusion(u,roof+.014,v,0,1.631,1,.976)
      }
    }
    if(rng()<.82) {
      const u=x+freeX*w*.316,v=z-freeZ*l*.299
      const item=rng()<.65?jars:agave
      item(u,roof,v,sign()*half,1.26,1.295,1.225,pick([0xa64923,0xeaa266,clay]))
      occlusion(u,roof+.016,v,0,.603,1,item===agave ? .615:1.072)
    }
    if(!terrace&&!full&&rng()<.29)basket(x-freeX*w*.244,roof,z-freeZ*l*.282,0,1.133,1,1,pick(fabric))
  }
  const last=new T.Vector3(1e5,0,1e5)
  return function update(time,eye) {
    clock.value=time
    if(last.distanceToSquared(eye)<25)return
    for(const batch of batches)batch.update(eye)
    last.copy(eye)
  }
}

// The offline art compiler packs these prototypes into the WebGPU library.
export {Kit, atlas, accessories, roofKits, householdKits, plantBeds}
