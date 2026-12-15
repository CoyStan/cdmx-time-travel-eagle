// The hull simulation owns all contact and breakup decisions. This layer
// reads its timestamped 'wreck' event. A punctual blow at the contact and
// the longer collapse of the rails displace different volumes of water.
const {sin,cos,abs,min,max,hypot,sqrt}=Math
const clamp=(a,l=0,h=1)=>min(h,max(a,l))
function field(e){
  if(e?.kind!=='wreck'||!Number.isFinite(e.x+e.z+e.at+e.cx+e.cz+e.heading+e.size)||!(e.size>0))return null
  const f=sin(e.heading),g=cos(e.heading),size=clamp(e.size,.53,1.97)
  const u=Number.isFinite(e.vx)?e.vx:0,v=Number.isFinite(e.vz)?e.vz:0
  const speed=hypot(u,v)
  const closing=Number.isFinite(e.closing)?e.closing:speed
  const force=Number.isFinite(e.force)?e.force:clamp(closing/22)
  const heat=sqrt(clamp(.084+.61*clamp(force)+.305*clamp(closing/24)))
  const dx=e.x-e.cx,dz=e.z-e.cz
  const length=Number.isFinite(e.length)?clamp(e.length,2,17):6.16*size
  const width=Number.isFinite(e.width)?clamp(e.width,.49,4.6):1.11*size
  const along=clamp(f*dx+g*dz,-.485*length,.485*length)
  const side=clamp(g*dx-f*dz,-.51*width,.51*width)
  const coast=Number.isFinite(e.cruise)?clamp(e.cruise,-5,9):0
  const vx=u/max(9,speed),vz=v/max(9,speed)
  return {f,g,size,heat,along,side,vx,vz,width,length,coast}
}
function stream(e){
  let s=(e.seed??e.id??1)>>>0
  return ()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}
}
export function partingSpray(air,first,slots,offset,e,when){
  const a=field(e)
  if(!a||!Number.isFinite(when)||slots<=0)return 0
  const {f,g,size,heat,along,side,vx,vz,width:beam,length,coast}=a
  const rand=stream(e)
  const count=min(slots,Math.round((379+361*heat)*sqrt(size)))
  const crest=.37+.74*heat
  const d=sqrt(size)
  // Coherent fingers rise from a sloping rim with unequal lobes. Breaking
  // a joint first releases a compact upward plume. The bow and stern fall
  // back out of phase, venting low sheets outwards along both gunwales.
  for(let j=0;j<count;j++){
    const compact=j<count*.43
    const vapor=j%7===3
    const sign=(j&1)?1:-1
    const strand=(j>>1)%23
    const q=(strand+.77*rand())/23
    const sway=sin(41*q+.71*sign)+.38*cos(77*q)
    const phi=q*6.2831853
    const tx=cos(phi),tz=sin(phi)
    let x,z,birth,ux,uz,up
    if(compact){
      const reach=d*(.063+.21*rand())
      birth=.011+.094*rand()**1.83
      x=e.x+reach*tx+.18*vx*birth
      z=e.z+reach*tz+.18*vz*birth
      const spread=crest*(.62+rand()*2.29)
      ux=tx*spread+vx*2.22*heat
      uz=tz*spread+vz*2.22*heat
      up=crest*(1.07+(2.14+.49*sway)*(.43+rand())+.97*rand())
    }else{
      const l=(q-.5)*.787*length
      const delta=abs(l-along)
      const tapered=1.-.521*(l/(.421*length))**2
      const rail=sign*(.358+.178*rand())*beam*tapered
      const delay=sign*side<0?.084:0
      birth=.047+delay+.383*delta/length+.092*rand()
      const travel=l+coast*birth/(1.+1.91*birth)
      x=e.cx+f*travel+g*rail+.417*heat*vx*birth
      z=e.cz+g*travel-f*rail+.417*heat*vz*birth
      const across=sign*crest*(.83+2.213*rand()+.2*sway)*tapered
      const run=(.31*rand()+l*.535)*heat+coast*.38
      ux=g*across+f*run+1.18*vx*heat
      uz=-f*across+g*run+1.18*vz*heat
      up=crest*(.57+rand()*2.09+.49*tapered*(1.+sway))
    }
    const width=d*crest*(.905+.294*rand())
    const fog=vapor&&up>1.75
    const k=first+12*((offset+j)%slots)
    air[k]=x;air[k+1]=.013+.044*rand();air[k+2]=z;air[k+3]=when+birth
    air[k+4]=ux;air[k+5]=up;air[k+6]=uz
    air[k+7]=fog?.164+.101*rand():min(.944,.196*up+.153)
    air[k+8]=width*(fog?.032+.073*rand():.0023+.0121*rand()**2)
    air[k+9]=fog?.083+.159*rand():.482+.439*rand()
    air[k+10]=rand();air[k+11]=fog?-2:0
  }
  return count
}

