// Refit CC0 hm08 meshes for the Flight skeleton. This is a build-only authoring
// step. Targets, UVs, joint cubes and data licences are kept under art/mh.
import {likeness} from './profiles.mjs'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'

const dir='art/mh/'
function source(file){
  const raw=fs.readFileSync(dir+file)
  return (file.endsWith('.gz')?gunzipSync(raw):raw).toString().split(/\r?\n/)
}
const V=(...p)=>new T.Vector3(...p)
export function obj(path){
  const p=[],uv=[],groups={},faces=[]
  let group=''
  for(const line of source(path+'.obj')){
    const [op,...a]=line.trim().split(/\s+/)
    if(op==='v')p.push(V(...a.map(Number)))
    else if(op==='vt')uv.push(a.map(Number))
    else if(op==='g'){group=a[0];groups[group]??=new Set()}
    else if(op==='f'){
      const indices=a.map(f=>f.split('/').map(x=>Number(x)-1))
      if(path==='base'&&group!=='body'){
        for(const [i] of indices)groups[group].add(i)
      }else faces.push(indices)
    }
  }
  return {p,uv,faces,groups}
}
const base=obj('base')
const weights=JSON.parse(fs.readFileSync(dir+'weights.game_engine.json','utf8')).weights
const standard=JSON.parse(fs.readFileSync(dir+'rig.game_engine.json','utf8'))
export const names=['pelvis','spine_01','spine_03','neck_01','head',
  ...['l','r'].flatMap(side=>['thigh','calf','foot','upperarm','lowerarm','hand'].map(k=>k+'_'+side))]
