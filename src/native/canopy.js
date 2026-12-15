// Nearby branch centrelines for the follow camera. Positions are taken
// from the same seam rings and wind phase as the high-detail crown.
import {bendHistory,nearBranch} from './boughs.js'
import {smooth} from './math.js'
import {crownWind,windPoint} from './foliage.js'
const {sin,cos,max,min,abs}=Math
const offsets=[0,-.119,.119,-.231,.231,-.353,.353,-.455,.455]
const heights=[0,-.117,.119,-.247,.245,-.356,.34]

export function canopy(){
  const events=new Float32Array(24),pieces=[],tip={},probe={}
  let count=0
  function gather(list,s,time,reach=7.4){
    count=0
    const p=s.p
    for(const o of list){
      const tree=o.grove
      if(!tree?.shape.arms)continue
      const {x,y,z,w,h,d,shape}=tree
      if(abs(x-p.x)>reach+w*.56||abs(z-p.z)>reach+d*.56||y-p.y>reach||p.y-y>h+reach)continue
      if(count===0)bendHistory(events,0,s,time)
      const drive=crownWind(tree,time)
      let last
      for(const limb of shape.arms){
        const q=pieces[count]??={}
        if(last===limb.root){
          q.x=tip.x;q.y=tip.y;q.z=tip.z
        }else windPoint(q,limb.root,o,drive,time,s,events)
        windPoint(tip,limb.tip,o,drive,time,s,events)
        last=limb.tip
        q.u=tip.x-q.x;q.v=tip.y-q.y;q.w=tip.z-q.z
        q.dd=max(.0000001,q.u*q.u+q.v*q.v+q.w*q.w)
        q.radius=limb.radius*(w+d)*.5+.011
        q.baseX=x;q.baseZ=z
        if(nearBranch(q,p.x,p.y,p.z,0,0,0,reach))count++
      }
    }
    return count
  }
  function trace(p,x,y,z,extra=0,out={}){
    let at=2
    for(let i=0;i<count;i++){
      const q=pieces[i]
      if(!nearBranch(q,p.x,p.y,p.z,x,y,z,extra,probe)||probe.along>=at)continue
      at=probe.along
      Object.assign(out,probe,{radius:q.radius})
    }
    return at<=1?out:null
  }
  // A low limb can cross the lens after the bird has already left it.
  // Project the moving boom, favouring the open side of the fork. The
  // shoulder end is allowed to brush the foliage in a tight passage.
  function clearance(s,head,tilt,length,rig){
    const flat=cos(tilt)*length
    if(!count||flat<1.43)return 0
    const b=sin(head),c=cos(head),{p}=s
    const extra=smooth(4.58,6.32,flat)
    let open=1-smooth(.26,.91,s.tuck||0)
    if(extra>0&&rig?.length){
      // Use the posed silhouette. An elbow can stay closed for part of
      // a stroke after the player releases the tuck.
      let span=0
      for(let i=0;i<rig.length;i+=3)span=max(span,abs(rig[i]*c-rig[i+2]*b))
      open=smooth(.409,1.061,span)
    }
    const wide=extra*(.291+.709*open)
    const horizon=min(.253+.045*wide,(5.9+wide)/max(7,s.speed))
    const dx=s.vx*horizon,dy=s.vy*horizon,dz=s.vz*horizon
    let left=0,right=0
    for(let k=0;k<3;k++){
      const f=1-.218*k
      const x=p.x+b*flat*f,y=p.y+sin(tilt)*length*f,z=p.z+c*flat*f
      // A longer arm leaves more wood between the lens and wingtip.
      // Keep room for the fan along the middle of that line as well.
      const r=.56-.069*k+wide*(.115+.279*k)
      for(let i=0;i<count;i++){
        const q=pieces[i]
        if(!nearBranch(q,x,y,z,dx,dy,dz,r,probe))continue
        const d=(x-q.baseX)*c-(z-q.baseZ)*b
        const approach=smooth(1,.385+.135*wide,probe.along)
        const weight=smooth(.0,.66-.129*wide,probe.depth)*approach
        const shift=min(.203+.1*wide,(r+q.radius)/(flat*(1-.193*wide*k)))*weight*(1+.108*wide)
        if(d<0)left=max(left,shift)
        else right=max(right,shift)
      }
    }
    return right-left
  }

  // A limb across the middle of the arm can hide the chest even when
  // the lens clears the entire tree. Test a narrow sight line on the
  // moving shoulder, including the instant after the bird passes the
  // limb. Ignore contacts still within the body itself.
  function opening(out,s,head,tilt,length,ray,side,high,limit=1.38){
    out.side=out.high=0
    if(!count||length<1.62||s.speed<3)return out
    const {p}=s
    const horizon=min(.273,5.67/s.speed)
    const start=.401,arm=length-start
    const b=sin(head),c=cos(head)
    let pull=0
    for(let i=0;i<count;i++){
      const q=pieces[i]
      const dx=q.baseX-p.x,dz=q.baseZ-p.z
      const along=-dx*b-dz*c,lateral=dx*c-dz*b
      const approach=smooth(6.4,2.3,along)*smooth(-length-.3,-.8,along)
      const side=Math.sign(lateral)*smooth(2.3,.82,abs(lateral))*approach
      if(abs(side)>abs(pull))pull=side
    }
    let best=Infinity
    function consider(h,a){
      const up=tilt+a
      if(up< -1.27||up>limit)return
      const x=sin(head+h)*cos(up),z=cos(head+h)*cos(up),y=sin(up)
      let cost=.72*abs(h)+.75*abs(a)+.42*abs(h-side)+.46*abs(a-high)+1.07*smooth(0,.17,h*pull)
      if(cost>=best)return
      if((h||a)&&ray(p,x*length,y*length,z*length,.143)<.938)return
      const ax=p.x+x*start,ay=p.y+y*start,az=p.z+z*start
      for(let k=0;k<7;k++){
        const t=k/6*horizon
        let struck=0
        const bx=ax+t*s.vx,by=ay+t*s.vy,bz=az+t*s.vz
        for(let i=0;i<count;i++){
          const q=pieces[i]
          if(!nearBranch(q,bx,by,bz,x*arm,y*arm,z*arm,.253,probe))continue
          const open=.253*(1-probe.depth)-q.radius*probe.depth
          const amount=smooth(.253,.037,open)*(.31+.69*smooth(0,.13,probe.along))
          struck=max(struck,amount)
        }
        cost+=struck*(1.14-.109*k)
        if(cost>=best)return
      }
      best=cost
      out.side=h;out.high=a
    }
    consider(0,0)
    if(best<=.13)return out
    for(const a of heights)for(const h of offsets)if(h||a)consider(h,a)
    return out
  }
  return {gather,trace,clearance,opening}
}
