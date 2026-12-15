// Offline survey only. Look for streets where alternating banks would
// clear the low architecture and a straight line would run too close.
// These candidates are suggestions for manual test flights. No map or
// control data from this script is read by the game.
import {field} from './flight-lines.mjs'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const {hypot,cos,abs,max,min,floor,ceil,PI,round}=Math
const sample=.5,step=.25,range=9,width=2*range/step+1

export function street(ground,pair,y){
  const [x,z,X,Z]=pair
  const length=hypot(X-x,Z-z),fx=(X-x)/length,fz=(Z-z)/length
  const rows=1+floor(length/sample)
  const dist=new Float32Array(rows*width).fill(4)
  const types=new Array(rows*width)
  const objects=ground.cover.query([],(x+X)/2,y,(z+Z)/2,length*.5+range,.45,.36)
  for(const o of objects){
    if(o.kind==='leaves'||o.kind==='cloth')continue
    const a=(o.x-x)*fx+(o.z-z)*fz,b=(o.z-z)*fx-(o.x-x)*fz
    const u=fx*o.c-fz*o.s,v=fx*o.s+fz*o.c
    const w=o.w-(o.leanX||0)*max(0,y-.45-o.lo),d=o.d-(o.leanZ||0)*max(0,y-.45-o.lo)
    const hf=abs(u)*w+abs(v)*d+4,hb=abs(v)*w+abs(u)*d+4
    if(abs(b)>range+hb||a< -hf||a>length+hf)continue
    const ib=max(0,ceil((b+range-hb)/step)),ie=min(width-1,floor((b+range+hb)/step))
    const last=min(rows-1,floor((a+hf)/sample))
    for(let j=max(0,ceil((a-hf)/sample));j<=last;j++){
      const da=j*sample-a
      for(let i=ib;i<=ie;i++){
        const db=i*step-range-b
        const du=abs(da*u-db*v)-w,dv=abs(da*v+db*u)-d
        const r=du<0||dv<0?max(du,dv):Math.sqrt(du*du+dv*dv)
        const n=j*width+i
        if(r<dist[n]){dist[n]=r;types[n]=o.kind}
      }
    }
  }
  const position=(a,b)=>[x+fx*a-fz*b,z+fz*a+fx*b]
  const index=(a,b)=>round(a/sample)*width+round((b+range)/step)
  return {length,fx,fz,dist,types,position,index}
}

// Grid samples are sorted by distance along the candidate route.
function pattern(period,banks,half){
  const arc=[]
  for(let j=0;j<=banks*period;j++){
    const v=j/period,offset=-half*cos(v*PI)
    const r=round(offset/step)
    arc.push([j*2*width,r,v,Math.round(v)])
  }
  return arc
}

export function proposals(grid,period,banks){
  const span=period*banks
  if(grid.length<span+1)return []
  const {dist,types,position,fx,fz,index}=grid
  const half=round(.00436*period*period/step)*step
  const arc=pattern(period,banks,half)
  const candidates=[]
  for(let start=0;start<=grid.length-span;start+=2){
    for(let centre=-5;centre<=5;centre+=.5){
      const base=index(start,centre)
      for(const side of [-1,1]){
        let close=0,cross=0,biased=0,clear=Infinity,wall=0,good=true,bits=0
        for(const [j,r,v,k] of arc){
          const n=base+j+r*side
          const proximity=dist[n]
          if(proximity<(j? .711:1.23)){good=false;break}
          clear=min(clear,proximity)
          if(proximity<2.35){
            close++
            if(proximity<1.58)bits|=1<<k
            if(types[n]==='wall'||types[n]==='trunk'||types[n]==='post')wall++
          }
          if(dist[base+j]<.61&&v>.18&&v<banks-.18)cross++
          if(dist[base+j-r*side]<.74)biased++
        }
        if(!good||close<.34*span)continue
        let turns=0
        for(let k=0;k<=banks;k++)if(bits&(1<<k))turns++
        const score=(close+.83*wall+4*cross+1.29*biased)/span+clear*.57+.31*turns
        const [x,z]=position(start,centre-side*half)
        candidates.push({start:[x,z,Math.atan2(-fx,-fz)],period,banks,half,side,score,clear,close,cross,wall,biased,turns,
          reverse:[...position(start+span,centre-side*half*(banks%2?-1:1)),Math.atan2(fx,fz)]})
      }
    }
  }
  return candidates.sort((a,b)=>b.score-a.score)
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {city,ground}=field(),paths=[]
  const y=+(process.env.HEIGHT||3.48),banks=+(process.env.BANKS||5)
  for(const [id,pair] of city.walks.entries()){
    if(hypot(pair[0],pair[1])>730||hypot(pair[2]-pair[0],pair[3]-pair[1])<banks*14+1)continue
    const grid=street(ground,pair,y)
    for(const period of [14,16,18,20]){
      const [best]=proposals(grid,period,banks)
      if(best)paths.push({id,y,...best})
    }
  }
  paths.sort((a,b)=>b.score-a.score)
  const results=JSON.stringify(paths,(k,v)=>typeof v==='number'?+v.toFixed(5):v)
  if(process.argv[2])writeFileSync(process.argv[2],results+'\n',{flag:'wx'})
  console.log('Candidates',paths.length,'streets',new Set(paths.map(p=>p.id)).size)
  console.table(JSON.parse(results).slice(0,8).map(({id,period,half,start,score,clear,cross,wall,turns})=>
    ({id,period,half,start:start.join(' '),score,clear,cross,wall,turns})))
}
