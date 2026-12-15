// A strip of support points around either hand and a short one across
// the tail. Bind to the structural samples used by both flight rigs,
// including their second skin weight. No separate animation to sync.
export const runoffCount=64
export const runoffRecords=2*runoffCount
export function runoffTable({contact,tail}){
  const data=new Float32Array(8*runoffCount)
  if(!contact||!tail)return data
  let k=0
  function edge(rows,base,score,span,join){
    let at=-Infinity,best
    for(const point of rows){
      const s=score(point)
      if(s>at){at=s;best=point}
    }
    if(!best)throw Error('Missing edge sample for water retention')
    const [j,l,t,x,y,z]=best
    data.set([x,y,z,span,base+j,base+l,t,+join],k++*8)
  }
  for(let side=0;side<2;side++){
    const all=contact[side],base=1+25*side
    // Secondary margins, followed by the separated tips and the
    // wrapped leading edge. Do not bridge the long slits in a primary.
    for(let i=0;i<11;i++){
      const r=.091+.072*i
      edge(all,base,([,,,x,,z])=>z-1.83*Math.abs(Math.abs(x)-r),.97,i<10)
    }
    for(let finger=24;finger>=18;finger--){
      edge(all,base,([,b,,x])=>b===finger?Math.abs(x):-Infinity,.73,false)
    }
    for(let i=0;i<8;i++){
      const r=.837-.104*i
      edge(all,base,([,,,x,,z])=>-z-1.98*Math.abs(Math.abs(x)-r),.827,i<7)
    }
  }
  for(let i=0;i<12;i++){
    edge(tail,0,([bone,,,,,z])=>bone===58+i?z:-Infinity,.546,i<11)
  }
  if(k!==runoffCount)throw Error('Water edge layout mismatch')
  return data
}
