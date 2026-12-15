// Only the rings and flight guide read these positions. No steering,
// contact or animation code uses a route, even to line up the turns.
const canal=[5.03,8.8,271,.019,24]
const market=[-35.65,3.85,234,0,21]
const alley=[13.3,3.66,252,0,22]
const tree=[10.84,7.4,255,-.009,22]
// The free market line sights through the dyers' shop. The rooftop
// challenge needs a view of the entire rise, clear of its lintel.
// Aim past the tree trunk to leave the wing in the hanging net.
const rooftops=[-34.28,...market.slice(1)]
const linen=[9.66,...tree.slice(1)]
const potters=[-225.30808,3.61,-315.89698,-1.93405,19]
const flowers=[-210.18713,3.61,-305.03938,-1.1171,19]
const bowls=[-179.85466,3.66,-474.31477,1.5458,21]
const rolls=[-3.92338,3.66,231.51266,1.5458,21]
export const launches={canal,market,alley,tree,potters,flowers,bowls,rolls}

const {atan2,cos,sin,hypot,abs}=Math
const wrap=a=>atan2(sin(a),cos(a))
const direction=(x,z)=>atan2(x,-z)

// The gate plane bisects the two legs, even at a hairpin with unequal
// approach and exit lengths. Use that same plane for both art and time.
export function course(data){
  const gates=data.gates.map(([x,y,z,radius=data.radius],i,a)=>{
    const prev=a[i-1]||data.start
    const bearing=direction(x-prev[0],z-prev[2])
    const next=a[i+1]
    const change=next?wrap(direction(next[0]-x,next[2]-z)-bearing):0
    const heading=bearing+change/2
    return {x,y,z,radius,heading,nx:sin(heading),nz:-cos(heading)}
  })
  return {...data,gates}
}
const bow=[4.4,1.67,237,3.02]
const rapids=[-5.1,2.65,373,0,25]
// The fourth ring leaves its lower arc in the channel for the low
// line under the deck. Both courses share the opening six reversals.
const currents=[[3.93,1.48,341.5,3.64],[-5.82,2.36,317.1,3.94],[3.81,1.61,293.4,3.56],
  [-5.73,3.89,269.9,4.67],[3.74,1.36,246.7,3.77],[-5.34,2.24,223.75,4.13]]
