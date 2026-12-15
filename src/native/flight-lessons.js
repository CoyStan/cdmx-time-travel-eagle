// Read the actual approach and contacts. These goals never drive the
// pilot, run a timer against the player, or change the flight solver.
import {exitCue,liftCue} from './window-stroke.js'
import {skipCall} from './skipping.js'
const {max,min,round,PI}=Math
const branch=(id,name,action,tip,other={})=>({id,name,action,tip,...other})
const house=(id,name,rooms,tip,extra)=>branch(id,name,
  rooms.length===1?'Window flight':rooms.length+' houses',tip,{rooms,...extra})
const quay=(id,name,dry,side,count,tip)=>branch(id,name,
  dry?'Facade skim':count>2?'Rebound chain':'Canal rebound',tip,{dry,side,count})
const turn='Tuck through the first window. Hold Focus inside, bank as you clear the sill, then release the turn and Focus just before 180°. Stay tucked.'
const strait='Hold Tuck, keep the far opening in view and let the wings open as you exit.'
const cloth='Slip along the canal side of the market. The awnings and loads move when you clip them.'
export const moves=[
  house(21,'Lake exit',['maize','hearth','netmakers'],'Tuck through three workshops. Once you clear the last sill, spread your wings and skim the lake.',{lake:true,action:'Houses to water'}),
  branch(31,'Reed ridges','Triple launch','Hold Tuck and pitch down. Level out as the feet catch, then tap Flap near the end. Pitch down and kick on the next roof. Level out and launch off the third.',{ridge:true}),
  branch(29,'Stone turn','Talon slide','Hold Tuck through the gap. In slow time, bank to ride the wall or climb to burst over the steps. Tap Flap to push off.',{cliff:true}),
  branch(11,'Flower boats','Boat snatch','Hold Snatch on the moving flower bundle. Keep the bow in view. Look back as the boat rocks.',{boat:true}),
  quay(13,'Wall run',false,1,2,'Skim and bank right into the quay. Tap Flap and bank left together on contact. Repeat on the other side.'),
  {...quay(26,'West bend',false,-1,1,'Push off the left wall. Hold right into the corner, add Focus, then let go just before 90° to skim into the next canal.'),turn:true,action:'Rebound to Focus'},
  house(17,'Twin windows',['shell','jade'],turn,{reverse:1,action:'Right cutback'}),
  house(12,'Reed house',['reed-house'],'Stay tucked through the house. Tap Flap as you clear the far sill to drive a long stroke into open air.',{burst:true,action:'Window burst'}),
  branch(30,'Silver water','Catch a fish','Skim the lake with Snatch held. Keep a leaping fish in reach. When the talons close, tap Flap to skip up and release Snatch to let it go.',{fishing:true}),
  branch(7,'Flower quay','Market snatch','Hold Snatch to lift the flowers from a passing load. Look back to catch the reaction.',{boat:false}),
  quay(15,'Temple walls',true,-1,2,'Tuck and bank left along the stone. Tap Flap and bank right at the same time to cross the alley.'),
  branch(4,'Quayside alley','Narrow gaps','Hold Tuck through the first two gaps. Take the long way under the awnings or climb above the roofs.',{threads:2}),
  quay(14,'Narrow cut',false,-1,4,'Skim and bank left. Keep skimming. Tap Flap and change banks together at each wall for four rebounds.'),
  house(25,'Homeward',['netmakers','hearth','maize'],'Snatch flowers from the canoe. Skip low across the lake, then tuck and tap Flap to rise through the first window.',{homeward:true,action:'Flower skip'}),
  house(1,'Market windows',['dyers','spinners'],'Tuck through the two workshops. After the second house, try a left turn in Focus along the canal.'),
  house(22,'Jade court',['jade','shell'],turn,{reverse:-1,action:'Left cutback'}),
  house(27,'Dyers’ cut',['dyers','spinners'],'Stay tucked and use Focus twice. Turn right through two houses, then left at the far sill and skim the next canal.',{cross:true,action:'Two canals'}),
  house(28,'Western lake',['netmakers','hearth','maize'],'Skim up behind the waterbirds. Use Focus to turn left along the shore, tuck and turn right. Tap Flap to reach the windows.',{flock:true,action:'Lake slalom'}),
  house(23,'Flower run',['maize','hearth','netmakers'],'Drive a stroke through each far window. Stay tucked until all three, skim the lake and snatch a flower from a boat in one clean run.',{relay:true,action:'Full sequence'})
]
export const places=[
  branch(33,'North canal','Passing canoe','Pass the boatman at water level. Bank gently left to follow the stone edge of the quay.'),
  branch(32,'Reed boat','Bow wave','Meet the laden canoe head on. Lift over its rail or skim low to split the hull.'),
  branch(34,'Fishing nets','Dockside','Keep close to the left bank to skim under willow branches past the drying nets.'),
  branch(35,'Great Court','From the air','Fly towards the twin shrines, then dive onto the central stairway.'),
  branch(36,'Procession','In the crowd','Follow the avenue past the standards. Turn left or right at the foot of the steps.'),
  branch(37,'Shrine stairs','Over the steps','Dive after leaving the shrine. Level out over the crowd and bank around the round temple.'),
  house(16,'Three workshops',['netmakers','hearth','maize'],'Tuck over the lake. Tap Flap once to rise to the first sill. Stay tucked through all three workshops.',{low:true}),
  house(18,'Cacao house',['gardens','cacao'],'Hold Tuck from the gardens through two houses on the same line.'),
  house(19,'Basket makers',['baskets'],strait),
  house(20,'Paper makers',['paper'],'Enter over the canal and slip under the lowest ceiling. Stay tucked through the cloth.'),
  branch(24,'Painted columns','Colonnade','Tuck between the pillars and painted doors. Fly the length of the arcade, then break out over the plaza.',{arcade:'rainwalk',bays:12}),
  branch(0,'Grand canal','Boat impact','Hold Skim from launch to split a canoe. On retry, tap Flap just before the bow to clear it.'),
  branch(2,'Temple','High flight','Gain height above the pyramids. Dive back towards the markets and carry the speed to the lake.'),
  branch(3,'Chinampas','Open water','Fly between the gardens, close enough to leave a trail in the water.'),
  branch(5,'Treetops','Canopy','Brush the leaves hanging over the canal, then dive under a bridge.'),
  branch(6,'Potters’ row','Street flight','Fly low over moving loads. Brush a basket with your wing and look back.'),
  branch(8,'Bowl carriers','Street flight','Pass close above the shoulders of the carriers and watch them make room.'),
  branch(9,'Cloth carriers','Street flight',cloth),
  branch(10,'West roofs','High flight','Drop from the rooftops into a narrow street or glide above the courtyards.')
]
export const directory=[...moves,...places]
export const practice=directory.filter(q=>q.ridge||q.rooms||q.cliff||q.fishing||q.side||q.arcade||q.threads||q.boat!=null)
const cue=(key,action,n,total=1,tone='')=>({key,action,n,total,tone})
const finished=action=>({done:true,action})
const missed=reason=>({miss:true,action:reason})
export function readMove(m,s,input={},ready=false){
  if(!m)return
  const n=s.windowCount||0
  const now=s.elapsed
  if(m.cliff){
    if(s.pushCount)return finished('Stone turn')
    if(!ready&&(s.hitCount||s.wingHits))return missed('Bank as the steps fill the view')
    if(ready||s.p?.x< -55.6)return cue('E','Tuck towards the steps',0,3)
    if(s.wallChoice)return s.wallChoice.up?cue('S','Over the steps',2,3,'live'):
      cue('← →','Choose a side or climb',1,3,'live')
    if(s.wall||s.lastPress)return cue('E Space','Push off the stone',2,3,'live')
    if(now>2.96)return missed('Tap Flap while gripping the stone')
    return cue('E ←','Bank left to catch the face',1,3,'live')
  }
  if(!ready&&(s.wingHits||s.hitCount||s.touches))return missed('Try a clean pass')
  if(m.ridge){
    const jumps=(s.moments||[]).filter(e=>e.kind==='push'&&e.feet&&e.roof)
    const n=jumps.length
    if(n>=3)return finished('Triple ridge launch')
    const rail=s.slide?.roof&&s.slide
    if(!n){
      if(!rail)return now>1.41?missed('Drop to the first ridge'):cue('E W','Lower the feet onto the straw',0,3)
      if(input.vertical<-.3)return cue('E','Level out for the first jump',0,3,'live')
      return cue('E Space','Kick forward near the ridge end',0,3,'live')
    }
    const age=now-jumps[n-1].at
    if(age>1.69&&!rail)return missed(n===1?'Line up with the second ridge':'Jump down to the lower roof')
    if(n===1){
      if(!rail&&age<.43)return cue('E','Tuck across the street',1,3)
      return cue('E W Space',rail?'Kick down to the low roof':'Lower the feet and kick on contact',1,3,'live')
    }
    if(!rail)return cue('E','Level out and wait for the straw',2,3)
    return cue('E Space','Launch clear of the rooftops',2,3,'live')
  }
  if(m.fishing){
    if(s.lastFish){
      if(s.releasedFish)return finished('Silver catch')
      if(now-s.lastFish.at<.43)return cue('Shift J Space','Tap to skip out of the water',1,2,'live')
      return cue('Shift','Let the fish go',1,2,'live')
    }
    if(now>8)return missed('Follow the flashes on the water')
    return cue('Shift J','Skim with talons open',0,2)
  }
  if(m.boat!=null){
    if(s.lastSnatch?.boat===m.boat)return finished(m.boat?'Boat snatch':'Market snatch')
    if(s.elapsed>5||s.lastMiss&&now-s.lastMiss.at>.23)return missed('Try the approach again')
    if(s.swoopSpent)return cue('','Release to try again',0)
    if(s.target)return cue('J','Hold until the talons close',0,1,'live')
    return cue('J',m.boat?'Hold to snatch from the boat':'Hold to snatch the flowers',0)
  }
  if(m.arcade){
    if(s.lastArcade?.hall===m.arcade)return finished('Colonnade')
    if(now>7||!s.arcade&&now>1.25)return missed('Stay tucked inside the columns')
    return cue('E',s.arcade?'Hold the line to the last pillar':'Tuck under the painted roof',s.arcade?.bays||0,m.bays)
  }
  if(m.threads){
    const count=s.line?.counts.thread||0
    if(count>=m.threads)return finished('Gaps threaded')
    if(now>7)return missed('Stay tucked through both gaps')
    return cue('E',count?'Keep the wings tucked':'Hold to tuck through the gaps',count,m.threads)
  }
  if(m.side){
    const n=s.rebounds||0
    const total=m.count+Number(!!m.turn)
    if(m.turn&&n>=m.count){
      if(s.lastCorner?.side===-1&&!s.lastCorner.reverse&&s.lastCorner.start>s.lastPush.at){
        if(s.p.x<-195&&s.p.z>110&&s.p.z<123&&s.p.y<2.3)return finished(m.name)
        if(now-s.lastCorner.at>.96)return missed('Turn into the open water')
        return cue('Shift','Skim into the next canal',n,total)
      }
      if(now>6||s.p.z>122||s.focusSweep>2.1)return missed('Release just before 90°')
      const angle=round((s.focusSweep||0)*180/PI)
      if(angle>=67)return cue('Shift','Release the turn and Focus',n,total,'live')
      if(s.p.z>=102.1||s.corner)return cue('Shift Z →',angle>3?'Hold to 82°   ·   '+angle+'°':input.focus?'Hold right around the corner':'Add Focus and hold right',n,total,'live')
      return cue('Shift →','Keep right to the corner',n,total)
    }
    if(n>=m.count)return finished('Rebound chain')
    if(now>12||s.lastPush&&now-s.lastPush.at>3.46)return missed('Switch banks after the push')
    const direction=s.lastPush?-s.lastPush.side:m.side
    const lean=direction>0?'right':'left'
    const key=m.dry?'E':'Shift'
    // Let the wrist settle before asking for a change of bank.
    // A glancing contact with the side of a landing is too brief.
    if(s.wall&&s.wall.side===direction&&s.wall.metres>=min(1.17,s.speed*.052))return cue(key+' Space '+(direction>0?'←':'→'),
      direction>0?'Push and bank left':'Push and bank right',n,total,'live')
    return cue(key+(direction>0?' →':' ←'),n?'Bank '+lean+' to the next wall':(m.dry?'Tuck':'Skim')+' and bank '+lean,n,total)
  }
  if(!m.rooms)return
  const count=m.rooms.length
  if(n&&s.lastWindow?.room!==m.rooms[min(n,count)-1])return missed('Try the marked openings')
  if(m.flock){
    const i=Number(s.bestSkim>=15)
    const a=round(180*max(s.focusSweep||0,0)/PI),turn=s.lastCorner
    if(ready)return cue('Shift','Skim towards the flock',0,6)
    if(now>16.5||turn?.reverse||a>111)return missed('Follow the shore to the workshops')
    if(!turn){
      if(s.p.x> -620)return missed('Turn before the shore')
      if(s.p.x< -641.6&&!s.corner)return cue('Shift',i?'Skim past the birds':'Skim towards the flock',i,6)
      const lead=max(-6,min(6,(-637-(s.corner?.x??-637))*2.55))
      if(a>=67+lead||a>53&&!input.steer)return cue('Shift','Release the turn and Focus',i,6,'live')
      return cue('Shift Z ←',a>7?'Turn left   ·   '+a+'°':'Focus and bank left',i,6,'live')
    }
    if(!i)return missed('Start with a long skim')
    if(s.focusCount===1){
      if(turn.side!==1||s.p.z<9.3)return missed('Follow the shore towards the causeway')
      if(s.p.z>32.1)return cue('E','Tuck towards the causeway',2,6)
      if(s.p.z>19.16&&!s.corner)return cue('E Z',input.focus?'Wait for the right turn':'Add Focus for the windows',2,6)
      const heading=Math.atan2(s.vx,-s.vz)*180/PI
      // The pier is solid. Lead the *cue* by the observed start of
      // the bank so the player can roll out on the light in the door.
      const lead=max(-7,min(8,((s.corner?.z??18.24)-18.24)*15+4.6))
      if(heading>=69+lead||a>54&&!input.steer)return cue('E','Release the turn and Focus',2,6,'live')
      return cue('E Z →',a>7?'Turn right   ·   '+a+'°':'Bank right now',2,6,'live')
    }
    if(turn.side!==-1||s.p.x> -533&&n<3)return missed('Aim for the three windows')
    if(n>=3)return finished(m.name)
    if(!n&&liftCue(s))return cue('E Space','Tap to clear the first sill',3,6,'live')
    return cue('E',n?'Stay tucked through the workshops':'Hold Tuck for the first window',3+n,6,'live')
  }
  if(m.cross){
    // Two perpendicular waterways. Only the calls depend on position.
    // Both actual turns, both windows and a new skim must be earned.
    const a=round(180*max(s.focusSweep||0,0)/PI),turn=s.lastCorner
    const release=i=>cue('E','Release the turn and Focus',i,5,'live')
    if(ready)return cue('E','Tuck towards the market',0,5)
    if(now>11||a>114||turn?.reverse)return missed('Turn at the corner')
    if(!turn){
      const left=s.p.x+35.65
      if(left< -1.6||s.p.z<170)return missed('Turn right into the window')
      // Lead the release a little more if the bank began late. The
      // player still chooses how hard and how long to roll.
      const lead=max(-5,min(4,((s.corner?.x??-30.65)+30.65)*4.8))
      if(a>=72+lead||a>51&&!input.steer)return release(0)
      if(left<=6.27||a>2)return cue('E Z →',a>7?'Turn right   ·   '+a+'°':'Bank right now',0,5,'live')
      if(left<20.22)return cue('E Z',input.focus?'Wait for the right turn':'Add Focus for the turn',0,5)
      return cue('E','Tuck towards the market',0,5)
    }
    if(n<2){
      if(turn.side!==-1||s.p.z<125)return missed('Stay tucked through both houses')
      if(n&&s.windowPass?.r.id==='spinners'&&s.windowPass.left<9.25)
        return cue('E Z',input.focus?'Wait for the sill':'Add Focus for the exit',2,5)
      return cue('E',n?'Through the second workshop':'Stay tucked through the window',n+1,5,'live')
    }
    if(turn.side===1&&s.focusCount>1){
      if(s.p.z>110&&s.p.z<123&&s.skimLength>=6.3)return finished(m.name)
      return cue('Shift','Skim the second canal',4,5,'live')
    }
    if(s.p.z<110)return missed('Turn left at the second exit')
    const lead=max(-6,min(5,((s.corner?.z??124.74)-124.74)*8.6))
    if(a>=65+lead||a>50&&!input.steer)return release(3)
    if(s.p.z>125.85)return cue('E Z','Wait for the sill',3,5)
    return cue('E Z ←',a>7?'Turn left   ·   '+a+'°':'Bank left now',3,5,'live')
  }
  if(m.homeward){
    const total=count+2
    if(!s.lastSnatch?.boat){
      if(now>2.71||s.lastMiss)return missed('Keep the flowers in sight')
      return cue('J',s.target?'Hold until the talons close':'Snatch the flowers from the boat',0,total)
    }
    if(!(s.moments||[]).some(e=>e.kind==='skip'&&e.blossom===s.lastSnatch.id)){
      if(s.waterDrive)return cue('Shift','Ride the downstroke',1,total)
      if(!s.carry||now>5)return missed('Skip while the flowers are wet')
      if(skipCall(s))return cue('Shift Space','Tap to scatter the flowers',1,total,'live')
      return cue('Shift','Skim until the petals touch',1,total)
    }
    if(n===count)return finished('Homeward')
    if(now>20)return missed('Find the workshop windows')
    if(!n&&!s.threshold&&s.p?.x< -649){
      if(s.p.x< -695&&skipCall(s))return cue('Shift Space','Tap once for a fast skip',2,total,'live')
      return cue('Shift','Skim towards the workshops',2,total)
    }
    if(!n&&liftCue(s))return cue('E Space','Tap once to rise to the sill',2,total,'live')
    return cue('E',n?'Stay tucked through the workshops':'Tuck for the first workshop',n+2,total,'live')
  }
  if(m.relay){
    const b=s.bursts||0
    const skim=s.bestSkim>=12
    const i=n+b+Number(skim)
    const total=count*2+2
    if(n+b===count*2&&skim&&s.lastSnatch?.boat)return finished('Flower run')
    if(now>13||s.lastMiss)return missed('Keep the boat in sight')
    if(exitCue(s))return cue('E Space','Tap once on the far sill',i,total,'live')
    if(n>b&&!s.exitDrive)return missed('Tap once at each exit')
    if(n<count)return cue('E',n?'Stay tucked until the next sill':'Tuck through the first window',i,total)
    if(s.target||skim&&s.prospect?.boat)return cue('Shift J',s.target?'Hold to snatch the flowers':'Snatch from the boat',i,total,'live')
    return cue('Shift',skim?'Skim towards the boat':'Spread the wings and skim',i,total,'live')
  }
  const total=count+(m.lake||m.reverse||m.burst?1:0)
  if(m.burst){
    if(s.lastBurst?.room===m.rooms.at(-1))return finished('Window burst')
    if(s.exitDrive)return cue('E','Ride the downstroke',n,total,'live')
    if(exitCue(s))return cue('E Space','Tap to burst out',n,total,'live')
    if(n>=count)return missed('Tap Flap at the far sill')
  }
  if(n>=count){
    if(m.reverse&&!s.lastCorner?.reverse)return missed('Turn back through the next house')
    if(m.lake&&(s.skimLength||0)<7){
      if(now>11)return missed('Drop towards the water on exit')
      return cue('Shift','Open the wings and skim',n,total,'live')
    }
    return finished(m.lake?'Lake skim':m.reverse?'Twin windows':count===1?'Window flight':count+' houses cleared')
  }
  if(now>11)return missed('Find the light on the far side')
  if(m.reverse){
    const a=round(180*max(s.focusSweep||0,0)/PI)
    if(s.lastCorner?.reverse||n&&s.windowPass?.r.id===m.rooms[1]&&!input.focus&&!input.steer)
      return cue('E','Stay tucked through the exit',2,total,'live')
    if(s.lastCorner||a>194)return missed('Release just before 180°')
    if(!n){
      if(s.threshold||s.windowPass&&s.windowPass.eta<.34)
        return cue('E Z',input.focus?'Wait for the sill':'Keep tucked and hold Focus',0,total)
    }else{
      const key=m.reverse>0?'→':'←'
      if(!input.focus&&a<5)return cue('E Z','Hold Focus for the turn',1,total,'live')
      if(a>=155||a>126&&!input.steer)return cue('E','Release the turn and Focus',1,total,'live')
      if(a>13)return cue('E Z '+key,'Hold to 170°   ·   '+a+'°',1,total)
      return cue('E Z '+key,m.reverse>0?'Bank right now':'Bank left now',1,total,'live')
    }
  }
  if(m.low&&!n){
    if(liftCue(s))return cue('E Space','Tap once to rise to the sill',n,total,'live')
    if(!s.windowPass?.inside)return cue('E','Tuck towards the first window',n,total)
  }
  if(s.windowPass?.inside)return cue('E','Stay tucked for the far window',n,total)
  return cue('E',n?'Stay tucked for the next window':'Hold to tuck through the window',n,total)
}

