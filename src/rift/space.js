// @ts-check
import {resetInstinct} from '../native/instinct.js'
import {resetWalls} from '../native/wall-flight.js'
import {resetSlide} from '../native/slide.js'
import {base} from './geo.js'
import {integrate,attitude} from '../native/soaring.js'
import {resetPlunge} from '../native/plunge.js'

// Packed conservative extents, expanded for the two wrists and a bank.
export function roofGrid(boxes){
  const cells=new Map(),cell=x=>Math.floor(x/12),key=(i,j)=>i+j*1024
  for(let k=0;k<boxes.length;k+=5){
    for(let x=cell(boxes[k]/10-1.4);x<=cell(boxes[k+2]/10+1.4);x++)
      for(let z=cell(boxes[k+1]/10-1.4);z<=cell(boxes[k+3]/10+1.4);z++){
        const id=key(x,z)
        if(!cells.has(id))cells.set(id,[])
        cells.get(id).push(k)
      }
  }
  // Transfer a compact offset table instead of cloning thousands of
  // arrays through the worker message queue.
  let first=0,last=0,count=0
  for(const [id,list] of cells){
    first=Math.min(first,id);last=Math.max(last,id);count+=list.length
  }
  const offsets=new Uint32Array(last-first+2),items=new Uint32Array(count)
  let at=0
  for(let i=first;i<=last;i++){
    const list=cells.get(i)
    if(list){items.set(list,at);at+=list.length}
    offsets[i-first+1]=at
  }
  return {first,offsets,items}
}
export function skyline(boxes,grid=roofGrid(boxes)){
  const {first,offsets,items}=grid
  return (x,z)=>{
    const id=Math.floor(x/12)+Math.floor(z/12)*1024-first
    let h=base
    for(let i=offsets[id];i<offsets[id+1];i++){
      const k=items[i]
      if(x*10>=boxes[k]-14&&x*10<=boxes[k+2]+14&&z*10>=boxes[k+1]-14&&z*10<=boxes[k+3]+14)
        h=Math.max(h,boxes[k+4]/128)
    }
    return h
  }
}

/** @type {Array<[number,number,number,number,number,string,string]>} */
export const gates=[
  [46.8,60,-93.2,11,1.36,'Templo Mayor','Zócalo y Catedral'],
  [6,22,204,9,0,'Canal de Tlacopan','Bellas Artes'],
  [5,32,539,12,.35,'Calzada de Tlacopan','Monumento a la Revolución'],
  [258,33,877,12,.46,'Acueducto','Ángel de la Independencia'],
  [463,43,1210,14,.42,'Chapultepec','Castillo de Chapultepec'],
  [-1365,42,-310,15,1.4,'Lago norte','Basílica de Guadalupe']
]
// Signed plane intersection avoids repeated triggers while hovering and
// catches crossings even if both endpoints are outside the ring.
export function crossing(from,to){
  return gates.findIndex(([x,y,z,r,a])=>{
    const side=p=>(p.x-x)*Math.sin(a)+(p.z-z)*Math.cos(a)
    const u=side(from),v=side(to)
    if(u===0||u*v>0)return false
    const t=u/(u-v)
    return Math.hypot(from.x+(to.x-from.x)*t-x,from.y+(to.y-from.y)*t-y,from.z+(to.z-from.z)*t-z)<r
  })
}

export function rifts(s,roofs,ancient){
  const found=new Set()
  let elapsed=1,grace=0,lift=0,last=-1
  s.modern=false
  function shift(id=-1){
    s.modern=!s.modern
    elapsed=0;grace=.6;last=id
    const {p}=s
    const surface=height(p.x,p.z)
    // Resolve penetration before publishing the first destination frame.
    // The rest of the updraft is eased over the grace interval.
    lift=p.y<surface+1.3?4:0
    if(lift)p.y=surface+1.3
    s.altitude=p.y-surface
    resetPlunge(s);resetInstinct(s);resetWalls(s);resetSlide(s)
    Object.assign(s,{resting:false,wallChoice:null,slide:null,knock:null,firstDive:false,skim:0,impact:0,market:0})
    if(id>=0){
      found.add(id)
      const boost=1+Math.min(.38,9/Math.max(1,s.speed))
      s.speed*=boost;s.vx*=boost;s.vy*=boost;s.vz*=boost
    }
  }
  const height=(x,z)=>s.modern?roofs(x,z):ancient(x,z)
  function tick(wall){
    const slow=Math.min(wall,Math.max(0,.14-elapsed))
    elapsed+=wall
    grace=Math.max(0,grace-wall)
    if(lift){
      const dy=lift*(1-Math.exp(-wall*7))
      s.p.y+=dy;lift-=dy
      if(!grace)lift=0
    }
    s.pulse=Math.max(0,1-elapsed/.45)
    return wall?1-.65*slow/wall:1
  }
  function check(from){
    const gate=crossing(from,s.p)
    if(gate<0||gate===last&&elapsed<1.2)return -1
    return gate
  }
  function fly(t,input,wind){
    const {p}=s
    const floor=height(p.x,p.z)
    s.heldTuck+=(Number(!!input.tuck)-s.heldTuck)*(1-Math.exp(-21*t))
    s.pull=-1.4;s.groundLine=s.flareFloor=floor
    integrate(s,t,input,floor,wind)
    p.x+=s.dx;p.z+=s.dz;p.y+=s.dy
    const top=height(p.x,p.z)
    let min=top+(grace?1.3:.74)
    // Look ahead along velocity to start the climb before a facade.
    for(let i=1;i<=12;i++){
      const d=i*.047
      min=Math.max(min,height(p.x+s.vx*d,p.z+s.vz*d)+1.15-105*d*d)
    }
    if(p.y<min){
      p.y=min
      if(s.vy<0)s.vy=0
    }
    s.floor=top
    attitude(s,t,top)
  }
  function reset(){
    elapsed=1;grace=lift=0;last=-1
    s.modern=false;s.pulse=s.sunset=0
  }
  return {reset,found,shift,tick,check,height,fly,get safe(){return s.modern||grace>0},get lift(){return lift},get grace(){return grace}}
}