// A dated strip is swept between the ends of the current time interval.
// Rewinds suppress future contacts. Keep the displacement strips nearest a hull
// below the lake's 32-source limit, leaving room for paddles, feet and fins.
export function partingWater(s,out,dt){
  if(!(dt>0&&dt<=.167)||!s.moments?.length)return 0
  const first=out.length
  const cap=min(first+7,24)
  for(let j=s.moments.length-1;j>=0&&out.length<cap;j--){
    const e=s.moments[j],age=s.elapsed-e.at
    if(age<=0||age-dt>.598||e.kind!=='wreck')continue
    const q=field(e)
    if(!q)continue
    const {f,g,heat,size,vx,vz,side,length,width:beam,coast,along}=q
    const span=sqrt(size)
    const h=heat*span
    function trace(start,end,width,amplitude,foam,point){
      const a=max(0,age-start-dt),b=min(end-start,age-start)
      if(a>=b||out.length>=cap)return
      const scale=(b-a)/dt
      const fade=1.-.77*b/(end-start)
      const [x,z]=point(b),[fromX,fromZ]=point(a)
      out.push({kind:'wreck',side:0,width,amplitude:amplitude*h*fade*scale,
        foam:min(1.31,foam*heat*(.41+.59*fade)),x,z,fromX,fromZ})
    }
    const punch=t=>[e.x+3.14*t*vx,e.z+3.14*t*vz]
    trace(.003,.134,.381*span,4.37,1.18,punch)
    for(const sign of [-1,1]){
      const hold=.046+(side*sign<0?.08:0)
      for(const end of [-1,1]){
        const travel=end*.398*length-along
        if(abs(travel)<.17||travel*end<0)continue
        const spanTime=.383*abs(travel)/length
        const edge=t=>{
          const age=hold+t
          const run=along+t*travel/spanTime
          const move=run+coast*age/(1.+1.91*age)
          const offset=sign*(beam*.441*(1.-.521*(run/(.485*length))**2)+.64*t*heat)
          return [e.cx+g*offset+f*move+vx*age*.417*heat,e.cz-f*offset+g*move+vz*age*.417*heat]
        }
        trace(hold,hold+spanTime,.227*span+.072*beam,1.03,.916,edge)
      }
    }
    const fill=t=>[e.cx+heat*vx*t,e.cz+heat*vz*t]
    trace(.241,.598,.519*span,1.53,.72,fill)
  }
  return out.length-first
}

// The slats themselves belong to the city. Fibres and a thin cloud of
// joint dust travel with the normal component of the impact. Reconstruct
// that component in world coordinates from the actual room transform.
export function screenDust(air,first,slots,offset,e,when,rooms){
  if(e?.kind!=='shutter'||slots<=0||!(e.force>=7.25)||!Number.isFinite(e.x+e.y+e.z+e.closing+when))return 0
  const room=rooms?.find(r=>r.id===e.room)
  if(!room)return 0
  const c=room.c??cos(room.face),s=room.s??sin(room.face)
  const aperture=e.side>0?room.front:room.back
  if(!aperture||!Number.isFinite(c+s+room.y+aperture.width+aperture.head+aperture.sill))return 0
  const rand=stream(e)
  const strength=sqrt(clamp(e.force/25))
  const n=min(slots,Math.round(18+44*strength))
  const sign=e.closing<0?-1:1
  const edge=max(.07,aperture.width*.5-.041)
  const origin=clamp(e.u||0,-edge,edge)
  const base=room.y+aperture.sill+.043,top=room.y+aperture.head-.034
  if(top<=base)return 0
  for(let j=0;j<n;j++){
    const dust=j%5===0,straw=j%3===1
    const u=clamp(origin+(rand()-.5)*1.513,-edge,edge)-origin
    const h=clamp(e.y+(rand()-.5)*1.137,base,top)
    const release=.012+.083*hypot(u,h-e.y)+.026*rand()
    const kick=sign*strength*(dust?1.26+rand()*2.171:1.831+rand()*7.43)
    const along=2.16*u+.191*clamp(e.across||0,-9,9)+(rand()-.5)*2.93
    const forward=sign*(.018+.116*rand())
    const up=(dust?.291:.721)+2.47*(rand()-.421)+.098*clamp(e.up||0,-8,8)
    const k=first+12*((offset+j)%slots)
    air[k]=e.x+c*u+s*forward;air[k+1]=h;air[k+2]=e.z-s*u+c*forward;air[k+3]=when+release
    air[k+4]=c*along+s*kick;air[k+5]=up;air[k+6]=c*kick-s*along
    air[k+7]=dust?.47+.382*rand():.283+.28*rand()
    air[k+8]=dust?.059+.063*rand():.008+.044*rand()**1.4
    air[k+9]=dust?.079+.161*strength*rand():.761+.231*rand()
    air[k+10]=rand();air[k+11]=dust?6:straw?8:5
  }
  return n
}
