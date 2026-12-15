// Only the solid fragments of a real contact cross this boundary. Dust,
// glass and sprays keep their own GPU solvers. Particle indices wrap in
// the source and destination independently. Reset on seeking a replay.
export const pieceCount=512
export const pieceWords=20
const {min,max,hypot}=Math
export function chipRing(){
 const values=new Float32Array(pieceCount*pieceWords)
 const ends=new Float64Array(pieceCount)
 let start=0,next=0,size=0,fresh=0,sampled=false
 const stats={created:0,highWater:0}
 function advance(time,seek){
  if(seek){
   start=next=size=fresh=0
   sampled=false
  }
  while(size&&time>ends[start]){size--;start=(start+1)%pieceCount}
 }
 function add(items,head,slots,base,count,e,level,room=null){
  if(!count||!level)return
  let {nx,ny=0,nz}=e
  if(level===6){
   if(!room)return
   const sign=e.closing<0?-1:1
   nx=sign*(room.s??Math.sin(room.face))
   ny=0
   nz=sign*(room.c??Math.cos(room.face))
  }
  const length=hypot(nx,ny,nz)
  if(!(length>.5&&Math.abs(ny)<length*.84))return
  const normal=[nx/length,ny/length,nz/length]
  if(!normal.every(Number.isFinite))return
  // 1 sliding stroke, 2 kick, 3 hard hit, 4 ordinary hit, 5 feather skim
  // and 6 shutter. Crust and core keep a common exposure through flight.
  const load=level===3?min(1.37,.57+e.closing*.037):level===2?.88:
    level===6?.82:level===5?.143:max(.213,min(.77,e.force||.49))
  for(let j=0;j<count;j++){
   const off=head+12*((base+j)%slots)
   const kind=items[off+11]
   if(kind!==9&&kind!==5&&kind!==8)continue
   const lifetime=items[off+7]
   if(!(lifetime>0&&items[off+8]>.002&&items[off+9]>0))continue
   const dst=pieceWords*next
   for(let i=0;i<12;i++)values[dst+i]=items[off+i]
   // The legacy rotating card now has an empty time interval.
   items[off+7]=-1
   values[dst+12]=normal[0];values[dst+13]=normal[1];values[dst+14]=normal[2]
   values[dst+15]=load
   values[dst+16]=0;values[dst+17]=0;values[dst+18]=0;values[dst+19]=-1
   ends[next]=values[dst+3]+lifetime
   if(size===pieceCount)start=(start+1)%pieceCount
   else size++
   next=(next+1)%pieceCount
   fresh=min(pieceCount,fresh+1)
   stats.created++
  }
  stats.highWater=max(size,stats.highWater)
 }
 function ranges(offset,count,fn){
  if(!count)return
  const n=min(count,pieceCount-offset)
  fn(offset,n)
  if(n<count)fn(0,count-n)
 }
 function upload(write){
  ranges((next+pieceCount-fresh)%pieceCount,fresh,(slot,n)=>{
   const w=slot*pieceWords
   write(values.subarray(w,w+n*pieceWords),w*4)
  })
  sampled=sampled||fresh>0
  fresh=0
 }
 function capture(){
  const dirty=sampled&&size>0
  sampled=false
  return dirty
 }
 return {values,advance,add,upload,capture,draw(fn){ranges(start,size,fn)},stats,get count(){return size}}
}
