import {caughtPose} from './fishing.js'
import {fishery,swimPose} from './shoals.js'
import {feedingPose} from './surface-fish.js'

const {abs,hypot,sin,cos,PI}=Math

// In body lengths. Positive z is the nose. Cross sections describe
// lateral radius, vertical radius and the rise of the lateral line.
const profiles=[
  [.434,.0001,.001,.012],[.413,.018,.032,.009],[.376,.037,.057,.008],
  [.321,.052,.078,.004],[.254,.064,.091,-.001],[.226,.064,.093,-.002],
  [.211,.061,.092,-.003],[.154,.069,.103,-.004],[.095,.071,.107,-.004],
  [.031,.066,.102,-.003],[-.037,.059,.09,0],[-.122,.045,.072,.005],
  [-.206,.03,.054,.008],[-.281,.018,.035,.009],[-.333,.014,.026,.011],
  [-.382,.01,.029,.011],[-.409,.001,.017,.012]
]

export function fishMesh(){
  const v=[],ids=[],sides=14
  function point(x,y,z,a,b,c,u,w,piece){
    const unit=1/hypot(a,b,c)
    v.push(x,y,z,a*unit,b*unit,c*unit,u,w,piece)
    return v.length/9-1
  }
  for(const [i,[z,r,h,y]] of profiles.entries()){
    const A=profiles[i-1]||profiles[i],B=profiles[i+1]||profiles[i]
    for(let j=0;j<=sides;j++){
      const theta=j*2*PI/sides,dx=sin(theta),dy=cos(theta)
      const a=dx,b=dy*r/h
      const c=(a*dx*(B[1]-A[1])+b*(dy*(B[2]-A[2])+B[3]-A[3]))/(A[0]-B[0])
      const k=point(r*dx,y+h*dy,z,a,b,c,j/sides,z,0)
      if(i&&j){
        const l=k-sides-1
        ids.push(l-1,l,k-1,l,k,k-1)
      }
    }
  }
  // A ray fan has its own thin trailing edge. Attach the roots inside
  // the body so the two surfaces stay joined throughout the tail beat.
  function sail(root,edge,normal,piece){
    let prev
    for(let j=0;j<edge.length;j++){
      const fact=j/(edge.length-1)
      const start=point(...root[j],...normal,fact,0,piece)
      point(...edge[j],...normal,fact,1,piece)
      if(j)ids.push(prev,start,prev+1,prev+1,start,start+1)
      prev=start
    }
  }
  const along=(y,z)=>[0,y,z]
  // Forked caudal fin, with individual lobes on a narrow peduncle.
  for(const side of [-1,1]){
    const profile=(v,d)=>along(.012+side*v,-d)
    sail([0,.007,.016,.024,.026].map(h=>profile(h,.361)),
      [profile(0,.464),profile(.018,.48),profile(.048,.526),
        profile(.09,.564),profile(.107,.557)],[1,0,0],1)
    const paired=(x,y,z)=>[side*x,y,z]
    sail([paired(.042,-.019,.221),paired(.041,-.032,.197),paired(.041,-.042,.169)],
      [paired(.116,-.021,.093),paired(.128,-.058,.047),paired(.095,-.082,.059)],
      [side*.74,.61,.23],2)
    sail([paired(.022,-.067,.002),paired(.015,-.06,-.029),paired(.01,-.056,-.054)],
      [paired(.065,-.13,-.068),paired(.047,-.135,-.119),paired(.028,-.109,-.108)],
      [side*.81,.3,-.21],2)
  }
  sail([along(.082,.047),along(.083,.024),along(.071,-.029),along(.062,-.087),along(.049,-.141)],
    [along(.153,-.01),along(.169,-.043),along(.134,-.082),along(.111,-.146),along(.073,-.158)],[1,0,0],1)
  sail([along(-.046,-.123),along(-.041,-.156),along(-.026,-.226)],
    [along(-.106,-.174),along(-.094,-.203),along(-.044,-.249)],[1,0,0],1)
  return {vertices:new Float32Array(v),indices:new Uint16Array(ids)}
}

const vertex=[0,1,2].map(i=>({shaderLocation:i,format:'float32x3',offset:12*i}))
const instance=Array.from({length:6},(_,i)=>({shaderLocation:3+i,format:'float32x4',offset:16*i}))
export const shoalLayout=[{arrayStride:36,attributes:vertex},
  {arrayStride:96,attributes:instance,stepMode:'instance'}]
const slots=256
export function silverFish(gpu,city){
  const lake=fishery(city)
  const {vertices,indices}=fishMesh()
  const body=gpu.buffer('Silverside cross sections',vertices,GPUBufferUsage.VERTEX)
  const faces=gpu.buffer('Silverside fins and flank',indices,GPUBufferUsage.INDEX)
  const data=new Float32Array(24*slots)
  const poses=gpu.buffer('Schools by the quay',data.byteLength,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST)
  function draw(pass,pipeline,camera,s,dt,eagle){
    const eye=camera.position,m=camera.matrix
    const now=s.elapsed,was=now-dt
    const shallow=eye.y<.36
    const held=s.fishCatch
    const loose=s.releasedFish
    const flying=loose&&now<loose.drop+loose.flight+.3
    if(!shallow&&!held&&!flying&&(!s.leaps?.length||now-s.leaps.at(-1).at>.81))return
    let count=0
    const outside=k=>{
      const x=data[k],y=data[k+1],z=data[k+2]
      const w=x*m[3]+y*m[7]+z*m[11]+m[15]
      return w<-.28||w>14.4||abs(x*m[0]+y*m[4]+z*m[8]+m[12])>w+.9||
        abs(x*m[1]+y*m[5]+z*m[9]+m[13])>w+.9
    }
    if(held||flying){
      const e=held||loose
      const foot=held?eagle.talons[e.foot]:null
      caughtPose(data,0,e,now,foot,s.yaw,0,s.vx,s.vy,s.vz)
      caughtPose(data,12,e,was,foot,s.yaw,dt,s.vx,s.vy,s.vz)
      count++
    }
    lake.nearby(eye.x,eye.z,17,q=>{
      if(!shallow&&!s.leaps.some(p=>p.id===q.id&&now>=p.t&&now<p.at+p.flight+.14))return
      const e=s.shoals?.findLast(v=>v.id===q.id&&v.at<=now)
      for(const [i,f] of q.feeders.entries()){
        if(count===slots)return
        const leap=s.leaps?.findLast(p=>p.id===q.id&&p.i===i&&p.t<=now)
        if(!shallow&&!leap||leap&&(leap===held?.leap||leap===loose?.leap))continue
        const k=24*count
        feedingPose(data,k,q,f,e,leap,now)
        if(!shallow&&data[k+1]<-.26||outside(k))continue
        feedingPose(data,k+12,q,f,e,leap,was)
        count++
      }
      if(!shallow)return
      for(const f of q.fish){
        if(count===slots)return
        const k=24*count
        swimPose(data,k,q,f,e,now)
        if(outside(k))continue
        swimPose(data,k+12,q,f,e,was)
        count++
      }
    })
    if(!count)return
    gpu.write(poses,data.subarray(0,24*count))
    pass.setPipeline(pipeline)
    pass.setVertexBuffer(0,body);pass.setVertexBuffer(1,poses)
    pass.setIndexBuffer(faces,'uint16')
    pass.drawIndexed(indices.length,count)
  }
  return draw
}
