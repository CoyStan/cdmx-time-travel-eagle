import {openPortals} from './pillars.js'
export function cutSurfaces(pack,v,e){
  openPortals(pack,v,e)
  pack.civicMap=47
  pack.textures[pack.civicMap]='art/precinct.webp'
}