const bend=[bow,[3.8,1.84,202,4.43],[22,1.66,181.3,4.79],[68,1.62,180,4.97],[125,1.62,180,4.58]]
export const courses=[
  {key:'bows',title:'Canoe leap',start:canal,plunge:true,par:6.25,
    gates:[bow,[3.8,1.85,205,3.27],[3,1,168,3.42],[2.5,.98,133,3.45]],
    skill:'Perfect vault',feat:'perfect',help:'Tap Space when the bow cue turns gold.',touch:'Tap Flap when the bow cue turns gold.',tip:'Skim to the bow'},
  {key:'quay',title:'Quayside',start:alley,plunge:true,par:5.93,
    gates:[[13.3,3,231,1.87],[13.4,2.8,195,2.01],[13.5,3.2,165,1.81],[13.6,3,129,2.12]],
    skill:'3 threaded tucks',feat:'tucks',help:'Hold E through the gaps. Skim with Shift.',touch:'Hold Tuck and Skim.',tip:'Hold tuck'},
  {key:'canopy',title:'Leaves & linen',start:linen,plunge:true,par:3.93,
    gates:[[11,3.19,230,2.31],[11,3.2,201,2.2],[11,3.28,175,2.25]],
    skill:'Brush leaves and net',feat:'net',help:'Let the wing tips open through the leaves.',tip:'Open wings'},
  {key:'corner',title:'Right bank',start:canal,plunge:true,par:11.3,
    gates:[...bend,[160,1.3,180,4.81]],turns:[[1,1]],
    skill:'100 m continuous skim',feat:'hundred',help:'Hold Shift. Bank right at gate 2. Release as the canal straightens.',touch:'Keep skimming. Turn right at gate 2.',tip:'Right at gate 2'},
  {key:'porter',title:'Market rooftops',start:rooftops,plunge:true,par:12.73,
    gates:[[-35.6,3.29,212,2.6],[-35.6,5.6,172,3.52],[-35.6,9.4,127,4.24],[-35.6,5.68,95,4.67],
      [-35.5,32.6,58,6.4],[-35.5,3.6,6,4.65]],
    skill:'Low pull-out',feat:'pull',help:'Stay above the porters. Skim down the far side of the temple.',tip:'Clear the street'},
  {key:'reed',title:'Floating gardens',start:[-565,6,343,0,25],plunge:true,par:10.33,
    gates:[[-565,1.54,308,3.66],[-565,1.13,253,3.3],[-565,1.28,196,3.82],[-565,9.18,157,4.89],[-565,3.2,128,4.17]],
    skill:'2 bridges and leaves',feat:'garden',help:'Skim under both spans and through the trees.',tip:'Skim low'},
  {key:'water',title:'The waterway',start:[0,12,471,0],plunge:true,par:15.27,radius:4.6,
    gates:[[0,3.75,422],[0,3.1,352],[0,2.5,287],[0,3,217],[0,2,158]],
    skill:'220 m continuous skim',feat:'long',help:'Stay low through the bridges. Save the vault for the last canoe.',tip:'Stay low'},
  {key:'twin',version:2,title:'Temple ascent',start:[0,10,137,0,24],plunge:true,par:18.76,
    gates:[[0,3.6,87,5.66],[0,4.8,40,6.1],[0,33,0,9],[0,66.5,-48,9],[0,61,-72,10],[0,7,-135,7.66],[-2,2,-220,6.32]],
    skill:'Dive at 120 km/h',feat:'speed',help:'S and Space at gate 2. Release both and hold Shift at gate 4.',touch:'Climb with Flap at gate 2. Skim at gate 4.',tip:'Climb at gate 2',climb:[1,3]},
  {key:'sky',title:'Across the island',start:[43,27,475,0],par:44,radius:12,
    gates:[[40,22,414],[6,17,345],[-61,22,295],[-138,27,283],[-194,17,240],[-204,23,163],[-163,24,92],
      [-92,32,51],[0,42,40],[82,38,60],[141,27,136]],
    skill:'5 centres within 4 m',feat:'centres',help:'Use short steering taps and keep height with a few flaps.',tip:'Hold altitude'},
  {key:'loop',title:'Four corners',start:canal,plunge:true,par:36.92,radius:4.93,
    gates:[...bend,[164,1.58,180],[180,2,206],[180,1.8,270],[180,1.6,311],[154,2,329],[88,1,329],[19,1.14,329],
      [0,1.4,301,6.4],[0,1.6,245,6.54],[0,1.7,190,6.46],[0,1.4,133,6.35]],
    turns:[[1,1],[5,2],[8,3],[11,4]],
    skill:'Link 4,000 points',feat:'points',help:'Turn right four times. Hold the skim to keep the line alive.',tip:'Right at gate 2'},

  // Short flights in the second part of the guide. The opening prompt
  // lets the pilot settle on the controls before the city clock starts.
  {key:'under',title:'Under the keel',start:canal,plunge:true,par:5.44,
    gates:[[4.64,4.55,251.7,2.87],[4.23,-2.79,227.5,2.08],[3.8,5.25,204.3,4.06],
      [3.29,8.38,174.3,4.13],[2.81,7.06,149.75,4.16]],
    skill:'Perfect breach under a canoe',feat:'keel',
    opening:['Hold F to plunge','Hold Plunge to start'],
    help:'Hold F. When Breach turns gold, release F and tap Space. Glide through the high gates.',
    touch:'Hold Plunge. Release and tap Flap when Breach turns gold. Glide through the high gates.'},
  {key:'loom',title:'A delicate touch',start:potters,plunge:true,par:4.22,
    gates:[[-203.8,2.59,-307.7,1.6],[-190.48,3.07,-302.65,1.64],
      [-177.23,6.26,-297.4,3.19],[-164,12.46,-292.05,3.39]],
    skill:'Flowers and cloth, no broken pots',feat:'petals',
    opening:['Hold Shift + W + E','Skim + Tuck + dive'],
    help:'Hold Shift, W and E. Release W and E as the flowers fly. Keep Shift through the cloth.',
    touch:'Drag down with Skim and Tuck. Lift the stick and release Tuck as the flowers fly. Keep Skim.'},
  {key:'baskets',title:'Flower dive',start:flowers,plunge:true,par:5.67,
    gates:[[-190.1,2.09,-314.89,1.68],[-181.25,2.29,-319.55,1.92],[-162.7,-2.12,-329.26,2.07],
      [-147.1,4.36,-337.39,3.41],[-128.8,5.72,-347.03,3.01]],
    skill:'Break clay and dive 1.7 m',feat:'clay',
    opening:['Hold Shift + W','Skim + dive'],
    help:'Hold Shift throughout. Dive with W to gate 1. Hold F from gate 2 to 3, then surface.',
    touch:'Hold Skim throughout. Drag down to gate 1. Hold Plunge from gate 2 to 3, then surface.'},
  {key:'rapids',title:'Canal slalom',start:rapids,plunge:true,par:8.29,slalom:1,
    gates:currents,
    skill:'3 low weaves',feat:'weave',
    opening:['Shift · bank right with D','Skim · drag right to fly'],
    help:'Hold Shift. Start with D, then switch between A and D on each arrow. Bank before the gate.',
    touch:'Hold Skim and drag fully right. Switch sides with each arrow, before the gate.'},
  {key:'lane',title:'Weavers’ lane',start:[-384.91,3.688,250.73,Math.PI/2,26],plunge:true,
    par:4.21,slalom:-1,axis:-Math.PI/2,fold:true,
    gates:[[-403.41,2.61,253.43,1.88],[-421.91,2.72,250.73,1.96],[-440.41,3.17,253.43,2.03],
      [-458.91,2.82,250.73,2.09],[-477.41,2.71,253.43,2.11]],
    skill:'3 tucked weaves',feat:'fold',
    opening:['Shift + E · start left with A','Slide up on Skim · drag left to fly'],
    help:'Keep Shift and E held. Start with A. Switch between D and A on the arrows, before each gate.',
    touch:'Hold Skim and slide up to tuck. Stay there. With your other thumb drag fully left, then switch on each arrow.'},
  {key:'wakes',title:'Crossing wakes',start:rapids,plunge:true,par:13.26,slalom:1,crossing:currents.length,
    gates:[...currents,[-4.41,-2.16,196.8,2.49],[-4.43,-1.97,182.74,2.69],
      [-4.37,6.09,159.4,4.37],[-4.28,5.69,141.7,4.18],[-4.23,4.48,121.15,3.65]],
    skill:'3 weaves and a dive under a canoe',feat:'wakes',
    opening:['Shift · bank right with D','Skim · drag right to fly'],
    help:'Skim and follow the arrows. Release D on cue. Swap Shift for F, then tap Space. Tuck with E after the breach.',
    touch:'Skim and follow the arrows. Centre the stick on cue. Swap Skim for Plunge, then tap Flap. Tuck after the breach.'},
  {key:'return',title:'Round the bow',start:canal,plunge:true,par:5.42,
    gates:[bow,[4.12,2.37,223,2.47],[4.48,1.43,210.08,3.24],[-7.83,3.66,210.32,3.59],
      [-5.53,3.46,223.9,4.03],[-4.91,1.97,236.8,3.93]],
    skill:'Clear a canoe and power turn',feat:'return',
    opening:['Hold Shift · ready Q + Space + ←','Skim · ready a hard left'],
    help:'Hold Shift. On the arrow switch to Q + Space + ←. Hold all three until the cue to skim back.',
    touch:'Hold Skim. On the arrow drag hard left and slide from Brake down to Flap. Lift both thumbs on cue and hold Skim.'},
  {key:'sprint',title:'Skipping stones',start:[-650,3.72,329,-Math.PI/2,22.6],plunge:true,par:10.27,
    gates:[[-628,1.12,329,2.13],[-600,1.03,329,2.42],[-553,1.18,329,2.33],
      [-516,1.06,329,2.22],[-481,1.3,329,2.41],[-456,1.12,329,2.25],
      [-430.7,-1.58,329,1.47],[-406,7.17,329,3.3]],
    skill:'3 perfect skips and a clean breach',feat:'sprint',
    opening:['Hold Shift · ready Space','Hold Skim · ready Flap'],
    help:'Hold Shift. Tap Space on each skip cue, then switch to F for the last bridge. Release F and tap Space to burst out.',
    touch:'Hold Skim. Slide to Flap and back on each skip cue. Switch to Plunge at the last bridge. Release and tap Flap.'},
  {key:'curl',title:'Keel turn',start:[7.46,8.8,274.2,.019,24],plunge:true,par:5.47,
    gates:[[7.17,5.08,257.8,3.41],[.84,-2.57,237.82,2.84],[-4.47,-1.65,248,3.19],
      [-4.43,4.96,259.8,3.47],[-4.31,7.23,273.4,3.81],[-4.15,1.86,292.12,3.59],[-4.1,2.71,309,3.82]],
    skill:'Reverse under a canoe',feat:'curl',
    opening:['Hold F · ready A','Hold Plunge · ready left'],
    help:'Hold F. On the arrow hold A as well. Release both and tap Space on cue. Hold Shift as you clear the water.',
    touch:'Hold Plunge. On the arrow drag hard left. Lift both thumbs and tap Flap on cue. Hold Skim as you clear the water.'}
].map(course)

