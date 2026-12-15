// A room is drawn from its local right and front axes. Objects keep a
// common measured footprint across their three meshes. Supply the same
// records to the art compiler and collision world.
export function workroom(room){
  const list=[],staff=[],smoke=[],stalls=[]
  const {id,court,wall}=room,half=room.width*.5-wall
  const p=Math.PI
  function set(key,x,z,a=0,k=1,h=0,tint=0xffffff){
    list.push({key,x,z,a,k,h,tint})
  }
  function onWall(side,z,key,k=1,y=0,tint=0xffffff){
    const inset=key==='rushes'?.295*k:.015
    set(key,side*(half-inset),z,-side*p*.5,k,y,tint)
  }
  function lay(n,x,z,a,k=1){
    stalls.push({n,x,z,a,k})
  }
  function sit(x,z,a,kind,goods,scale=1,pot=null){
    staff.push({x,z,a,kind,goods,scale,pot})
    if(pot!==null){
      const v=pot===1?.627:.613
      const u=x+Math.sin(a)*v*scale,t=z+Math.cos(a)*v*scale
      smoke.push([u,.051*scale,t,(pot===1?.188:.157)*scale,'embers'])
      smoke.push([u,(pot===1?.261:.467)*scale,t,(pot===1?.154:.207)*scale,'steam'])
    }
  }
  if(id==='reed-house'){
    // The lakeside kitchen sits just beside the open side entrance.
    // Light from the low window catches the stream of warm vapour.
    sit(-2.138,-3.41,.192,5,2,.932,2)
    onWall(-1,-1.54,'larder',.629,1.397)
    onWall(-1,-3.017,'hanks',.58,2.455)
    onWall(-1,2.347,'larder',.697,1.684,0xffe6c1)
    lay(1,-2.482,3.354,p*.5,.81)
    onWall(1,-2.941,'garden',.916,.0)
    onWall(1, .162,'mantle',1.128,.111)
    onWall(1,3.179,'baskets',.946,.0)
    set('cane',1.829,4.553,p,.861)
    set('cane',-1.461,-4.66,0,.717)
  }else if(id==='dyers'){
    // Keep a gap at the door between drying and preparing the dyes.
    onWall(-1,-8.512,'baskets',.742)
    sit(-2.213,-6.491,.247,1,4,.995)
    set('sorting',-2.148,-6.431,.247,.965)
    onWall(-1,-4.697,'hanks',1.162,2.176)
    onWall(-1,-2.787,'dipping',1.071)
    onWall(-1, 2.419,'dipping',1.117)
    onWall(-1, 2.521,'hanks',1.15,2.232)
    onWall(-1, 5.517,'banded',1.177,.147)
    onWall(-1, 8.641,'garden',.91)
    onWall(1,-8.485,'larder',.666,1.174)
    onWall(1,-6.262,'banded',.914,.344)
    onWall(1,-3.976,'baskets',.695)
    onWall(1,-1.663,'hanks',.935,2.391)
    onWall(1, .867,'dipping',.809)
    onWall(1,3.422,'larder',.834,.929)
    onWall(1,5.36,'mantle',1.015,.092)
    onWall(1,7.774,'hanks',1.122,2.369)
    onWall(1,8.676,'baskets',.713)
    set('cane',-1.325,9.972,p,1.021)
    set('cane',2.282,9.991,p,.887)
    lay(4,-1.826,-9.492,p,.73)
  }else if(id==='spinners'){
    // One piece being warped, one still on the loom. The finished
    // goods lean against the wall nearest the entrance.
    set('loom',-1.993,-5.251,-.068,1.128)
    sit(-1.993,-5.251,-.068,5,2,1.029)
    lay(3,-2.207,-7.448,p*.5,.863)
    onWall(-1,-6.36,'hanks',.881,2.863)
    onWall(-1,-1.971,'scores',1.023,0)
    onWall(-1,.853,'larder',1.164,1.274)
    onWall(-1,3.562,'baskets',1.019)
    onWall(-1,4.024,'hanks',1.12,2.738)
    onWall(-1,6.313,'mantle',1.241,.063)
    onWall(1,-7.514,'larder',.791,1.441)
    onWall(1,-5.454,'scores',.996,0)
    onWall(1,-2.686,'hanks',.92,2.665)
    onWall(1,-2.869,'baskets',.713)
    onWall(1,2.326,'banded',1.108,.297)
    onWall(1,4.489,'larder',.709,.809)
    onWall(1,6.789,'baskets',.739)
    set('cane',-1.338,8.676,p,1.19)
    set('cane',2.31,-8.91,.015,1.036)
  }else if(id==='shell'){
    // Southern light reaches the open shell table first. The craftsman
    // sits just beyond the drying rack, directly beneath the light well.
    onWall(-1,-5.091,'nacre',1.017)
    sit(-2.136,-3.82,.131,2,1,1.001)
    set('sorting',-2.136,-3.82,.131,.931)
    onWall(-1,-1.251,'nacre',1.077)
    onWall(-1,1.277,'banded',1.093,.37,0xcfefea)
    onWall(-1,4.971,'fishnet',1.044)
    onWall(-1,6.455,'baskets',.781)
    onWall(1,-6.313,'cane',.911)
    onWall(1,-4.896,'mantle',1.073,.14)
    onWall(1,-2.981,'baskets',.848)
    onWall(1,2.427,'garden',.871)
    onWall(1,4.79,'lapidary',1.076)
    onWall(1,6.697,'larder',.598,1.137)
    lay(1,2.473,-6.59,-p*.5,.7)
  }else if(id==='jade'){
    onWall(-1,-6.491,'baskets',.714)
    onWall(-1,-4.837,'lapidary',1.052)
    onWall(-1,-2.113,'nacre',.798)
    onWall(-1,2.385,'baskets',.801)
    onWall(-1,4.931,'banded',1.27,.207,0x9bcfc3)
    onWall(-1,6.31,'hanks',.711,2.981,0xd9e4c9)
    onWall(1,-6.383,'garden',.903)
    onWall(1,-4.581,'scores',.957)
    onWall(1,-2.978,'cane',.833)
    onWall(1,-.277,'lapidary',1.273)
    onWall(1,2.287,'baskets',1.028)
    onWall(1,4.821,'nacre',1.073)
    onWall(1,6.763,'cane',1.224)
    sit(1.869,-5.491,-.319,3,1,.936)
    set('sorting',1.869,-5.491,-.319,.939,0,0xcfeecc)
    lay(1,2.056,6.316,-p*.5,.861)
  }else if(id==='netmakers'){
    onWall(-1,-7.191,'garden',.712)
    onWall(-1,-5.411,'fishnet',.944)
    onWall(-1,-2.446,'cane',1.011)
    onWall(-1,2.815,'baskets',.916)
    onWall(-1,5.336,'fishnet',1.081)
    onWall(-1,7.235,'nacre',.684)
    onWall(1,-6.806,'rushes',.77)
    onWall(1,-4.312,'fishnet',.904)
    onWall(1,-1.562,'fishnet',.946)
    onWall(1,1.128,'scores',.761)
    onWall(1,5.553,'larder',.986,1.171)
    onWall(1,7.161,'baskets',.827)
    sit(1.967,3.014,-.146,4,2,.963)
    set('sorting',1.967,3.014,-.146,.834)
    lay(3,-1.972,-3.565,p*.5,.723)
  }else if(id==='hearth'){
    onWall(-1,-7.862,'cacao',.738)
    onWall(-1,-5.881,'larder',1.113,1.54)
    onWall(-1,-5.686,'baskets',.849)
    onWall(-1,-3.325,'granary',.771)
    onWall(-1,-1.867,'cane',.881)
    onWall(-1,2.393,'larder',.783,1.182)
    onWall(-1,5.716,'banded',.916)
    onWall(-1,7.33,'garden',.821)
    onWall(1,-7.583,'cane',1.12)
    onWall(1,-5.797,'dipping',1.122)
    onWall(1,-5.819,'hanks',.924,2.494)
    onWall(1,-1.021,'larder',1.051,1.323)
    onWall(1,1.213,'garden',1.034)
    onWall(1,5.691,'granary',1.139)
    onWall(1,7.713,'cacao',.8)
    sit(-1.887,4.16,p+.087,5,1,.774,1)
    sit(1.882,-3.627,-.071,1,2,.823,2)
  }else if(id==='maize'){
    onWall(-1,-7.122,'cane',.911)
    onWall(-1,-5.557,'granary',.917)
    onWall(-1,-3.713,'baskets',.752)
    onWall(-1,-2.017,'larder',.811,1.168)
    onWall(-1,2.21,'granary',.881)
    onWall(-1,3.967,'cane',1.067)
    onWall(-1,5.511,'larder',.901,1.471)
    onWall(-1,7.409,'cacao',.738)
    onWall(1,-6.927,'baskets',.731)
    onWall(1,-1.69,'granary',1.112)
    onWall(1,.763,'granary',.995)
    onWall(1,3.381,'garden',.813)
    onWall(1,5.461,'larder',1.151,1.351)
    onWall(1,7.36,'granary',.814)
    sit(1.826,-4.989,-.197,5,0,.98)
    set('sorting',1.826,-4.989,-.197,.927)
  }else if(id==='gardens'){
    // Light freight in from the cultivated banks. Two occupied bays,
    // tied flower stems and seedlings awaiting their boat.
    onWall(-1,-8.269,'garden',1.032)
    onWall(-1,-5.828,'banded',.917,.117)
    onWall(-1,-3.528,'garden',.969)
    onWall(-1,-1.749,'cane',1.152)
    onWall(-1,2.537,'rushes',.951)
    onWall(-1,4.642,'garden',.942)
    onWall(-1,6.621,'larder',.925,1.371)
    onWall(-1,8.563,'cacao',.941)
    onWall(1,-8.528,'cane',1.104)
    onWall(1,-6.323,'granary',1.173)
    onWall(1,-4.106,'garden',.888)
    onWall(1,-1.621,'larder',1.021,1.323)
    onWall(1,.694,'mantle',.965)
    onWall(1,3.394,'garden',1.136)
    onWall(1,6.558,'baskets',1.196)
    onWall(1,8.651,'cane',1.143)
    sit(-2.219,-6.392,.034,1,3,.937)
    set('sorting',-2.219,-6.392,.034,.941)
    sit(2.337,-2.441,-.143,5,4,1.01)
    set('sorting',2.337,-2.441,-.143,1.002)
    lay(3,2.051,7.313,-p*.5,.937)
  }else if(id==='cacao'){
    onWall(-1,-8.157,'dipping',1.172)
    onWall(-1,-5.891,'larder',1.21,1.713)
    onWall(-1,-5.691,'cacao',1.12)
    onWall(-1,-3.404,'cane',1.317)
    onWall(-1,-1.046,'banded',1.294,.196)
    onWall(-1,1.906,'larder',1.188,1.417)
    onWall(-1,2.429,'baskets',.958)
    onWall(-1,5.278,'cacao',1.183)
    onWall(-1,7.917,'granary',1.088)
    onWall(1,-7.778,'baskets',1.209)
    onWall(1,-5.838,'mantle',1.103,.241)
    onWall(1,-3.831,'cacao',.968)
    onWall(1,-2.039,'hanks',.93,2.252)
    onWall(1,2.737,'garden',1.102)
    onWall(1,4.771,'cane',1.161)
    onWall(1,6.243,'larder',1.,1.551)
    onWall(1,8.358,'cacao',.904)
    sit(-2.358,-1.271,.265,5,1,1.012,2)
    sit(2.481,5.637,-.121,2,1,.99)
    set('sorting',2.481,5.637,-.121,1.053)
    lay(1,-1.996,6.448,p*.5,.938)
  }else if(id==='baskets'){
    onWall(-1,-7.934,'baskets',.866)
    onWall(-1,-5.781,'scores',1.043)
    onWall(-1,-3.751,'rushes',.887)
    onWall(-1,-1.88,'cane',.983)
    onWall(-1,2.791,'baskets',1.026)
    onWall(-1,5.272,'rushes',1.09)
    onWall(-1,5.85,'hanks',.86,2.549)
    onWall(-1,7.505,'cane',1.276)
    onWall(1,-7.921,'cane',.964)
    onWall(1,-5.995,'rushes',1.023)
    onWall(1,-3.849,'baskets',.981)
    onWall(1,-1.392,'scores',1.033)
    onWall(1,1.141,'larder',.979,1.376)
    onWall(1,3.306,'rushes',.971)
    onWall(1,5.703,'mantle',1.108,.274)
    onWall(1,7.952,'baskets',.937)
    sit(1.835,-1.41,.058,1,2,.987)
    set('sorting',1.835,-1.41,.058,.926)
  }else if(id==='paper'){
    onWall(-1,-7.662,'cane',.861)
    onWall(-1,-5.442,'paper',.979)
    onWall(-1,-3.632,'scores',.923)
    onWall(-1,-1.916,'baskets',.76)
    onWall(-1,2.374,'cane',1.002)
    onWall(-1,3.651,'scores',.966)
    onWall(-1,5.559,'paper',1.08)
    onWall(-1,7.756,'baskets',.766)
    onWall(1,-7.467,'cane',1.035)
    onWall(1,-5.338,'banded',.969)
    onWall(1,-2.341,'larder',.941,1.136)
    onWall(1,-.173,'paper',1.016)
    onWall(1,2.27,'paper',.947)
    onWall(1,5.372,'mantle',.931)
    onWall(1,7.538,'larder',.706,1.103)
    sit(-1.467,-3.481,.255,3,2,.943)
    set('sorting',-1.467,-3.481,.255,.947)
    lay(1,-1.369,4.929,p*.5,.896)
  }
  if(!list.length){
    // A modest default stock for new buildings until their fixtures
    // are supported by both the compiler and matching collision data.
    const end=room.depth*.5-wall
    for(const side of [-1,1]){
      const opening=Math.max(...[room.front,room.back].map(q=>side*q.u+.5*q.width))
      const free=half-opening-.251
      if(free<.919||end<3.051)continue
      const k=Math.min(.877,free/1.66)
      const x=side*(half-.883*k)
      for(let j=0;j<Math.floor((end-.56)/1.372/k);j++){
        const z=-end+1.433*k+j*2.65*k
        if(side===court&&Math.abs(z)<.922+1.26*k)continue
        const pick=(room.seed+3*j+side+4)%6
        lay(pick,x,z,-side*p*.5,k)
      }
    }
  }
  return {list,staff,smoke,stalls}
}
