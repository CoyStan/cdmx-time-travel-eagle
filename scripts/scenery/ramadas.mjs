// Original market sun shelters. Each support line, split cane and panel
// is modelled in 3D, with the poles seated in the street. Coordinates
// are shared with the physical roof and post tests.
import {workshop,mix,lerp,offset,tau} from './workshop.mjs'
import {role,surf as S} from '../../src/native/materials.js'
import {simplify} from '../people/wardrobe.mjs'
import {width as w,depth as d,edgeAt,sunshades} from '../../src/native/sunshades.js'
const {PI,sin,cos,pow,max,min,abs,sqrt}=Math
const beamColour=[0xf2cc95,0xf2c294,0xce9466,0xb79a70,0xd9a970,0xf8bd7c,0xd0af78]
const fibre=[0xe5ae68,0xbc7538,0xe6c49a,0xf0e3b6,0xfbd787]
const reedColour=[0xdcb56c,0xe9ba83,0xc19851,0xd0a269,0xf3d082,0xe5b477,0xcb9759,0xf1ce9b]
const dyed=[0xeee3c0,0xb96132,0xde9e47,0xbb482f,0x434343,0x497367,0xe6d9b2,0xf3cf97,0xfce1c0,0xeec486]
const hem=(row,u,v)=>[u,(row+.006+.988*v)/4]
const strip=(n,shape)=>Array.from({length:n+1},(_,i)=>shape(i/n,i))
const fall=t=>4*t*(1-t)
const knot=(g,p,axis,r,loops)=>{
  const turns=strip(loops*6,t=>{
    const a=t*tau*loops,h=(t-.5)*loops*.011
    const u=cos(a)*r,v=sin(a)*r
    return [...offset(p,axis===0?[h,v,u]:axis===1?[u,h,v]:[u,v,h]),.0078]
  })
  g.tube(turns,4,S.plait,g.pick(fibre),{repeat:1.93})
}
const bind=(g,path,size=.0091,colour=g.pick(fibre))=>g.tube(path.map(p=>[...p,size]),4,S.plait,colour,{repeat:4.1})
const shadeAt=(st,x,z,h=0)=>[x,edgeAt(st,x,z)+h,z]
function build(g,st){
  const {pick,r,chance,tube,beam,seat}=g
  const suspended=st.cover==='cord'
  for(const side of [-1,1]){
    const x=w*side
    for(const face of [-1,1]){
      const z=face*d
      const y=edgeAt(st,x,z)
      const radius=r(.047,.078),offX=r(-.068,.071),offZ=r(-.059,.061)
      const a=pick(beamColour)
      const base=offset([x,0,z],[offX,0,offZ])
      const stem=strip(6,t=>{
        const u=1-t
        const knot=1+.103*sin(t*14+x)
        return [x+offX*u+.017*sin(9*t)*u,y*t,z+offZ*u+.014*sin(6*t+z)*u,radius*(1.226-.451*t)*knot]
      })
      const extra=r(.136,.231)
      const tip=[x+r(-.028,.032),y+extra,z+r(-.021,.033)]
      tube([...stem,[...tip,radius*.576]],9,S.timber,a,{end:true,wrap:.38,facets:.079,twist:.12,repeat:.714})
      seat(base,1.34*radius,1.248)
      // Fork takes the weight of the rail. Broken stubs at the nodes
      // keep the silhouette different on all four poles.
      beam([x,y-.223,z],[x-side*.126,y+.071,z-face*.024],radius*.549,S.timber,a,6)
      if(chance(.7)){
        const u=r(.19,.69)
        beam(lerp(base,[x,y,z],u),[x+side*.085,y*u+.093,z+.067*face],radius*.412,S.timber,a,5)
      }
      const end=face*(d+st.lap+.107)
      const p=shadeAt(st,x,st.k,-.094),q=shadeAt(st,x,end,-.052)
      tube([[...p,.047],[...shadeAt(st,x,(st.k+end)*.5,-.109),.052],[...q,.043]],8,S.timber,pick(beamColour),{end:true,wrap:.352,repeat:1.298})
      if(chance(.661)){
        const delta=side*r(.426,.894)
        const top=shadeAt(st,x-delta,z,-.108)
        beam([x,y-r(.562,.82),z],top,.038,S.timber,pick(beamColour),7)
        knot(g,top,0,.061,2)
      }
      if(st.cover==='reed'||st.cover==='cotton'){
        const q=shadeAt(st,x,face*d,-.148)
        const a=shadeAt(st,x,st.k,-.116)
        beam(a,[x,q[1]-.318,z],.037,S.timber,pick(beamColour),6)
      }
      knot(g,[x,y-.159,z],1,.971*radius+.017,4)
      knot(g,lerp([x,y,z],tip,.721),1,.812*radius+.006,3)
      const turns=[[-.082,-.129,-.048],[-.048,.069,.016],[.018,.083,.037],[.079,-.104,.074],[.038,-.16,.015],[-.082,-.129,-.048]]
      bind(g,turns.map(([u,h,v])=>[x+side*u,y+h,z+face*v]),.012)
      bind(g,[[x+.052,y-.143,z],[x+.083,y-.319,z+.027],[x+.056,y-r(.373,.588),z+.106]],.008)
      if(face>0)knot(g,lerp(base,[x,y,z],.079),1,1.342*radius,4)
    }
    const cut=shadeAt(st,x,st.k)
    knot(g,[x,cut[1]-.075,st.k],2,.069,3)
    if(chance(.671)){
      // Triangulate the end rather than leave a floating ridge board.
      const h=.491*edgeAt(st,x,d)+.509*edgeAt(st,x,-d)-.193
      beam([x,edgeAt(st,x,d)-.21,d],[x,edgeAt(st,x,-d)-.179,-d],.038,S.timber,pick(beamColour),7)
      if(cut[1]-h>.132)beam([x,h-.04,st.k],[x,cut[1]-.081,st.k],.051,S.timber,pick(beamColour),7)
    }
  }
  for(const z of [-d,st.k,d]){
    const rope=suspended&&z!==st.k
    const radius=rope?.021:z===st.k?.066:.046
    const path=strip(14,t=>{
      const x=(t-.5)*(w+.172)*2
      return [...shadeAt(st,x,z,-radius-.015),radius*(1+.091*cos(t*12+z))]
    })
    tube(path,8,rope?S.plait:S.timber,pick(rope?fibre:beamColour),{end:true,wrap:.42,repeat:1.321})
    for(const x of [-w+.091,w-.091])knot(g,shadeAt(st,x,z,-radius-.025),0,radius+.008,3)
  }
  // A low rail for the tied maize, dried peppers or lengths of cloth.
  // Its two ends are on the inside faces of the support posts.
  for(const edge of [-1,1])beam([w*edge,2.169,-d],[w*edge,2.135,-d+.285],.026,S.timber,pick(beamColour),7)
  beam([-w,2.161,-d+.147],[w,2.167,-d+.147],.037,S.timber,pick(beamColour))
}

