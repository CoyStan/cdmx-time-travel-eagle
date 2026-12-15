// Small solid silhouettes for the belt of towns, orchards and oak/pine
// woodland across the water. Each group has its own heights, colour and
// occlusion. These are seen at roughly 1–15 pixels per individual tree.
import * as T from 'three'
import {surf,role} from '../../src/native/materials.js'
import {random} from '../../src/native/math.js'
const {sin,cos,min,max,PI}=Math
const tau=2*PI
const white=[0xefdfbe,0xdfb888,0xce9d69,0xc38a58,0xceb49a,0xf7e6c8,0xe6d6b6]
const wood=[0xb7844d,0x9e7849,0xad8d5b,0x92603e,0x885d3d,0x997558]
const plaster=[0xfcf1d5,0xcf6043,0xb5502b,0xf6dfa5,0x427577,0xce512b]
const palette=[
  [0x6e7b3e,0x435a22,0x50652d,0x53662f,0x7e7933,0x677331],
  [0x3c572a,0x4a6a2d,0x7c8336,0x527546,0x738241,0x4b622d],
  [0x343e2a,0x435333,0x5d6d3c,0x6b6f3e,0x505d37,0x636f40],
  [0x41562f,0x324f32,0x395238,0x2b3a2c,0x396038,0x314c35]
]
function kit(){
  const p=[],n=[],paint=[],index=[],joints=[],layer=[],st=[]
  let tree=0
  function point(x,y,z,nx,ny,nz,col,v,mat=surf.far,u=0,t=0){
    const q=1/Math.hypot(nx,ny,nz)
    n.push(q*nx,q*ny,q*nz)
    paint.push(col.r*v,col.g*v,col.b*v)
    st.push(u,t);layer.push(mat);joints.push(tree,0)
    p.push(x,y,z)
    return p.length/3-1
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(paint,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(st,2))
    g.setAttribute('layer',new T.Uint8BufferAttribute(layer,1))
    g.setAttribute('joint',new T.Uint16BufferAttribute(joints,2))
    g.setIndex(index)
    return g
  }
  return {point,finish,index,bind:i=>tree=i}
}
export function fringe(mesh){
  const rng=random(53275),r=(a,b)=>a+rng()*(b-a),pick=xs=>xs[rng()*xs.length|0]
  const trees=[]
  for(let style=0;style<16;style++){
    const type=style>>2
    const tall=type===3
    const {point,index,finish,bind}=kit()
    const core=trees[style]=[]
    const layer=kit()
    const growth=random(799114+style*7)
    // Teeth of the crown. A fork of small leaves grows out of the same
    // branch volume at every level of detail, on both sides of the ridge.
    function boughs(x,y,z,w,h,d,color,full){
      const max=tall?7:full?14:5
      for(let j=0;j<max;j++){
        const a=j*2.399963+growth()*.52
        const rise=full&&j===0?.96:growth()*.8-.04
        const c=cos(a),s=sin(a)
        const skew=tall?.8-.68*rise:1.-.6*rise*rise
        const span=(tall?.731:.831)+growth()*.43
        const width=.577+growth()*.69
        const tile=(tall?8:type===0?4:0)+floor4(growth())
        const u=tile%4,t=tile>>2
        function leaf(tip,k){
          const reach=(tip?span:.261)*skew
          const drift=(k-.5)*width
          const v=tip?.081:.83
          return layer.point(x+w*(c*reach+s*drift),y+h*(rise+(tip?.23:-.62)+.146*drift),
            z+d*(s*reach-c*drift),c+.44*s*drift,rise*.89+(tip?.21:-.13),s-.44*c*drift,
            color,tip?2.146:1.26,surf.spray,(u+.031+.938*k)/4,1-(t+v)/4)
        }
        const b=leaf(0,0);leaf(0,1);leaf(1,0);leaf(1,1)
        layer.index.push(b,b+1,b+3,b,b+3,b+2)
      }
    }
    function crown(x,y,z,w,h,d,color,full){
      boughs(x,y,z,w,h,d,color,full)
      w*=.756;h*=.887;d*=.748
      const k=full?6:5,angle=r(0,tau)
      const tip=point(x+r(-.27,.27)*w,y+h,z+r(-.27,.27)*d,.01,1,-.08,color,r(1.42,1.83))
      const foot=point(x,y-h*.81,z,0,-1,0,color,.189)
      for(let v=0;v<k;v++){
        const a=angle+v*tau/k
        const c=cos(a),s=sin(a)
        const rad=r(.64,1.21)
        const bend=r(-.37,.209)
        point(x+c*w*rad,y+h*(tall?-.49+bend*.32:-.131+bend),z+s*d*rad,c,r(-.27,.367),s,color,r(.415,.849))
        if(full)point(x+(c-.26*s)*w*r(.47,.92),y+h*r(.23,.77),z+(s+.26*c)*d*r(.47,.92),c,r(.47,.98),s,color,r(.763,1.24))
      }
      for(let j=0;j<k;j++){
        const stride=full?2:1,a=foot+1+j*stride,b=foot+1+(j+1)%k*stride
        index.push(foot,a,b)
        if(full)index.push(a,a+1,b,b,a+1,b+1,tip,b+1,a+1)
        else index.push(tip,b,a)
      }
    }
    const count=[6,4,7,3][style%4]
    const fall=r(.54,.96)
    for(let i=0;i<count;i++){
      const x=(i-(count-1)*.5)*r(2.91,4.36),z=r(-5.6,5.6)
      bind(i);layer.bind(i)
      core.push([x,z])
      const h=r(5.8,11.83)*(tall?1.36:1)
      const w=h*(tall?r(.118,.19):type===0?r(.16,.34):r(.238,.424))
      const depth=w*r(.784,1.16)
      const color=new T.Color(pick(palette[type]))
      const bark=new T.Color(0x584732)
      const dx=r(-.14,.14)*h,dz=r(-.071,.071)*h
      const vx=x+dx,vz=z+dz
      const base=point(vx,h*.713,vz,0,1,0,bark,.61)
      for(let j=0;j<3;j++){
        const a=tau*j/3
        point(x+cos(a)*.36,-2.61,z+sin(a)*.36,cos(a),0,sin(a),bark,.44)
        index.push(base,base+1+(j+1)%3,base+1+j)
      }
      if(tall){
        crown(vx,h*.612,vz,w,h*.53,depth,color,false)
        crown(vx-dx*.54,h*.41,vz-dz*.5,w*1.21,h*.37,depth*1.29,color,false)
      }else{
        crown(vx,h*.673,vz,w,h*.413,depth,color,true)
        const u=r(0,tau)
        for(let j=0;j<2;j++){
          const a=u+j*2.973
          const rad=fall*r(.44,.91)
          crown(vx+cos(a)*w*.702,r(.51,.79)*h,vz+sin(a)*depth*.705,w*rad,h*r(.214,.297),depth*rad,color,false)
        }
      }
    }
    mesh('bosque'+style,finish(),surf.far,role.grove)
    mesh('sprig'+style,layer.finish(),surf.spray,role.grove)
  }
  // Small compounds are still built out of actual facets. Slab foundations
  // extend into the hills. The sides near the ground pick up less sky.
  for(let style=0;style<14;style++){
    const {point,index,finish}=kit()
    function room(x,y,z,w,h,d,col,wx=1,dz=wx,top=col,house=false){
      const a=w*.5,b=d*.5
      const c=new T.Color(col),t=new T.Color(top)
      for(let i=0;i<4;i++){
        const v=i*PI/2
        const s=sin(v),q=cos(v)
        const run=i%2?b:a,back=i%2?a:b
        const end=i%2?dz:wx,other=i%2?wx:dz
        const u=back*(1-other)
        const high=point(x+s*back*other-q*run*end,y+h,z+q*back*other+s*run*end,s*h,u,q*h,c,.942)
        point(x+s*back*other+q*run*end,y+h,z+q*back*other-s*run*end,s*h,u,q*h,c,.84)
        point(x+s*back+q*run,y,z+q*back-s*run,s*h,u,q*h,c,.219)
        point(x+s*back-q*run,y,z+q*back+s*run,s*h,u,q*h,c,.269)
        index.push(high+3,high+2,high+1,high+3,high+1,high)
        if(house){
          const half=run>4.91?2:1
          const face=(u1,u2,y1,y2,col,offset)=>{
            const p=(a,b)=>point(x+s*(back+offset)+q*a,b,z+q*(back+offset)-s*a,s,0,q,col,1.)
            const lo=p(u1,y1);p(u2,y1);p(u2,y2);p(u1,y2)
            index.push(lo,lo+1,lo+2,lo,lo+2,lo+3)
          }
          const lo=y+h-2.83
          const dark=new T.Color(0x362821),cool=new T.Color(0x79563b)
          face(-run,run,y+h-.43,y+h-.017,cool,.061)
          for(let j=0;j<half;j++){
            const u=run*((j+.5)*2/half-1)+sin(style*3.1+i*7.22+j)*.68
            if(i%2===0||run>4.5){
              face(u-.873,u+.873,lo-.42,lo+2.24,dark,.099)
              face(u-1.041,u+1.053,lo+2.17,lo+2.47,new T.Color(0xb68d5f),.158)
            }else face(u-1.165,u+1.165,lo+1.25,lo+2,cool,.092)
          }
        }
      }
      const base=point(x-a*wx,y+h,z+b*dz,0,1,0,t,.97)
      point(x+a*wx,y+h,z+b*dz,0,1,0,t,.935)
      point(x+a*wx,y+h,z-b*dz,0,1,0,t,1.04)
      point(x-a*wx,y+h,z-b*dz,0,1,0,t,1.1)
      index.push(base,base+1,base+2,base,base+2,base+3)
    }
    if(style<10){
      const col=pick(white),roof=pick(wood),broad=style%3===1
      const wings=[0,2,1,3].slice(0,style%4+1)
      const w=r(4.4,6.4)
      for(let i of wings){
        const x=[0,6,0,-6][i],z=[-5,0,5,0][i]
        const a=i%2?w:i===0?16:8.34,b=i%2?r(5.74,10.38):w,h=r(2.59,4.1)
        room(x,-1.78,z,a,h+1.78,b,col,1,1,roof,true)
        if(broad||rng()<.39){
          const high=r(.343,.59)
          room(x,h,z,a+1.14,r(1.68,3.61),b+1.14,roof,i%2?.076:high,i%2?high:.076)
        }else room(x,h-.07,z,a+.42,.569,b+.39,pick(white),1,1,roof)
        if(i===0)room(x+a*.25,h-.17,z-b*.248,2.79,1.04,1.33,roof)
      }
      if(style%2)room(-6,-1.3,0,.584,2.96,11,col)
    }else{
      const h=r(2.41,4.53),rise=style-7
      const col=pick(plaster)
      for(let i=0;i<rise;i++){
        const p=i/rise,span=10.36+(1-p)*rise*4
        room(0,h*i-(i?0:2.67),0,span,h+(i?0:2.67),span*.882,0xe9d0aa,.88)
        room(0,h*(i+1)-.464,0,span*.91,.591,span*.818,i===0?0x847160:col)
      }
      room(0,h*rise,0,8.91,5.98,7.79,col)
      room(0,h*rise,4,4.21,4.72,.439,0x423326)
      room(0,h*rise+5.48,0,9.81,.858,8.01,0xf3debe)
      if(style%2)room(0,h*rise+6.34,0,10,5.86,9.16,0xaf813e,.314,.074)
      else for(let k=-3;k<=3;k++)room(k*1.38,h*rise+6.23,2,.788,1.89,.744,col,.684)
    }
    mesh('pueblo'+style,finish(),surf.far)
  }
  return trees
}
function floor4(n){return (4*n)|0}