const name='eagle1519-discovery-1'
export function exploration(storage,city){
  const available=new Set((city.flyThroughs||[]).map(a=>a.id))
  const won=new Set(),visited=new Set()
  try{
    const store=JSON.parse(storage?.getItem(name))
    for(const id of store?.moves||[])if(practice.some(q=>q.id===id))won.add(id)
    for(const id of store?.rooms||[])if(available.has(id))visited.add(id)
  }catch{}
  function save(){
    try{storage?.setItem(name,JSON.stringify({moves:[...won],rooms:[...visited]}))}catch{}
  }
  let goal=null,end=null,last=null
  const start=id=>{
    goal=practice.find(q=>q.id===id)??null
    end=last=null
    return goal
  }
  function step(s,input,ready){
    if(!ready&&s.lastWindow&&!s.lastWindow.inherited&&s.lastWindow!==last){
      last=s.lastWindow
      if(available.has(last.room)&&!visited.has(last.room)){
        visited.add(last.room)
        save()
      }
    }
    if(end)return s.elapsed-end.at<(end.done?2.55:2.14)?end:null
    const q=readMove(goal,s,input,ready)
    if(q&&(q.done||q.miss)){
      end={...q,at:s.elapsed}
      if(q.done&&!won.has(goal.id)){won.add(goal.id);save()}
      return end
    }
    return q
  }
  return {start,step,won,visited,count:available.size,get goal(){return goal},get complete(){return !!end?.done}}
}