// Score the body centre when the swept flight actually passes through
// the opening. A fast approach, reversal or parallel pass cannot skip it.
const side=(g,p)=>(p.x-g.x)*g.nx+(p.z-g.z)*g.nz
export function passage(g,a,b){
  const start=side(g,a),end=side(g,b)
  if(start>=0||end<0)return null
  const fraction=-start/(end-start)
  const x=a.x+(b.x-a.x)*fraction-g.x,y=a.y+(b.y-a.y)*fraction-g.y,z=a.z+(b.z-a.z)*fraction-g.z
  const radius=hypot(x,y,z)
  return {radius,fraction,hit:radius<=g.radius+1e-6}
}

function feat(s,r){
  const count=kind=>s.line.counts[kind]||0
  switch(r.course.feat){
    case 'perfect':return s.moments.some(e=>e.kind==='vault'&&e.precise)
    case 'tucks':return s.moments.filter(e=>e.kind==='thread'&&e.manual).length>=3
    case 'net':return s.moments.some(e=>e.kind==='leaves')&&s.moments.some(e=>e.net)
    case 'hundred':return s.bestSkim>=100
    case 'long':return s.bestSkim>=220
    case 'pull':return count('swoop')>0
    case 'garden':return count('span')>=2&&s.moments.some(e=>e.kind==='leaves')
    case 'speed':return r.dive*3.6>=120
    case 'centres':return r.centres>=5
    case 'points':return s.line.best>=4000
    case 'keel':return s.moments.some(e=>e.kind==='breach'&&e.craft!=null&&e.clean&&e.precise)
    case 'petals':return !s.shards&&s.moments.some(e=>e.kind==='pluck'&&e.site!=null)&&
      s.moments.some(e=>e.kind==='cloth'&&e.site!=null)
    case 'clay':return s.shards>0&&s.moments.some(e=>e.kind==='breach'&&e.clean&&e.deepest>=1.7)
    case 'weave':return count('weave')>=3
    case 'wakes':return count('weave')>=3&&count('keel')>0
    case 'fold':return s.moments.filter(e=>e.kind==='weave'&&e.manual).length>=3
    case 'return':return count('vault')>0&&count('hairpin')>0
    case 'curl':return s.moments.some(e=>e.kind==='breach'&&e.clean&&e.reverse&&e.craft!=null&&e.precise)
    case 'line':return 2*r.passes.filter(p=>p.radius<=.5*r.course.gates[p.index].radius).length>=r.course.gates.length
    case 'sprint':return s.moments.filter(e=>e.kind==='skip'&&e.precise).length>=3&&
      s.moments.some(e=>e.kind==='breach'&&e.clean&&e.deepest>=1.3)
    default:return false
  }
}