// Tension the canvas at the ties, then let the skirt fall over the pole.
// Sewn lengths share their boundary so they move together under load.
function fabric(g,st){
  const {pick,r,sheet,chance}=g
  const id=st.id,style=st.cover,drop=style==='open'?.074:style==='cord'?.29:.188
  const width=w+.086
  const count=style==='cotton'?3:style==='cord'?2:4
  const rnd=r(.1,6.28)
  const panels=Array.from({length:count},(_,i)=>({
    light:r(.873,1.042),border:pick([0,0,1,2,3]),patch:i===1&&(style==='cloth'||style==='cotton'),
    hue:pick([0xe0ae66,0xc26548,0xa03626,0xe7b965])
  }))
  const ties=id===0?3:pick([4,5,6])
  for(const side of [-1,1]){
    const back=side===-1
    const tip=side*(d+st.lap)
    const profile=(u,v)=>{
      const x=(u-.5)*2*width
      const slack=sin(PI*u),wet=sin(PI*v)
      const fold=sin(10.379*x+v*3.49+rnd)+.481*cos(17.*x-5*v)
      const bow=sin(5.622*x+v*2.48+id)
      const ridge=cos(u*ties*tau+v*.427)
      const knot=1.-pow(.5+.5*ridge,4)
      const corner=pow(abs(2.*u-1.),3)
      const sag=(drop*(.55+.45*slack)-.029*bow-.016*fold)*wet*(1.-corner)
      const turn=min(1,max(0,(v-.784)/.216))
      const x0=x+slack*wet*.032*sin(rnd+v*2.721)
      const z=mix(st.k,tip,v)+side*turn*(.039*bow-.087*knot-.054*corner)
      const y=edgeAt(st,x0,z)+.066-sag+.0196*fold*(.39+.61*wet)-.038*knot*turn
      return [x0,y,z]
    }
    for(let k=0;k<count;k++){
      const panel=panels[k]
      const p=(u,v)=>profile((k+u)/count,v)
      sheet(17,14,(u,v)=>{
        const light=panel.light*(.956-.116*(1-v)-.041*pow(abs(u*2-1),9)+.049*cos(5*u-7*v))
        const pressure=fall((k+u)/count)*(.24*fall(v)+.031*v)
        const tint=panel.patch?panel.hue:0xf4e9d1
        const length=abs(tip-st.k)
        const fill=min(.916,length*.491)
        const period=(2*width/count)*.25*fill/length
        const chart=hem(panel.border,(k+u)*period,back?.007+(1-v)*fill:.993-(1-v)*fill)
        return [p(u,v),chart,light,tint,pressure,panel.patch?0:1]
      },S.brocade,0xffffff,!back)
      if(k){
        // A turned under seam bridging the two lengths.
        sheet(2,20,(u,v)=>{
          const i=(k+.022*(u-.5))/count
          const q=profile(i,v)
          q[1]+=.006+.004*sin(u*PI)
          return [q,[u*.194,v*.88],.641,0xe1c592,fall(i)*(.24*fall(v)+.031*v),1]
        },S.loom,0xd7b891,!back)
      }
    }
    // A hanging valance made from the same panel. The corners are
    // caught at the lashing, so the middle stretches unevenly.
    const height=(u,v)=>{
      const p=profile(u,1)
      const a=u*2*width
      const wind=sin(a*8.5+id+v*.75)
      const grip=.5+.5*cos(ties*tau*u)
      const t=.424+.468*sin(u*5.68+rnd)+.108*sin(u*24+rnd*1.678)
      const span=back&&style==='open'?.7:.233
      const curtain=style==='cotton'&&back?.728:0
      let y=.069+span*(.231+.681*t)+.08*sin(u*3+rnd)+curtain*u
      y+=.009*cos(166*u+id)+.013*sin(58*u+id)
      p[1]-=v*(.048+max(.034,y)*(.967-.417*grip))
      p[2]+=side*(.062*sin(v*PI)+v*(.016*sin(a*26-3*v)+.062*wind+.018*cos(a*58+v)))
      p[0]+=v*(.052*wind+.049*(.5-u))
      return p
    }
    if(!back||style!=='cord') {
      const border=pick([0,0,1,2])
      sheet(76,7,(u,v)=>{
        const p=height(u,v)
        const f=p[0]*3.73
        const light=.798+.137*v+.117*sin(f)
        return [p,hem(border,1.211*u,.788+.208*v),light,0xf3e0c8,.031*fall(u)+v*.462,1]
      },S.brocade,0xffffff,!back)
      sheet(66,2,(u,v)=>{
        const p=height(u,.871+.122*v)
        p[2]+=side*.009
        return [p,[u*3.,.76+.225*v],.84,0xf4d8ac,.031*fall(u)+(.871+.122*v)*.462,1]
      },S.loom,0xe4cba6,!back)
      const strands=style==='open'?71:style==='cloth'?124:21
      for(let j=0;j<strands;j++){
        const u=(j+r(.2,.8))/strands
        const len=r(.01,.072)*(.61+.49*pow(abs(2*u-1),2))
        const tint=pick([0xe1c58b,0xd6ba83,0xe2c994])
        const pt=height(u,1)
        const x=r(-.019,.019),z=r(-.027,.021)
        g.tube([[...pt,.0041,.004,.974,.457],
          [...offset(pt,[x,-len,z]),.0029,.002,.841,.457+len*.321]],3,S.plain,tint)
      }
    }
    for(let i=0;i<=ties;i++){
      const u=i/ties,[x,y,z]=profile(u,1)
      const till=shadeAt(st,x,d*side,-.041)
      bind(g,[[x,y-.026,z],[x,y+.012,z],[x,y+.013,z-.041*side],offset(till,[.027,.129,0]),
        offset(till,[.039,.017,-.063*side]),offset(till,[.018,-.057,0]),[x,y-.052,z]],.012)
      if(i===0||i===ties){
        const s=i===0?-1:1
        const post=shadeAt(st,w*s,d*side,.126)
        bind(g,[[x,y,z],post,offset(post,[-s*.057,-.039,-side*.048]),[x,y+.014,z]],.008)
      }
    }
    if(chance(.653)){
      // A reinforcing square over a split in a length of cotton.
      const u=r(.116,.884),v=r(.255,.681)
      const a=pick([0xe3c7a1,0xdac1a2,0xb48a69])
      sheet(7,5,(s,t)=>{
        const x=u+.071*(s-.5)+.013*(t-.5)
        const y=v+.176*(t-.5)-.012*(s-.5)
        const q=profile(x,y)
        q[1]+=.009+.004*cos(s*17+y*31)
        return [q,[s*.412,t*.44+.13],.81,a,fall(x)*(.24*fall(y)+.031*y),1]
      },S.loom,a,!back)
    }
  }
}

