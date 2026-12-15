// Array layer IDs are shared with the asset compiler. Albedo is stored sRGB,
// normal RG, perceptual roughness B, cavity A. All lighting is linear.
export const surf = {
  plain:0, lime:1, basalt:2, paving:3, timber:4, reed:5, earth:6, grass:7, wear:8,
  plumage:9, cotton:10, home:11, fret:12, ochre:13, jade:14, leaf:15, blade:16,
  face0:17,face1:18,face2:19,face3:20,hair:21,eyes:22,loom:23,bark:24,canopy:25,down:26,
  rock:27,scrub:28,gravel:29,rubble:41,redcoat:42,crust:43,silt:44,porphyry:45,road:46,
  // Artisan materials, with matching signed normals and roughness.
  slip:47, plait:48, harvest:49, marsh:50, brocade:51,
  // Special surfaces use their own shader, and share underlying texture layers.
  mountain:30, far:31, steps:32, ring:33, skin:34, flame:35,cornea:36,horn:37,covert:38,spring:39,spray:40,tress:52,bead:53,carving:54,cypress:55,cut:56,scute:57,claw:58,broth:59,mural:60,fringe:61,terrace:62,fill:63,rachis:64,willow:65,dye:66,woodland:70
}
export const scans=['aerial_rocks_04','rocky_terrain_02','gravel_ground_01','stacked_stone_wall',
  'red_plaster_weathered','brown_mud_dry','brown_mud_02','dark_rock_02']
// Only these surfaces change pixel coverage. Keep the classification with
// the material IDs so a new cutout can opt out of the depth-only path.
const cutouts=new Uint8Array(256)
for(const id of [surf.plumage,surf.ochre,surf.jade,surf.leaf,surf.blade,surf.hair,
  surf.eyes,surf.canopy,surf.down,surf.spray,surf.tress,surf.fringe,surf.willow,surf.woodland])cutouts[id]=1
export function masked(id){return cutouts[id]!==0}
export const firstCraft=47
export const pigmentSlot=id=>id===surf.woodland?48:id===surf.dye?46:id===surf.willow?45:id===surf.mural?44:id===surf.cypress?40:id===surf.scute||id===surf.claw||id===surf.cut||id===surf.bead||id===surf.tress||id===surf.carving?0:id>=firstCraft?id-firstCraft+27+scans.length:id
export const STRIDE=40
// Animated geometry classification in the instance record.
export const role={stone:0,bird:1,person:2,boat:3,goods:4,branches:5,cloth:6,
  banner:7,gull:8,flight:9,canopy:10,citizen:11,grove:12,trade:13,rush:14,afloat:15,awning:16,handful:17,carving:18,riser:19,opening:20,thatch:21,windfall:22,chaff:23,plant:24,edge:25,bank:26}
