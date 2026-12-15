// Link residential islets with lanes, courtyards and work yards. Preserve
// the open primary navigation channels and route canoe traffic only through
// uninterrupted sections of water.
export function quarters({islands,walks,canals,bridges,trees,box,house,plant,region,gardens,addSolid,rng}){
  const links=[],districts=new Map(),cuts=new Map()
  const R=(a,b)=>a+(b-a)*rng()
  const incl=(i,j)=>i+128*j
  for(const [x,z,w,l,field] of islands){
    if(field||w<38||l<38)continue
    districts.set(incl(Math.floor(x/60),Math.floor(z/60)),{x,z,w,l})
  }
  const axisKey=(v,rot)=>v+(rot?2048:0)
  for(const {x,z,w,l} of districts.values()){
    const i=Math.floor(x/60),j=Math.floor(z/60)
    region(Math.floor(i/5)+'_'+Math.floor(j/5))
    for(const rot of [false,true]){
      const b=districts.get(incl(i-(rot?0:1),j-(rot?1:0)))
      if(!b)continue
      const line=(rot?j:i)*60,along=rot?x:z,length=rot?w:l
      if(Math.abs(line)<1||Math.abs(line)===120||Math.abs(line)%180===0)continue
      if(bridges.some(a=>rot===a.rot&&Math.abs(line-(rot?a.z:a.x))<1&&Math.abs(along-(rot?a.x:a.z))<29)) continue
      // Leave streams of open water between groups of related compounds.
      const close=.63+.32*Math.cos(.054*line+.012*along)
      if(rng()>close)continue
      const wide=2*((rot?z-l*.5:x-w*.5)-line)
      const short=rng()<.29
      const len=short?R(10,23):length
      const at=along+(short?(rng()-.5)*(length-len-3):0)
      const X=rot?at:line,Z=rot?line:at,W=rot?len:wide,L=rot?wide:len
      const id=axisKey(line,rot)
      if(!cuts.has(id))cuts.set(id,[])
      cuts.get(id).push([at-len/2-2,at+len/2+2])
      links.push([X,Z,W,L,false,true])
      box('stone',0xaca28b,X,-.7,Z,W,2.301,L,.31,'earth',0xf2ebdb)
      addSolid(X-W/2,Z-L/2,X+W/2,Z+L/2,1.601)
      const point=(u,v)=>[X+(rot?v:u),Z+(rot?u:v)]
      if(short||rng()<.2){
        const k=rng()<.5?1:-1
        for(let a=-len/2+3;a<len/2-1;a+=R(5,12))plant(...point(k*(wide/2-1),a),R(4,12),1)
        walks.push([...point(.7,-len/2+1),...point(.7,len/2-1)])
        continue
      }
      const shift=R(-1,1),center=R(-3,3),band=R(4.65,5.82)
      for(let s of [-1,1]){
        const depth=R(8,12),p=s*(depth/2+4)+center
        const [tx,tz]=point(shift,p)
        house(tx,tz,rot?depth:band,rot?band:depth,rng()<.3,R(2.92,5.81))
        const edge=(len*.5-3)*s
        if(Math.abs(edge-p)>depth/2+2)plant(...point(-shift*2,edge),R(5.6,12.4),rng()<.4?1:0)
      }
      walks.push([...point(-wide/2,center),...point(wide/2,center)])
    }
    // A neighborhood's planted edges vary with the local width of the bank.
    if(Math.abs(x)<53&&z>0&&z<279)continue
    for(const s of [-1,1]){
      const group=R(-.31,.31)*w,shore=z+s*(l*.5-1.3)
      if(rng()<.8){
        const size=R(3,8)
        const bed=R(6,14)
        box('earth',0xa57a58,x+group,1.6,shore,bed,.16,1.85,.6,'field',0xb9b57c)
        gardens.push({x:x+group,z:shore,y:1.76,w:bed,l:1.85,vigor:.66})
        for(let k=0;k<size;k+=2.6)plant(x+group+k-size/2,shore+R(-.52,.52),R(3.4,10.23),rng()<.62?0:1)
      }
    }
  }
  const paths=canals.splice(0)
  for(const [x,z,u,v] of paths){
    const rot=x!==u
    const key=axisKey(rot?z:x,rot)
    const obstacles=cuts.get(key)
    if(!obstacles){canals.push([x,z,u,v]);continue}
    let a=rot?x:z,b=rot?u:v
    if(a>b)[a,b]=[b,a]
    const add=(lo,hi)=>{if(hi-lo>27)canals.push(rot?[lo,z,hi,z]:[x,lo,x,hi])}
    for(const [lo,hi] of obstacles.sort((i,j)=>i[0]-j[0])){
      if(lo>=b||hi<=a)continue
      add(a,lo);a=hi
    }
    add(a,b)
  }
  islands.push(...links)
}
