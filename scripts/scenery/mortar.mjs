// Hydraulic lime and walk-out. The setting bed knits the protruding
// stones to the existing house plinth. The arris is chipped, faces
// slough into a local fan of soil, shards and windfall at paving level.
// One deterministic cross section is used by all levels of detail.
import {colors} from './workshop.mjs'
import {surf as S} from '../../src/native/materials.js'
const {min,max,ceil,sin,cos,PI,abs,sqrt,pow,exp}=Math
const tau=PI*2
const stone=[0xada39a,0xe0cec0,0xf0dab5,0xa89881,0xaea393,0xe0d5bc]
const earth=[0xd7b285,0xd5b299,0x998668,0xd2b193,0xc2b79d]
const fragments=[0x625b49,0x654d38,0x8a6e49,0x88593d,0x937c61,0x857151,0x724c33,0x745945,0xbbad84]
export function bed(g,lod,w,h,seed){
  const {r,pick}=colors(seed+1333459),offset=r(.0,184.)
  const lime=pick(stone),soil=pick(earth)
  const line=ceil(w*5.)
  const cut=lod===0?ceil(line*1.64):lod===1?ceil(line*.59):ceil(line/4)
  // Keep the base at 0.005 in local space (1.6 m above the water).
  // Outside the irregular feather edge, the old paving remains visible.
  const layer=x=>{
    const wave=.5+.256*cos(3.94*x+offset)+.192*sin(6.979*x+2.*offset)+.14*cos(13.445*x+offset)
    const pull=pow(min(1.,max(0.,wave)),2.)
    return {far:.100+.204*pull,high:.032+.034*pull,mass:pull}
  }
  g.sheet(cut,lod===0?4:2,(u,v)=>{
    const x=w*(u-.5),y=v*(h-.012)-.002
    const scar=sin(x*11.+offset+7.12*v)*cos(x*19.+4.446*v-offset)*.62+.38*cos(x*7.-v*11.97)
    const z=.0165+.0068*scar
    const wash=.677+.18*scar+.184*v-.127*exp(-v*3.)
    return [[x,y+.007*scar*v,z],[x*.88,offset-y*.77],wash]
  },S.crust,lime)
  if(lod>1)return
  g.sheet(cut,3,(u,v)=>{
    const x=w*(u-.5),p=layer(x)
    const grain=.7*cos(x*23.3-offset+v*2.47)+.3*sin(x*39.7+v*7.)
    const z=.009*v+p.far*(1.-v)*(.97+.187*grain)
    const y=-.006+(p.high+.01)*v*v+.0351*grain*v*(1.-v)
    return [[x,y,z],[x*1.142,offset-z*1.28],.989+grain*.246-.47*v]
  },S.silt,soil)
  const chips=colors(seed+214743)
  const n=ceil(w*2.71)
  // Loose scales in clusters including the largest at middle LOD.
  for(let j=0;j<n;j++){
    const c=colors(chips.rng()*4000000|0)
    const cx=c.r(-.475,.475)*w,p=layer(cx)
    const rep=c.r(.5,3.99)+2*p.mass
    for(let k=0;k<rep;k++){
      const x=cx+c.r(-.119,.119)
      const reach=k===0?.09:.214
      const z=p.far*.631+c.r(.007,reach),a=c.r(-PI,PI)
      const sx=k===0?c.r(.011,.039):c.r(.005,.016)
      const sy=sx*c.r(.32,.669)
      const sz=sx*c.r(.528,1.29)
      const y=.004+(z<p.far?p.high*(1-z/p.far)**2:0.)
      const tint=c.pick(fragments),shade=c.r(.58,1.127)
      const sides=5,low=[],cap=[]
      const slope=c.r(-.421,.441)
      const turn=c.r(-.393,.428)
      for(let i=0;i<sides;i++){
        const angle=a+i*tau/sides,extent=c.r(.78,1.134)
        const u=cos(angle),v=sin(angle)
        low.push([x+u*sx*extent,y-sy*c.r(.127,.51),z+v*sz*extent])
        const t=c.r(.17,.767)
        cap.push([x+sx*(u*t+turn), y+sy*(.721+slope*u+c.r(-.187,.166)), z+v*sz*t])
      }
      if(lod!==0&&sx<.018)continue
      const top=c.pick([S.plain,S.plain,S.porphyry])
      const light=top===S.plain?shade:2.13*shade
      function stone(q,v){
        const uv=q.map(([a,b,d])=>[.729+a*2.312+b,.721+d*1.821+b])
        g.panel(q,top,tint,uv,v.map(k=>light*k))
      }
      for(let i=0;i<sides;i++){
        const j=(i+1)%sides
        stone([low[j],low[i],cap[i],cap[j]],[.32,.271,.879,.916])
        if(i>0&&j>0)stone([cap[j],cap[i],cap[0]],[1.039,.883,1.07])
      }
    }
  }
  growth(g,lod,w,h,seed,layer)
}

// Small herbs can find moisture in the mortar without making an entire
// street lush. Each crown has folded blades, dried leaves and bud spikes.
function growth(g,lod,w,h,seed,layer){
  const {r,pick,chance}=colors(seed+27741)
  const n=r(.24,.69)*w
  for(let j=0;j<n;j++){
    const x=r(-.459,.459)*w
    const p=layer(x)
    if(p.mass<.055&&chance(.64))continue
    const v=r(.10,.59),center=.036+p.far*v
    const height=r(.037,.183)*(.55+sqrt(p.mass)*.58)
    const long=chance(.42)
    const tint=pick([0x586222,0x93914b,0x979f56,0x6c8029,0x617134,0x9f803c,0x7c7c48])
    const leaves=r(6,18)
    const start=r(0,tau)
    for(let k=0;k<leaves;k++){
      const a=k*2.399+start,c=cos(a),s=sin(a)
      const dy=r(.64,1.23)*height
      const y=.004,flat=r(.17,.85),bend=r(.22,1.05)
      const base=x+r(-.025,.025),u=center+.008*abs(s)
      const reach=sin(a+.615)*flat*dy
      const width=dy*(long?r(.009,.056):r(.048,.131))
      const stem=r(.47,.83)
      const dead=chance(.2)
      const colour=dead?pick([0xac8143,0x836132,0xb68a63]):tint
      if(lod>0&&(k>7||dy<.063||width<.003))continue
      const sec=lod>0?2:4
      g.sheet(lod>0?1:2,sec,(i,t)=>{
        const b=2*i-1,span=width*(.054+sin(t*3.1)*(.837+.373*t))
        const fold=span*(1-abs(b))*.47
        const horizontal=dy*flat*(.29*t+.733*t*t)
        const turn=reach*t*t*.39
        return [[base+c*horizontal+s*(b*span+turn), y+t*dy*(1.-bend*t*t*.613)+fold+span*b*.346, max(.039,u+s*horizontal-c*(b*span+turn))], [i,t],stem*(.167+1.398*t)+.223*(1-abs(b))]
      },S.plain,colour)
    }
  }
}
