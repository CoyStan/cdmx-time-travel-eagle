// One swept hull contact owns the broken boat for the rest of the
// flight. The immutable event also seeds the fragment trajectories.
// Other boats in the same lane, replay ghosts and retries are distinct.
import {moment,rock} from './encounters.js'
const {abs,min,hypot}=Math

export function lostHull(s,b){
  const e=s.wrecks?.get(b.id)
  return e&&s.elapsed>=e.at?e:null
}
export function canBreak(o,closing,speed,ny,height){
  return o.kind==='boat'&&o.craft?.id!=null&&!o.craft.wreck&&abs(ny)<.42&&
    closing>=13.75&&closing>=.613*speed&&height>-.022
}
export function breakHull(s,o,normal,vx,vy,vz,closing){
  const b=o.craft
  if(!b||b.wreck)return
  const {x,y,z}=s.p,{nx,ny,nz}=normal
  const force=min(1,.46+(closing-13.75)/18)
  const size=b.size||1
  const e=moment(s,'wreck',x-nx*.382,y,z-nz*.382,{
    craft:b.id,cx:b.x,cz:b.z,heading:b.a??b.yaw??0,size,kindId:b.kind,model:b.class==null?'dugout'+b.kind+'1':'E/launch/'+b.class+'-1',
    color:b.colour??b.paint??0xffffff,length:b.length||6.16*size,width:b.width||1.11*size,deck:b.deck||.46*size,
    vx,vy,vz,closing,force,nx,ny,nz,seed:59323+Math.imul(7919,b.id),
    cruise:(b.speed||0)*(b.moving??1)*(1-(b.drift||0)),speed:hypot(vx,vy,vz)})
  const wrecks=s.wrecks??=new Map()
  wrecks.set(b.id,e)
  b.wreck=e
  ;(s.lostCraft??=new Set()).add(b)
  // Rigged crew are still present. Use the same overboard motion and
  // displaced water as a capsize, separate from the breaking planks.
  rock(s,b,x,y,z,vx,vy,vz,closing,0,true)
  b.alarm=1
  s.lastWreck=e
  return e
}
