// A support cloud of actual feather vertices. Split by joint pair before
// reduction, or one raised finger will hide a shorter one at bind time.
// Rigid patches of the head, tail fan and boots. Keep shape supports
// for each joint pair and record their actual interpolation weights.
export function terminalSamples(position,skinIndex,skinWeight,offset){
  const bins=new Map()
  const axes=[]
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    if(x||y||z)axes.push([x,y,z])
  }
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const j=(skinIndex?.getX(i)??0)+offset,k=(skinIndex?.getY(i)??0)+offset
    const t=Math.round((skinWeight?.getY(i)??0)*16384)/16384
    const id=j*100+k
    let bin=bins.get(id)
    if(!bin)bins.set(id,bin=axes.map(()=>[-Infinity,null]))
    let p
    for(let n=0;n<axes.length;n++){
      const d=axes[n],score=x*d[0]+y*d[1]+z*d[2]
      if(score<=bin[n][0])continue
      p??=[j,k,t,x,y,z]
      bin[n]=[score,p]
    }
  }
  return Array.from(bins.values()).flatMap(bin=>Array.from(new Set(bin.map(z=>z[1]))).map(p=>p.map(x=>Math.round(x*1e6)/1e6)))
}
export function supportSamples(geometry){
  const {position:p,skinIndex:j,skinWeight:w}=geometry.attributes
  const axis=[]
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    if(x||y||z)axis.push([x,y*1.47,z])
  }
  const constraints=[[],[]],bins=new Map()
  const limit=geometry.userData.loadBearing??p.count
  for(let i=0;i<limit;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const j0=j.getX(i),j1=j.getY(i),t=Math.round(w.getY(i)*16384)/16384
    const a=j0%25,b=j1%25
    if(Math.floor(j0/25)!==Math.floor(j1/25))throw Error('Opposite wing weights')
    const id=j0*50+j1
    let bin=bins.get(id)
    if(!bin)bins.set(id,bin=axis.map(()=>[-Infinity,null]))
    let point
    for(let n=0;n<axis.length;n++){
      const d=axis[n]
      const score=Math.abs(x)*d[0]+y*d[1]+z*d[2]
      if(score>bin[n][0]){
        point??=[a,b,t,x,y,z]
        bin[n][0]=score;bin[n][1]=point
      }
    }
  }
  for(const [id,bin] of bins){
    const k=id>=1250?1:0
    const chosen=new Set(bin.map(q=>q[1]))
    for(const c of chosen)constraints[k].push([c[0],c[1],c[2],...c.slice(3).map(x=>Math.round(x*1e5)/1e5)])
  }
  return constraints
}
