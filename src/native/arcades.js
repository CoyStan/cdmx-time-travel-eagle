// Local coordinates. The long axis u follows the street. Every frontage
// looks toward the central open-air bays, with the passage centred at v=0.
import {random,smooth} from './math.js'
import {surf as S} from './materials.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
import {workMat} from './terraces.js'
import {hangPanel} from './washline.js'
const {min,max,sin,round,sign,abs,floor,PI}=Math
// Outer court edges are dimensioned individually, in metres. Interrupt
// the rhythm for cross lanes, door thresholds, trees and existing ladders.
// Market, north/south, clear opening, far end, bays, roof, west room, hue.
export const galleries=[
  [0,-1,3.51,15.29,4,4.04,1,2],
  [0,1,6.61,19.52,4,3.977,0,2],
  [1,-1,2.51,19.42,6,4.14,1,0],
  [1,1,2.51,15.96,4,4.14,2,0],
  [2,-1,2.93,19.76,5,4.427,2,2],
  [2,1,2.81,19.72,6,4.127,1,0],
  [3,1,4.46,19.36,5,3.822,0,3],
  [4,-1,2.86,18.77,5,3.941,0,1],
  [4,1,2.91,15.77,4,3.941,1,1],
]
export function underPortico(city,x,z,angle,a){
  for(const [id,end,open,span] of galleries){
    if(!city.markets[id])continue
    const [u,v]=city.markets[id]
    if(abs(x-u-sign(u)*24.81)>.26||abs(sin(angle)+sign(u))>.01)continue
    const d=end*(z-v)
    if(d+a>open&&d-a<span)return true
  }
  return false
}
const dyes=[0x932f23,0xeee4cc,0xb77d3b,0xffda99,0x355f67,0xe6bf90,0xf2d691,0xb45235]
const light=[0xffe9cf,0xefe0c1,0xffeddf,0xffefda]
const bright=[0xb53b27,0x2c7674,0xb34929,0xd78736]
const timber=[0xaf845a,0x906644,0xb68659,0xa77659]
const base=1.615
// A passer can turn their shoulders between the supports. At a pier the
// useful width is narrower, so pairs move in file before the first post.
export function fitArcades(city,people){
  if(!city.portals)return
  const covered=[...city.portals,...city.wharfPassages||[]]
  for(const p of people){
    const l=p.lane
    if(!l||l.dx!==0||l.market||l.bridge||l.spans)continue
    if(l.halls===undefined){
      const bays=covered.filter(q=>abs(q.x-l.x)<.21&&
        q.z-q.width*.5<l.z+l.length+1.28&&q.z+q.width*.5>l.z-1.28)
      if(!bays.length){l.halls=null;continue}
      // A gap between two consecutive sections is only a few strides.
      // Stay in file until the pair has walked clear of both ends.
      const lo=min(...bays.map(a=>a.z-.5*a.width))
      const hi=max(...bays.map(a=>a.z+.5*a.width))
      l.halls={x:bays[0].x,lo,hi,reach:bays[0].reach??.657}
    }
    if(l.halls&&p.companion){
      const offset=sign(p.companion)
      p.phase+=offset*.668
    }
  }
}
export function file(p){
  const l=p.lane,h=l.halls
  const weight=smooth(4.816,.514,max(h.lo-p.z,p.z-h.hi))
  p.narrow=weight
  if(!weight)return
  const center=h.x
  const side=p.x-l.x
  const bend=min(1,abs(side)/max(.16,p.radius-abs(p.companion||0)))
  const walk=.457+.076*p.courage+(h.reach-.657)*.547
  p.x+=weight*(center+sign(side)*walk*bend-p.x)
  p.center=center
}

