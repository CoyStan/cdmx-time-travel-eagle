// Face direction for the individual members of the cast. The measurements
// are weights on the CC0 MPFB targets. Fit the wearables afterwards, in
// the same coordinates, to keep the eyes and brows on the lids.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
export const targets=JSON.parse(gunzipSync(readFileSync('art/mh/portrait.bin.gz')))
const {abs}=Math
//             skull, strength, cheeks, fullness, chin width, length,
// nose tip, bridge, depth, mouth corners, breadth, upper lip, eye, brow
const profile=[
 ['square',     .49,.43, .12, .35,-.26, .01,.34, .23, .04, .64,.23,-.33,-.43],
 ['round',      .61,.21, .36, .05,-.48, .44,  0,-.15, .64, .45,.09, .29, .62],
 ['rectangular',.41,.36,-.26, .49,-.09,-.22,.54, .25, .11, .61,-.2,-.16,-.21],
 ['diamond',    .34,.44,-.16, .20, .03,-.07,.49,-.05, .58, .33,.23, .44, .53],
 ['square',     .26,.11,-.23, .43, .14,-.19,.13, .07, .01, .14,-.2,-.65, .14],
 ['oval',       .28,.46,-.13,-.19, .12,-.11,.24,-.12, .27,-.23,.36, .34, .21],
 ['round',      .65,.11, .59, .68,-.61, .18,  0,-.27, .53, .47,.13, .13,-.39],
 ['rectangular',.39,.45,-.41, .29, .02,-.18,.39, .11,-.08,-.09,.09, .09, .54],
 ['triangular', .39,.16, .24, .16,-.24, .41,.31, .04, .11, .28,-.4, .05, .56],
 ['oval',       .52,.52,-.06,-.15, .15, .03,.24, .09, .72, .23,.32,-.44,-.36],
 ['square',     .66,.71,-.18, .46, .16,-.39,.61, .39, .28, .81,-.5,-.71, .39],
 ['round',      .45,.27, .43, .28,-.39,-.15,.21,-.31, .31, .51,-.3,-.29,-.71],
 ['diamond',    .37,.46, .41,-.03, .02, .23,.19,-.23, .61, .07,.16,-.18, .16]
]
export function likeness(shape,id,age){
  const parts=profile[id]
  if(!parts)return
  const [skull,weight,cheek,volume,chin,length,point,arch,depth,corner,mouth,lip,eye,brow]=parts
  function add(tag,amt){
    if(!amt)return
    for(const [i,x,y,z] of targets[tag]){
      shape[i].x+=x*amt;shape[i].y+=y*amt;shape[i].z+=z*amt
    }
  }
  function vary(tag,amount,inc='incr',dec='decr'){
    add(tag+'-'+(amount>0?inc:dec),abs(amount))
  }
  add('head-'+skull,weight)
  add('head-age-incr',age*.684)
  vary('head-fat',volume*.316)
  vary('chin-width',chin)
  vary('chin-height',length-.087)
  add('chin-prominent-incr',arch*.392)
  add('chin-bones-incr',age*.24)
  add('nose-nostrils-width-incr',.154+cheek*.49)
  vary('nose-scale-depth',depth)
  add('nose-width1-incr',weight*.56)
  add('nose-hump-incr',arch*.73)
  add('nose-curve-convex',arch*.44)
  vary('nose-point',point,'up','down')
  add('nose-point-width-incr',volume*.37+.33)
  add('nose-base-up',point*.29)
  vary('mouth-angles',corner,'up','down')
  vary('mouth-upperlip-volume',lip)
  add('mouth-scale-vert-decr',age*.666)
  vary('mouth-scale-horiz',mouth)
  vary('eyebrows-angle',brow*.68,'up','down')
  vary('eyebrows-trans',brow*.56,'up','down')
  for(const s of ['l-','r-']){
    const difference=((id+2)*7%9-4)*(s==='l-'?.021:-.021)
    add(s+'cheek-bones-incr',cheek+difference*.32)
    vary(s+'cheek-volume',volume)
    add(s+'cheek-trans-up',cheek*.721)
    add(s+'eye-bag-incr',age*.991)
    vary(s+'eye-height2',eye*.64+difference+.089)
    vary(s+'eye-corner2',eye*.766-difference,'up','down')
    vary(s+'eye-corner1',-eye*.411+difference,'up','down')
    add(s+'eye-eyefold-concave',age*.426)
  }
}
