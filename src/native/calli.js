import {byPlot} from './market-rooms.js'
import {windowHouse} from './window-house.js'
import {store} from './stores.js'
import {hangPanel} from './washline.js'
import {workBay} from './clearance.js'
import {underPortico} from './arcades.js'
import {upperRoom,upperTerrace,lowerTerrace,drainWall} from './roofs.js'
import {terrace} from './terraces.js'
import {hipRoof} from './roofwork.js'
import {laneWall} from './lanewalls.js'
// Domestic architecture. All measurements are in metres. Elevations are
// authored looking from the patio or lane, +u right, +v out of the doorway.
// A bay, the lower roof and its later additions have separate footprints.
import {random} from './math.js'
import {surf as S} from './materials.js'
import {SOLID,LIVE,DETAIL,EYE,MIRROR,NEAR} from './scene.js'

const {sin,cos,min,max,round,floor,abs,PI}=Math
const signs=[-1,1]
const finish=[0xfffaed,0xf7edda,0xebbf8f,0xb67e57,0xd8b38c,0xeee0cd,0xc7c5b6,0xeff1e7,0xc6b5a4]
const mud=[0xd5b7a0,0xa57658,0xaa8d71,0xce9b74,0xc9baa5,0xbeac99,0x9a7964]
const roofs=[0xaa8562,0xd9cda9,0xb78c69,0xafa08d,0xc9beb1,0x996c52,0xe3d9c4,0xf5ecdd,0x8b7b6b]
const cotton=[0xac4a31,0xd7a15f,0x9a3024,0xfff5da,0xeacda5,0x476d6b,0xffe6c2,0xa14030,0xf5deab,0xc98751,0xe1c490,0x375568,0xd5b886]
const reeds=[0xab8659,0xd6bc88,0x866348,0xc6a770,0xc6b597,0xb48654,0x998361]
const dark=[0x654f39,0x987045,0x7e5631,0x81462b,0x7c6251,0x9f8166]
const rock=[0xb59d87,0xb3a695,0x958273,0xd1b79e,0xb39f87,0xab8c72,0x9d8e81]
const y=1.6

