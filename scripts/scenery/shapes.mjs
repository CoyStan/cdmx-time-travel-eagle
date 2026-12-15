import * as T from 'three'
import {surf,role} from '../../src/native/materials.js'
import {random} from '../../src/native/math.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// All pivot points lie on the floor except horizontal rails. Tile density is
// corrected for nonuniform scale by the architectural vertex shader.
export function shapes(mesh){
  const box=new T.BoxGeometry().translate(0,.5,0)
  mesh('box',box,surf.plain)
  mesh('floor',new T.PlaneGeometry(1,1).rotateX(-Math.PI*.5),surf.plain)
  mesh('stucco',new RoundedBoxGeometry(1,1,1,1,.016).translate(0,.5,0),surf.plain)
  mesh('ashlar',new RoundedBoxGeometry(1,1,1,1,.063).translate(0,.5,0),surf.plain)
  mesh('stake',new T.CylinderGeometry(.457,.5,1,8).translate(0,.5,0),surf.plain)
  mesh('basalt',new T.IcosahedronGeometry(.55,0).translate(0,.35,0),surf.plain)
  for(const taper of [.22,.34,.48,.68]){
    const g=box.clone(),p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const t=1-p.getY(i)*taper
      p.setXYZ(i,p.getX(i)*t,p.getY(i),p.getZ(i)*t)
    }
    g.computeVertexNormals()
    mesh('talud'+Math.round(taper*100),g,surf.plain)
  }
  const randomize=random(417)
  for(let k=0;k<3;k++){
    const xx=[.28,.36,.1][k],zz=[.018,.026,.018][k]
    const geo=new T.BufferGeometry()
    const positions=[],uv=[],index=[],color=[]
    function p(x,y,z,u,v,light){
      positions.push(x,y,z);uv.push(u,v);color.push(light,light,light)
    }
    for(let i=0;i<4;i++){
      const ax=i*Math.PI*.5,c=Math.cos(ax),s=Math.sin(ax)
      const along=i%2?zz:xx,across=i%2?xx:zz
      function local(t,y,drip=0){
        const x=(.5-y*(.5-along))*t,z=.5-y*(.5-across)+drip
        return [c*x+s*z,y-.039*Math.sin(y*Math.PI),c*z-s*x]
      }
      for(let row=0;row<3;row++){
        for(let j=0;j<=9;j++){
          const rise=(randomize()-.5)*.023
          for(let a=0;a<2;a++){
            const t=2*j/9-1,y=(row+a)/3+rise*(a===0?1:0)
            const at=local(t,y,a===0?.012:0)
            p(...at,j/9*2.2,a*.65+.19*row,(a===0?.86:1)*(.86+.21*randomize()))
          }
          if(j){const n=positions.length/3;index.push(n-4,n-2,n-1,n-4,n-1,n-3)}
        }
      }
      const n=positions.length/3
      for(const t of [-1,1]){
        p(...local(t,-.066),t,.01,.32);p(...local(t,.033,.004),t,.13,.72)
      }
      index.push(n,n+2,n+3,n,n+3,n+1)
    }
    const n=positions.length/3
    for(const t of [-1,1])for(const r of [-1,1])p(t*.516,-.041,r*.516,t,r,.31)
    index.push(n,n+2,n+3,n,n+3,n+1)
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(index);geo.computeVertexNormals()
    mesh('reed'+k,geo,surf.reed)
  }
}
