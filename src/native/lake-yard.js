// All doors, light wells and threshold dimensions live in lake-homes.
// This is the working frontage, the boat landing and the upper drying
// terrace. It shares the same local frame as the through-flight.
import {surf as S} from './materials.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
import {timberLanding} from './landing.js'

const {PI}=Math
export function lakeYard({room,scene,ground,loc,guard,put,slab,bar,top,apron,foundation}){
  const {y,width,depth,face,band}=room
  const far=depth/2,dock=apron/2
  const timber=0x98714e,cream=0xf4e4cc
  function pair(name,u,b,v,w,h,d,dye,angle=0,near=23,distant=133,tag='L'){
    if(!scene.pack.models[name])return
    const alias=name.endsWith('00')?name.slice(0,-1)+1:name+tag
    if(!scene.pack.models[alias]){put(name,u,b,v,w,h,d,dye,distant,DETAIL,angle);return}
    const q=put(name,u,b,v,w,h,d,dye,near,LIVE,angle)
    const [a,k]=loc(u,v)
    scene.commonBounds(q,scene.place(alias,a,y+b,k,face+angle,w,h,d,dye,distant,DETAIL,near))
  }
  const stock=(name,u,b,v,size,a=0)=>pair('trade_'+name,u,b,v,size,size,size,0xfff6e7,a,17,79,'_mid')
  const seasonal=(name,u,b,v,w,h,d,color,a=0,distance=223)=>{
    if(scene.pack.models[name])put(name,u,b,v,w,h,d,color,distance,DETAIL,a)
  }
  // The flight is at sill height. Below it, a usable staircase and
  // the water end of the platform use the exact dimensions of Steps.
  const stairHeight=(y-.091)/1.665
  const [a,b]=loc(0,dock-.131)
  put('Steps',0,-y,dock-.131,1.057,stairHeight,1.056,0xf6deba,239,DETAIL)
  timberLanding(ground.cover,a,0,b,face,1.057,stairHeight,1.056)
  for(const k of [-1,1]){
    put('faced'+(k>0?1:4),0,-y,k*(dock-.016),foundation/6.032,stairHeight,.83,0xe3d8c2,157,DETAIL,k>0?0:PI)
    for(let i=0;i<3;i++){
      const v=(i-1)*apron/3
      put('faced'+((i+3+k)%6),k*(foundation/2-.027),-y,v,apron/18,stairHeight,.731,0xe2cdb2,148,DETAIL,k*PI*.5)
    }
    // Stone footings below two open trellises. Wall growth and fired
    // urns break the long line above the water, clear of the doors.
    const u=k*2.796
    slab(S.rubble,0xb9a589,u,-.122,far+.44,1.33,.218,.826)
    slab(S.lime,0xdebb8d,u,.064,far+.42,1.35,.107,.831)
    stock(k<0?'jar5':'flower1',u,.17,far+.447,1.247,k*.164)
    guard(u,.17,far+.447,1.023,k<0?.613:1.107,.501,true,'goods')
    seasonal('bank_wad'+(k>0?1:0),k*3.31,-.073,dock,.756,1.069,.964,0xfff5ed)
    if(k>0)seasonal('courts_herb1',u,-.092,dock-.416,1.33,1.366,1.22,0xfffcec,.127)
    else stock('produce3',u,-.083,dock-.716,.994,.131)
    guard(u,-.084,dock-.51,1.249,.494,.549,true,'goods')
    // Narrow roof channels extend into the air to shed rainwater.
    pair('terrace_pipe'+(k>0?1:0),3.296*k,top-.049,far+.108,1.019,.81,.954,0xf0bf91,0,34,113)
    pair('terrace_air'+(k>0?2:0),2.317*k,3.363,far+.011,.98,1.11,1.072,0xffe9cc,0,26,133)
  }
  // A pole-and-cane shade whose lowest member sits above the head.
  // Supports are embedded in the areas of solid wall either side.
  pair('dwelling_shade3',-.033,3.711,far-.018,1.514,1.027,.727,0xf9dfb1,0,41,251)
  for(const side of [-1,1]){
    const u=side*3.473
    pair('dwelling_post',u,-.101,far+1.571,1.08,1.285,1.13,0xe8cbab)
    guard(u,-.101,far+1.571,.186,3.461,.196,true,'post')
    slab(S.basalt,0xa48e77,u,-.101,far+1.571,.35,.292,.353)
    bar(S.lime,0xc9824c,u,.156,far+1.571,.341,.039,.339,154)
    for(const k of [-1,1]){
      const span=.117*k
      bar(S.timber,timber,u+span,3.262,far+.789,.111,.17,1.71,231)
    }
    guard(u,3.259,far+.805,.345,.17,1.722,true,'beam')
  }
  slab(S.timber,0xaa774b,0,3.223,far+1.514,7.546,.184,.178,'hewn','beam')
  guard(0,3.415,far+.78,7.27,.184,1.59,true,'beam')
  // The rack is set back on the west corner so it does not cap the
  // roof light. It can be reached by ladder from the garden side.
  const cx=-1.828,cz=2.925
  const roof=top+.009
  const post=(u,v)=>{
    pair('dwelling_post',u,roof,v,.873,.87,.909,0xe9c79f,.08,34,238)
    guard(u,roof,v,.176,2.363,.181,true,'post')
    bar(S.lime,band,u,roof+.129,v,.207,.157,.22,124)
    bar(S.lime,cream,u,roof+.287,v,.211,.053,.218,126)
  }
  for(const sign of [-1,1]){
    for(const k of [-1,1])post(cx+sign*1.329,cz+k*1.148)
    const u=cx+1.339*sign
    slab(S.timber,timber,u,roof+2.19,cz,.162,.181,2.767,'hewn','beam')
    slab(S.timber,timber,cx,roof+2.136,cz+1.13*sign,3.189,.146,.131,'hewn','beam')
  }
  for(let j=0;j<7;j++){
    bar(S.timber,timber,cx+(j-3)*.454,roof+2.263,cz,.093,.088,2.866,248)
  }
  pair('dwelling_shade2',cx,roof+2.558,cz-1.389,.729,.711,1.284,0xf2e4c9,0,44,329)
  guard(cx,roof+2.269,cz,3.49,.283,2.693,true,'beam')
  // The softly moving fringe has no solid infill.
  pair('arcade_strand00',cx,roof+2.139,cz+1.21,1.064,.766,.911,0xeedbba,0,23,119)
  stock('mat3',cx,roof,cz,.884,.086)
  guard(cx,roof,cz,1.886,1.097,1.065,true,'goods')
  seasonal('courts_bed1',1.524,roof,2.078,1.122,1.,1.09,0xfffef0,.071)
  seasonal('courts_herb0',2.378,roof,.622,1.,1.,1.,0xe0e2bc,.046)
  seasonal('courts_fold1',1.72,top+.324,far-.102,1.132,.878,1.,0xa5dddd)
  seasonal('bank_wad1',-2.037,top+.345,far-.056,1.345,1.167,.856,0xdadfb4)
  seasonal('bank_wad0',-width*.5+.115,top+.333,-2.629,1.394,1.116,1.,0xefdcac,-PI/2)
  guard(1.527,roof,2.079,2.325,.326,1.251,true,'goods')
  // The ladder rests at the other end and above a paved band.
  pair('dwelling_ladder',1.938,-.089,-far,.881,.961,1.213,0xffffff,PI,33,111)
  guard(1.938,-.088,-far-.367,.62,4.402,.561,true,'post')
  stock('jar1',-1.823,-.087,-far-.641,1.187,-.12)
  guard(-1.821,-.081,-far-.643,.921,.615,.517,true,'goods')
}
