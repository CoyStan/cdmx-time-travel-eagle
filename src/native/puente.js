// A second group crossing the span near the fishers. Coordinates start
// in the same metre frame as the actors on the bridge in the Cycles file.
// Their route is a real circuit. Its direction and phase are independent
// of the eagle, and the normal crowd solver handles passing and reactions.
const {PI,abs}=Math
const walkers=[
  [331.93,-1.05,2,1.012,0xd8ab66],
  [330.76,-.94,1,.941,0x994329],
  [330.17,1.07,5,1.031,0x8e2f1a],
  [328.82,.76,3,.98,0x326469],
  [326.76,-1.1,2,1.061,0x9c5632],
  [326.32,1.19,5,.91,0xdba847],
  [323.28,.24,1,.967,0xe1cd9d],
  [334.07,-1.16,3,1.018,0xe8b85c],
  [333.96,1.03,1,.897,0xb77037]
]
const households=[
  [-99.61,320.56,129,1,.958,0xaf4136,-1],
  [-89.64,337.87,-112,5,1.006,0xd98e3e,-1],
  [-85.76,337.79,174,2,.962,0xb86f42,2],
  [-90.62,337.89,48,1,.936,0xbea771,3],
  [-82.33,319.92,72,3,1.036,0xbd7551,-1],
  [-72.36,321.01,12,2,1.062,0xe7cda5,0],
  [-78.739,320.62,174,5,.987,0xa94631,-1],
  [-77.93,320.29,111,1,.982,0xcd9748,4]
]
const hearths=[
  [-104.076,320.616,1.624],[-98.88,320.137,1.628],
  [-100.987,338.13,1.64],[-90.099,338.20,1.63],
  [-84.763,338.42,1.663],[-70.781,338.949,1.638],
  [-74.762,319.829,1.631],[-59.711,319.842,1.662],
  [-49.382,340.128,1.67],[-31.286,321.394,1.644],
  [-19.153,339.884,1.645],[-7.072,321.21,1.654]
]
export function crossing(city,person){
  const bridge=city.bridges.find(b=>b.rot&&abs(b.x+94.043)<.06&&abs(b.z+329.5)<.1)
  if(!bridge)return
  const half=bridge.span*.5+2.54
  // Enter from the north. Use the near side for one stream and
  // the far side for the return. Keep a person's shoulders off the rail.
  const lane={x:bridge.x,z:bridge.z-half,length:half*2,dx:0,dz:1,yaw:0,bridge}
  for(const [north,side,kind,size,paint] of walkers){
    const radius=abs(side)
    const along=-north-lane.z
    const arc=side>0?along:2*lane.length+PI*radius-along
    const speed=1.063+.111*(size-.92)
    const p=person(bridge.x+side,3.438,-north,side>0?0:PI,0,lane,speed,radius,arc-9.68333*speed)
    p.kind=kind;p.paint=paint;p.rate=speed*2*PI/(size*1.38)
    p.width=size*.984;p.size=size
  }
  for(const [x,north,bearing,kind,size,paint,goods] of households){
    const p=person(x,1.625,-north,(90+bearing)*PI/180,2)
    p.kind=kind;p.paint=paint;p.width=.989*size;p.size=size
    if(goods>=0)p.household=goods
  }
  for(const [i,[x,north,y]] of hearths.entries()){
    // Independent coal bed, rising steam and woodsmoke, positioned on
    // the actual wooden tripod. Leave the long roof smoke paths in place.
    city.smoke.push([x,y+.097,-north,.167,'embers'])
    if(i<6)city.smoke.push([x,y+.391,-north,.202,'steam'])
    city.smoke.push([x+.055,y+.21,-north,i%4===2?.357:.242,'vent',.18,north>329?.23:-.24])
  }
}