export function calli({scene,city,ground,mass}){
  const {place,pack:{props:P}}=scene
  const {cover}=ground
  const note=(x,z,w,d,height,solid=true)=>ground.add(x-.5*w,z-.5*d,x+.5*w,z+.5*d,height,null,solid)
  const faces=[]
  city.elevations=faces
  city.stores=[]
  function room(x,z,w,d,face,style,hero=false,street=false){
    const seed=(Math.imul(30277,round(x*37.259))^Math.imul(713791,round(z*19.41)))>>>0
    // Plan the former ground floor without emitting it. The same draws
    // still choose the upper terrace, household, vent and next street.
    const conversion=byPlot.get(seed)
    let replacing=!!conversion
    const rng=random(seed)
    const r=(a=0,b=1)=>a+rng()*(b-a),pick=a=>a[floor(rng()*a.length)],chance=f=>rng()<f
    const {elite,straw,paint,band,pale}=style
    const ns=abs(sin(face))>.6,len=ns?d:w,depth=ns?w:d
    const quay=street&&abs(x)<42&&z>116&&z<397
    const high=hero||elite
    const body=r(2.67,3.48)+(elite?r(.2,1.08):0)+(hero?r(.36,1.24):0)
    const main=chance(.591)?paint:pick(pale?finish:mud),alt=pick(finish)
    const thatch=straw&&chance(quay?.35:.713)&&min(w,d)>3
    const portico=!thatch&&depth>3.26&&len>6.2&&chance(quay?.876:street?.567:elite?.553:.201)
    const first=portico?min(.37*depth,r(1.28,2.32)):r(.496,.747)
    const plinth=elite?r(.39,.74):r(.203,.456)
    const h=max(body,2.325+plinth)
    const upright=elite&&chance(.729)
    const lintel=pick(dark),lintelY=plinth+r(1.894,min(2.54,h-plinth-.201))
    const reed=pick(reeds),woven=pick(cotton),stone=pick(rock)
    const lower=(!thatch&&chance(high?.713:.284)),paintBase=lower&&chance(.76)
    const t=round(cos(face)),s=round(sin(face))
    const loc=(u,v)=>[x+t*u+s*(depth/2+v),z-s*u+t*(depth/2+v)]
    const guard=(u,b,v,a,h,l,solid=true,kind='wall')=>{
      const [px,pz]=loc(u,v)
      if(replacing)return
      const shape=solid&&cover.block(px,y+b,pz,a,h,l,face,kind)
      note(px,pz,ns?l:a,ns?a:l,y+b+h,false)
      return shape
    }
    const put=(id,u,dy,v,W=1,H=1,D=1,tint=0xffffff,far=146,mask=DETAIL,angle=0)=>{
      const [a,b]=loc(u,v)
      if(replacing)return
      return place(id,a,y+dy,b,face+angle,W,H,D,tint,far,mask)
    }
    const mod=(id,u,dy,v,W=1,H=1,D=1,tint=0xffffff,far=181,mask=DETAIL,angle=0)=>{
      const [a,b]=loc(u,v),tag='dwelling_'+id
      const k=id.startsWith('shade')?39:21
      if(replacing)return
      const first=place(tag,a,y+dy,b,face+angle,W,H,D,tint,k,mask&LIVE)
      place(tag+'L',a,y+dy,b,face+angle,W,H,D,tint,far,mask,k)
      return first
    }
    // The top rail belongs to the architecture. Only the hanging portion
    // of a screen should check a passing wing or move with it.
    function curtain(kind,u,b,v,W,H,tint,style='door',angle=0,far=181){
      if(replacing)return
      const id=mod('drop'+kind,u,b,v,W,H,1,tint,far,DETAIL,angle)
      const [px,pz]=loc(u,v)
      const tall=1.94*H,drop=tall*(kind===2?1.014:1.059)
      hangPanel(cover.block(px,y+b-drop,pz,1.17*W,drop,.12,face+angle,'cloth'),id,kind,style,tall)
    }
    const bar=(id,tint,u,dy,v,a,b,c,far=195,mask=DETAIL,ao=.69,shape='hewn',size)=>{
      const [px,pz]=loc(u,v)
      if(min(a,b,c)<=.001)return
      mass(id,tint,px,y+dy,pz,a,b,c,{yaw:face,mask:replacing?0:mask,far,ao,shape,size})
    }
    const plaster=(tint,u,dy,v,a,b,c,far=1218,mask=SOLID,ao=.56)=>bar(S.lime,tint,u,dy,v,a,b,c,far,mask,ao,b>1.6&&a>2.81?'moulded':'hewn')
    const person=(u,dy,v,angle=0,job=1,goods)=>{
      const [a,b]=loc(u,v)
      city.standing.push([a,y+dy,b,face+angle,job,goods])
    }
    const props=(u,dy,v,k=1,part=pick([P.basket,P.jars,P.agave]))=>put(part,u,dy,v,k,k,k,0xffffff,95,LIVE)
    function post(u,b,v,height,painted=false){
      if(painted){
        bar(S.basalt,stone,u,b,v,.459,.201,.489,317)
        plaster(main,u,b+.176,v,.321,height-.22,.342,341,DETAIL)
        bar(S.lime,band,u,b+height-.329,v,.353,.247,.384,231)
        plaster(alt,u,b+height-.131,v,.499,.187,.497,261,DETAIL)
        bar(S.lime,band,u,b+.218,v,.344,.41,.365,216)
      }else mod('post',u,b,v,1,height/2.63,1)
      const [a,c]=loc(u,v)
      if(!replacing)cover.post(a,y+b,c,painted?.235:.10,height)
    }
    function awning(u,b,v,width,top,reach,type,tint,screen=false){
      const rise=(type===3?.281:.546)
      const wide=width/4.8,deep=reach/2.2
      if(b===0&&scene.pack.models.arcade_pier0&&underPortico(city,...loc(u,0),face,width*.5)){
        // The covered lane takes the place of this door shade. Preserve
        // the public street setback and all subsequent household choices.
        guard(u,b+top-rise-.26,v+reach*.5,width,rise+.324,reach,false)
        if(screen){pick(signs);pick([2,2,1]);r(.42,.979);pick(cotton)}
        return
      }
      mod('shade'+type,u,b+top,v,wide,1,deep,tint,238,DETAIL)
      for(const end of signs)post(u+end*wide*2.292,b,v+deep*2.,top-rise)
      guard(u,b+top-rise-.26,v+reach*.5,width,rise+.324,reach,true,'shade')
      if(screen){
        const a=pick(signs)
        curtain(pick([2,2,1]),u+a*width*.48,b+top-rise-.051,v+reach*.516,reach*.608,r(.42,.979),pick(cotton),'screen',PI*.5,154)
      }
    }
    function steps(u,b,width,v,run){
      const n=max(1,round(b/.178))
      for(let j=0;j<n;j++){
        const a=(n-j)/n
        bar(S.basalt,pick(rock),u,j/n*b,v+run*a*.5-.04,width+a*.32,b/n+.025,run*a+.13,126)
      }
      guard(u,0,v+run*.5,width,b,run)
    }
    const wide=portico?min(len*.82,r(5.91,14.24)):min(len*.55,r(1.28,1.86))
    const offset=r(-.39,.39)*(len-wide-.51)
    const cap=portico?h-r(.21,.452):lintelY,back=-first
    // A dark recessed entry is set inside the sleeping room, behind
    // the open work bay. A single stone threshold continues under both.
    bar(chance(.53)?S.rubble:S.basalt,stone,0,-.026,-depth*.5,len+.323,plinth+.047,depth+.306,973,SOLID,.39,'hewn',3.127)
    const warehouse=street&&thatch&&depth>3.46&&len>9.63&&h>3.115&&scene.pack.models.trade_load0&&
      (quay||seed%5===1||seed%11===6)&&!underPortico(city,...loc(0,0),face,len*.5)
    let exhaust
    if(warehouse){
      const detail=store({scene,city,seed,loc,bar,put,mod,curtain,plaster,steps,guard,props,face,len,depth,y,h,plinth,main,alt,band,lintel,quay})
      faces.push({x,z,w,d,face,len,depth,street,quay,portico:true,sideShade:false,store:true,plinth,h,...detail})
    }else{
      const facade=replacing?{pack:scene.pack,place(){},commonBounds(){}}:scene
      exhaust=laneWall({scene:facade,plaster,loc,face,seed,y,street,cover:replacing?{block(){}}:cover},{v:-depth,width:len,depth:depth-first,bottom:plinth,h:h-plinth,tint:main,band,thatch})
      const limits=[offset-wide*.5,offset+wide*.5]
      const leftWidth=limits[0]+len*.5,rightWidth=len*.5-limits[1]
      for(const sign of signs){
        const span=sign>0?rightWidth:leftWidth
        const u=sign*(.5*len-.5*span)
        const depth=first+.137
        const window=span>3.17&&chance(street?.918:.463)
        const thickness=h-plinth
        const sill=window?r(1.37,min(h-1.1,1.94)):0
        const screen=window?[r(.816,1.363),r(.72,1.186)]:null
        const recess=window&&scene.pack.models.opening00
        if(recess){
          const [px,pz]=loc(u,-first*.5)
          const w=screen[0],high=min(h-sill-.212,.762*screen[1])
          const code=((seed>>>7)+(sign>0?3:0))%4
          const id='opening'+code
          const opening=[w,high,sill-plinth,(seed%2604)*.001+sign*.493]
          const range=street?31:24,far=street?213:158
          const layer=(lod,min,max,mask)=>facade.place(id+lod,px,y+plinth,pz,face,span,thickness,depth,main,max,mask,min,opening)
          const a=layer(0,0,range,LIVE)
          facade.commonBounds(a,layer(1,range,far,DETAIL))
          // A distant proxy writes the sun and ambient masks. The deeper
          // room behind the aperture remains a conservative occluder.
          const surface=[4.149,opening[3],.794*opening[3],.57]
          facade.commonBounds(a,facade.place('box',px,y+plinth,pz,face,span,thickness,depth,main,1218,SOLID,far,surface,64+S.lime))
        }else plaster(main,u,plinth,-first*.5,span,thickness,depth)
        if(paintBase)bar(S.lime,band,u,plinth+.02,-first*.5,span+.052,min(.74,.14*h),first+.224,351,DETAIL)
        if(window){
          if(!recess)put(P.vent,u,sill,.06,screen[0],screen[1],1.16,band,162)
          if(chance(.653))bar(S.basalt,pick(rock),u,sill-.092,.147,1.62,.119,.304,137)
        }
        if(span>2.68&&chance(street?.74:.225))props(u,.012,.756,r(.76,1.131))
      }
      plaster(main,offset,cap,-.5*first,wide+.051,h-cap+.017,first+.136)
      const doorH=min(lintelY-plinth,cap-plinth),doorW=portico?r(1.27,1.68):wide
      const entrance=portico?offset+(wide-doorW-.497)*r(-.388,.388):offset
      bar(S.timber,0x312720,entrance,plinth,back+.023,doorW+.05,doorH,.048,377,DETAIL,.128,'box')
      bar(S.timber,lintel,entrance,plinth+doorH-.091,back+.136,doorW+.468,.214,.292,231)
      if(chance(.83)){
        const cloth=pick([0,1,2,2,3])
        const cw=doorW*(cloth===2?r(.45,1.03):r(.488,.85))
        curtain(cloth,entrance+pick(signs)*(doorW-cw)*.47,plinth+doorH-.096,back+.177,cw/1.17,(doorH-.162)/1.94,woven)
      }
      if(portico){
        const divisions=max(2,round(wide/(elite?3.3:3.94)))
        bar(S.timber,lintel,offset,cap-.148,-.082,wide+.617,.22,.467,367)
        bar(S.lime,alt,offset,plinth-.078,-.5*first,wide+.01,.126,first+.29,246)
        for(let i=0;i<=divisions;i++){
          const u=offset+wide*(i/divisions-.5)
          post(u,plinth,-.108,cap-plinth-.108,upright)
          if(i<divisions&&chance(.53)){
            const step=wide/divisions
            const width=step*r(.387,.927)
            const down=r(.26,.68)
            curtain(pick([2,1,0]),u+step*.5,cap-.179,-.063,width/1.17,down,pick(cotton),'screen')
          }
        }
        for(const i of signs){
          const u=offset+i*(wide*.5-.94)
          if(abs(u-entrance)>1.49||first>1.99)props(u,plinth+.047,-first*.495,.89)
        }
        if(chance(street?.92:.39)){
          person(entrance,plinth+.054,-.55,r(-.47,.44))
          if(first>1.472&&wide>6.71&&chance(.67))person(entrance+(entrance>offset?-.94:.94),plinth+.054,-.921,(entrance>offset?.97:-.97),2)
        }
      }else bar(S.timber,lintel,offset,cap-.079,.04,wide+.499,.201,.37,245)
      steps(entrance,plinth+(portico?.045:0),doorW+.235,.061,min(.934,plinth*1.6))
      if(lower){
        bar(S.lime,band,0,h-.284,-.5*depth,len+.173,.311,depth+.196,462,DETAIL)
        if(elite&&chance(.41))put(pick(P.band),0,h-.292,.107,len,.308,1,band,211)
      }
      const sideShade=street&&chance(portico?.47:.777)||!street&&chance(.155)
      const projection=quay?r(1.57,2.446):r(1.04,1.713)
      if(sideShade&&h>2.8&&len>4.39){
        const width=min(len-.4,r(3.87,6.93))
        const u=max((width-len)*.5+.16,min((len-width)*.5-.16,offset))
        awning(u,0,.031,width,min(h-.1,r(2.93,3.62)),projection,pick([0,0,1,2,3]),woven,chance(.293))
        if(street&&projection>1.44){
          const sign=entrance>u?-1:1
          props(u+sign*(.5*width-.79),.017,projection*.459,.876)
        }
      }
      faces.push({x,z,w,d,face,len,depth,street,quay,portico,sideShade,entrance,doorW,plinth,offset,wide,h})
    }
    let skylights
    if(conversion){
      replacing=false
      skylights=windowHouse({scene,city,ground,mass,room:conversion})
    }
    const ceiling=h+.226
    let top=ceiling
    function frontRoom(width,inset,height){
      if(conversion)return
      // The visible back of the entry includes a timber leaf and paint.
      // Preserve the shallow threshold even when there are no front posts.
      workBay(cover,loc,face,{base:y,front:inset,width,depth:depth+2*inset,height,
        offset,span:wide-.068,reveal:first+inset-.052,sill:plinth+(portico?.049:.021),
        head:cap-(portico?.148:.079)})
    }
    if(thatch){
      const height=min(3.88,min(w,d)*r(.364,.54)),rotate=w<d
      const X=max(w,d)+.84,Z=min(w,d)+1.014
      const style=floor(rng()*3)
      const facing=rotate?PI/2:0
      city.hips.push({x,y:y+h,z,w,d,X,H:height,Z,facing,style,reed})
      if(warehouse)cover.block(x,y,z,w+.072,plinth+.066,d+.084)
      else frontRoom(len+(ns?.084:.072),ns?.036:.042,h)
      top=h+height*1.112
    }else{
      const eaves=r(.208,.611),height=r(.186,.494)
      const paint=elite?pick([main,alt,0xffefd7]):main
      bar(S.lime,paint,0,h-.072,-depth*.5,len+eaves,.303,depth+eaves,1256,skylights?0:SOLID,.74,'eaves')
      const clay=pick(roofs),mat=chance(.414)?S.fill:S.terrace
      bar(mat,clay,0,ceiling-.025,-depth*.5,len-.247,.062,depth-.247,457,skylights?0:DETAIL,.67,'box')
      skylights?.({underside:y+h-.072-conversion.y,eaves,paint,clay,mat})
      const platform=ceiling+.037
      top=platform+height
      guard(0,0,-depth*.5,len+.12,platform,depth+.12,false)
      frontRoom(len+.12,.06,platform)
      // Separated beams break out of the wall just below the terrado.
      if(chance(.714)){
        const count=max(1,round(len/4.97))
        for(let i=0;i<count;i++)mod('logs',len*((i+.5)/count-.5),h-.103,eaves*.177,len/(count*4.8),1,r(.9,1.393),0xffffff,121)
      }
      const trim=scene.pack.models.terrace_beam0?{scene,seed,loc,face,plaster,bar,guard,cover,y,quay,street,band,queue:city.roofworks}:null
      let lip=false
      if(elite||chance(.779)){
        for(const side of signs){
          const a=side*(len*.5-.017)
          plaster(main,a,ceiling-.055,-depth*.5,.234,height+.067,depth+.191,391,DETAIL,.638)
          guard(a,ceiling,-depth*.5,.234,height+.011,depth+.191)
        }
        for(const v of [-depth,.012]){
          if(v<0||chance(.79)){
            if(v>=0)lip=true
            if(v<0&&trim)drainWall(trim,[0,v,len-.167,ceiling-.057,height+.076,.212,main,391,platform,-depth-eaves*.5])
            else plaster(main,0,ceiling-.057,v,len-.167,height+.076,.212,391,DETAIL,.643)
            guard(0,ceiling,v,len-.167,height+.019,.212)
          }
        }
      }


      const upper=depth>3.64&&len>6.5&&chance(quay?.745:street?.554:elite?.383:.086)
      const end=pick(signs)
      const deck=upper||len>4.91&&depth>3.204&&chance(quay?.97:street?.69:.354)
      const ww=min(len-.951,upper?r(4.39,8.134):r(3.38,5.32))
      const u=end*(len*.5-ww*.5-r(.447,min(1.078,(len-ww)*.5)))
      const dd=min(depth-.563,r(2.87,4.29))
      const rear=-depth+r(.267,.452)
      if(trim){
        trim.end=end
        lowerTerrace(trim,{len,depth,ceiling,eaves})
      }
      if(upper){
        const ctr=rear+dd*.5
        const upperHeight=r(2.414,3.082),set=r(.728,1.144)
        const choice=random(seed^2334781)
        const hip=choice()<(elite?.289:street?.532:.57)
        const up=hip?min(2.514,2.31+.246*(upperHeight-2.414)):upperHeight
        const span=min(ww*.688,r(2.362,4.352)),oj=(ww-span)*r(-.278,.27)
        const back=rear+dd-set,edge=rear+dd
        const facade=chance(.584)?main:alt
        const crest=platform+up
        if(trim)upperRoom(trim,{u,rear,dd,ww,facade,set,platform,up})
        else plaster(facade,u,platform-.051,rear+(dd-set)*.5,ww,up+.051,dd-set,1016)
        bar(S.terrace,pick([main,facade,0xf7e4c2]),u,crest-.186,ctr+.117,ww+.398,.317,dd+.642,947,hip?0:SOLID,.653,'eaves')
        const raised=chance(.747)
        if(raised){
          const pass=hip?0:DETAIL
          bar(S.terrace,pick(roofs),u,crest+.128,ctr+.06,ww-.148,.038,dd-.074,315,pass,.6,'box')
          if(trim&&!hip)drainWall(trim,[u,rear,ww+.173,crest+.086,.246,.231,facade,363,crest+.166,rear-.204],true)
          else bar(S.lime,facade,u,crest+.086,rear,ww+.173,.246,.231,363,pass)
          for(const s of signs)bar(S.lime,facade,u+s*ww*.5,crest+.083,ctr,.215,.253,dd+.206,382,pass)
        }
        for(const sign of signs){
          const l=(ww-span)*.5-sign*oj
          const a=u+sign*(ww-l)*.5
          plaster(facade,a,platform-.05,edge-.5*set,l,up+.049,set+.074,925)
          bar(S.lime,band,a,platform+.023,edge-.5*set,l+.043,.37,set+.147,279)
          post(u+oj+sign*span*.5,platform,edge+.121,up-.28,chance(.293))
        }
        if(span>3.7)post(u+oj,platform,edge+.1,up-.28,false)
        const high=up+(hip?0:.338)
        guard(u,platform,ctr,ww+.251,high,dd+.19,false)
        workBay(cover,loc,face,{base:y+platform,u,front:edge+.095,width:ww+.251,depth:dd+.19,
          height:high,offset:oj,span:span-.062,reveal:set+.023,sill:0,head:up-.43})
        if(hip){
          const [rx,rz]=loc(u,ctr+.062)
          const H=min(upperHeight+.873-up,(.291+.127*choice())*dd)
          const style=floor(3*choice())
          hipRoof(scene,cover,rx,y+crest,rz,ww+.65,H,dd+.739,face,style,reed)
          guard(u,crest,ctr+.062,ww+.65,H*1.14,dd+.739,false)
        }
        bar(S.lime,band,u,crest-.43,ctr,ww+.117,.299,dd+.277,522)
        bar(S.timber,lintel,u+oj,crest-.367,edge+.128,span+.487,.249,.285,311)
        bar(S.timber,0x30211a,u+oj,platform,back+.034,span+.044,up-.465,.071,354,DETAIL,.27,'box')
        curtain(pick([0,1,1,2,3]),u+oj+end*span*.201,crest-.45,back+.166,span*r(.261,.431),1.01,pick(cotton))
        if(elite&&chance(.68))put(pick(P.band),u,crest-.394,edge+.173,ww,.216,1,band,249)
        if(chance(.594))mod('logs',u,crest-.187,edge+.237,ww/4.81,1,1,0xffffff,133)
        const shaded=depth-dd>1.933&&chance(.618)
        if(trim&&!hip)upperTerrace(trim,{u,ww,dd,crest,raised,ctr,shaded})
        if(shaded)awning(u,platform,edge+.142,ww*.914,up-.124,min(depth-dd-.512,1.983),pick([0,1,3]),pick(cotton))
        if(depth-dd>1.739)person(u+oj,platform,edge+.62,r(-.58,.63),0)
      }else if(deck){
        const h=r(2.16,2.796),reach=min(depth-.612,r(2.14,3.173))
        const kind=pick([0,0,1,2,3])
        awning(u,platform,rear,ww,h,reach,kind,pick(cotton),chance(.57))
        for(const s of signs)post(u+ww*.475*s,platform,rear+.041,h-.088)
        if(chance(.72))curtain(2,u+ww*.16,platform+h-.217,rear+.043,ww*.539,r(.683,.946),0xffffff,'screen')
        if(chance(.689))props(u-.27*ww,platform,rear+.517*reach,.86)
        if(chance(street?.91:.37))person(u+.098*ww,platform,rear+.539*reach,r(-.61,.74),2)
      }
      const left=deck&&end<0?u+ww*.5+.322:-len*.5+.311
      const right=deck&&end>0?u-ww*.5-.346:len*.5-.312
      terrace({scene,seed,cover,loc,guard,face,person,post,mod,bar,put,props,P,S,left,right,deck,street,quay,lip,queue:city.roofworks,
        y,platform,ceiling,height,depth,end,main,lintel,band,top,cloth:cotton,pick,r,chance})
    }
    note(x,z,w+.1,d+.1,y+top,false)
    city.houses.push([x,z,w,d,y+top,thatch,main])
    // A cooking hearth vents out the leeward opening. Smoke in the
    // less tightly sealed thatches may also filter up through the ridge.
    const heat=random(seed^3762137)
    const vent=exhaust?.[floor(heat()*exhaust.length)]
    if(vent&&vent[3]+vent[4]>.5&&heat()<.29){
      const [xx,yy,zz,nx,nz,high]=vent
      const length=(thatch?.626:.41)+heat()*.236
      city.smoke.push([xx,yy,zz,min(.455,.241+.318*high),'vent',nx*length,nz*length])
    }else if(thatch&&heat()<.062){
      const along=(heat()-.5)*max(0,max(w,d)-1.43*min(w,d))
      const sky=y+h+(top-h)*.786
      city.smoke.push([x+(w>=d?along:0),sky,z+(w<d?along:0),.41,'ridge'])
    }
  }
  return room
}
