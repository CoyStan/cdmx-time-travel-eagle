// Thread a few of the buried hair sheets back out of the braid. The
// over-under curves are taken from the wearer's actual locks. Nothing
// else changes in the vertex, index, joint or actor allocation.
import {surf,STRIDE} from './materials.js'
import {random} from './math.js'
const {abs,round,floor,min,max,sin,cos,PI,hypot}=Math
function unit(p){
  const a=1/max(.00000001,hypot(...p))
  return p.map(q=>q*a)
}
const blend=(a,b,t)=>a+(b-a)*t
const match=(a,b)=>abs(a-b)<.00001
export function cutSurfaces(pack,v){
  const f=new Float32Array(v.buffer,v.byteOffset,v.length/4)
  const at=(i,k)=>f[10*i+k]
  const mat=i=>v[i*STRIDE+27]
  const normal=(i,d)=>((v[STRIDE*i+12+d]+128)%256-128)/127
  let bands=0,locks=0,slips=0
  for(let actor=0;actor<(pack.performers?.length??0);actor++){
    const m=pack.models['actor'+actor+'0']
    if(!m)continue
    const end=m.v+m.nv,head=pack.performers[actor][4]
    const coils=[]
    let first=-1
    for(let i=m.v;i<end;i++){
      if(mat(i)===surf.hair&&first<0)first=i
      if(mat(i)!==surf.tress||at(i,4)!==0||at(i,5)!==1||i+11>=end)continue
      // Nine sides and a duplicated seam. Skip the spherical knot,
      // the undercut, lashes and all the short, untied hair styles.
      if(!match(at(i+1,5),8/9)||at(i+9,5)!==0||at(i+10,5)!==1)continue
      const last=round(1/at(i+10,4))
      if(!(last>=76&&last<182&&i+last*10+9<end))continue
      let valid=true
      for(let j=0;j<=last;j++){
        if(!match(at(i+10*j,4),j/last)||mat(i+j*10+9)!==surf.tress){valid=false;break}
      }
      if(!valid)continue
      coils.push({i,last})
      i+=10*(last+1)-1
    }
    // The nearest actor is the only mesh with the complete groom.
    // If a game supplies a different groom leave all its sheets alone.
    if(first<0||first+8814>end)continue
    if(coils.length!==0&&coils.length!==3&&coils.length!==6)continue
    let dense=true
    for(let i=first;i<first+8814;i++)if(mat(i)!==surf.hair){dense=false;break}
    if(!dense)continue
    const r=random(90357+actor*471)
    // Tease the silhouette of the undercut a little where the thin
    // groups lift off the comb. Roots remain fixed in head space.
    for(let j=0;j<106;j++){
      if(j%3===0)continue
      const root=first+3360+27*j
      const shift=.00063+.0018*r(),phase=r()*PI*2
      const sweep=r()*.0047-.00235
      for(let k=1;k<8;k++){
        const u=k/8,h=sin(PI*u)
        const high=h*(shift+.00054*cos(phase+9.34*u))
        for(let c=0;c<3;c++){
          const i=root+3*k+c
          const pivot=unit([at(i,0)-head[0],at(i,1)-head[1]-.047,at(i,2)-head[2]])
          for(let d=0;d<3;d++)f[10*i+d]+=pivot[d]*high
          f[10*i]+=h*sweep*pivot[2]
          f[10*i+2]-=h*sweep*pivot[0]
        }
      }
      slips++
    }
    if(!coils.length)continue
    locks+=coils.length
    // Preserve the dense base on the exposed part of the scalp. Draw
    // from the most sheltered of each set of five and four sheets.
    const cards=[]
    for(const [a,count,w,h,stride] of [[first,56,4,15,5],[first+3360,106,3,9,4]]){
      for(let j=0;j+stride<=count;j+=stride){
        let best,score=Infinity
        for(let b=0;b<stride;b++){
          const root=a+(j+b)*w*h
          let light=0
          for(let row=2;row<h-2;row++){
            const off=(root+row*w+1)*STRIDE+36
            light+=v[off]+v[off+2]+.6*(v[off+1]+v[off+3])
          }
          if(light<score){best=root;score=light}
        }
        cards.push({root:best,w,h})
      }
    }
    const many=Math.min(9,Math.floor(cards.length/coils.length))
    for(let a=0;a<coils.length;a++)for(let b=0;b<many;b++){
      const {i,last}=coils[a]
      const {root,w,h}=cards[b*coils.length+a]
      const progress=(b+.24+r()*.52)/many
      const k=min(last-h,max(1,round(4+progress*(last-8)-.5*(h-1))))
      const mid=i+10*(k+(h>>1))
      const radius=unit([at(mid,0)-head[0],.42*(at(mid,1)-head[1]-.045),at(mid,2)-head[2]])
      // Sample one outward arc, then follow that arc through the next
      // crossing. Loose ends re-enter the lock except around the tie.
      let bearing=0,best=-Infinity
      for(let j=0;j<9;j++){
        const d=radius.reduce((s,z,q)=>s+z*normal(mid+j,q),0)
        if(d>best){best=d;bearing=j}
      }
      const angle=bearing+2.16*(r()-.5)
      const wave=r()-.5,twist=1.32*(r()-.5)
      const width=1.028+r()*.873
      const lift=.00137+r()*.00353
      const gain=1.58+.676*r()
      const slot=[11,9,11,11,9,11][(a*3+b)%6]
      for(let z=0;z<h;z++){
        const along=z/(h-1),offset=sin(along*PI)
        const row=i+10*(k+z)
        const lean=angle+twist*(along-.5)+wave*sin(7.42*along)
        for(let j=0;j<w;j++){
          const u=j/(w-1)
          const sector=(lean+width*(u-.5)+18)%9
          const corner=floor(sector),s=sector-corner
          const l=row+corner,d=l+1
          const closest=s<.5?l:d,src=closest*STRIDE
          const n=unit([0,1,2].map(q=>blend(normal(l,q),normal(d,q),s)))
          const dest=root+w*z+j,off=dest*STRIDE
          // Copy the neck/head blend at the same place on the same
          // crossing. The old pose and wet/dry film follow it too.
          v.set(v.subarray(src,src+STRIDE),off)
          const high=-.00064+offset*(lift+.00083*sin(8.79*along+4.39*u))
          for(let q=0;q<3;q++){
            f[10*dest+q]=blend(at(l,q),at(d,q),s)+n[q]*high
            v[off+12+q]=round(n[q]*127)&255
            v[off+24+q]=min(255,round(v[off+24+q]*gain))
          }
          f[10*dest+4]=((slot%4)+.007+.986*u)*.25
          f[10*dest+5]=1.-(floor(slot/4)+.004+.992*along)/3
          v[off+27]=surf.hair
        }
      }
      bands++
    }
  }
  pack.weave={bands,locks,slips}
}
