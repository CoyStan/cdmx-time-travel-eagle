// Land beyond the flyable city. Towns grow inward from the causeways and
// from small stepped centres. Trees follow the bank, then bunch together
// where the hillside flattens out. Nothing here is a camera-facing sprite.
import {highgrove} from './highgrove.js'
import {random,smooth} from './math.js'
import {EYE,MIRROR,HIGHLANDS} from './scene.js'
const {abs,max,min,hypot,sin,cos,PI,floor,round}=Math
const mask=EYE|MIRROR|HIGHLANDS
const turns=2*PI
export function provinces(scene,city){
  const rnd=random(77951)
  const R=(a,b)=>a+rnd()*(b-a),pick=a=>a[rnd()*a.length|0]
  const {place,pack:{valley}}=scene
  const {cols,rows,codes,y,elevation,radius,height}=valley
  const sites=new Set()
  const key=(x,z)=>round(x/13.23)+round(z/13.23)*1024
  const counts=city.county={thickets:0,homes:0,shrines:0,trees:0,triangles:0,profiles:0,saved:0}
  const lines=city.roads.flatMap(({path,width})=>path.slice(1).map(([x,z],i)=>{
    const [x0,z0]=path[i],u=x-x0,v=z-z0,inv=1/(u*u+v*v)
    return {x0,z0,u,v,inv,loX:min(x,x0)-24,hiX:max(x,x0)+24,loZ:min(z,z0)-24,hiZ:max(z,z0)+24,a:width*.5}
  }))
  function onRoad(x,z,width){
    for(const l of lines){
      if(x<l.loX||x>l.hiX||z<l.loZ||z>l.hiZ)continue
      const dx=x-l.x0,dz=z-l.z0
      const s=min(1,max(0,(dx*l.u+dz*l.v)*l.inv))
      if((dx-s*l.u)**2+(dz-s*l.v)**2<(l.a+width)**2)return true
    }
    return false
  }
  function asset(name,x,y,z,yaw,w,h,d,tint){
    counts.triangles+=scene.pack.models[name].ne/3
    place(name,x,y,z,yaw,w,h,d,tint,6300,mask)
  }
  function foliage(x,y,z,style,tint,width,h,ridge=false){
    const index=rnd()*4|0
    const seed=style*4+index
    const fringe=x*x+z*z>1650**2&&scene.pack.models['monte'+seed]
    const name=(fringe?'monte':'bosque')+seed
    if(fringe){
      counts.profiles+=fringe.nv/4
      counts.saved+=(scene.pack.models['bosque'+seed].ne-fringe.ne)/3
    }
    const turnsBy=rnd()*turns,depth=width*R(.763,1.36)
    const c=cos(turnsBy),s=sin(turnsBy)
    const roots=scene.pack.props.trunks[seed]
    // Two signed 12-bit offsets per float, exactly representable. A large
    // stand on sloping terrain can span several contours.
    const offsets=[0,0,0,0]
    for(let i=0;i<roots.length;i++){
      const [a,b]=roots[i]
      const xx=x+c*a*width+s*b*depth,zz=z+c*b*depth-s*a*width
      const ground=height(xx,zz)
      const shift=ground<-.38?-93:ground-y-(ridge?2.508:.233)
      const code=min(4095,max(0,2048+round(shift*16)))
      offsets[i>>1]+=code*(i%2?4096:1)
    }
    counts.thickets++
    counts.trees+=roots.length
    counts.triangles+=scene.pack.models[name].ne/3
    place(name,x,y,z,turnsBy,width,h,depth,tint,ridge?8100:6100,mask,0,offsets)
    if(!ridge&&x*x+z*z<2490**2){
      const leaf='sprig'+seed
      place(leaf,x,y,z,turnsBy,width,h,depth,tint,1950,EYE|MIRROR,0,offsets)
      counts.triangles+=scene.pack.models[leaf].ne/3
    }
  }
  const walls=[0xdcd1c3,0xfae9d3,0xf4e6d8,0xe7d9c2,0xf7eee2,0xf7f0cd]
  const leaf=[0xdfe5bb,0xefefd9,0xe6dddd,0xfcf6b7,0xe8f2e3,0xf3fadb,0xffefdb]
  function hamlet(x,z,range,yaw,scale,rich){
    const c=cos(yaw),s=sin(yaw)
    const spread=range*R(.592,1.36),cx=R(-.24,.31),cz=R(-.17,.38)
    const n=23.14*scale,m=17.26*scale
    for(let i=-floor(range/n);i<=floor(range/n);i++){
      const row=i%2?.227:0
      for(let j=-floor(spread/m);j<=floor(spread/m);j++){
        const center=i===0&&j===0
        if(!center&&rich&&abs(i)<2&&abs(j)<2)continue
        const a=(i+cx+row+R(-.104,.16))*n,b=(j+cz+R(-.21,.156))*m
        const r=hypot(a/range,b/spread)
        const w=x+s*b+c*a,d=z+c*b-s*a
        const ground=height(w,d)
        if(ground<1.02||ground>91||onRoad(w,d,center?18:7.6))continue
        if(!center&&rnd()>.086+.796*smooth(1.13,.339,r))continue
        const thicket=rnd()<.273&&!center
        const k=key(w,d)
        if(sites.has(k))continue
        const size=scale*R(.903,1.067)
        const hi=height(w+size*6.5,d)
        const lo=height(w-size*6.5,d-4)
        if(abs(hi-lo)>2.69||min(hi,lo)<.27||abs(ground-hi)>2.1)continue
        sites.add(k)
        if(thicket){foliage(w,ground,d,rnd()<.4?1:0,pick(leaf),.692*size,R(.63,.991)*size);continue}
        const tower=center&&rich
        const type=tower?10+floor(4*rnd()):floor(rnd()*10)
        asset('pueblo'+type,w,min(ground,hi,lo)-.12,d,yaw+R(-.102,.092)+(rnd()<.5?PI:0),
          size,R(.799,1.164)*size,size,pick(walls))
        if(tower)counts.shrines++
        else counts.homes++
      }
    }
  }
  const anchors=[
    [-171,1394,223,.301],[-1428,80,110,-.32],[-1568,-156,135,.26],
    [-1496,189,76,-.52],[-1302,660,66,-.38],[-1341,274,77,.071],
    [-1434,-768,123,-.44],[-1801,-430,176,-.52],[-589,1352,152,.16],
    [-1143,1516,257,-.35],[541,1278,184,-.36],[993,1321,138,.11],
    [1540,781,207,.4],[1277,582,66,-.22],[1247,-526,88,.41],
    [1544,59,48,-.17],[1601,-538,64,-.43],[1862,378,271,-.11],
    [1917,-464,154,.78],[1773,-1494,309,-.46],[-208,-1328,96,-.43],
    [2223,-2115,433,.527],[-2085,-643,221,.37],[-2211,-1131,281,.177]
  ]
  for(const [x,z] of city.settlements)anchors.push([x,z,154,R(-.39,.39)])
  for(const [x,z,r,a] of anchors)hamlet(x,z,r,a,R(1,1.22),true)
  // Distant footprints. Small clusters continue across the valley.
  const radii=Float32Array.from({length:rows},(_,i)=>radius(i))
  for(let i=0;i<1081;i++){
    const a=turns*rnd(),r=R(1250,3070),x=sin(a)*r,z=cos(a)*r
    const y=height(x,z)
    if(y>2.1&&y<39&&rnd()<.35)hamlet(x,z,R(57,126),R(-.53,.73),R(1.12,1.49),rnd()<.14)
  }
  // Test each polar cell with probability proportional to its surface area.
  // Vary stand density on two different scales, avoiding a random lawn.
  for(let i=0;i<cols;i++){
    const a=i/cols*turns,u=sin(a),v=-cos(a)
    for(let j=1;j<rows-1;j++){
      const radius=radii[j]
      if(radius>3650)break
      const k=i*rows+j
      const h=y[k],e=elevation[k]
      if(h<.083||e>3911)continue
      const angular=radius*(turns/cols),radial=radii[j+1]-radius
      const shore=codes[k*8+7]/255
      const wood=codes[k*8+5]/255
      const dense=codes[k*8+6]/255
      const far=smooth(1420,3170,radius)
      const space=angular*radial
      const density=(.00361*(1-shore)**2+.00081*(.41+wood))*(1-.716*far)
      if(rnd()>density*space)continue
      const dx=(y[(k+rows)%y.length]-h)/angular
      const dz=(y[k+1]-h)/radial
      const slope=hypot(dx,dz)
      const x=u*radius,z=v*radius
      const flood=sin(.0287*x-.015*z+sin(.037*z))
      const expansion=sin(.0023*x+.013*z+.41*flood)+sin(.0085*x-.016*z+flood*.633)
      const upland=smooth(2340,2810,e)
      const climate=wood*1.63+flood*.273+.314*expansion+.26*(1-shore)
      if(climate<rnd()*(1.+dense*.63)||slope>.612||onRoad(x,z,8.44)||sites.has(key(x,z)))continue
      sites.add(key(x,z))
      const type=rnd()<upland?(rnd()<.5?2:3):(h>21?2:rnd()<.59?0:1)
      const height=R(.71,1.325)*(.86+.17*far)*(.694+wood*.49)
      foliage(x,h-.61-2.6*slope,z,type,pick(leaf),R(.786,1.215)*height,height)
    }
  }
  // Keep all earlier town and grove choices, then add real trunks to
  // the line separating the mountains and the sky.
  const canopyTriangles=counts.triangles,existing=counts.trees
  const tops=[0xbdcbb9,0xdce6b9,0xbed4c9,0xc7ccb3,0xb7ca94,0xbab999]
  counts.ridgeline=highgrove(valley,(x,h,z,type,scale,slope)=>{
    foliage(x,h-.8-slope*3.1,z,type,pick(tops),scale*R(.89,1.27),scale,true)
  })
  counts.ridgeline.triangles=counts.triangles-canopyTriangles
  counts.ridgeline.trees=counts.trees-existing
}
