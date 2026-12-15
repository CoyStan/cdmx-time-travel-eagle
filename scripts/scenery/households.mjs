// Low household work on the roofs. A drying bed is one object from
// street level to the wide view. Keep shape, arrangement, orientation
// and the two main patches of colour across all three drawings.
import {offset,unit,tau,colors} from './workshop.mjs'
import {mat} from './hearths.mjs'
import {ceramic,basket,ring} from './vessels.mjs'
import {cob,chile} from './goods.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {SOLID} from '../../src/native/scene.js'
const {PI,sin,cos,min,max,pow,hypot,abs,sqrt}=Math
const dried=[0xb32717,0xea4018,0x962013,0x981106,0xd03909,0xaf1115,0xe46914]
const corn=[0xe9a333,0xe9a84a,0xf4ce67,0xd0842c,0xf5d78d,0xf5e7c6,0xedc656]
const cane=[0xd9b575,0xffe6a9,0xc49853,0xba925d,0xa9824c]
const herb=[0x547023,0x7f8d37,0x425817,0x7a862d,0x4b6522,0x89a036]

function mound(g,x,y,z,W,H,D,tint,level){
  const n=level===2?5:9
  let last
  const center=g.point([x,y+H,z],[.13,1,.27],[0,0],S.plain,tint,1.117)
  for(let j=0;j<=n;j++){
    const a=tau*j/n,dx=cos(a),dz=sin(a)
    const k=g.point([x+dx*W,y,z+dz*D],unit([dx,.51,dz]),[dx,dz],S.plain,tint,.731+.12*sin(4*a))
    if(j)g.index.push(center,k,last)
    last=k
  }
}

function drying(g,level,red,seed){
  const plan=colors(seed)
  const {r,pick}=plan
  const pattern=red?dried:corn
  const colour=pick(cane)
  if(level===0)mat(g,[0,-.002,0],2.231,1.323,0)
  else g.sheet(level===2?2:6,level===2?1:4,(u,v)=>[
    [(u-.5)*2.231,.021+.017*Math.pow(abs(2*u-1),3),(v-.5)*1.323],
    [u*3,1.76*v],.91+.1*cos(u*10)],S.plait,colour,true)
  // Open baskets lean towards a bed of loose peppers or maize.
  const baskets=[[.834,.319,.213,.15],[.699,-.249,.181,.122]]
  for(const [x,z,rad,h] of baskets){
    const fill=pick(pattern)
    if(level===0){
      basket(g,[x,.018,z],rad,h,false,false)
      for(let i=0;i<14;i++){
        const t=tau*i/14,dist=g.r(.016,rad*.767)
        const q=[x+dist*cos(t),h+.017+.076*(1.-dist/rad),z+dist*sin(t)]
        if(red)chile(g,q,[-cos(t),-.041,-sin(t)],.112,g.pick(pattern))
        else cob(g,q,[-cos(t),.2,-sin(t)],.126,.028,g.pick(corn),false)
      }
    }else{
      if(level===1)g.tube([[x,.012,z,rad*.79],[x,h*.79,z,rad],[x,h+.019,z,rad]],9,S.plait,colour,{repeat:2.37})
      mound(g,x,level===2?.028:h+.013,z,rad,level===2?h+.084:.087,rad,fill,level)
    }
  }
  for(let row=0;row<3;row++){
    const n=red?22:14
    const z=.349*(row-1)+r(-.031,.031)
    const tint=pick(pattern)
    const shift=r(-.071,.04)
    const x0=-.928+shift,x1=.324+(row===0?-.087:0)
    const start=r(.16,.196)
    if(level===2){
      g.sheet(3,1,(u,v)=>[[x0+u*(x1-x0),.049+.037*sin(2.93*u),z+(2*v-1)*start],
        [u,v],.808+.24*cos(u*10.47)],S.plain,tint,true)
      continue
    }
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,xx=x0+t*(x1-x0)+r(-.024,.021)
      const phi=r(-.292,.346)+sin(t*15)*.071
      const len=r(.194,.293),dy=r(.038,.063)
      const c=pick(pattern)
      const start=[xx,.052,z-.49*len+r(-.044,.047)]
      const axis=[sin(phi),r(-.052,.082),cos(phi)]
      if(!level){
        if(!red)cob(g,start,axis,len,dy*.776,c,i%5===2)
        else{
          chile(g,start,axis,.74*len,c)
          const top=offset(start,axis,len)
          chile(g,[top[0]+.021,.094,top[2]],[-axis[0],-.114,-axis[2]],.61*len,g.pick(pattern))
        }
      }else{
        const end=offset(start,axis,len)
        const left=[xx-.045,.042,start[2]],right=[xx+.037,.054,start[2]]
        g.panel([left,[end[0]-.036,.079,end[2]],[end[0]+.042,.073,end[2]],right],
          S.plain,c,[[0,0],[0,1],[1,1],[1,0]],[.613,1,.991,.817])
      }
    }
  }
}

