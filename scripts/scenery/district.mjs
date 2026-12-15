import {roofwork} from './rooftops.mjs'
import {remnants} from './remnants.mjs'
import {housework} from './housework.mjs'
import {looseLeaves} from './loose.mjs'
import {landing} from './landing.mjs'
import {freight} from './freight.mjs'
import {openings} from './openings.mjs'
import {shutters} from './shutters.mjs'
import {gallery} from './gallery.mjs'
import {frescos} from './pigment.mjs'
import {acalli} from './acalli.mjs'
import {ornaments} from './ornaments.mjs'
import {crowns} from './crown.mjs'
import {tlatelolco} from './tlatelolco.mjs'
import {platform} from './precinct.mjs'
import {ascent} from './rise.mjs'
import {carvings} from './coatl.mjs'
import {tianguis} from './tianguis.mjs'
import {cooks} from './cooks.mjs'
import {hearths} from './hearths.mjs'
import {terrado} from './terrado.mjs'
import {housing} from './housing.mjs'
import {wetlands} from './marsh.mjs'
import {stock} from './goods.mjs'
import {quays} from './quays.mjs'
import {ceramics,aquaticSurface,ahuehuete} from './surfaces.mjs'
import {surf as S} from '../../src/native/materials.js'
export async function districtArt(mesh,paint,missing){
  acalli(mesh)
  carvings(mesh)
  ascent(mesh)
  platform(mesh)
  crowns(mesh)
  tlatelolco(mesh)
  ornaments(mesh)
  quays(mesh,paint)
  stock(mesh)
  hearths(mesh)
  tianguis(mesh)
  cooks(mesh)
  wetlands(mesh)
  housing(mesh)
  terrado(mesh)
  gallery(mesh)
  shutters(mesh)
  openings(mesh)
  freight(mesh)
  landing(mesh)
  looseLeaves(mesh)
  housework(mesh)
  remnants(mesh)
  roofwork(mesh)
  if(missing(S.mural))paint(S.mural,frescos(),95)
  if(missing(S.cypress))paint(S.cypress,ahuehuete(),96)
  if(missing(S.marsh))paint(S.marsh,aquaticSurface(),96)
  if([S.slip,S.plait,S.harvest].some(missing))ceramics(paint)
}