export function attempt(course,s){
  const time=s.raceTime??s.elapsed
  return {course,index:0,centres:0,dive:0,passes:[],source:s.line,
    at:time,from:{x:s.p.x,y:s.p.y,z:s.p.z},behind:false,started:s.elapsed,
    sample:s.elapsed,interval:0,pace:1}
}

export function advance(r,s){
  if(!r||r.finish||r.source!==s.line)return
  const gate=r.course.gates[r.index],time=s.raceTime??s.elapsed
  const cross=passage(gate,r.from,s.p)
  const prev=r.at
  // The guide needs both the player's time to act and the distance
  // travelled during it. They decouple while Focus is held.
  if(time>prev){
    const dt=time-prev
    r.interval=r.interval ? .8*r.interval+.2*dt : dt
    r.pace=Math.min(1,Math.max(.25,(s.elapsed-r.sample)/dt))
    r.sample=s.elapsed
  }
  r.at=time;r.from.x=s.p.x;r.from.y=s.p.y;r.from.z=s.p.z
  if(s.vy< -8)r.dive=Math.max(r.dive,s.speed)
  if(!cross?.hit){
    if(cross)r.behind=true
    if(r.behind&&side(gate,s.p)<-.1)r.behind=false
    return
  }
  const split=prev+cross.fraction*(time-prev)
  const pass={index:r.index,time:split,radius:cross.radius}
  r.passes.push(pass)
  if(cross.radius<=4)r.centres++
  r.behind=false
  if(++r.index===r.course.gates.length){
    const clean=!s.hitCount&&!s.touches&&!s.wingHits
    const skill=feat(s,r)
    // A race against a replay is judged on the hundredths the pilot
    // sees. Sub-frame differences in the restored wind or crowd must
    // not turn an identical displayed time into a missed feather.
    const par=r.course.par
    const matched=split<=par||(r.course.key==='line'&&(split-par<.0001||split.toFixed(2)===par.toFixed(2)))
    const medals=1|(matched?2:0)|(skill&&clean?4:0)
    r.finish={time:split,medals,clean,skill,splits:r.passes.map(p=>p.time),at:s.elapsed}
  }
  return pass
}

export function record(old,run){
  const faster=!old.time||run.time<old.time
  const best=faster?run:old
  const medals=(old.medals||0)|run.medals
  return {medals,time:best.time,splits:best.splits}
}
