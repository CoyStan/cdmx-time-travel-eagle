// Build the cane and dyed warp in object space. The long axis of each
// bundle is +X. A group can split at each binding without changing meshes.
import {districtPack} from './district-pack.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {sin,cos,PI}=Math
const pack=districtPack()
const props={behavior:role.stone,mask:19,medium:0,remote:0,first:12,second:31,far:58}
for(let k=0;k<3;k++)pack.kit('lath'+k,7109+771*k,(g,lod)=>{
  const stalks=[2,3,1][k]
  const count=lod===2?1:stalks
  const hues=[0xffeec9,0xfff1d7,0xedca94]
  for(let j=0;j<count;j++){
    const y=(j-(count-1)*.5)*.0163
    const r=lod===2?.0083*stalks:.0086+g.r(-.0008,.0012)
    const z=.0015*cos(3*j+7*k)
    const line=[]
    const n=lod===2?1:lod?4:9
    for(let i=0;i<=n;i++){
      const x=i/n
      const belly=.0028*sin(x*PI)*sin(k+4*j+.71)
      line.push([x,y+belly,z-.0015*sin(x*PI*2),r*(.984+.118*sin(i*.45+j)),.0095,.89+.27*sin(x*3.6+j)])
    }
    g.tube(line,[9,6,4][lod],S.reed,hues[(j+k)%3],{repeat:1.38,end:true,facets:.084,wrap:.107,twist:.71})
    if(!lod){
      // Fine split tip and exposed pith. Scale and twist differ on each
      // side of a tie so the open ends have a ragged silhouette.
      for(let i=0;i<4;i++){
        const a=i*2.4+.13*j
        const by=y+.006*cos(a),bz=z+.006*sin(a)
        g.tube([[.984,by,bz,.00188],[1.003,by,bz,.00168],[1.013+g.r(.006,.041),by+.004*cos(a),bz+.005*sin(a),.00021]],4,S.reed,0xffe6bc,{repeat:3})
      }
      const m=.14+.64*g.r()
      g.tube([[m-.007,y,z,r*.89],[m,y,z,r*1.17,.0101,.81],[m+.009,y,z,r*.92]],7,S.reed,0xf1ce8c,{wrap:.14})
    }
  }
  if(lod===2)return
  for(const t of (lod?[.026]:[.016,.036,.981])){
    const line=[]
    const thick=.0091*stalks
    for(let j=0;j<=12;j++){
      const a=j*PI/6
      line.push([t+.005*cos(a)+.003*j/12,thick*cos(a),.0106*sin(a),.0034])
    }
    g.tube(line,lod?3:5,S.plait,t>.8?0x9e703f:0xca9b63,{up:[1,0,0],wrap:.12,repeat:6})
  }
},props)
pack.kit('tie',62,(g,lod)=>{
  const n=lod?2:12
  for(let j=0;j<(lod?1:2);j++){
    const line=[]
    for(let i=0;i<=n;i++){
      const a=i*1.47+j*PI
      line.push([i/n,.0022*cos(a),.0021*sin(a),lod?.0045:.0031])
    }
    g.tube(line,lod?4:5,S.plait,0xffe6bc,{wrap:.1,repeat:6,end:true})
  }
},props)
const stats=pack.save('public/art/rush.bin.gz')
console.log(JSON.stringify(stats))
