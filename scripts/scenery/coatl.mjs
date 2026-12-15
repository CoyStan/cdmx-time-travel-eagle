// Original carving, informed by the continuous lip and scroll profiles
// of the excavated platform heads. The cold and warm pigments are
// instance parameters. The red, black and lime bands are in the stone.
import {bench,reliefLod} from './lapidary.mjs'
import {surf,role} from '../../src/native/materials.js'
const {sin,cos,PI,abs,exp,max,sqrt,min}=Math
const tau=2*PI
const glaze='glaze',red=0x984429,chili=0x6e2a1d,black=0x312d29,cream=0xd8c5a3,slate=0x695b4b
const gold=0xb7803e,basalt=0x554d45,lip=0x98432e
export function head(){
  const d=bench([-1.43,-.18,-1.79],[1.43,1.97,1.97],.015)
  // Squat body of a single block. The open cavity leaves a deeply
  // shadowed line under the continuous undulating upper jaw.
  d.block([0,.532,-.059],[1.066,.576,1.418],.186,basalt)
  d.block([0,.843,-.836],[1.082,.773,.651],.274,glaze,.128)
  d.block([0,.708,.199],[1.037,.355,1.232],.238,black,.08)
  d.block([0,.892,.812],[1.265,.277,1.158],.219,black,.069,'cut')
  d.block([0,.286,.326],[1.085,.272,1.234],.203,slate,.059)
  d.block([0,.429,.477],[1.059,.124,1.13],.109,red,.049)
  d.block([0,.807,.22],[.957,.437,.854],.148,black,.052)
  d.block([0,.693,1.083],[.818,.164,.174],.112,chili,.027)
  d.block([0,1.297,.104],[1.086,.273,1.363],.25,glaze,.14)
  const arch=x=>.101*cos(PI*.89*x)-.037*cos(PI*2.24*x)
  // Bands across the face, falling toward both corners.
  for(const [y,z,r,tone] of [[1.42,1.302,.204,glaze],[1.231,1.354,.178,red],[1.082,1.399,.118,cream]]){
    d.curve(24,t=>{
      const x=(t-.5)*1.902
      return [x,y+arch(x),z-.11*x*x,r*(1.-.079*x*x)]
    },tone,.052)
  }
  d.block([0,1.512,-.085],[.921,.119,1.076],.109,glaze,.124)
  for(const s of [-1,1]){
    // A volute continuous with the lip, seen in profile. Secondary
    // ridges return around the scroll into the stone.
    for(const [lift,r,tone,x] of [[.218,.24,glaze,.912],[.063,.161,lip,.986],[-.111,.133,cream,1.01]]){
      const path=[]
      for(let j=0;j<=25;j++){
        const t=j/25
        path.push([s*(x+.033*sin(t*PI)),1.03+lift+.057*sin(2*PI*t)-.139*sin(PI*t)+.54*t**6,
          1.293-1.966*t,r])
      }
      for(let j=1;j<=40;j++){
        const t=j/40,a=1.44+tau*.817*t
        const radius=(.588+lift*.746)*(.89-.46*t)
        path.push([s*(x-.156*t),.934+radius*sin(a),-.727+radius*cos(a),r*(1-.311*t)])
      }
      d.stroke(path,tone,.042)
    }
    // Rear curl and socket of the lateral eye.
    d.sphere([.962*s,.916,-.922],[.21,.49,.422],red,.107)
    d.sphere([1.212*s,.872,-.853],[.197,.322,.231],chili,.058,'cut')
    // Low scroll in the recessed cheek. Recut the ear of the spiral.
    d.curve(42,t=>{
      const a=.41+t*1.652*PI
      const r=.389-.28*t
      return [s*(1.117-.057*t),.897+.937*r*sin(a),-.851+.83*r*cos(a),.081-.04*t]
    },red,.026)
    d.curve(31,t=>[s*1.081,.926+.46*sin(t*PI),-.832+.419*cos(t*PI),.053],cream,.029)
    d.sphere([s*1.012,1.309,.519],[.223,.392,.438],glaze,.119)
    d.sphere([s*1.263,1.276,.429],[.154,.236,.337],black,.042,'cut')
    d.curve(28,t=>[s*1.168,1.287+.155*sin(t*tau),.432+.246*cos(t*tau),.041],cream,.025)
    d.sphere([s*1.121,1.282,.439],[.077,.146,.22],black,.012)
    d.curve(17,t=>[s*1.162,1.325+.241*sin(.013+PI*t)+.035*t,.391+.412*cos(PI*t),.066-.009*t],glaze,.038)
    // Channel along the brow rolls over the nostril.
    d.sphere([s*.51,1.496,1.351],[.432,.188,.286],glaze,.08)
    d.sphere([s*.49,1.539,1.652],[.237,.068,.149],black,.029,'cut')
    d.curve(22,t=>[s*(.49+.252*cos(t*tau)),1.53+.084*sin(t*tau),1.557-.031*cos(t*tau),.046],glaze,.017)
    d.curve(14,t=>[s*(.715+.324*t),1.584+.086*sin(PI*t),1.48-.67*t,.057+.024*t],glaze,.026)
    d.curve(17,t=>[s*(.62+.33*t),1.594+.08*sin(PI*t),1.46-.81*t,.024+.011*t],chili,.02,'cut')
    d.curve(22,t=>{
      const a=1.89+t*tau*.836
      return [s*(.819+.194*cos(a)*(1.-t*.66)),1.476+.155*sin(a)*(1.-t*.79),1.435-.167*t+.032*sin(a),.043]
    },slate,.018,'cut')
    d.curve(18,t=>[s*1.086,.323+.008*sin(t*tau),1.387-2.282*t,.028+.007*t],black,.009,'cut')
    // Fangs are blunt, integral to the lower block.
    d.stroke([[s*.736,1.058,1.356,.143],[s*.745,.938,1.407,.138],[s*.754,.723,1.434,.104],[s*.759,.534,1.374,.046]],cream,.039)
    for(let i=0;i<3;i++){
      const z=1.034-.317*i
      d.block([s*.923,.7,z],[.114,.218,.121],.049,i===0?cream:0xd8c5a5,.024)
    }
    for(let j=0;j<3;j++)d.sphere([s*(.163+j*.305),.25,1.534],[.162,.19,.125],j===2?black:slate,.046)
    for(let i=0;i<7;i++){
      const z=.974-.338*i
      const x=.406+.127*sin(i*.751)
      d.sphere([s*x,1.609,z],[.347,.117,.247],i%2===0?glaze:0x7e6f5c,.029)
      d.curve(10,t=>[s*(x-.251+.502*t),1.72-.042*abs(2*t-1),z+.09*sin(PI*t),.024],black,.016,'cut')
    }
  }
  d.curve(16,t=>[0,1.675+.05*cos(3.9*t),-.938+t*2.26,.104-.012*t],glaze,.033)
  // Round cuts between the blocks and two narrow painted lines.
  for(let i=-2;i<=2;i++){
    const x=i*.318
    d.stroke([[x,.019,1.676,.031],[x,.208,1.65,.065],[x,.431,1.642,.026]],black,.018,'cut')
  }
  for(let j=0;j<2;j++){
    d.curve(31,t=>{
      const x=(t-.5)*1.899
      return [x,.981+arch(x)+j*.207,1.494-.131*x*x,j?.029:.024]
    },j?chili:slate,.013,'cut')
  }
  return d.finish({chip:.0049,warp:.0127})
}
export function carvings(mesh){
  const h=head()
  for(const [lod,n] of [68940,14900,3152].entries())mesh('coatl_head'+lod,reliefLod(h,n,lod===0?.029:lod===1?.022:.012),surf.carving,role.carving)
}