// Rush or cane shades. Parallel split stalks projected over a continuous
// bound mat. The skinny, broken ends cast their own moving shadows.
function rush(g,st){
  const {pick,r,sheet,tube,chance}=g
  const width=w+.077
  const raised=st.cover==='reed'
  const n=st.cover==='mat'?3:4
  const sections=Array.from({length:n},(_,i)=>({
    width:2*width/n,height:r(.038,.073)+i*.006,
    drift:r(-.095,.087),turn:r(-.059,.049),colour:pick(reedColour)
  }))
  for(const s of [-1,1]){
    const face=s>0
    for(let j=0;j<sections.length;j++){
      const {width:b,height:h,drift,turn,colour}=sections[j]
      const extent=s*(d+st.lap)
      const x0=j*b-width
      const shape=(u,v)=>{
        const x=x0+b*u-.014*u
        const bow=.041*fall(v)*(1.-.82*abs(x/width))
        const curl=.014*sin(16*x+st.id+v)*(.4+.64*v)
        const z=mix(st.k,extent,v)+v*(drift+turn*2*(u-.5))
        const y=edgeAt(st,x,z)+h-bow+curl+.016*u
        return [x,y,z]
      }
      sheet(11,8,(u,v)=>{
        const k=.943+.081*cos(u*50+st.id)
        const gain=[k*1.328,k*1.281,k*1.14]
        return [shape(u,v),[u*1.19,v*2.154],k,gain,.032*fall(v)]
      },S.plait,colour,face)
      // Exposed strips and ends. The lashings cross several at a time.
      const m=Math.round(b/.057)
      for(let i=0;i<m;i++){
        const u=(i+.42)/m
        const p=r(.009,.016),radius=b*.495/m
        const overlap=r(.012,.067)+(raised?.071:0)
        const tone=pick(reedColour)
        const lid=strip(7,(v,k)=>{
          const [x,y,z]=shape(u,v)
          return [x,y+p,z,p*r(.88,1.196),radius,r(.761,.993),.035*fall(v)]
        })
        const [x,y,z]=shape(u,1)
        const tip=[x+r(-.023,.019),y-r(.0,.034),z+s*overlap]
        lid.push([...tip,p*.693,radius*.814,1,.084])
        tube(lid,6,S.timber,tone,{up:[0,1,0],wrap:.188,repeat:r(.652,2.123),end:true})
        if(chance(.581)){
          const n=r(.037,.131)
          tube([[x,y,z,.004,.014,.69,.024],[...tip,.004,.012,.941,.079],
            [tip[0]+r(-.037,.036),tip[1]-n,tip[2]+s*.029,.002,.001,.78,.194]],3,S.plain,tone)
        }
      }
      for(const v of [.063,.471,.929]){
        const path=strip(22,(u,i)=>{
          const p=shape(u,v)
          p[1]+=.029+.009*sin(i*2.93)
          p[2]+=.011*sin(u*5+v)
          return p
        })
        bind(g,path,.012,pick(fibre))
      }
      if(j>0)g.beam(offset(shape(0,0),[0,-.064,0]),offset(shape(0,1),[0,-.062,0]),.037,S.timber,pick(beamColour))
    }
    if(!face)continue
    if(st.id===1||st.id===5){
      const pattern=pick([0,1,3])
      const x=st.id===1?-1.616:1.572
      const p=u=>shadeAt(st,x+(u-.5)*1.339,d)
      const phase=r(0,6.28)
      const corner=r(.296,.573)
      const dye=pick(dyed)
      sheet(27,8,(u,v)=>{
        const point=p(u)
        point[1]-=.056+v*(.091+.394*fall(u)+corner*abs(.73-u))
        point[2]+=.019+.081*v*cos(11*u+1.431*v+phase)+.031*sin(41*u-.61*v)
        return [point,hem(pattern,u*.573,v),.912-.09*pow(cos(u*19.7),4),dye,.617*v]
      },S.brocade,dye)
    }
  }
}
export function shadeMesh(id){
  const spec=sunshades[id]
  const g=workshop(71391+id*9971)
  build(g,spec)
  if(spec.fibre)rush(g,spec)
  else fabric(g,spec)
  return g.finish()
}
export function ramadas(mesh){
  for(const {id} of sunshades){
    const g=shadeMesh(id)
    const name='trade_shade'+id
    mesh(name,g,S.plain,role.awning)
    mesh(name+'_mid',simplify(g,2587),S.plain,role.awning)
    mesh(name+'_low',simplify(g,719),S.plain,role.awning)
    mesh(name+'_small',simplify(g,217,true),S.plain,role.awning)
  }
}
