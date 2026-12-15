import {surf as S} from './materials.js'
import {SOLID,DETAIL} from './scene.js'

// A timber grille over a light well. Split both the masonry and clay
// courses around the real openings so shadow rays can reach the floor.
// All positions are relative to the through-room, including on a terrace
// whose original door and parapet face a different street.
export function roofLight({bar,structural,room},{underside,eaves,paint,clay,mat}){
  const {width:w,depth:d,sky}=room
  const top=underside+.335
  const masonry=(u,v,width,depth)=>{
    bar(S.lime,paint,u,underside,v,width,.303,depth,1256,SOLID,.74,'box')
    structural(u,underside,v,width,.303,depth,'ceiling')
  }
  const finish=(u,v,width,depth)=>bar(mat,clay,u,top-.062,v,width,.062,depth,457,DETAIL,.67,'box')
  function course(lay,overhang){
    const span=w+overhang,end=(d+overhang)*.5
    let last=-end
    for(const hole of sky){
      const a=hole.v-hole.d*.5
      lay(0,(last+a)*.5,span,a-last)
      for(const side of [-1,1]){
        const width=(span-hole.w)*.5-side*hole.u
        lay(side*(span-width)*.5,hole.v,width,hole.d)
      }
      last=a+hole.d
    }
    lay(0,(last+end)*.5,span,end-last)
  }
  course(masonry,eaves)
  course(finish,-.247)
  for(const {u,v,w,d} of sky){
    for(const side of [-1,1]){
      const x=u+(w+.097)*.5*side
      bar(S.lime,paint,x,top-.029,v,.184,.203,d+.321,375,DETAIL,.72)
      structural(x,top,v,.184,.174,d+.321,'coping')
      const z=v+(d+.105)*.5*side
      bar(S.lime,paint,u,top-.028,z,w+.061,.203,.189,375,DETAIL,.71)
      structural(u,top,z,w+.061,.175,.189,'coping')
      bar(S.timber,0x895435,u+side*(w*.5-.073),underside+.011,v,.154,.154,d+.105,212,DETAIL,.72)
      structural(u+side*(w*.5-.073),underside+.011,v,.154,.154,d+.105,'beam')
    }
    const n=Math.ceil(d/.55)
    for(let i=0;i<n;i++){
      const z=v+d*((i+.5)/n-.5)
      bar(S.timber,i%2?0x8d6343:0x906c43,u,underside+.146,z,w+.041,.138,.104,213,DETAIL,.64)
      structural(u,underside+.146,z,w+.041,.138,.104,'beam')
    }
  }
}
