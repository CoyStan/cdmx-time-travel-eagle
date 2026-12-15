import {unit,offset,mix,tau} from './workshop.mjs'
import {surf as S} from '../../src/native/materials.js'
const {max,min,PI,sin,cos,hypot,round}=Math
const rope=[0xccaa74,0xbb9155,0xd4b97b,0xa77646,0xe2b573,0xad8754]
const reed=[0xf2d7b3,0xd3b89f,0xba9376,0xfff3cf,0xf7d2a8,0xe2bc8c]
const fire=[0xf6d5bd,0xd1a293,0xe1c092,0xfff3da,0xe29373,0xe79a6d,0xba7050]
// Radius and height from the foot over the mouth into the interior.
// A slight lean and irregularity around each ring break the highlights.
export const profiles=[
  [[.03,0,.47],[.534,0,.68],[.667,.046,.817],[.89,.157,.931],[.969,.265],[1,.41],[.99,.48],[.945,.574],[.874,.651],[.651,.779],[.534,.811],[.472,.852],[.463,.917],[.507,.953],[.568,.964],[.579,.988],[.543,1],[.451,.995],[.398,.968,.68],[.397,.843,.34],[.876,.532,.15],[.678,.164,.091],[.009,.131,.06]],
  [[.017,0,.46],[.402,0,.55],[.673,.091,.83],[.89,.212],[.972,.312],[1,.419],[.944,.543],[.827,.64],[.694,.706],[.492,.767],[.397,.792],[.347,.858],[.363,.931],[.486,.966],[.506,.989],[.451,1],[.382,1],[.311,.974,.57],[.269,.845,.19],[.856,.513,.09],[.002,.217,.066]],
  [[.01,0,.48],[.636,0,.67],[.741,.029,.88],[.77,.094],[.819,.362],[.903,.666],[.985,.912],[1,.968],[.979,1],[.924,.993],[.912,.917,.83],[.761,.339,.64],[.587,.158,.54],[.007,.139,.488]],
  [[.012,0,.37],[.45,0,.54],[.604,.104,.72],[.87,.328],[.972,.531],[1,.67],[.931,.863],[.782,.976],[.764,1],[.697,.991],[.684,.925,.68],[.831,.589,.44],[.617,.219,.31],[.015,.158,.29]],
  [[.03,0,.68],[.295,0,.69],[.447,.009,.817],[.766,.083],[.894,.169],[.955,.266],[.974,.377],[.928,.454],[.829,.549],[.589,.633],[.412,.672],[.322,.706],[.312,.771],[.328,.931],[.447,.972],[.461,.989],[.418,1],[.325,.993],[.258,.958,.81],[.237,.711,.33],[.701,.471,.15],[.462,.201,.071],[.004,.154,.054]]
]
export function lathe(g,base,radius,height,rows,count,id,tint,uv,warp=.012){
  const phase=g.r(0,tau),lx=g.r(-warp,warp),lz=g.r(-warp,warp)
  const [x0,y0,z0]=base
  g.sheet(count,rows.length-1,(u,v,i,j)=>{
    const angle=u*tau,s=sin(angle),c=cos(angle)
    const [R,h,gain=1]=rows[j],prev=rows[max(j-1,0)],next=rows[min(j+1,rows.length-1)]
    const delta=sin(angle*3+phase+h*2)+.4*cos(7*angle+h*3)+.46*sin(angle*2+h*8.1)
    const rr=R*radius*(1.+warp*delta)
    const yy=h*height*(1+warp*.41*sin(4*angle+phase))
    const p=[x0+rr*s+yy*lx,y0+yy,z0+rr*c+yy*lz]
    const d0=[(h-prev[1])*height,(prev[0]-R)*radius],d1=[(next[1]-h)*height,(R-next[0])*radius]
    const l=max(1e-6,hypot(...d0)),m=max(1e-6,hypot(...d1))
    const a=d0[0]/l+d1[0]/m,b=d0[1]/l+d1[1]/m
    const n=unit([s*a,b,c*a])
    return [p,uv(u,h,v),gain*(1.-.031*delta),tint,0,0,n]
  },id,tint)
}
export function ring(g,mid,radius,thick,tint,options={}){
  const {x=0,y=0,z=0,n=23,d=1,twist=.083,rough=.014,start=0,end=tau}=options
  const path=[]
  for(let i=0;i<=n;i++){
    const t=mix(start,end,i/n)
    const r=radius*(1+rough*sin(3*t+x+.325)+rough*.65*cos(7*t))
    path.push([mid[0]+x+r*sin(t),mid[1]+y+twist*thick*cos(t*6),mid[2]+z+d*r*cos(t),thick,thick*(1+.18*sin(t*8)),.923+.162*cos(t*11)])
  }
  g.tube(path,5,S.plain,tint,{facets:.185,twist:8})
}
export function ceramic(g,base,r,h,type=0,slip=1,handles=0,tint=null){
  g.stock?.('clay',base,r,h)
  g.seat(base,r,h)
  const rows=profiles[type],color=tint||(slip?g.pick([0xf8eeda,0xffffff,0xe8d5bb,0xfed6b6]):g.pick(fire))
  lathe(g,base,r,h,rows,r>.187?24:18,S.slip,color,(u,y)=>[u,(slip+.022+.96*y)*.25])
  if(handles){
    const width=r*g.r(.057,.089),phase=g.r(-.22,.36),low=type===4
    const shaped=low?[[.29,.89],[.52,.872],[.67,.799],[.764,.688],[.748,.631],[.65,.599]]:
      [[.397,.815],[.61,.847],[.776,.856],[.914,.828],[1.026,.729],[1.05,.618],[.968,.546],[.899,.541]]
    const dye=slip===2?0x8a3b25:slip===1?0xb66e34:g.pick([0xab6943,0xc58851,0x995031])
    for(let j=0;j<handles;j++){
      const a=phase+PI*.5+j*tau/handles
      const neck=shaped.map(([d,y],i)=>[base[0]+r*d*sin(a),base[1]+h*y,base[2]+r*d*cos(a),width,width*1.426,.73+.27*sin(PI*i/(shaped.length-1))])
      g.tube(neck,7,S.plain,dye,{facets:.12,up:[cos(a),0,-sin(a)]})
    }
  }
}
export function basket(g,base,r,h,handle=false,empty=false){
  g.stock?.('basket',base,r,h)
  g.seat(base,r,h,1.12)
  const shade=g.pick(reed)
  const rows=[[.031,.016,.397],[.66,.012,.55],[.781,.04,.74],[.864,.213],[.924,.528],[1,.961],[.99,1],[.937,.994],[.882,.581,.59],[.734,.29,.41],[.016,.188,.21]]
  const turns=max(1,round(tau*r/.483))
  lathe(g,base,r,h,rows,23,S.plait,shade,(u,t)=>[u*turns,t*h*3.38],.019)
  const color=g.pick(rope),size=min(.0172,r*.052)
  ring(g,base,r*.994,size,color,{y:h*.979,twist:.37,n:28})
  ring(g,base,r*.773,size*.87,color,{y:h*.041,n:18})
  if(!empty)lathe(g,base,r,h,[[.947,.779,.48],[.722,.941,.37],[.008,1.028,.39]],15,S.plait,shade,(u,t)=>[u*turns,t*.118])
  const knots=g.chance(.38)?12:8
  for(let i=0;i<knots;i++){
    const t=i*tau/knots,s=sin(t),c=cos(t)
    const x=base[0]+r*s,z=base[2]+r*c
    const wrap=[]
    for(let j=0;j<5;j++){
      const a=(j-2)*.847,k=size*1.23*sin(a)
      wrap.push([x+s*k+.008*c*a,base[1]+h*.98+size*1.36*cos(a),z+c*k-.008*s*a,.0053])
    }
    g.tube(wrap,3,S.plain,g.pick(rope))
  }
  if(handle)for(const sign of [-1,1]){
    const path=[]
    for(let j=0;j<9;j++){
      const t=j*PI/8
      path.push([base[0]+sign*r*(.904+sin(t)*.19),base[1]+h*(.874+.446*sin(t)),base[2]+r*.327*cos(t),size*.89])
    }
    g.tube(path,5,S.plain,color,{facets:.21,twist:41})
  }
}
export function coil(g,center,r=.29,n=7,size=.012){
  g.stock?.('coil',center,r,n*size)
  g.seat(center,r*.91,n*size,.74)
  const loop=[],phase=g.r(0,PI)
  const col=g.pick(rope),length=n*23
  for(let j=0;j<=length;j++){
    const a=tau*j/23,level=j/length
    const d=r*(.963+.031*sin(2*a+phase)+.041*sin(.83*a)+.053*cos(3.27*a))-size*2*min(j/23,n*.59)
    const x=d*sin(a),z=d*cos(a)*.716
    loop.push([center[0]+x,center[1]+size*(1.17+.86*level+.319*cos(a*5)+max(0,j/23-n*.59)*1.56),center[2]+z,size,size*.97,.763+.157*cos(a*9.4)])
  }
  g.tube(loop,5,S.plain,col,{twist:52,facets:.357})
  const p=loop[0],s=p.slice(0,3)
  g.tube([p,[...offset(s,[-.087,.004,.023]),size],[...offset(s,[-.247,-.001,-.017]),size],[...offset(s,[-.288,0,-.119]),size],[...offset(s,[-.39,.001,-.139]),size]],5,S.plain,col,{twist:91,facets:.341,end:true})
}
