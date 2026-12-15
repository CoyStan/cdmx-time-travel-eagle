// Sculptures for the upper parapets. These are interpretations of the
// cut conch and butterfly described for the two shrines, modelled in metres.
// Both faces are worked. No image projections or flat cutouts.
import {bench,reliefLod} from './lapidary.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {sin,cos,PI}=Math
const tau=2.*PI
const paint='glaze',black=0x312520,cream=0xe9dabc,red=0xab482a,green=0x35685c
const earth=0x723721,gold=0xc1863c,rock=0xa28d73,midnight=0x213541
const ends=[-1,1]
function ornament(){
  const d=bench([-.911,-.132,-.47],[.911,2.445,.47],.0094)
  d.block([0,.103,0],[.34,.188,.275],.058,rock)
  d.block([0,.443,0],[.231,.411,.159],.076,cream,.044)
  for(let i=0;i<3;i++){
    d.block([0,.263+i*.108,0],[.276-i*.007,.062,.196],.045,paint,.022)
    for(let j=-2;j<=2;j++)d.stroke([[j*.087,.25+i*.108,.185,.016],[j*.087,.3+i*.108,.202,.016]],midnight,.012,'cut')
  }
  return d
}
export function shell(){
  const d=ornament()
  d.block([0,.86,0],[.366,.393,.171],.159,cream,.062)
  for(let i of ends){
    for(let j=-1;j<=1;j++){
      const lobe=t=>[i*(.255+.283*t),.884+j*(.092+.296*t),0,.123+.026*sin(t*PI)]
      d.curve(9,lobe,cream,.031)
      for(let s of ends){
        d.stroke([.29,.57,1].map(t=>{
          const [x,y]=lobe(t)
          return [x,y,s*.117,.07-.013*t]
        }),green,.014,'cut')
        const [x,y]=lobe(.844)
        d.sphere([x,y,.109*s],[.041,.041,.043],paint)
      }
    }
  }
  const curl=t=>[.193*sin((t-.14)*tau)-.072,.988+1.248*t+.056*sin(t*PI),0,.217-.157*t*t]
  d.curve(45,curl,cream,.048)
  for(const s of ends){
    // Openwork grooves on both sides of the stone's curved beak.
    d.curve(58,t=>{
      const [x,y,z,r]=curl(t)
      return [x,y,r*.937*s,r*.474]
    },midnight,.014,'cut')
    for(let j=1;j<7;j++){
      const [x,y,z,r]=curl(j*.125)
      d.sphere([x,y,r*.667*s],[r*.33,r*.282,r*.23],paint,.011)
    }
    d.sphere([0,.866,.129*s],[.383,.368,.117],paint,.039)
    d.curve(54,t=>{
      const a=t*1.132*tau-.5
      return [.303*cos(a),.866+.312*sin(a),.209*s,.045]
    },cream,.014)
    d.curve(73,t=>{
      const a=3.76+t*tau*1.772
      const r=.256-.234*t
      return [r*cos(a),.866+r*sin(a),(.246-.013*t)*s,.043-.014*t]
    },midnight,.011,'cut')
    d.curve(36,t=>{
      const a=3.71+t*tau*1.041
      const r=.199-.135*t
      return [r*cos(a),.866+r*sin(a),.24*s,.024-.005*t]
    },cream,.012)
  }
  return d.finish({warp:.0049,chip:.0028})
}
export function butterfly(){
  const d=ornament()
  // Red stone wings flaring in pairs around a stacked core. The cuts
  // separate each segment in silhouette, even through the shadow map.
  d.block([0,.963,0],[.227,.487,.171],.065,cream,.023)
  for(const i of ends){
    for(const j of ends){
      const w=j<0?.401:.528
      const lane=t=>[i*(.112+w*t),1.076+j*(.082+.313*t),0,.124+.073*t]
      d.curve(12,lane,paint,.066)
      const [x,y]=lane(1)
      d.block([x-i*.044,y+.045*j,0],[.141,.258,.144],.069,red,.046)
      for(let k=0;k<3;k++){
        const t=.716+.137*k,p=lane(t)
        d.block([p[0]+i*.037,p[1]+j*(.109+.071*k),0],[.076,.103,.117],.056,k===0?gold:paint,.016)
      }
      for(const s of ends){
        d.curve(14,t=>{
          const [x,y]=lane(.14+.78*t)
          return [x,y,s*(.118+.051*t),.062+.018*t]
        },earth,.017,'cut')
        d.sphere([x-.048*i,y-.027*j,.163*s],[.083,.092,.051],cream,.022)
        d.stroke([[x,y-j*.159,.125*s,.036],[x,y+j*.222,.128*s,.039]],gold,.01)
        for(let k=0;k<4;k++){
          const [x,y]=lane(.18+.169*k)
          d.sphere([x-i*.034,y+j*.092,(.122+.011*k)*s],[.049,.049,.034],cream,.014)
        }
      }
    }
    d.curve(19,t=>[i*(.036+t*.225),1.418+.447*t+.097*sin(PI*t),0,.082-.019*t],gold,.022)
    d.sphere([.264*i,1.87,0],[.108,.111,.094],paint,.029)
    d.sphere([.091*i,1.443,.094],[.094,.088,.109],black,.022)
    for(let j=0;j<=4;j++){
      const width=.143+.04*cos(j*1.71)
      d.block([0,.653+j*.121,.121*i],[width,.067,.102],.046,j%2?earth:gold,.019)
    }
    d.sphere([0,1.27,.17*i],[.18,.175,.097],cream,.022)
    d.sphere([0,1.27,.249*i],[.093,.091,.031],black,.014,'cut')
  }
  return d.finish({warp:.0042,chip:.0021})
}
export function ornaments(mesh) {
  for(const [name,g] of [['shell',shell()],['papalotl',butterfly()]]){
    for(const [k,n] of [18016,2432,446].entries()){
      mesh('coatl_'+name+k,reliefLod(g,n,k===0?.033:k===1?.024:.012),S.carving,role.carving)
    }
  }
}
