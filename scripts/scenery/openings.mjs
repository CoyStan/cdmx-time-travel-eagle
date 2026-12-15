// The reveals are continuous with the plaster. Vertices of the outer
// course follow the wall size, vertices at the opening follow its sill.
// Corner radii and screen depths remain in metres in the vertex shader.
import {workshop,mix,unit} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {cos,sin,abs}=Math
const timber=[0xa07653,0x875a39,0xb38554,0xb08462,0x86603d]
const braid=[0xbd8850,0xc49356,0xdeb273,0xe4bf83]
function shell(g,detail){
  // Rings run counterclockwise on the facade. Rim and return surfaces
  // have independent normals. Axial positions are fractional wall depth.
  const corners=[[-.5,0],[.5,0],[.5,1],[-.5,1]]
  const outside=[[0,-1],[1,0],[0,1],[-1,0]]
  const edge=(p,q,u)=>[mix(p[0],q[0],u),mix(p[1],q[1],u)]
  const rings=detail?[
    [1,0,0,1,.81],[1,-.052,0,1,.868],[1,-.014,-.017,.71,.973],[1,0,-.058,0,1],
    [2,0,.041,0,.891],[2,-.015,.008,-.651,.774],[2,-.062,0,-1,.625],[2,-.613,0,-1,.203]
  ]:[
    [1,0,0,1,.81],[1,0,0,0,.984],[2,0,0,0,.832],[2,-.61,0,-1,.219]
  ]
  for(let j=0;j<4;j++){
    const s=outside[j],c=corners[j],d=corners[(j+1)%4]
    const n=detail?4:1
    let before=0
    for(let i=0;i<rings.length;i++){
      const [anchor,height,bevel,tilt,light]=rings[i]
      let first
      for(let t=0;t<=n;t++){
        const u=t/n
        const [x,y]=edge(c,d,u)
        // Along the flat stretch offset only the adjacent corner. Feed
        // the radial vector separately to preserve the mouth in a short bay.
        const k=g.point([x,y,i?.5:-.5],unit([s[0]*tilt,s[1]*tilt,1-abs(tilt)]),
          [(x*2)*bevel,(2*y-1)*bevel],S.lime,0xffffff,light,anchor,-Math.round(height*8192))
        if(!t)first=k
        if(i&&t)g.index.push(before+t-1,before+t,k,k,k-1,before+t-1)
      }
      before=first
    }
  }
  // The inside wall is in shadow beyond the full thickness of the reveal.
  // Colour it independently of the exterior wall paint.
  const start=g.point([-.51,-.02,-.599],[0,0,1],[.021,.051],S.timber,0x241810)
  for(const [x,y] of [[.51,-.02],[.51,1.02],[-.51,1.02]])g.point([x,y,-.599],[0,0,1],[x+.49,y*.68],S.timber,0x231e18)
  g.index.push(start,start+1,start+2,start,start+2,start+3)
}
function lattice(g,type,near){
  const {tube,r,pick,beam}=g
  const slices=near?9:5
  const sill=pick(timber)
  const rail=(x,y,u,v,k,z,hue,depth=k)=>{
    const a=[x,y,z,k,depth,.641],c=[u,v,z+.004,k*.966,depth,.671]
    const b=[(x+u)*.5+r(-.011,.015),(y+v)*.5+r(-.014,.016),z+r(-.006,.002),k,depth,.98]
    tube(near?[a,b,c]:[a,c],slices,S.timber,hue,{facets:.116,repeat:.671,wrap:.358,end:true})
  }
  if(type===0){
    const n=6
    for(let j=0;j<n;j++){
      const x=.861*((j+.5)/n-.5)
      rail(x,-.021,x+r(-.052,.046),1.044,r(.017,.026),-.153,pick(timber))
    }
    for(const y of [.114,.869])rail(-.517,y,.523,y+.01,.027,-.123,sill)
  }else if(type===1){
    for(let i=0;i<5;i++){
      const y=.076+i*.207
      rail(-.532,y,.547,y+.021,r(.022,.039),-.201,pick(timber))
    }
    for(const x of [-.36,.36])rail(x,-.011,x+.014,1.024,.032,-.171,sill)
  }else if(type===2){
    // Thin screen with individual fingers and two retaining rails.
    for(let i=0;i<14;i++){
      const x=(i-6.5)*.069
      const y=i===1?.846:1.021
      rail(x,-.038,x+r(-.029,.027),y,r(.016,.025),-.193,pick(braid))
    }
    for(const y of [.214,.693])rail(-.512,y,.517,y-.003,.032,-.144,sill)
    if(near)for(const x of [-.347,.128,.377]){
      for(const t of [.214,.691])for(let i=0;i<3;i++){
        const y=t+.011*i
        beam([x-.044,y+.059,-.237],[x+.038,y-.052,-.117],.011,S.plait,pick(braid),4)
      }
    }
  }else{
    for(const x of [-.252,.281])rail(x,-.054,x+.012,1.016,.043,-.136,sill)
    // A petate pulled partly to one side.
    g.sheet(near?18:6,near?10:3,(u,v)=>{
      const x=-.504+.537*u+.029*sin(6*v)
      const pleat=.013*cos(24*u+v*5)
      const z=-.196+.087*v+.034*cos(7*u)+pleat
      return [[x,1.09-.955*v-.104*u*v,z],[u*.43,.251+.237*v],.69+.111*cos(u*15.)]
    },S.plait,0xba966a,true)
  }
  if(type!==2){
    rail(-.621,1.038,.647,1.031,.096,-.048,pick(timber),.123)
    if(type!==3)rail(-.569,-.021,.594,-.018,.061,-.054,pick(timber),.089)
  }
}
export function openings(mesh){
  for(let i=0;i<4;i++){
    for(let k=0;k<2;k++){
      const g=workshop(16515+1171*i)
      shell(g,!k)
      lattice(g,i,!k)
      mesh('opening'+i+k,g.finish(),S.lime,role.opening)
    }
  }
}
