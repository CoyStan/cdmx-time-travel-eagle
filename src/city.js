import * as T from 'three'
import {quarters} from './quarters.js'
import {quays} from './quays.js'
import { url } from './atmosphere.js'

export function random(seed){
  return () => {seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}

export function createCity(scene, addSolid) {
  const rand=random(1519), range=(a,b)=>a+(b-a)*rand(), pick=a=>a[Math.floor(rand()*a.length)]
  const houses=[], gardens=[], walks=[], canals=[], markets=[], trees=[], smoke=[], bridges=[], islands=[], towers=[]
  const loader=new T.TextureLoader()
  const materials={}, batches={}, small=[], base=1.6
  function material(id,name,size,gain) {
    const load=key=>{
      const tex=loader.load(url(key))
      tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4
      return tex
    }
    const map=name&&load(name)
    if(map)map.colorSpace=T.SRGBColorSpace
    const physical=name&&id!=='field'
    const arm=physical?load(name+'_arm'):null
    const strength={lime:.82,reed:1.12,stone:.92,wood:.82,earth:.73,floor:.7}[id]||1
    const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:1,
      normalMap:physical?load(name+'_nor_gl'):null,normalScale:new T.Vector2(strength,strength),
      roughnessMap:arm,aoMap:arm,aoMapIntensity:.86})
    mat.onBeforeCompile=s=>{
      s.vertexShader='varying vec3 site;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 loc=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          loc=instanceMatrix*loc;
        #endif
        site=(modelMatrix*loc).xyz;`)
      s.fragmentShader='varying vec3 site;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float grain=0.;
        #ifdef USE_MAP
          vec2 pos=vec2(dot(site,vec3(.089,.023,-.074)),dot(site,vec3(.024,.15,.043)));
          grain=texture2D(map,pos).r-texture2D(map,site.xz*.021+site.y*.043).r;
          diffuseColor.rgb*=1.+clamp(grain*1.9,-.39,.22);
        #endif
        float water=1.-smoothstep(.14,.66,site.y+grain*.38);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.23,.31,.20),water);
        float patina=1.-smoothstep(1.69,2.81,site.y+grain*.83);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.61,.55,.46),patina*(1.-abs(dot(normalize(vNormal),viewMatrix[1].xyz))*.54));
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(max(.55,roughnessFactor),.25,water);
      `)
    }
    materials[id]={mat,size,gain}
  }
  material('earth','dirt_floor',8,1.34)
  material('stone','old_stone_wall_02',4,1.07)
  material('floor','cobblestone_floor_05',7,2.53)
  material('lime','white_plaster_02',5,2.2)
  material('reed','thatch_roof_angled',3.8,2.9)
  material('field','leafy_grass',3.4,.9)
  material('wood','rough_wood',2.7,1.72)
  material('art',null,1,1)
  let region='0',detail=false
  const c=new T.Color(), u=new T.Vector3(), v=new T.Vector3()
  function face(id,color,a,b,d,e,ao=1) {
    const {size,gain}=materials[id]
    const batchkey=region+id+(detail?'_':'')
    const buf=batches[batchkey]??={id,p:[],n:[],i:[],uv:[],c:[],detail}
    const start=buf.p.length/3
    u.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    v.set(e[0]-a[0],e[1]-a[1],e[2]-a[2])
    const w=u.length()/size,h=v.length()/size
    u.cross(v).normalize()
    c.set(color).multiplyScalar(gain)
    buf.p.push(...a,...b,...d,...e)
    for(let i=0;i<4;i++){
      const f=i<2?ao:1
      buf.n.push(u.x,u.y,u.z)
      buf.c.push(c.r*f,c.g*f,c.b*f)
    }
    const j=rand(), k=rand()
    buf.uv.push(j,k,j+w,k,j+w,k+h,j,k+h)
    buf.i.push(start,start+1,start+2,start,start+2,start+3)
  }
  function slab(id,col,x,y,z,w,l) {
    const x1=x-w/2,x2=x+w/2,z1=z-l/2,z2=z+l/2
    face(id,col,[x1,y,z2],[x2,y,z2],[x2,y,z1],[x1,y,z1])
  }
  function box(id,col,x,y,z,w,h,l,ao=.72,top=id,topCol=col,over=0,bottom=false){
    let a=x-w/2,b=x+w/2,d=z-l/2,e=z+l/2,p=y+h
    face(id,col,[a,y,e],[b,y,e],[b-over,p,e-over],[a+over,p,e-over],ao)
    face(id,col,[b,y,d],[a,y,d],[a+over,p,d+over],[b-over,p,d+over],ao)
    face(id,col,[b,y,e],[b,y,d],[b-over,p,d+over],[b-over,p,e-over],ao)
    face(id,col,[a,y,d],[a,y,e],[a+over,p,e-over],[a+over,p,d+over],ao)
    if(top)slab(top,topCol,x,p,z,w-2*over,l-2*over)
    if(bottom)face(id,col,[a,y,d],[b,y,d],[b,y,e],[a,y,e])
  }
  const wallColors=[0xe2d1be,0xe5bb9c,0xfff6dc,0xfffaee,0xf9f1db,0xf3dcae,0xe8cda1,0xddb896,0xfdfbf7,0xfffcee,0xe6c096]
  const accent=[0x9e3223,0xc85d30,0xac351e,0x992a19,0xd48423,0x2a7375,0x30585c,0xb34528]
  function house(x,z,w,l,rich,high=0) {
    const h=high||range(3,5.25)+(rich?range(.6,2.4):0)
    const col=pick(wallColors), trim=pick(accent)
    const thatch=!rich&&rand()<.43
    const wall=thatch?pick([0xeac995,0xd0a074,0xe4c89a]):col
    let terrace=false
    const y=base+h
    const cap=thatch?Math.min(w,l)*.32:.34
    box('stone',0xe6d6be,x,base,z,w+.42,.66,l+.42,.36)
    box('lime',wall,x,base+.55,z,w,h-.55,l,.51, null)
    if(thatch){
      box('reed',pick([0xffd18a,0xf6da99,0xd9bb79,0xffde9c]),x,y-.06,z,w+.97,cap,l+.97,.48,'reed',0xf9d69f,Math.min(w,l)*.36,true)
    }else{
      box('lime',pick(wallColors),x,y-.15,z,w+.38,.45,l+.38,.84,'lime',pick(wallColors),0,true)
      if(rand()<.55){
        for(let s of [-1,1]){
          box('lime',wall,x+s*(w/2-.1),y+.28,z,.23,.34,l)
          box('lime',wall,x,y+.28,z+s*(l/2-.1),w,.34,.22)
        }
      }
      if(rand()<.25){
        terrace=true
        const px=x+w*.18, pz=z-l*.15
        box('lime',col,px,y+.26,pz,w*.46,1.75,l*.47,.5)
        box('lime',wall,px,y+1.95,pz,w*.46+.2,.22,l*.47+.22)
        addSolid(px-w*.23,pz-l*.235,px+w*.23,pz+l*.235,y+2.17)
      }
    }
    addSolid(x-w/2-.15,z-l/2-.15,x+w/2+.15,z+l/2+.15,y+cap)
    const fronts=[]
    houses.push({x,z,w,l,y,rich,thatch,trim,terrace,fronts})
    if(rand()<.26)smoke.push([x,y+cap,z])
    detail=true
    const painted=rand()<.64||rich
    if(painted) {
      box('art',trim,x,base+.63,z,w+.045,.44,l+.045,.98,null)
      box('art',trim,x,y-.61,z,w+.06,.36,l+.06,.92,null)
      if(rich)box('art',0xf7dfad,x,y-.53,z,w+.072,.07,l+.072,1,null)
    }
    // Deep portals with wooden lintels, air vents, woven canopies
    for(let axis of [1,0]){
      const s=rand()<.5?-1:1,len=axis?l:w
      fronts.push(s)
      const orient=(id,c,offset,depth,yy,width,height,thick)=>{
        const ox=axis?s*(w/2+depth):offset,oz=axis?offset:s*(l/2+depth)
        box(id,c,x+ox,yy,z+oz,axis?thick:width,height,axis?width:thick,.76,id,c,0,true)
      }
      orient('art',0x39261b,0,.14,base+.12,1.54,2.36,.23)
      orient('wood',0xd2a77c,0,.19,base+2.41,2.1,.23,.34)
      orient('stone',0xfff5dd,0,.52,base,2.1,.24,.91)
      for(let off of [-len*.31,len*.31]){
        orient('art',0x33231d,off,.05,base+1.91,1,.81,.08)
        orient('wood',0xf5ca99,off,.1,base+1.88,1.15,.12,.24)
        if(rich) orient('art',trim,off,.08,base+2.7,1.2,.16,.2)
      }
      if(rand()<.27){
        const aw=range(3.1,5.1)
        orient('art',pick([...accent,0xe6c791,0xf4e4b7]),0,1.12,base+2.68,aw,.1,2.25)
        for(let s of [-1,1])orient('wood',0xdbb994,s*(aw/2-.18),2.08,base,.12,2.69,.12)
      }
    }
    detail=false
  }
  function tower(x,z,h){
    const width=24, color=pick(accent)
    for(let q=0;q<4;q++){
      const w=width-q*3.5,y=base+q*h/4
      box('lime',0xede0cb,x,y,z,w,h/4,w,.57,'lime',0xffedd1,1.45)
      box('art',q%2===0?color:0xf1d5a2,x,y+h/4-.49,z,w-2.44,.44,w-2.44)
      addSolid(x-w/2,z-w/2,x+w/2,z+w/2,y+h/4)
    }
    for(let i=0;i<32;i++){
      const atZ=z+15.48-i*.301,y=base+h*(i+1)/32
      // The embedded ends of the steps form solid stringers against the setback tiers.
      box('stone',0xfff5df,x,base,atZ-2.02,5.2,y-base+.05,4.38,.65,'lime',0xf8e3bd)
      addSolid(x-2.7,atZ-4.22,x+2.7,atZ+.2,y+.05)
    }
    box('lime',0xf6dfbf,x,base+h-.24,z,9.97,.25,10.38)
    box('lime',color,x,base+h,z,8.1,5.95,6.2,.7)
    box('lime',0xefe4d2,x,base+h+5.6,z,9.25,.83,7.45)
    box('art',0x271b17,x,base+h,z+3.13,3.31,4.21,.16)
    for(let i=-3;i<=3;i++)box('art',color,x+i*1.18,base+h+6.4,z+2.53,.74,1.16,.43)
    addSolid(x-4.6,z-3.75,x+4.6,z+3.75,base+h+7.55)
    towers.push([x,base+h+7.55,z])
    smoke.push([x,base+h+6.5,z])
  }
  function plant(x,z,h,kind=0,y=base){trees.push([x,y,z,h,kind,rand()])}
  function bridge(x,z,span,rot){
    const y=3.38
    bridges.push({x,z,rot,span})
    const b=(id,col,l,a,yy,w,h,d)=>box(id,col,x+(rot?a:l),yy,z+(rot?l:a),rot?d:w,h,rot?w:d,.81,id,col,0,true)
    b('wood',0xfad4a3,0,0,y-.38,span,.44,3.5)
    for(let s of [-1,1]){
      b('wood',0xd5b990,0,s*1.6,y-.56,span,.32,.25)
      for(let k=-1;k<=1;k+=2){
        b('wood',0xe7bf86,s*span*.39,k*1.53,-.2,.34,y+1.26,.33)
        b('art',0x973820,s*span*.39,k*1.53,y+.66,.39,.27,.39)
      }
      for(let i=0;i<9;i++)b('wood',0xf2d2a3,s*(span/2+.21+i*.43),0,y-.19-i*.201,.45,.27,3.5)
      if(rot)addSolid(x-1.8,z+s*span/2-3.55,x+1.8,z+s*span/2+3.55,y)
      else addSolid(x+s*span/2-3.55,z-1.8,x+s*span/2+3.55,z+1.8,y)
    }
  }
  // Canal network. The great western channel is kept clear for the opening flight.
  const gap=i=>i===0?11:i%3===0?7.2:Math.abs(i)%2?4.2:3.45
  const extent=(i,j)=>Math.hypot((i+.5)*.93,j+.5)
  const land=(i,j)=>extent(i,j)<9.14+.36*Math.sin(i*2.6+j*.87)
  const precinct=(i,j)=>i>=-2&&i<2&&j>=-2&&j<2
  const bazaars=['-1,3','2,1','-4,0','0,-5','-3,-4','3,4','5,-3']
  box('stone',0xe1e1dc,0,-1,0,220,2.6,220,.3,'floor',0xeee2cc)
  addSolid(-110,-110,110,110,base)
  for(let i=-10;i<10;i++)for(let j=-10;j<10;j++){
    if(precinct(i,j)) continue
    region=Math.floor(i/5)+'_'+Math.floor(j/5)
    const x1=i*60+gap(i), x2=(i+1)*60-gap(i+1),z1=j*60+gap(j),z2=(j+1)*60-gap(j+1)
    const x=(x1+x2)/2,z=(z1+z2)/2,w=x2-x1,l=z2-z1,r=extent(i,j)
    if(!land(i,j)){
      if(r>10.5||rand()<.32) continue
      // The outer gardens lie in long narrow strips, with shallow waterways between them.
      for(let k=-1;k<2;k++){
        const xx=x+k*16,ll=l*range(.58,1)
        box('stone',0xa69d84,xx,-1,z,11,1.88,ll,.44,'field',0xc9be8d)
        addSolid(xx-5.5,z-ll/2,xx+5.5,z+ll/2,.88)
        for(let u=-4;u<=4;u+=2){
          const soil=pick([0x9b7d56,0x856b48,0xa58a54,0x8e7244]), vigor=range(.68,1.13)
          box('earth',soil,xx+u,.86,z,1.55,.13,ll-1.8)
          gardens.push({x:xx+u,z,y:.985,w:1.55,l:ll-1.8,vigor})
        }
        for(let u=-1;u<=1;u++) plant(xx+4.82,z+ll*u*.38,range(5,12),1,.88)
        islands.push([xx,z,11,ll,true])
      }
      continue
    }
    const market=bazaars.includes(i+','+j)
    const temple=!market&&(['1,3','-3,1','3,0','-2,-4','2,-3','-4,4','4,-6','-6,-4','0,6','5,3','-6,0'].includes(i+','+j))
    const rich=r<4.46||temple||market
    box('stone',0xf3f0de,x,-1,z,w,base+1,l,.32,rich?'floor':'earth',rich?0xf3e2c7:0xfaf2da)
    islands.push([x,z,w,l,false])
    addSolid(x1,z1,x2,z2,base)
    for(const s of [-1,1]){
      box('stone',0xebe2d2,x+s*(w/2-.2),base-.2,z,.42,.37,l)
      box('stone',0xe6e0cc,x,base-.2,z+s*(l/2-.2),w,.37,.42)
    }
    if(market){
      markets.push([x,z])
      for(const dx of [-17,-7,7,17])for(const dz of [-17,-11,-5,5,11,17])addSolid(x+dx-2,z+dz-2.55,x+dx+2,z+dz+2.55,4.53)
    }else if(temple){
      tower(x,z,range(12,23))
    }else{
      const grid=rand()<.45?2:3
      for(let xo of [-1,1])for(let k=0;k<grid;k++){
        const xh=x+xo*w*.203+range(-1.81,1.81)
        const zh=z+(k-(grid-1)*.5)*(l-12)/grid+range(-.9,.9)
        const ww=range(.193,.286)*w,ll=(l-12)/grid*range(.61,.89)
        if(rand()<(r>5?.31:.083)){
          slab('field',0xb4bb70,xh,1.63,zh,ww,ll)
          for(let j=-1;j<=1;j++){
            plant(xh+range(-2,2),zh+j*ll*.31,range(4.5,11),rand()<.56?1:0)
            const soil=pick([0x988455,0xa47744,0x947645])
            box('earth',soil,xh+ww*.28,1.61,zh+j*ll*.31,ww*.29,.133,ll*.24)
            gardens.push({x:xh+ww*.28,z:zh+j*ll*.31,y:1.738,w:ww*.29,l:ll*.24,vigor:.88})
          }
        }else house(xh,zh,ww,ll,rich)
      }
      if(rand()<.7){
        const s=pick([-1,1])
        box('lime',pick(wallColors),x+s*w*.36,1.6,z, .5,1.36,l*.68,.52)
      }
    }
    for(let k=0;k<(market?4:rich?7:10);k++){
      const s=k%2?1:-1
      const px=x+s*(w*.5-range(.56,1.4)), pz=z+range(-l*.47,l*.47)
      plant(px,pz,range(5.2,12.2),rand()<.42?1:0)
    }
    if(rand()<.76||r<4) walks.push([x1+3.38,z1+3.5,x1+3.38,z2-3.5])
    if(rand()<.5||r<4) walks.push([x1+4,z2-3.47,x2-4,z2-3.47])
    if(r<4.8)walks.push([x2-3.25,z1+3.56,x2-3.25,z2-3.5])
    if(!precinct(i-1,j)&&land(i-1,j)&&((i===0?[2,5,-4,-7].includes(j):rand()<.37)))bridge(i*60,z-4,2*gap(i)+.9,false)
    if(!precinct(i,j-1)&&land(i,j-1)&&rand()<.34)bridge(x+3,j*60,2*gap(j)+.9,true)
    if(rand()<.65){
      const xx=x1-1.2,zz=z+9
      box('wood',0xe6c498,xx,.65,zz,2.64,.21,6.2,.72,'wood',0xf6d9a7,0,true)
      for(let k=-2.9;k<3;k+=2.9)box('wood',0xc9a579,xx-1,.01,zz+k,.18,1.33,.18)
    }
  }
  region='0'
  walks.push([-4,103,-4,4],[5,3,5,102],[-99,1,96,1],[-94,81,89,81])
  for(let s of [-1,1]) {
    for(let j=-3;j<=3;j++)plant(s*(90+rand()*9),j*29,range(7,12),1)
    // Pedestrian avenues across the inner moat
    box('stone',0xe7d5b6,0,-1,s*121.8,16,2.6,24,.51,'floor',0xffffff)
    box('stone',0xe7d5b6,s*121.8,-1,0,24,2.6,16,.51,'floor',0xffffff)
    addSolid(-8,s*121.8-12,8,s*121.8+12,base)
    addSolid(s*121.8-12,-8,s*121.8+12,8,base)
    for(let rot of [false,true]){
      const x=rot?s*128:0, z=rot?0:s*128
      const w=rot?10:22.1,l=rot?22.1:10
      box('stone',0xeddaba,x,-1,z,w,2.59,l,.45,'floor',0xfff2cf)
      addSolid(x-w/2,z-l/2,x+w/2,z+l/2,base)
      walks.push([x-w*.48,z-l*.48,x+w*.48,z+l*.48])
      for(let k of [-1,1]){
        const px=x+(rot?0:k*6.95),pz=z+(rot?k*6.95:0)
        box('stone',0xf4dfc1,px,base,pz,1.8,1.52,1.8,.67,'lime',0xffd799,.28)
        box('art',0xb04429,px,base+1.43,pz,1.46,.33,1.46)
        box('lime',0xf1e4c1,px,base+1.76,pz,1.16,2.69,1.16)
        box('art',0x237079,px,base+4.37,pz,1.33,.36,1.33)
        box('lime',0xffedca,px,base+4.64,pz,1.64,.38,1.64)
        box('art',0xb34224,px,base+5,pz,.95,1.35,.95,.88,'art',0xf7bd57,.35)
        addSolid(px-.76,pz-.76,px+.76,pz+.76,base+6.35)
      }
    }
  }
  // Three narrow causeways reach out across the lake.
  for(let [x,z] of [[-1,0],[0,-1],[0,1]]){
    for(let seg=0;seg<20;seg++){
      const d=666+seg*65,w=x?65:13,l=z?65:13
      box('stone',0xd4c7b8,x*d,-1,z*d,w,2.6,l,.53,'earth',0xfff4e1)
      islands.push([x*d,z*d,w,l,false])
      addSolid(x*d-w/2,z*d-l/2,x*d+w/2,z*d+l/2,base)
    }
    // Bridges leave clear boat passages at each transverse canal.
    for(const [d,len,breadth] of [[522,19,23.2],[570,44,13],[624,19,13]]){
      const w=x?len:breadth,l=z?len:breadth
      box('stone',0xe5cdb1,x*d,-1,z*d,w,2.6,l,.48,'floor',0xe6cda2)
      addSolid(x*d-w*.5,z*d-l*.5,x*d+w*.5,z*d+l*.5,base)
      islands.push([x*d,z*d,w,l,false])
      walks.push([x*(d-len*.5+1),z*(d-len*.5+1),x*(d+len*.5-1),z*(d+len*.5-1)])
    }
    bridge(x*540,z*540,17,!!z)
    bridge(x*603.25,z*603.25,23,!!z)
    walks.push([x*639,z*639,x*960,z*960])
    for(let d=520;d<1000;d+=60)for(let side of [-1,1]){
      const xx=x*d+z*side*5.6,zz=z*d+x*side*5.6
      box('stone',0xf1ddd4,xx,base,zz,1.45,1.01,1.45)
      box('lime',0xb44d35,xx,base+1,zz,1.22,.38,1.22)
      box('lime',0xffedca,xx,base+1.38,zz,.94,2.06,.94,.74,'art',0x983320,.22)
      box('art',0x913a29,xx,base+3.44,zz,1.12,.26,1.12)
    }
  }
  for(let i=-10;i<=10;i++){
    const v=i*60,outer=Math.sqrt(11*11-i*i)*60
    if(Math.abs(i)<=2){
      for(let s of [-1,1]){
        canals.push([v,s*144,v,s*(i===0?510:outer)],[s*144,v,s*(i===0&&s<0?510:outer),v])
      }
    }else canals.push([v,-outer,v,outer],[-outer,v,outer,v])
  }
  quarters({islands,walks,canals,bridges,trees,box,house,plant,region:v=>region=v,gardens,addSolid,rng:random(1937)})
  // Static meshes are split by neighborhood for frustum culling.
  for(const key of Object.keys(batches)){
    let {id,p,n,i,uv,c,detail}=batches[key]
    const geo=new T.BufferGeometry()
    for(let [attribute,values,count] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',c,3]])geo.setAttribute(attribute,new T.Float32BufferAttribute(values,count))
    geo.setIndex(i)
    const mesh=new T.Mesh(geo,materials[id].mat)
    mesh.receiveShadow=true;mesh.castShadow=true;mesh.matrixAutoUpdate=false
    scene.add(mesh)
    if(detail){geo.computeBoundingSphere();small.push(mesh)}
    delete batches[key]
  }
  const waterfront=quays(scene,islands,bridges,materials,random(437))
  return {houses,gardens,walks,canals,markets,trees,smoke,bridges,islands,towers,update(p){
    waterfront(p)
    for(const mesh of small)mesh.visible=mesh.geometry.boundingSphere.distanceToPoint(p)<220
  }}
}
