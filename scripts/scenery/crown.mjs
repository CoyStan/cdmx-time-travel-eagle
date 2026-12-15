// A pair of battered, painted roof stages. Chamfered projecting
// mouldings throw real shade across the recesses. All four faces are
// continuous, so that a bank around either sanctuary reveals a return.
import {course} from './precinct.mjs'
import {workshop,mix,tau} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {min,cos,sin}=Math
const cream=0xefe4c9,lime=0xe2d3bb,weathered=0xd5c3a6,pink=0xd39677
const teal=0x357e94,indigo=0x223e50,oxblood=0x78241d,red=0xb04329
const amber=0xd89b49
function crown(north,far){
  const g=workshop(north?13491:28692)
  const ink=north?indigo:oxblood,dye=north?teal:red
  const belt=(y,w,h,d,c,edge=.05,slant=0,id=S.lime)=>course(g,0,y,0,w,h,d,c,id,edge,slant)
  belt(9.559,20.395,.207,17.269,ink,.043,-.071)
  belt(9.733,20.821,.302,17.574,lime,.047,-.082)
  belt(10.021,21.217,.177,17.936,dye,.028)
  belt(10.186,21.595,.254,18.142,weathered,.063)
  // The corners carry a raised border on both faces. A minimum
  // thickness persists under reduction, to avoid a jump at the cut.
  function storey(y,w,h,d,batter,upper){
    belt(y,w,h,d,cream,.093,batter)
    for(let side=0;side<4;side++){
      const c=[1,0,-1,0][side],s=[0,1,0,-1][side]
      const full=side%2?d:w, depth=side%2?w:d
      const row=side%2?(upper?9:11):(upper?12:14)
      const seed=g.r(-.94,.94)
      const half=full*.5-batter-.847
      const loc=(x,dy,r)=>{
        const f=depth*.5-dy*batter/h+r
        return [x*c+s*f,y+dy,-x*s+c*f]
      }
      // Sweep a moulding over the sloping wall with the same metric
      // scale in every direction. Slight colour drift in neighbouring
      // courses suggests successive applications of lime.
      function field(x0,x1,y0,y1,a,b,tint,id=S.lime,aLight=.93,bLight=.99){
        const phi=g.r()
        g.sheet(1,1,(u,v)=>{
          const x=mix(x0,x1,u),dy=mix(y0,y1,v)
          const f=loc(x,dy,mix(a,b,v))
          return [f,[seed+x*.235,phi+dy*.235],mix(aLight,bLight,v)]
        },id,tint)
      }
      function relief(x0,x1,y0,y1,deep,tint,edge=tint){
        field(x0,x1,y0,y1,deep,deep,tint)
        if(far)return
        field(x0,x1,y0,y0,.006,deep,edge,S.lime,.594,.84)
        field(x0,x1,y1,y1,deep,.006,edge)
        for(const sign of [-1,1]){
          const l=sign===1?x1:x0
          g.sheet(1,1,(u,v)=>{
            const r=(sign===1?1-u:u)*(deep+.013)-.013,dy=mix(y0,y1,v)
            return [loc(l,dy,r),[seed+r*.235,dy*.235],.75]
          },S.lime,edge)
        }
      }
      const ll=.541,hh=h-.527
      if(north){
        // The blue channels sit behind broad, almost white ribs.
        // Their footings are darker where water stains the pigment.
        const pitch=2*half/row
        field(-half-.28,half+.28,ll-.191,hh+.149,.023,.023,dye,S.lime,.6,1.)
        for(let i=0;i<=row;i++){
          const x=-half+pitch*i,r=pitch*.231
          relief(x-r,x+r,ll-.019,hh+.037,.122,cream,weathered)
          if(far||i===row)continue
          relief(x+r+.016,x+pitch-r-.017,ll,hh,.032,g.pick([teal,teal,0x266888,0x236983]),indigo)
          for(let j of [-1,1]){
            const k=x+pitch*.5+j*(pitch*.21)
            field(k-.022,k+.022,ll,hh,.04,.04,ink)
          }
          field(x+r,x+pitch-r,ll,ll+.224,.048,.048,ink)
          field(x+r,x+pitch-r,ll+.231,ll+.303,.048,.048,amber)
        }
      }else{
        const width=half+.221
        relief(-width,width,ll-.057,hh+.05,.088,red,oxblood)
        for(const j of [-1,1]){
          const x=j*width
          relief(x-.117,x+.117,ll-.075,hh+.048,.206,pink)
          if(!far)relief(x-.062,x+.062,ll-.093,hh+.055,.224,cream)
        }
        // Roundels in staggered ranks, with bevels and concave centres.
        const n=upper?4:5,delta=(hh-ll)/n,m=side%2?row+2:row+4
        const step=(width*2-.75)/m
        for(let j=0;j<n;j++)for(let i=0;i<m+(j%2?0:1);i++){
          const x=(i-m*.5+(j%2)*.5)*step+.023*sin(j+i*1.6)
          const dy=(j+.5)*delta+ll+.022*cos(i*2.+j)
          const radius=.374*min(step,delta)*(.976+.067*cos(i*4.134+j))
          const tint=g.pick([0xdbc8a8,0xd3baa3,0xd2c2ab,0xe4d6bc,0xd6c7ae])
          const phase=(j*47.43+i*8.976)
          const damage=.5+.5*cos(phase*8.192)
          // Shared rings preserve the silhouette and also the rounding
          // of the bevel. Fade radial wear toward the centre, otherwise
          // deformation would invert the last narrow triangles.
          const profile=far?[
            [1.01,.118,tint,.755],[.58,.151,tint,.897],[.48,.145,red,.91],[.001,.143,red,.887]
          ]:[
            [1.077,.067,oxblood,.47],[.997,.139,oxblood,.679],
            [.947,.159,pink,.739],[.874,.196,tint,.999],
            [.755,.195,tint,.932],[.599,.214,tint,1.051],
            [.522,.207,tint,.789],[.434,.15,oxblood,.66],
            [.316,.15,red,.825],[.001,.146,red,.806]
          ]
          g.sheet(far?8:16,profile.length-1,(u,v,vertex,row)=>{
            const [r,z,tone,bright]=profile[row]
            const k=u*tau,angle=phase+k
            const edge=.015*sin(4.*k+phase)+.018*cos(7.*k-phase)+.012*sin(3.*angle)
            const chip=damage*Math.pow(.5+.5*cos(angle),148)
            const rad=radius*r*(1.+edge-.051*chip)
            const px=x+cos(k)*rad,py=dy+sin(k)*rad
            const height=z+r*(.003*sin(5.*angle)-.028*chip)
            const normal=r<.35?[s*.967,.245,c*.967]:undefined
            return [loc(px,py,height),[px*.327,py*.327],bright*(1.-.167*chip*r),tone,0,0,normal]
          },S.carving,tint)
        }
      }
      for(const i of [-1,1]){
        const r=half+.298
        const x0=i===1?r:-r-.227
        relief(x0,x0+.227,ll-.158,hh+.199,.169,weathered)
        for(const q of [0,1]){
          const a=q===0?ll-.229:hh+.121
          relief(x0-.08,x0+.317,a,a+.167,.192,ink)
        }
      }
      for(const [l,t,b] of [[ll-.252,dye,.083],[ll-.195,weathered,.217],[hh,cream,.204],[hh+.164,ink,.076]]){
        relief(-half-.6,half+.6,l,l+b,.158,t)
      }
      if(!far){
        const nx=Math.round((half+.42)*1.71),dx=(half+.624)*2/nx
        for(let j=0;j<nx;j++){
          const x=(j-nx/2)*dx
          relief(x+.004,x+dx-.006,hh+.244,h-.009,.224,g.pick([weathered,cream,lime,lime]))
        }
      }
    }
  }
  storey(10.416,20.643,5.643,17.32,1.393,false)
  belt(16.028,18.028,.185,14.768,ink,.044,-.126)
  belt(16.192,18.438,.268,15.101,cream,.071,-.113)
  belt(16.435,18.793,.177,15.466,dye,.022)
  belt(16.591,18.948,.246,15.597,lime,.048)
  storey(16.817,18.274,4.847,14.9,1.173,true)
  belt(21.641,16.026,.217,12.71,ink,.037,-.128)
  belt(21.828,16.397,.329,13.037,dye,.066,-.17)
  belt(22.125,16.843,.144,13.48,cream,.022)
  belt(22.257,16.963,.174,13.588,ink,.026)
  belt(22.424,17.105,.241,13.796,lime,.051)
  // A slightly sunken plaster deck between the ridge stones.
  belt(22.658,15.86,.042,12.5,0xe9d4b5,0,0,S.paving)
  for(const s of [-1,1]){
    course(g,0,22.644,6.356*s,17.062,.264,.862,weathered,S.lime,.037)
    course(g,8.071*s,22.651,0,.898,.272,11.878,lime,S.lime,.042)
    if(far)continue
    for(let j=-5;j<=5;j++){
      const x=j*1.546
      course(g,x,22.902,s*6.345,1.521,.13,.907,g.pick([lime,cream,weathered]),S.basalt,.017)
    }
    for(let j=-3;j<=3;j++){
      const z=j*1.687
      course(g,s*8.059,22.906,z,.997,.138,1.677,g.pick([lime,cream,weathered]),S.basalt,.018)
    }
  }
  return g.finish()
}
export function crowns(mesh){
  for(const n of [0,1])for(const far of [0,1])mesh('coatl_crown'+n+far,crown(n===1,!!far),S.lime,role.carving)
}
