// A few loose lengths of warp hang from both ends of a lintel. Each
// impulse comes from the breast actually crossing the hanging plane.
// Work from elapsed flight time, so a seek rewinds every strand too.
import {smooth} from './math.js'

const {sin,cos,hypot,abs,min,max,exp,sign}=Math
const warp='courts_plucked_warp',knot='courts_plucked_binding',lint='courts_plucked_fibre'
const LIVE=19,panels=6,sections=6,ends=4,fibres=36
const colors=[0xf8daa2,0xffc065,0xfddc86,0xf6c993,0xbc7530,0xffedb8,0xe89b4a,0xb85936]
const woven=[0xf5bd52,0xc95836,0xf1b455,0x478386,0xf3ab49,0xd06434]
function cloth(scene,n,count){
  scene.reserve(n,count)
  scene.pack.models[n].passMask|=LIVE
}

export function windowDraught(scene,city){
  if(!scene.pack.models[warp]||!city.flyThroughs?.length)return ()=>{}
  const rows=[]
  for(const r of city.flyThroughs){
    if(r.fringe===false)continue
    const c=cos(r.face),b=sin(r.face)
    for(const side of [-1,1]){
      const o=side>0?r.front:r.back,v=side*(r.depth*.5-.064)
      rows.push({r,c,b,o,side,x:r.x+c*o.u+b*v,z:r.z-b*o.u+c*v,y:r.y+o.head,
        seed:1.618*rows.length+side,range:0})
    }
  }
  if(!rows.length)return ()=>{}
  const n=min(panels,rows.length)
  cloth(scene,warp,n*sections*ends)
  cloth(scene,knot,n*ends)
  cloth(scene,lint,n*fibres)
  const {place,align}=scene
  const near=[]

  function braid(row,side,index,time,wind,t){
    const {c,b,x,y,z,o,seed,r}=row
    const phase=seed+side*2.72+index*6.95
    const u=side*(o.width*.5-(index?.169:.074))
    const span=min(1.25,(o.head-o.sill)*(.582-.154*index+.029*cos(phase)))
    const ds=span/sections
    const hue=r.fringe?.[index]??woven[2*(Math.floor(seed*seed+2)%3)+(index^(side>0?1:0))]
    let px=x+u*c,py=y+.026,pz=z-u*b
    for(let j=0;j<sections;j++){
      const f=(j+.5)/sections
      const age=max(0,t-.063*f)
      // The light ends follow the pull a little after the top of the
      // braid, then double back and lose energy to air drag.
      const pull=wind*exp(-3.84*age)*sin(7.49*age/span)*smooth(0,.057,age)
      const pulse=1.18*pull*(1+.36*f)
      const flutter=.054*sin(3.53*time-2*f+phase)+.037*sin(time*5.94-.75*f)
      const angle=pulse+flutter+pull*.126*sin(21.42*age-3.74*f+phase)
      const cross=-.031*side*index+.033*cos(phase+time*3.74-4*f)-
        .128*side*abs(pull)*cos(.69+phase+f)
      const lo=sin(cross),v=sin(angle)*cos(cross)
      const dx=lo*c+v*b,dy=-cos(angle)*cos(cross),dz=-lo*b+v*c
      const turn=.198*sin(phase+time*4.34-3*f)+pull*.715*sin(phase+age*18-5*f)
      const a=cos(turn),h=sin(turn)
      // Rotate both perpendiculars around the bowed strand. A small
      // overlap between adjacent strips closes a sharp bend.
      const xx=a*c*cos(cross)+h*b*cos(angle)-a*b*sin(angle)*lo
      const xy=a*cos(angle)*lo+h*sin(angle)
      const xz=-a*b*cos(cross)+h*c*cos(angle)-a*c*sin(angle)*lo
      const yx=dy*xz-dz*xy,yy=dz*xx-dx*xz,yz=dx*xy-dy*xx
      const w=(index?.048:.071)*(.96+.057*cos(7*f+phase))
      const i=place(warp,px,py,pz,0,1,1,1,j===0||j===sections-2?0xeed1a0:hue,42,LIVE)
      align(i,xx*w,xy*w,xz*w,yx*w,yy*w,yz*w,dx*ds*1.045,dy*ds*1.045,dz*ds*1.045)
      px+=dx*ds;py+=dy*ds;pz+=dz*ds
      if(j===sections-1){
        const k=index?.738:1
        const i=place(knot,px,py,pz,0,1,1,1,0xfff4e8,34,LIVE)
        align(i,xx*k,xy*k,xz*k,yx*k,yy*k,yz*k,dx*k,dy*k,dz*k)
      }
    }
  }

  function scatter(row,e,t,eye){
    if(t<0||t>1.35||abs(e.flow)<6)return
    const {x,y,z,o,r,c,b}=row
    for(let j=0;j<fibres;j++){
      const side=(j%2)*2-1
      const f=j*7.3982+row.seed
      const age=t-.053*(1+sin(f*1.31))
      if(age<0)continue
      const air=1.94+.79*sin(f)+.64*cos(f*.59)
      const coast=-Math.expm1(-age*air)/air
      const away=side*(o.width*.5-.106+.047*cos(f*2.76))
      const kick=2.8*cos(f*.594)+1.42
      const u=away-coast*side*kick
      const v=e.flow*coast*(.133+.072*sin(f*.43))
      const h=y-(.35+.64*(.5+.5*cos(f*.951)))*(o.head-o.sill)*.68+
        (.31+1.975*sin(3.173*f)+.14*e.lift)*coast-2.16*age*age
      if(h<r.y+.027)continue
      const px=x+u*c+v*b,pz=z-u*b+v*c
      const size=smooth(.008,.069,age)*smooth(1.26,.56,age)*smooth(.38,.786,hypot(px-eye.x,h-eye.y,pz-eye.z))
      if(size<.057)continue
      const a=f+age*(7.42+3*cos(f)),ca=cos(a),sa=sin(a),p=f+age*11.82
      const cp=cos(p),sp=sin(p)
      const length=size*(.037+.017*cos(3.184*f)),width=size*(.007+.003*sin(f))
      const i=place(lint,px,h,pz,0,1,1,1,colors[j%colors.length],14,LIVE)
      align(i,ca*cp*length,sp*length,-sa*cp*length,-ca*sp*length,cp*length,sa*sp*length,
        sa*width,0,ca*width)
    }
  }

  return (s,camera)=>{
    const eye=camera.position
    near.length=0
    for(const row of rows){
      row.range=(eye.x-row.x)**2+(eye.y-row.y)**2+(eye.z-row.z)**2
      if(row.range<44*44)near.push(row)
    }
    if(near.length>panels)near.sort((a,b)=>a.range-b.range)
    const time=s.elapsed||0
    for(let j=0;j<min(panels,near.length);j++){
      const row=near[j]
      let gust=null
      for(let i=(s.moments?.length||0)-1;i>=0;i--){
        const e=s.moments[i]
        if(time-e.at>1.85)break
        if(e.kind==='draught'&&e.room===row.r.id&&e.side===row.side&&e.at<=time){gust=e;break}
      }
      const age=gust?time-gust.at:0
      if(gust)scatter(row,gust,age,eye)
      for(const side of [-1,1]){
        const wind=gust?sign(gust.flow)*smooth(3,22,abs(gust.flow))*
          (1.56+.259*side*gust.u-.18*gust.tuck):0
        for(let k=0;k<2;k++)braid(row,side,k,time,wind,age)
      }
    }
  }
}