export function arcades(scene,city,ground,mass,person){
  if(!scene.pack.models.arcade_pier0)return
  city.portals=[]
  const {cover}=ground
  const {props:P}=scene.pack
  for(const [plan,[id,end,open,span,n,H,room,hue]] of galleries.entries()){
    const [X,Z]=city.markets[id]
    const side=sign(X),yaw=-side*PI*.5
    const rng=random(437+106981*plan)
    const r=(a,b)=>a+(b-a)*rng(),pick=a=>a[floor(a.length*rng())]
    const center=Z+end*(open+span)*.5
    const width=span-open,step=(width-.946)/n,w=step*n/2
    const loc=(u,v)=>[X+side*(22.608-v),center+side*u]
    const secret=end*side
    const main=pick(light),colour=bright[hue],beam=pick(timber)
    const object=(name,u,h,v,a,b,d,tint,far,mask=DETAIL,angle=0,low=0)=>{
      const [x,z]=loc(u,v)
      return scene.place(name,x,base+h,z,yaw+angle,a,b,d,tint,far,mask,low)
    }
    const mod=(name,u,h,v,a,b,d,tint=0xffffff,far=209,mask=DETAIL,angle=0)=>{
      const house=name.startsWith('dwelling_')
      const near=house?31:23,mid=house?'L':'1'
      const i=object(name+(house?'':'0'),u,h,v,a,b,d,tint,near,LIVE,angle)
      scene.commonBounds(i,object(name+mid,u,h,v,a,b,d,tint,far,mask,angle,near))
      return i
    }
    const bar=(layer,paint,u,h,v,a,b,d,far=316,mask=DETAIL,shape='hewn',ao=.68)=>{
      const [x,z]=loc(u,v)
      mass(layer,paint,x,base+h,z,a,b,d,{shape,yaw,far,mask,ao})
    }
    function stop(u,h,v,a,b,d,kind='wall'){
      const [x,z]=loc(u,v)
      const shape=cover.block(x,base+h,z,a,b,d,yaw,kind)
      ground.add(x-d*.5,z-a*.5,x+d*.5,z+a*.5,base+h+b,null,false)
      return shape
    }
    const workers=[]
    function actor(u,dy,v,angle,job,greets){
      const [x,z]=loc(u,v)
      const p=person(x,base+dy,z,yaw+angle,job>=5?2:job)
      p.job=job;p.gallery=plan
      workers.push(p)
      if(greets>=0)p.exchange={id:12000+plan*118+workers.length,yaw:yaw+angle,kind:greets}
      return p
    }
    function stock(u,h,v,k,item){
      const lot=item??pick([P.basket,P.agave,P.jars])
      object(lot,u,h,v,k,k,k,0xffffff,106,LIVE,r(-.74,.84))
      stop(u,h,v,k*.65,k*(lot===P.jars?.754:lot===P.agave?.994:.515),k*.631,'goods')
    }
    const unit=(H-.874)/3.031
    // Deep chamfered caps overlap the lintel. The rear supports are
    // narrower and may shift a little to either side of an opening.
    const rear=-1.326,front=1.281
    const out=[]
    const footing=(u,v)=>{
      const [x,z]=loc(u,v)
      let low=scene.grounding.clearance(x,base,z,.232)
      for(const o of cover.query(out,x,base,z,.74,-.008,2.87)){
        const a=abs((x-o.x)*o.c-(z-o.z)*o.s),b=abs((x-o.x)*o.s+(z-o.z)*o.c)
        const gap=Math.hypot(max(0,a-o.w),max(0,b-o.d))-.212
        low=min(low,gap)
      }
      return low
    }
    for(let i=0;i<=n;i++){
      const u=i*step-w
      const pier=room||hue!==1
      const scale=r(.957,1.033)
      mod(pier?'arcade_pier':'arcade_post',u,0,front,scale,unit,scale,pick(light),619,SOLID)
      const k=pier?.432:.268
      stop(u,0,front,k*scale,H-.846,k*scale,'post')
      stop(u,0,front,k*1.52,.221*unit,k*1.52,'post')
      if(pier)stop(u,2.796*unit,front,k*1.54,.251*unit,k*1.54,'post')
      let a=u,best=footing(u,rear)
      for(const delta of [0,.212,-.212,.421,-.421,.617,-.617,.888,-.888]){
        if(best>.046)break
        if(abs(delta+u)>w+.136)continue
        const m=footing(u+delta,rear)
        if(m>best){a=u+delta;best=m}
      }
      mod('arcade_post',a,0,rear,1,unit,1,0xfff4da,513,SOLID)
      stop(a,0,rear,.265,H-.85,.266,'post')
      stop(a,0,rear,.434,.244*unit,.434,'post')
    }
    for(const v of [rear,front]){
      bar(S.timber,beam,0,H-.901,v,width-.113,.334,.409,577,SOLID)
      stop(0,H-.901,v,width-.113,.334,.409)
    }
    const depth=3.432
    // One load of split poles and a course of reeds per bay, under
    // the compacted earth and lime deck. The ends project over the lane.
    for(let i=0;i<n;i++){
      const u=(i+.5)*step-w
      mod('arcade_floor',u,H-.576,0,step/2.93,1.,1.,pick(light),137)
      if((i+plan)%5===3||i===0){
        const width=r(.923,1.435),height=r(.631,1.209)
        const kind=pick([0,1,3])
        const id=mod('dwelling_drop'+kind,u,H-.638,1.54,width/1.17,height/1.94,1,pick(dyes),126)
        hangPanel(stop(u,H-.67-height,1.56,width,height,.124,'cloth'),id,kind)
      }else if((i*11+plan)%3!==0){
        const k=(i+plan)%2
        mod('arcade_strand'+k,u,H-.796,front+.112,step/2.48,r(.826,1.151),1,0xffffff,117)
      }
    }
    bar(S.lime,0xf7dbb5,0,H-.449,.118,width-.082,.398,depth-.079,928,SOLID,'moulded',.901)
    bar(S.earth,0xe6ba8e,0,H-.085,.118,width-.122,.086,depth-.129,492,SOLID,'box')
    stop(0,H-.576,.118,width-.082,.579,depth-.079)
    stop(0,H-.539,1.919,width-.927,.149,.473)
    for(const s of [-1,1]){
      const at=s*(width*.5-.124)
      bar(S.lime,main,at,H-.143,.118,.243,.504,depth+.076,384,DETAIL)
      bar(S.lime,colour,at,H+.217,.118,.276,.105,depth+.106)
      stop(at,H,.118,.248,.348,depth+.071)
    }
    bar(S.lime,main,0,H-.189,1.786,width,.567,.216,678,SOLID)
    bar(S.lime,colour,0,H-.361,1.766,width,.211,.317,568,SOLID)
    bar(S.lime,main,0,H+.318,1.797,width+.092,.121,.304)
    stop(0,H-.37,1.824,width,.819,.256)
    const panels=round(width/2.034)
    for(let i=0;i<panels;i++){
      const u=width*((i+.5)/panels-.5)
      object('arcade_band'+hue,u,H-.159,1.912,width*.2505/panels,.468,1,0xffedd1,233)
    }
    bar(S.lime,main,0,H-.182,-1.493,width,.496,.203,389)
    stop(0,H,-1.493,width,.307,.203)
    city.portals.push({x:loc(0,0)[0],z:center,y:base+H,yaw,step,width,workers})
    // Separately occupied roof bays. A light shaded platform at one end
    // is built over the line of supports below. Keep the outer passage
    // to the stairs open all the way from the public edge.
    const alt=secret*(plan===4?1:-1)
    const m=room===1?2:room===2?2:0
    const focus=alt*(w-.5*m*step)
    const length=step*m
    if(room){
      const rise=room===2?2.711:2.371
      const a=focus
      const lean=room===1
      if(lean){
        const roof=pick([0,2,3])
        mod('dwelling_shade'+roof,a,H+rise,-1.17,length/4.796,1,1.124,colour,313,SOLID)
        stop(a,H+rise-(roof===3?.342:.644),.123,length,roof===3?.396:.711,2.638,'shade')
        for(const s of [-1,1])for(const v of [-1.1,1.015]){
          const height=rise-(v>0?roof===3?.13:.414:.064)
          mod('dwelling_post',a+length*.463*s,H,v,1.24,height/2.63,1.17)
          stop(a+length*.463*s,H,v,.24,height,.225,'post')
        }
        for(const s of [-1,1]){
          const u=a+s*.235*length
          const type=s===alt?0:(plan===5?1:2)
          const h=type===2?.984:.647
          const id=mod('arcade_blind'+type,u,H+rise-.086,-1.087,length/5.72,1,1,pick(dyes),171)
          hangPanel(stop(u,H+rise-h,-1.074,length*.43,h,.184,'cloth'),id,type===0?2:0,'blind')
        }
        mod('arcade_strand1',a+.187*length,H+rise-.119,-1.249,.85,.891,.986,0xffffff,107)
      }else{
        bar(S.lime,main,a,H-.019,-1.21,length,rise,.401,721,SOLID)
        stop(a,H,-1.214,length,rise,.409)
        for(const s of [-1,1]){
          const u=a+s*(length*.5-.164)
          bar(S.lime,main,u,H,-.501,.378,rise,1.776,621,SOLID)
          bar(S.lime,colour,u,H+.041,-.48,.426,.558,1.832)
          stop(u,H,-.529,.39,rise,1.794)
        }
        for(const s of [-1,0,1]){
          const u=a+length*.451*s
          mod('arcade_post',u,H,1.181,1.12,(rise-.261)/3.024,1.12,pick(light),427)
          stop(u,H,1.181,.33,rise,.338,'post')
        }
        bar(S.timber,beam,a,H+rise-.374,1.229,length+.21,.321,.379)
        bar(S.lime,colour,a,H+rise-.384,-.036,length+.107,.228,2.927,358)
        bar(S.lime,main,a,H+rise-.216,.031,length+.36,.379,3.207,763,SOLID,'moulded')
        stop(a,H+rise-.388,.03,length+.364,.56,3.212)
        mod('dwelling_logs',a,H+rise-.216,1.531,length/4.862,1,1.16,0xddbb99,161)
        const kind=pick([0,1])
        const id=mod('dwelling_drop'+kind,a-alt*length*.234,H+rise-.22,1.232,1.38,.86,1,pick(dyes),211)
        hangPanel(stop(a-alt*length*.234,H+.776,1.287,1.632,1.711,.142,'cloth'),id,kind)
      }
      for(const j of [-1,1]){
        const u=focus+alt*length*.23*j
        const shade=job=>actor(u,H+.011,j<0?-.284:.117,r(-.21,.096),job,2)
        if(j===1){
          shade(1)
          stock(u+alt*.669,H+.014,-.516,.953,P.agave)
        }
        else{
          shade(6)
          stock(u,H+.013,.569,.712,P.jars)
        }
      }
    }
    for(let i=m;i<n;i++){
      const u=alt*(w-step*(i+.5))
      const pitch=i===n-1
      const kind=pick([0,1,2,3,4,5])
      const k=min(step/2.75,r(.876,1.043))
      const [x,z]=loc(u,.299)
      if(pitch&&plan===5||i!==n-1&&i===m+1){
        const a=r(-.071,.082)
        actor(u-alt*.53,H+.009,.529,alt*1.626+a,1)
        actor(u+alt*.58,H+.009,.49,-alt*1.524+a,2)
        stock(u+.036,H+.009,-.712,.942)
        if(pitch)stock(u+.198,H+.011,1.235,.779,P.agave)
      }else{
        workMat(scene,x,base+H+.009,z,yaw,k,kind)
        actor(u,H+.009,.299-.989*k,r(-.071,.049),6,[0,4,1,2,2,3][kind])
        stop(u,H+.017,.31,2.08*k,[.491,.362,.493,.541,.524,.749][kind]*k,.876*k,'goods')
        if(kind>=3)stop(u+.769*k,H,.112,.614*k,[1.244,1.296,.967][kind-3]*k,.762*k,'goods')
      }
      if(pitch&&plan===4){
        stock(u+.793,H+.021,-.914,.873,P.agave)
        stock(u+.967,H+.018,.898,.629,P.jars)
      }
      if(!pitch&&i%2===0){
        const a=u-.199,z=1.91,h=r(.975,1.769),width=r(1.151,1.67)
        const kind=pick([0,1,3])
        const id=mod('dwelling_drop'+kind,a,H+.416,z+.124,width/1.17,h/1.94,1,pick(dyes),183)
        bar(S.plait,0xdbad88,a,H+.438,1.846,width+.043,.053,.456,153,DETAIL,'box')
        hangPanel(stop(a,H+.384-h,2.071,width,h,.097,'cloth'),id,kind,'ledge')
      }
    }
    const e=alt*(w-.228)
    // A steep access ladder against the end wall faces away from the
    // crossing. Keep it clear of the stream of pedestrians below.
    if(end*side*alt>0&&span<19.593){
      const u=e+alt*.777
      mod('dwelling_ladder',u,.014,-.989,.927,(H+.33)/4.18,.834,0xfff1d9,211,DETAIL,alt*PI*.5)
      stop(u+alt*.465,0,-.989,.999,H+.573,.632,'post')
    }
  }
}