const joints=Array.from(base.p,()=>new Map())
for(const [name,list] of Object.entries(weights)){
  const target=name.startsWith('clavicle')||name==='spine_02'?'spine_03':
    name.startsWith('ball_')?'foot_'+name.at(-1):
    /^(index|thumb|ring|pinky|middle)/.test(name)?'hand_'+name.at(-1):name
  const j=Math.max(0,names.indexOf(target))
  for(const [i,w] of list){
    if(!joints[i])continue
    joints[i].set(j,(joints[i].get(j)||0)+w)
  }
}
// Preserve separate first knuckle, finger tips and opposable thumb weights.
// The rest construction still uses the neutral hand transform.
const articulate=new Map()
for(const [name,list] of Object.entries(weights)){
  const match=name.match(/^(index|thumb|ring|pinky|middle)_0(\d)_(l|r)$/)
  if(!match)continue
  const [,part,n,side]=match
  const second=part==='thumb'?25:23
  const fraction=part==='thumb'?1:n==='1'?.0:n==='2'?.529:1.
  const k=side==='l'?0:1
  for(const [i,w] of list){
    if(!articulate.has(i))articulate.set(i,new Map())
    const a=articulate.get(i)
    for(const [j,value] of [[21+k,1-fraction],[second+k,fraction]]){
      a.set(j,(a.get(j)||0)+w*value)
    }
  }
}
const influence=joints.map(ws=>ws.size?[...ws].sort((a,b)=>b[1]-a[1]).slice(0,4):[[0,1]])
const library=new Map()
function fitting(name,shape){
  if(!library.has(name)){
    const g=obj(name),scale=[]
    let index=-1
    const weights=[]
    for(const line of source(name+'.mhclo')){
      const a=line.trim().split(/\s+/)
      if(/^[xyz]_scale$/.test(a[0]))scale['xyz'.indexOf(a[0][0])]=a.slice(1).map(Number)
      if(a[0]==='verts'){index=Number(a[1]||0);continue}
      if(index<0)continue
      if(!/^\d+$/.test(a[0])){if(weights.length)break;continue}
      weights[index++]=a.map(Number)
    }
    if(weights.length!==g.p.length)throw Error(name+' has '+weights.length+' weights for '+g.p.length+' vertices')
    library.set(name,{g,scale,weights})
  }
  const {g,scale,weights}=library.get(name)
  const k=scale.map(([a,b,len],i)=>Math.abs(shape[a].getComponent(i)-shape[b].getComponent(i))/len)
  const p=weights.map(([a,b,c,u,v,w,x,y,z])=>b===undefined?shape[a].clone():
    V(x*k[0],y*k[1],z*k[2]).addScaledVector(shape[a],u).addScaledVector(shape[b],v).addScaledVector(shape[c],w))
  return {...g,p,fitting:weights}
}
const macros=new Map()
function adjust(shape,name,amount){
  if(!amount)return
  if(!macros.has(name)){
    const values=source(''+name+'.target.gz').filter(x=>/^\d+ /.test(x)).map(x=>x.split(/\s+/).map(Number))
    macros.set(name,values)
  }
  for(const [i,x,y,z] of macros.get(name)){
    shape[i].x+=amount*x;shape[i].y+=amount*y;shape[i].z+=amount*z
  }
}
export function character({kind,woman=false,age=.25,strength=.33,build=.14,shape:[a,b,c]=[.52,.34,.14],height=1.669}={}){
  const sex=woman?'female':'male'
  const shape=base.p.map(p=>p.clone())
  for(const [label,q] of [['asian',a],['caucasian',b],['african',c]]){
    adjust(shape,label+'-'+sex+'-young',q*(1-age))
    adjust(shape,label+'-'+sex+'-old',q*age)
  }
  const root='universal-'+sex+'-young-'
  adjust(shape,root+'averagemuscle-averageweight',1-build-strength)
  adjust(shape,root+'maxmuscle-averageweight',strength)
  adjust(shape,root+'averagemuscle-maxweight',build)
  likeness(shape,kind,age)
  function center(label){
    const set=base.groups[label]
    const sum=V()
    for(const id of set)sum.add(shape[id])
    return sum.multiplyScalar(1/set.size)
  }
  const visible=[...new Set(base.faces.flat().map(v=>v[0]))]
  const low=Math.min(...visible.map(i=>shape[i].y)),high=Math.max(...visible.map(i=>shape[i].y))
  const scale=height/(high-low)
  const local=p=>p.clone().add(V(0,-low,0)).multiplyScalar(scale)
  const from=names.map(label=>local(center(standard[label].head.cube_name)))
  const pivots=from.map(p=>p.clone())
  const matrices=from.map(()=>new T.Matrix4())
  // Rebase the arms, palms, legs and feet into a neutral standing rest pose.
  // The action rig can then use the same angles on all body shapes.
  for(const left of [false,true]){
    const side=left?1:-1,leg=left?5:11,arm=leg+3
    function align(j,next,delta){
      const rest=from[next].clone().sub(from[j])
      delta.normalize()
      const dest=delta.clone().multiplyScalar(rest.length()).add(pivots[j])
      pivots[next].copy(dest)
      const q=new T.Quaternion().setFromUnitVectors(rest.normalize(),delta)
      matrices[j].makeRotationFromQuaternion(q).setPosition(pivots[j].clone().sub(from[j].clone().applyQuaternion(q)))
    }
    align(leg,leg+1,V(-.023*side,-1,.04))
    align(leg+1,leg+2,V(.017*side,-1,-.081))
    matrices[leg+2].makeTranslation(pivots[leg+2].clone().sub(from[leg+2]))
    align(arm,arm+1,V(.224*side,-1,-.086))
    align(arm+1,arm+2,V(.024*side,-1,.214))
    matrices[arm+2].copy(matrices[arm+1])
  }
  const p=shape.map((point,i)=>{
    const t=V(),w=influence[i]
    let total=0
    for(const [j,q] of w){
      t.addScaledVector(local(point).applyMatrix4(matrices[j]),q)
      total+=q
    }
    return t.multiplyScalar(1/total)
  })
  const foot=Math.min(...visible.map(i=>p[i].y))
  const level=p=>{p.y-=foot;return p}
  p.forEach(level);pivots.forEach(level)
  function wear(name){
    const result=fitting(name,shape)
    result.p=result.p.map(p=>level(local(p)))
    return result
  }
  // A proximal and distal influence let pronation spread from the
  // elbow to the base of the palm. Keep an unmoving margin at the hinge.
  const forearms=[9,15].map(id=>{
    const ray=pivots[id+1].clone().sub(pivots[id])
    return point=>{
      const x=point.clone().sub(pivots[id]).dot(ray)/ray.lengthSq()
      const q=Math.min(1,Math.max(0,(x-.144)/.794))
      return q*q*(3-2*q)
    }
  })
  const faceWeights=influence.map((weights,i)=>{
    const w=[]
    for(const [j,a] of weights){
      if(j===9||j===15){
        const arm=+(j===15)
        const v=forearms[arm](p[i])
        if(v<1)w.push([j,a*(1-v)])
        if(v>0)w.push([28+arm,a*v])
      }else w.push([j,a])
    }
    const finger=articulate.get(i)
    if(finger){
      const sum=[...finger.values()].reduce((a,b)=>a+b,0)
      const rest=w.map(([j,a])=>[j,(j===10||j===16)?Math.max(0,a-sum):a])
      return rest.concat([...finger])
    }
    return w
  })
  return {p,uv:base.uv,faces:base.faces,pivots,wear,weights:influence,faceWeights,height,visible,woman,scale,blend:[a,b,c]}
}
