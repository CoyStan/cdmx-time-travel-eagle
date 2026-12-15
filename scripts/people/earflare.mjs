// Bound to the lobule on each fitted head. Section along the axis in
// millimetres, returning through the hole. The rear flange grips the
// inside of the lobe. A narrower, slightly irregular rim catches light.
import {Vector3} from 'three'
import {surf} from '../../src/native/materials.js'
import {linear} from '../../src/native/math.js'
const {cos,sin,PI,round}=Math
const tau=PI*2
const cuts={
  3:[11.7,.363,.076,0x2c584b,0x397565,0x739783,0xd1a55c],
  5:[10.8,.272,.152,0x356b60,0x62a38e,0x99b49c,0x294f44],
  8:[8.1,.218,.187,0x935444,0xe1c49c,0xf4e1bd,0xab6440],
  10:[9.3,.373,.208,0x272429,0x412b25,0x7c5941,0xcda365]
}
const profile=[
  [-9,.47,0,.68],[-9.35,.59,1,.83],[-8.6,.72,1,1],[-6.9,.76,0,.9],
  [-5.4,.51,0,.61],[.7,.46,0,.76],[2.73,.69,1,.92],[4.15,.888,1,1.],
  [5.77,.992,1,.93],[6.72,1.,2,1.],[7.68,.933,1,.93],[7.97,.807,1,1.],
  [7.67,.757,0,.83],[7.98,.716,3,1.],[7.32,.614,1,.93],
  [6.31,.461,0,.76],[5.61,.381,1,.66],[4.44,.307,0,.43],[1.1,.273,0,.14],
  [-6.8,.265,0,.22],[-8.6,.363,0,.41],[-9,.47,0,.68]
]
export function earflare(w,body,kind){
  const [radius,yaw,dip,...colours]=cuts[kind]
  const palette=colours.map(k=>linear(k))
  const V=(...q)=>new Vector3(...q)
  for(const side of [-1,1]){
    const root=body.p[side===1?12041:5442].clone()
    const axis=V(side,-dip,Math.tan(yaw)).normalize()
    const right=V().crossVectors(axis,V(0,1,0)).normalize()
    const up=V().crossVectors(right,axis)
    root.addScaledVector(up,-.0027).addScaledVector(axis,-.0013)
    const rows=profile.length-1,sectors=23
    const start=w.cloth(sectors,rows,(u,t)=>{
      const i=round(t*rows)
      const [x,ratio,p,lift]=profile[i]
      const a=u*tau
      const nick=.993+.011*cos(3*a+kind)+.005*sin(9*a-.478)
      const radial=radius*ratio*nick
      const px=x*(.479+.521*radius/10.)+.125*cos(5*a)
      const at=root.clone().addScaledVector(axis,.001*px)
        .addScaledVector(up,.001*radial*cos(a)).addScaledVector(right,.001*radial*sin(a))
      const tint=palette[p].map(c=>c*lift*(.933+.132*sin(3*a+.83*kind)+.09*cos(7*a-1.29*t)))
      // Concentric polishing marks share the same chart on both ears.
      return [at.toArray(),tint,4,0,[u,1.-t]]
    },1,true,surf.bead)
    for(let j=0;j<=sectors;j++)w.seam.push([start+j,start+j+(sectors+1)*rows])
  }
}
