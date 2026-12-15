// A small sweep cloud from the same two-weight supports that constrain the
// rendered skin. Keep both edges of the chord and the long axis of each
// primary. Folding turns the leading edge into the outermost part.
import {intersect,legRelief} from './clearance.js'
const {abs,sin,cos}=Math
// Stations near the wrist and outer two primaries become the silhouette
// in quick succession over the first tenth of a second of a squeeze.
// At the beginning of a fold the leading shoulder of the second
// primary sticks out past the shaft tip before sliding behind it.
const stations=[.273,.414,.558,.727,.826,.94,1.154]
const samples=stations.length*2+7
export const sideStride=samples*3

function probes(data,side){
  const base=side<0?1:26
  if(!data?.length)return null
  const list=[]
  function choose(score){
    let best=-Infinity,p
    for(const point of data){
      const q=score(point)
      if(q>best){p=point;best=q}
    }
    if(!p)return false
    const [j,k,t,x,y,z]=p
    list.push({j:(base+j)*16,k:(base+k)*16,t,x,y,z})
    return true
  }
  for(const station of stations){
    for(const edge of [-1,1])choose(([,,,x,,z])=>edge*z-2.36*abs(abs(x)-station))
  }
  for(let finger=18;finger<=24;finger++){
    if(!choose(([,k,,x])=>k===finger?abs(x):-Infinity))return null
  }
  return list
}
function skin(out,i,points,m,p){
  for(const {j,k,t,x,y,z} of points){
    for(let d=0;d<3;d++){
      const a=j+d,b=k+d
      const u=m[a]*x+m[a+4]*y+m[a+8]*z+m[a+12]
      const v=m[b]*x+m[b+4]*y+m[b+8]*z+m[b+12]
      out[i++]=u+(v-u)*t-(d===0?p.x:d===1?p.y:p.z)
    }
  }
}
// Deposit the rub under the vanes that actually run along this finite
// face. Several barbs can share the load. Weight the closest, so a
// different fingertip becoming the outermost does not jump the line.
// At the very first catch the visual hand can still be unfolding. Its
// impulse stays at the point measured by the flight solver in that case.
export function imprint(e,p,m){
  let weight=0,along=0,height=0
  for(let i=0;i<m.length;i+=3){
    const x=p.x+m[i]-e.x,y=p.y+m[i+1],z=p.z+m[i+2]-e.z
    const gap=abs(e.nx*x+e.nz*z)
    if(gap>.092||y<e.lo||y>e.hi)continue
    const u=e.tx*x+e.tz*z
    if(u< -e.behind||u>e.ahead)continue
    const w=(.092-gap)**2
    along+=w*u;height+=w*y;weight+=w
  }
  if(weight<1e-9)return false
  const shift=along/weight
  e.x+=shift*e.tx;e.z+=shift*e.tz
  e.y=height/weight
  e.behind+=shift;e.ahead-=shift
  return true
}

export function featherCloud(eagle){
  const data=eagle.wingData?.contact
  const wings=[probes(data?.[0],-1),probes(data?.[1],1)]
  const points=new Float32Array(2*sideStride)
  // The sparse sweep needs a generous margin to cover the gaps between
  // stations. When it reports hard contact, sample every skin support
  // of that wing before applying a body impulse. A compressed hand can
  // be several centimetres clear inside the coarse margin.
  const full=data?.map((list,side)=>list.map(([j,k,t,x,y,z])=>{
    const base=side?26:1
    return {j:(base+j)*16,k:(base+k)*16,t,x,y,z}
  }))
  const supports=full?.map(list=>new Float32Array(3*list.length))
  const ready=[false,false],hit={}
  let skinned=false
  function hand(p,side){
    const wing=side<0?0:1,m=supports[wing]
    if(!ready[wing]){
      skin(m,0,full[wing],eagle.palette,p)
      ready[wing]=true
    }
    return m
  }
  function reaches(s,o,side,motion=0,point=null){
    if(point){point.o=null;point.at=1}
    if(!skinned)return true
    const p=s.p,wing=side<0?0:1,m=hand(p,side)
    // A shoulder and the goods behind it can reach the same primary
    // in the same step. Only the earliest contact transfers the blow.
    for(let obj=o;obj;obj=point&&obj.carried){
      for(let i=0;i<m.length;i+=3){
        const x=p.x+m[i],y=p.y+m[i+1],z=p.z+m[i+2]
        hit.at=point?point.at:1
        // People, baskets and hulls travel during the same force step.
        // A shoulder moving away may already have cleared the thumb.
        if(!intersect(hit,obj,x,y,z,s.dx,s.dy,s.dz,.042-legRelief(obj,y),.035,motion))continue
        if(!point)return true
        if(!point.o||hit.at<point.at){
          point.o=obj;point.at=hit.at
          point.x=x+hit.at*s.dx;point.y=y+hit.at*s.dy;point.z=z+hit.at*s.dz
          point.station=abs(full[wing][i/3].x)
        }
      }
    }
    return !!point?.o
  }
  function update(s,stamp=false){
    const {p,yaw,bank}=s,m=eagle.palette
    const posed=m&&m[15]&&eagle.root.position.distanceTo(p)<.26
    skinned=!!(posed&&wings[0]&&wings[1])
    ready[0]=ready[1]=false
    if(skinned){
      skin(points,0,wings[0],m,p)
      skin(points,sideStride,wings[1],m,p)
      if(stamp)for(let i=s.moments.length-1;i>=0;i--){
        const e=s.moments[i]
        if(e.at!==s.elapsed)break
        if(e.kind==='scuff'&&e.fixed&&e.ahead!=null&&e.printed==null)
          e.printed=imprint(e,p,hand(p,e.side))
      }
      return
    }
    // Unit tests, the legacy player and an unposed first frame do not
    // have the packed supports. Use the spar in those cases.
    for(let i=0;i<samples*2;i++){
      const side=i<samples?-1:1,index=i%samples
      const arm=index<stations.length*2
      const finger=index-2*stations.length
      const r=arm?stations[index>>1]:1.32-.024*(finger-3)**2
      const x=side*r,z=arm?(index%2?.26:-.155):-.194+.088*finger
      const j=16*((side<0?1:26)+(arm?Math.round((r-.058)/.077):18+finger))
      if(posed){
        points[i*3]=m[j]*x+m[j+8]*z+m[j+12]-p.x
        points[i*3+1]=m[j+1]*x+m[j+9]*z+m[j+13]-p.y
        points[i*3+2]=m[j+2]*x+m[j+10]*z+m[j+14]-p.z
      }else{
        const a=x*cos(bank)*(1-.71*(s.tuck||0))
        points[i*3]=a*cos(yaw)+z*sin(yaw)
        points[i*3+1]=x*sin(bank)+.043
        points[i*3+2]=z*cos(yaw)-a*sin(yaw)
      }
    }
  }
  return {points,update,reaches}
}
