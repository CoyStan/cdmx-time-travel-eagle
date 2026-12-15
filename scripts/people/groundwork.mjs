// Shape the wrap over a folded leg. A standing garment driven by the
// thigh would flip up and expose its lining as the hip angle closes.
// These contours are relative to the pelvis with a seat height of .341 m.
import {hang,pleat} from './linen.mjs'
import {smooth} from '../../src/native/math.js'
const {PI,sin,cos,abs,sign,pow,max,min}=Math
const tau=2*PI
const rounded=(x,q)=>sign(x)*pow(abs(x),q)
const lerp=(a,b,k)=>a+(b-a)*k
export function seatedWrap(g,body,style){
  const {woman}=style
  const y0=body.pivots[0].y
  const phi=style.kind*1.131
  const edge=woman?-.321:-.249
  g.lower=true
  hang(g,77,28,(u,t)=>{
    const a=tau*(u-.5)
    const s=sin(a),c=cos(a),front=Math.max(0,c)
    const back=max(0,-c)
    const k=smooth(.171,.991,t)
    const folds=pleat(u,t,phi)*(.91-.416*k)
    const cut=woman?.026:front*.034+back*.058
    const y=(edge+cut)*(1-t)+t*.081+.017*s**2*(1.-k)+.008*sin(7*a+phi)*(1-t)
    const seat=woman?.269:.245
    const x=rounded(s,.812)*(lerp(seat,.153,k)+folds+.017*cos(2*t))
    const contour=smooth(.152,.967,t)**1.53
    const zfront=woman?.478:.367
    const zback=woman?-.226:-.193
    const z=lerp(zback,.025-.124,contour)+(1+rounded(c,.747))*.5*lerp(zfront-zback,.247,contour)
    const sag=.012*sin(7*a+t*1.979)+.008*sin(11*a+3*t)
    const yy=y0+y+sag+.083*front*(1-k)
    return [[x,yy,z+folds*c],woman?0xc29976:0xe8d7b2,0,woman?.911:.537]
  },1,true,.162)
  if(!woman){
    // Overlap of the free end, which lies across both thighs.
    hang(g,21,21,(u,t)=>{
      const cross=(u-.5)*.183
      const z=lerp(.363,.167,t)+.006*cos(u*19+t*8)
      const y=y0-.124+.18*t+.011*cos(u*23+3*t)+.009*sin(t*17)
      return [[cross+.021*(1-t),y,z],0xffedc7,0,.63]
    },1,false,.21)
  }
}

