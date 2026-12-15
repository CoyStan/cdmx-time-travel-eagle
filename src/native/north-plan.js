// The same measured courses feed mesh construction, free flight and the
// guide's conservative envelope. Positions are local to each assembly.
// Axes follow the city. The stairs descend to the west (+Z).
import {surf as S} from './materials.js'

export const northBase=1.6,deckLevel=3.53
export const cause=[-588,373.5]
export const topLevel=deckLevel+32
export const lip=4.48
export const crownD=24.16,crownW=40.16
export const landing=cause[1]+crownD*.5+1.415
export const stairRun=30.72
export const foot=landing+stairRun
export const sides=[-1,1]
export const weather=0xd3c29e,red=0xae3924,char=0x493833,bone=0xf7ead1,
  basalt=0x8b8177,blue=0x316b80,dusk=0x1c4252,dark=0x71241f,ochre=0xc18136,turquoise=0x398177
// x, bottom, z, width, height, depth, tint, surface, arris, top inset.
export function stage(k,slab){
  const w=76-2*lip*k,d=60-2*lip*k
  const belt=(y,i,h,col,mat=S.lime,s=.058,taper=0)=>slab(0,y,0,w-2*i,h,d-2*i,col,mat,s,taper)
  belt(-.021,.13,.448,0xb7a38e,S.basalt,.077)
  belt(.378,.037,.263,0xf3e7cf)
  belt(.571,.164,5.672,k%2?0xeddabc:0xf1e3ce,S.lime,.067,3.276)
  belt(6.163,3.298,.216,weather)
  belt(6.334,3.198,.305,bone)
  belt(6.561,3.289,.728,k===3?red:0xd3ad8e)
  belt(7.224,3.134,.251,bone)
  belt(7.456,3.281,.302,k%2?0x8c2d19:0xac4a2c)
  belt(7.735,3.123,.265,0xe5d8bd,S.lime,.047)
}
export function sanctum(north,slab){
  const pigment=north?blue:red,shade=north?dusk:dark
  const belt=(y,w,h,d,col,bevel=.055,taper=0,mat=S.lime)=>slab(0,y,0,w,h,d,col,mat,bevel,taper)
  belt(-.033,16.801,.485,14.161,basalt,.063,.061,S.basalt)
  belt(.419,16.54,.517,14.,weather,.057,.219)
  belt(.908,16.44,.216,13.985,0xf7e6c2)
  // Walls enclose a vestibule. The two central pilasters are detached.
  slab(0,1.085,-1.73,15.48,5.718,9.11,bone,S.lime,.065)
  slab(0,1.124,2.946,7.539,5.638,.399,0x39231e,S.timber,.041)
  for(const s of sides){
    const u=s*5.93
    slab(u,1.079,4.49,3.691,5.702,3.826,pigment,S.lime,.057)
    slab(u,1.126,5.249,3.834,.571,2.395,shade,S.lime,.035)
    slab(s*3.757,1.109,4.751,.898,5.704,3.811,0xe9d9c4,S.lime,.046)
    slab(s*2.756,1.111,5.858,.664,5.751,.687,0xc9552a,S.lime,.038)
    slab(s*2.756,1.109,5.858,.83,.346,.888,basalt,S.basalt,.052)
    slab(s*2.756,6.023,5.858,.839,.746,.876,weather,S.lime,.052)
  }
  slab(0,1.106,4.213,3.421,1.166,1.837,weather,S.basalt,.052)
  slab(0,2.223,4.173,2.593,.383,1.612,red,S.lime,.051)
  slab(0,2.591,4.173,2.881,.369,1.981,bone,S.lime,.063)
  for(let j=0;j<4;j++)slab(0,.281*j,8.094-j*.305,6.62,.281, .359,pigment,S.paving,.035)
  belt(6.696,16.06,.581,13.715,bone)
  belt(7.239,16.414,.253,14.024,shade)
  belt(7.461,16.958,.832,14.421,0xe4b28a)
  belt(8.236,17.26,.346,14.691,0xf2dbb3)
  belt(8.554,16.512,3.941,14.,pigment,.083,.92)
  belt(12.436,15.04,.489,12.616,bone)
  belt(12.892,15.316,.247,12.884,shade)
  belt(13.092,14.788,3.223,12.064,pigment,.091,.814)
  belt(16.233,13.583,.285,10.883,weather)
  belt(16.461,13.682,.525,10.937,shade)
  belt(16.929,13.697,.363,10.975,bone)
  for(const s of sides){
    slab(0,17.251,s*4.91,13.202,.391,.782,weather,S.lime,.049)
    slab(s*6.193,17.267,0,.794,.345,9.18,weather,S.lime,.042)
  }
}

