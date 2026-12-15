import {refine,teeth} from './polish.mjs'
import {fringe,arch} from './eyelids.mjs'
import {actions} from './dialogue.mjs'
import {brocade} from './weaving.mjs'
import {character} from './human.mjs'
import {costume} from './costume.mjs'
import {groom} from './groom.mjs'
import {tapestries} from './textiles.mjs'
import {Workshop,simplify} from './wardrobe.mjs'
import {surf,role} from '../../src/native/materials.js'

const {cos,sin}=Math
const looks=[
  {hair:0,carrier:true,age:.15,strength:.68,build:.04,shape:[.6,.29,.11]},
  {hair:1,woman:true,age:.2,strength:.05,build:.16,shape:[.45,.38,.17]},
  {hair:0,age:.65,strength:.25,build:.47,shape:[.59,.18,.23],cloak:true},
  {hair:0,age:.22,strength:.31,build:.06,shape:[.39,.4,.21],cloak:true,adorn:true},
  {hair:0,age:.32,strength:.57,build:.135,shape:[.51,.33,.16]},
  {hair:3,woman:true,age:.58,strength:.17,build:.29,shape:[.63,.25,.12],adorn:true},
  {hair:0,age:.13,strength:.59,build:.14,shape:[.51,.35,.14],carrier:true},
  {hair:0,age:.43,strength:.48,build:.28,shape:[.43,.31,.26],carrier:true},
  {hair:1,woman:true,age:.33,strength:.22,build:.075,shape:[.58,.31,.11],adorn:true},
  {hair:2,age:.18,strength:.278,build:.01,shape:[.47,.39,.14],cloak:true},
  {hair:0,age:.69,strength:.16,build:.256,shape:[.55,.22,.23],adorn:true},
  {hair:0,age:.62,strength:.36,build:.245,shape:[.52,.28,.2],working:true},
  {hair:3,woman:true,age:.44,strength:.152,build:.225,shape:[.46,.39,.15],working:true}
]
const uvTile=t=>(u,v)=>[(t%2+.002+.996*u)/2,1-(Math.floor(t/2)+.002+.996*(1-v))/2]
function sculpt(body,style){
  const w=new Workshop()
  const face=surf.face0+(style.age>.44?2:0)+(style.woman?1:0)
  const arm=new Set([8,9,10,14,15,16])
  const [hip,,,neck]=body.pivots
  const include=face=>face.some(([i])=>{
    const y=body.p[i].y,bone=body.weights[i][0][0]
    if(arm.has(bone))return !style.woman||bone!==8&&bone!==14||y<1.201
    if(style.woman)return y<(style.working?.185:.304)||y>neck.y-.12&&Math.abs(body.p[i].x)<.124||y>neck.y+.006
    return y<(style.working?.771:hip.y-.082)||y>hip.y+.022
  })
  const colors=[[.516,.348,.245],[.574,.395,.293],[.443,.275,.2],[.664,.437,.305],
    [.518,.348,.244],[.472,.325,.222],[.574,.381,.26],[.448,.29,.211],[.561,.358,.229],[.531,.35,.264],[.468,.338,.231],[.504,.342,.224],[.581,.393,.249]]
  // Leave room for the seam at the neck. Retain the anatomical inner
  // ring of the collar and inset the shoulder under the huipil.
  const fitted=style.woman?{...body,p:body.p.map(p=>{
    if(p.y>neck.y+.037||p.y<neck.y-.15||Math.abs(p.x)>.196)return p
    const v=p.clone()
    const q=Math.min(1,Math.max(0,((neck.y+.037)-p.y)/.093))
    v.x*=1-q*.419;v.z=.031+(v.z-.031)*(1-q*.426)
    v.y-=q*.038
    return v
  })}:body
  const expr=actions(body,w)
  const smooth=refine(fitted,include)
  w.shape(smooth,face,colors[style.kind].map(k=>k*.753),i=>smooth.faceWeights[i],0,(u,v)=>[u,v],undefined,expr.register(smooth))
  teeth(w,body,expr,style)
  w.shape(body.wear('high-poly'),surf.eyes,[.59,.54,.493],(i,p)=>p.x>0?30:31,0,uvTile(0))
  const brows=body.wear('eyebrow001'),lashes=body.wear('eyelashes01')
  w.shape(brows,surf.eyes,[1.,1.,1.],4,0,uvTile(1),undefined,expr.attachment(brows))
  fringe(w,expr,lashes,style)
  arch(w,expr,brows,style)
  expr.bake()
  groom(w,body,style)
  costume(w,body,style)
  return w.finish()
}
export async function company(mesh,paint,{dir,geometryOnly=false}={}){
  if(!geometryOnly){
    await tapestries(paint,dir)
    paint(surf.brocade,brocade(),97)
  }
  const skeletons=[]
  for(const [kind,style] of looks.entries()){
    const body=character({...style,kind})
    const g=sculpt(body,{...style,kind})
    const s=body.pivots.map(p=>p.toArray())
    skeletons.push(s)
    // Retain the detailed face, fingers and draped edges past the first
    // few metres. Group four fills the gap between 90k and 5.5k.
    const group=[g,simplify(g,5534),simplify(g,1190),simplify(g,248,true),simplify(g,23416)]
    if(process.env.CHARACTERS)console.log(kind,group.map(t=>t.index.count/3))
    for(const [lod,geo] of group.entries())mesh('actor'+kind+lod,geo,0,role.citizen)
  }
  return skeletons
}