// Warp threads shorten at the corners. Along the crown the cloth is
// pinned by a cord. Both hemlines move with the flight's wind field.
function drape(g,level,style){
  const count=style===2?2:1
  const width=style===2?.811:style===1?1.291:1.672
  const drop=style===1?1.021:.756
  for(let panel=0;panel<count;panel++){
    const seed=style*3.33+panel*4.3+.226
    const bolt=(style+panel)%4
    const center=count===1?0:(panel-.5)*.891
    // Parameterise by length along the cloth. Explicit fold samples
    // keep the shaded turn over the lip even at the remote level.
    const rows=level===0?[-.42,-.31,-.207,-.171,-.131,-.067,0,.05,.127,.157,.208,.263,.348,.449,.58,.673,.768,.878,.962,1]:
      level===1?[-.42,-.171,-.12,.096,.156,.266,.59,.879,1]:[-.226,-.121,.096,.177,1]
    function profile(u,t){
      const side=Math.sign(t),hang=max(0,(abs(t)-.147)/(side>0?.853:.273))
      const a=u-.5
      const billow=sin(u*24+seed-.313*hang)+.477*sin(57*u+.543*hang)+.267*cos(81*u+1.3*hang)
      const hem=pow(abs(u*2-1),7)
      const length=side>0?drop*(.977+.114*sin(seed)+.093*a):.267
      const curl=sin(2.3*hang+11*u+seed)
      const reach=hang*(.071+.061*billow+.051*curl)
      const cap=1.-min(1,max(0,(abs(t)-.101)/.051))
      const z=side*(min(abs(t),.169)+.012*billow+.017*hem+reach)
      const wave=.018*sin(7*u+seed)+.026*curl*hang
      const y=.028+.016*cap+.012*billow*cap+wave-length*hang-.021*hem
      const x=center+a*width+.053*curl*hang+.026*hang*sin(7*hang+27*u)
      const s=.58*(1.-hang)*.372+.109*billow
      const value=.823+s+.066*cos(u*6.7+1.53*t)
      const color=panel===0?0xfffdf8:0xdfdfcb
      const uv=[u*.481+.151*panel,1.-.25*(bolt+.01+.98*(t+.42)/1.42)]
      return [[x,y,z],uv,value,color,.337*hang*hang,1]
    }
    const nx=level===2?5:level===1?17:47
    g.sheet(nx,rows.length-1,(u,v,i,j)=>profile(u,rows[j]),S.brocade,0xfff6ec,true)
    if(level===0){
      for(let j=0;j<39;j++){
        const u=(j+.5)/39,p=profile(u,1)[0]
        const l=g.r(.027,.082)
        const q=offset(p,[g.r(-.013,.013),-l,g.r(-.019,.023)])
        g.tube([[...p,.0044,.0042,.88,.337],[...q,.0026,.0021,.986,.343]],3,S.plain,j%7<3?0xe7ca9e:0x9d5a35)
      }
      for(const i of [0,1]){
        const line=rows.map(t=>{const a=profile(i,t);return [...a[0],.006,.006,1,a[4]]})
        g.tube(line,4,S.plain,0xdfb378)
      }
    }
  }
}

// Quenched clay jars, a short bough in water, low bowls for holding
// herbs. All of these rest inside the rim, below the normal perch line.
function herbs(g,level,type){
  const plan=colors(77762+type*1881)
  const n=type?3:4
  for(let i=0;i<n;i++){
    const x=(i-(n-1)*.5)*(type?.522:.41)+plan.r(-.016,.016)
    const z=plan.r(-.151,.117),r=plan.r(.151,.196),h=plan.r(.139,.214)
    const dye=plan.pick([0xc77c4b,0xb66133,0xda9c6b,0x9e5231])
    const kind=plan.chance(.57)
    const top=h+plan.r(.097,.196)
    if(level===0)ceramic(g,[x,0,z],r,h,2,kind?1:0,0,0xf3d7bb)
    else if(level===1)g.tube([[x,0,z,r*.73],[x,h*.47,z,r*.868],[x,h,z,r]],9,S.plain,dye,{end:true})
    else mound(g,x,0,z,r,h+.052,r,dye,level)
    if(level<2)mound(g,x,h-.045,z,r*.85,.039,r*.86,0x62472a,1)
    const leaves=colors(74433+i*57+type)
    if(level===2)mound(g,x,h*.67,z,r*1.277,top-h*.26,r*1.17,leaves.pick(herb),level)
    else{
      for(let k=0;k<(level?9:32);k++){
        const a=leaves.r(0,tau),s=sin(a),c=cos(a)
        const R=leaves.r(.093,.318),H=(top-h)*leaves.r(.513,1.142)
        const width=leaves.r(.023,.063)*(level?1.387:1)
        const phi=leaves.r(-.49,.49)
        const hue=leaves.pick(herb)
        g.sheet(level?1:3,level?2:6,(u,v)=>{
          const k=(2*u-1)*width*(.08+sin(pow(v,1.42)*3.14))
          const d=v*R
          const y=h-.042+v*H*(2.57-1.594*v)+abs(k)*.39+phi*k+.017*sin(9*v)
          return [[x+c*d+s*k,y,z+s*d-c*k],[u,v],.53+v*.67,hue,v*v*.231,1]
        },S.plain,hue)
      }
      if(!level&&type)for(let j=0;j<8;j++){
        const a=g.r(0,tau),R=g.r(.042,.147)
        const p=[x+cos(a)*R,top+.004+g.r(-.02,.056),z+sin(a)*R]
        g.beam([x,h-.039,z],p,.003,S.plain,0x62662a,3)
        for(let j=0;j<6;j++){
          const angle=tau*j/6
          const q=offset(p,[.021*cos(angle),.012,.021*sin(angle)])
          mound(g,...q,.021,.019,.021,j%2?0xda5919:0xffac28,2)
        }
      }
    }
  }
}
export function homeKits(pack){
  for(let i=0;i<2;i++){
    const seed=817816+771*i
    pack.kit('bed'+i,seed,(g,l)=>drying(g,l,!i,seed+3),{first:17,second:66,medium:0,remote:0,far:307,mask:SOLID})
    pack.kit('herb'+i,24839+573*i,(g,l)=>herbs(g,l,i),{first:17,second:61,medium:0,remote:0,far:242,behavior:role.plant})
  }
  for(let i=0;i<3;i++){
    pack.kit('fold'+i,27174+476*i,(g,l)=>drape(g,l,i),{first:22,second:92,medium:0,remote:0,far:352,mask:SOLID,behavior:role.awning})
  }
}
