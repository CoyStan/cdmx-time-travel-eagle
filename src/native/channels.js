import {timberLanding,timberFenders} from './landing.js'
import {marsh} from './marsh.js'
import {random} from './math.js'
import {surf as S} from './materials.js'
import {SOLID,DETAIL,LIVE,EYE,MIRROR,NEAR,WORLD,DISTRICT,HIGHLANDS} from './scene.js'
const {min,max,abs,sin,cos,round,PI}=Math

// Banks are laid out in a tangent frame. The +Z axis of an exported
// waterfront module always points out into open water.
export function channels({scene,city,ground,mass,block,tree}){
  const {place,pack:{props:P}}=scene
  const bed=marsh(place),delta=random(877431)
  const rng=random(34471),R=(a,b)=>a+rng()*(b-a),pick=a=>a[rng()*a.length|0],chance=f=>rng()<f
  const mason=random(141741),section=(n=1)=>mason()*n|0
  city.landings=[]
  city.wharves=[]
  // The fishers' pier is at the measured quay of the north canal. Give
  // its real piles, ladder, crossbar and net the same native sweeps used
  // on the other timber landings, leaving the rowing channel clear.
  if(scene.pack.models.canal_pier0||scene.pack.shoreline){
    const c=ground.cover
    c.block(-220.866,-.147,-336.869,3.02,.922,1.29,0,'wall')
    for(const x of [-222.18,-219.51])for(const z of [-336.33,-337.424])c.post(x,-.21,z,.092,1.411)
    for(const x of [-221.686,-221.063])c.post(x,.71,-337.61,.047,1.12)
    c.block(-221.36,.77,-337.636,.706,1.04,.393,0,'post')
    for(const [x,z,top] of [[-222.08,-336.52,1.198],[-219.33,-336.892,.941],[-212.55,-337.512,2.49],[-210.204,-337.618,2.78]]){
      c.post(x,-.33,z,.052,top+.33)
    }
    c.block(-211.34,.67,-337.425,2.349,1.588,.126,.043,'cloth')
  }
  const plaster=[0xf3e2ca,0xd6b086,0xf6eed9,0xeac997]
  const accents=[0xa44934,0xb36238,0x8e3b24,0x984531,0x267677]
  function shore(x,z,angle,length,major=false,grove=true){
    const c=round(cos(angle)),s=round(sin(angle))
    const p=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
    const prop=(model,u,v,y=0,w=1,h=1,d=1,tint=0xffffff,far=112,mask=DETAIL)=>{
      place(model,...[p(u,v)[0],y,p(u,v)[1]],angle,w,h,d,tint,far,mask)
    }
    const dist=(u,v,h=0)=>[...p(u,v),h]
    const modules=max(1,round(length/6))
    const width=length/modules
    const bulky=major||chance(.43)
    for(let i=0;i<modules;i++){
      const u=(i+.5)*width-length*.5
      const [xx,zz]=p(u,-.13)
      const onAxis=abs(xx)<14&&zz>125&&zz<451
      const bridge=city.bridges.some(b=>(xx-b.x)**2+(zz-b.z)**2<(b.span*.5+2.77)**2)
      const atEnd=i===0||i===modules-1
      const wet=chance(.59)
      const dark=pick([0x989589,0xb3a899,0xc8b7a3,0xbda48b,0xc2b2a6])
      mass(S.basalt,dark,xx,1.344,zz,width,.337,.512,{yaw:angle,mask:DETAIL,far:265})
      const old=rng()*3|0,hue=pick([0xe9e8e2,0xe1d8cf,0xe0dfd1,0xfff3df])
      const formal=major||mason()<.37
      const worn=old+(formal?0:3)
      prop('faced'+worn,u,.015,0,width/6,1,.91+.32*mason(),hue,major?149:89,LIVE)
      const physical=(v,hh,w,d,kind='wall',du=0)=>{
        const [a,b]=p(u+du,v)
        ground.cover.block(a,-.21,b,w,.21+hh,d,angle,kind)
      }
      physical(.086,1.65,width,.42)
      const landing=!atEnd&&!bridge&&(onAxis?chance(.27):chance(major?.26:.084))
      if(landing){
        const carved=(major||mason()<.25)&&mason()<.736
        if(carved){
          prop('embark',u,0,0,1,1,1,0xfff6e9,196)
          for(let j=0;j<7;j++)physical(.217+j*.381,1.681-.229*j,3.81,.406)
          for(const side of [-1,1]){
            for(let k=0;k<5;k++)physical((k+.5)*.514,1.87-.304*k,.67,.536,'wall',side*2.066)
            physical(2.63,1.45,.22,.25,'post',side*2.038)
          }
        }else{
          prop('Steps',u,0,0,1,1,1,0xf2dfca,153)
          const [x0,z0]=p(u,0)
          timberLanding(ground.cover,x0,0,z0,angle)
        }
        const [ax,az]=p(u,0)
        city.landings.push([ax,az,angle,carved])
        if(chance(.71)){
          prop(P.jars,u-1.13,carved?1.39:.95,carved?.986:.586,.74,.78,.75,0xcf803c,71,LIVE)
          const [bx,bz]=p(u+.77,carved?1.401:1.13)
          if(chance(.69))city.standing.push([bx,carved?.994:.59,bz,angle+.4,2])
        }
      }else if(bulky&&chance(.6)){
        const type=section(5)
        const scale=R(.79,1.23)
        prop(type===4?'Fenders':'piles'+type,u,.086,0,width/6,scale,1,0xe7d6c9,111)
        if(type===4){
          const [x0,z0]=p(u,.086)
          timberFenders(ground.cover,x0,0,z0,angle,width/6,scale)
        }else if(type!==3)physical(.367,[1.24,.97,.891][type]*scale,width*.893,.252)
      }
      if(!bridge&&!landing&&!atEnd&&grove&&chance(major?.39:.268)){
        const [a,b]=p(u+R(-.48,.48),-R(.87,1.36))
        const key=chance(.46)?1:0
        const h=R(4.8,10.5)*(key?1.19:1)
        tree(a,b,h,key)
        if(chance(.667)){
          const [tx,tz]=p(u-1.2,-.78)
          const soil=scene.pack.models.bankSoil?'bankSoil':'box'
          mass(S.earth,0x907854,tx,1.599,tz,3.74,.115,1.25,{shape:soil,yaw:angle,far:172,mask:DETAIL})
          place('maguey',tx,1.66,tz,rng()*5,.78,1.08,.88,0xffefe4,86,LIVE)
        }
      }
      if(!bridge&&wet&&chance(landing?.25:.48)){
        const at=u+(landing?2.14:R(-1.91,1.68))
        const n=2+round(rng()*4)
        for(let k=0;k<n;k++){
          const [a,b]=p(at+R(-.69,.69),R(.41,.879))
          const height=R(.41,1.64)
          bed.rush(a,-.037,b,R(-PI,PI),R(.42,1.087),height,R(.45,.78))
          rng()
        }
        for(let j=0;j<9;j++){
          const [a,b]=p(at+R(-1.26,1.29),R(.51,1.84)),size=R(.069,.197)
          // Keep this stream independent of the variation inside each patch.
          rng();rng();rng()
          if(j===0||j===4&&size>.103||j===8&&size<.097)bed.surface(a,b,angle)
        }
      }
      if(!landing&&!bridge&&wet&&delta()<(onAxis?.69:.183)){
        const at=u+(delta()-.5)*3.77
        for(let j=0;j<5;j++){
          const [a,b]=p(at+(delta()-.5)*2.46,.452+delta()*.477)
          const rad=.46+.477*delta()
          bed.rush(a,-.051,b,delta()*6.28,rad,.36+delta()*.58,rad)
        }
        const [a,b]=p(at,.926+delta()*.596)
        bed.surface(a,b,angle,true)
      }
      if(onAxis&&!bridge){
        const goods=chance(.46)?'basket':chance(.52)?'agave':null
        city.wharves.push({p:p(u,0),angle,goods,landing,width})
        if(chance(.27))city.standing.push([xx,1.679,zz,angle+R(-.78,.78),0])
      }
      if(!landing&&chance(.47)){
        for(let j=0;j<6;j++){
          const [a,b]=p(u+R(-2.17,2.23),R(.09,.446))
          const r=R(.159,.48)
          mass(S.basalt,dark,a,-.162,b,r,R(.179,.401),r*1.17,{shape:'basalt',far:70,mask:LIVE,yaw:angle+rng()})
        }
      }
    }
  }
  function bridge(x,z,span,rot,boards=1){
    const angle=rot?PI*.5:0
    const edge=(boards-1)*1.618
    city.bridges.push({x,z,span,rot,edge})
    const point=(u,v=0)=>[x+(rot?v:u),z+(rot?u:v)]
    function beam(u,v,yy,w,h,d,tint=0xe6c195){
      const [a,b]=point(u,v)
      mass(S.timber,tint,a,yy,b,w,h,d,{yaw:angle,ao:.84})
    }
    // The close range mesh is Blender's pegged span with rope bindings.
    for(let i=0;i<boards;i++){
      const [a,b]=point(0,i*3.236-edge)
      place('Span',a,0,b,angle,span/16,1,1,i%2?0xd9c2a0:0xf1debf,197,LIVE|DISTRICT)
    }
    beam(0,0,3.016,span,.357,3.317+edge*2,0xb49874)
    const margin=1.89+edge
    for(const s of [-1,1]){
      for(let i=0;i<9;i++)beam(s*(span*.5+.19+i*.417),0,3.12-.198*i,.441,.261,3.51+edge*2)
      const [a,b]=point(s*(span*.5+1.1))
      for(let i=0;i<3;i++){
        const [tx,tz]=point(s*(span*.5+.53+i*1.24))
        ground.add(tx-(rot?margin:.62),tz-(rot?.62:margin),tx+(rot?margin:.62),tz+(rot?.62:margin),3.39-.58*i)
      }
      for(const v of [-1.51-edge,1.51+edge]){
        const [tx,tz]=point(span*.391*s,v)
        mass(S.timber,0xb59466,tx,-.31,tz,.37,4.62,.37,{shape:'stake',mask:boards>1?SOLID|HIGHLANDS:SOLID})
      }
    }
  }
  function garden(x,z,w,d,y){
    const type=(rng()*3)|0
    const kind=['Maize','Squash','Amaranth'][type]
    const color=pick([[0x6d7a2f,0x859138,0x888f31,0xa08e28],[0x527238,0x4f6e25,0x62733b],[0x687830,0xa48241,0x938d39]][type])
    const nx=max(1,round(w/1.58)),nz=max(1,round(d/2.75))
    const col=pick([0xbea977,0x8f7e5e,0x92794b,0x8d6b40])
    const rise=R(.08,.139)
    mass(S.earth,col,x,y-.002,z,w,rise,d,{mask:DETAIL,far:483,ao:.66})
    const h=R(.48,1.08)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const a=x+((i+.5)/nx-.5)*w,b=z+((j+.5)/nz-.5)*d
      const angle=(chance(.5)?PI:0)+R(-.148,.148)
      const H=h*R(.836,1.184)
      // The high-detail gardens have their own variegation. Retain a
      // common seasonal tint, planting orientation and skyline envelope.
      const enhanced=scene.pack.models['bank_'+kind]
      const flush=enhanced?[.655+(color>>16)*.00294,.648+((color>>8)&255)*.00238,.854+(color&255)*.00302]:color
      place(kind+0,a,y+rise-.034,b,angle,w/nx/1.54,H,d/nz/2.71,color,237,DETAIL,78)
      place(enhanced?'bank_'+kind:kind+1,a,y+rise-.034,b,angle,w/nx/1.54,H,d/nz/2.71,flush,78,LIVE)
    }
  }
  function farm(x,z,w,d){
    const n=max(1,round(w/8.63)),m=max(1,round(d/36.18))
    for(let i=0;i<n;i++){
      const a=x-w*.5+(i+.5)*w/n,width=min(8,w/n-R(1.08,2.68))
      if(width<2)continue
      for(let j=0;j<m;j++){
        const b=z-d*.5+(j+.5)*d/m+R(-.6,.6)
        const depth=d/m-R(2.11,5.83),height=R(.36,.71)
        if(depth<6||chance(.085))continue
        block(a,b,width,depth,height,S.earth,pick([0x98845f,0x889157,0xb09e65,0xd4ba8b]),true)
        const columns=max(1,round(width/1.935)),ww=(width-.661)/columns
        for(let k=0;k<columns;k++){
          const cx=a+(k+.5-columns*.5)*ww
          const segments=chance(.57)?2:3
          for(let q=0;q<segments;q++){
            const dz=(depth-1.158)/segments,cz=b+(q+.5-segments*.5)*dz
            if(chance(.84))garden(cx,cz,ww-.185,dz-.29,height)
          }
        }
        for(let k=0;k<round(depth/6);k++) {
          const s=chance(.5)?1:-1
          const tx=a+s*(width/2-.24),tz=b+R(-.45,.45)*depth
          if(chance(.62))tree(tx,tz,R(4.36,12.6),1,height)
          else bed.rush(tx,height-.1,tz,rng()*4,1,1,1)
        }
        for(const s of [-1,1]){
          const tx=a+s*(width/2+.04)
          for(let k=-depth*.5+.4;k<depth*.5;k+=R(.38,1.28)){
            mass(S.timber,0xb49871,tx,-.13,b+k,R(.061,.133),height+R(.11,.47),.12,{shape:'stake',far:63,mask:LIVE,yaw:rng()})
          }
        }
      }
    }
  }
  return {bridge,shore,garden,farm}
}
