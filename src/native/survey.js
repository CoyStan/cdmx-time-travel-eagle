// Optional inspection points run through the game's normal update and draw
// code. Start with ?review=1. Flight controls are unchanged outside a hold.
import {launch,director} from '../tour.js'
import {V3} from './math.js'
export const stations={
  sunrise: {start:launch},
  willow: {start:[-8.71,5.29,316.03,.574,19],lens:[-8.71,5.29,316.03,-12.31,5.79,313.18,61]},
  willowSpray: {start:[-10.21,6.01,314.26],lens:[-10.21,6.01,314.26,-12.23,5.831,313.04,54]},
  bough: {start:[-8.06,6.25,281.66,.148,18.6]},
  bend: {start:[8.52,4.4,246.36,-.056,17.1]},
  canalRun: {start:[-.94,.236,225,-.018,39],input:{stoop:true},advance:48},
  bridgeRun: {start:[-.86,.236,187,0,35],input:{stoop:true},advance:67},
  launchfly: {start:[15.05,11.1,293.4,-0.019,17.1],at:3},
  bankfly: {start:[15.52,9.12,253.53,-0.02,16.7]},
  homefly: {start:[18.17,8.29,210.64,0.21,15.7]},
  crossfly: {start:[10.52,9.55,176.25,0.22,15.38]},
  patio: {start:[4.1,6.6,218.4],lens:[4.1,6.6,218.4,16.2,4.3,214.22,61]},
  quay: {start:[6.9,3.1,243.9],lens:[6.9,3.1,243.9,15.3,3.9,234.2,63]},
  quay2: {start:[7.9,3.2,265.9],lens:[7.9,3.2,265.9,13.3,3.9,252.2,61]},
  district2: {start:[38,17,275,1.2]},
  inland: {start:[93,12,311,0,14]},
  rushhouse: {start:[12.9,5.89,201.7],lens:[12.9,5.89,201.7,16.29,5.72,198.24,61]},
  blind: {start:[14.11,3.49,220.4],lens:[14.11,3.49,220.4,17.24,3.21,218.8,72]},
  portico: {start:[11.72,4.46,239.11],lens:[11.72,4.46,239.11,18.52,3.12,243.83,61]},
  spinning: {start:[15.9,10.44,286.71],lens:[15.9,10.44,286.71,17.586,9.216,285.32,55]},
  remend: {start:[23.18,10.28,295.42],lens:[23.18,10.28,295.42,22.93,9.49,293.87,54]},
  desk: {start:[17.03,6.97,275.06],lens:[17.03,6.97,275.06,20.85,6.611,273.54,56]},
  rushes: {start:[-16.6,10.86,261.72],lens:[-16.6,10.86,261.72,-17.87,9.63,260.17,57]},
  roofline: {start:[14.56,9.15,275.31],lens:[14.56,9.15,275.31,18.41,6.78,269.73,62],at:3},
  helix: {start:[15.36,9.38,242.63],lens:[15.36,9.38,242.63,17.72,7,239.84,57],at:3},
  maize: {start:[17.41,7.36,238.76],lens:[17.41,7.36,238.76,18.14,6.6,237.65,56],at:3},
  pots: {start:[18.07,7.38,270.12],lens:[18.07,7.38,270.12,19.21,6.482,269.25,63],at:3},
  wall: {start:[10.91,6.93,278.4],lens:[10.91,6.93,278.4,16.42,6.75,269.32,71],at:3},
  bud: {start:[8.984,0.347,215.76],lens:[8.984,0.347,215.76,9.647,0.156,215.31,53],at:3},
  after: {start:[8.984,0.347,215.76],lens:[8.984,0.347,215.76,9.647,0.156,215.31,53],at:5.1},
  rush: {start:[8.84,0.456,214.24],lens:[8.84,0.456,214.24,10.239,0.441,214.497,58],at:3},
  lily: {start:[-8.956,0.541,247.766],lens:[-8.956,0.541,247.766,-9.817,0.053,247.437,45],at:3},
  tules: {start:[8.491,0.74,192.421],lens:[8.491,0.74,192.421,10,0.184,189.476,58],at:3},
  east: {start:[8.127,1.77,220.183],lens:[8.127,1.77,220.183,10.358,1.002,211.297,52],at:3},
  low: {start:[8.215,0.195,220.18],lens:[8.215,0.195,220.18,10.358,1.002,211.297,52],at:3},
  surface: {start:[7.141,8.076,215.671],lens:[7.141,8.076,215.671,11,0.051,214,71],at:3},
  chile: {start:[-11.22,2.63,237.7],lens:[-11.22,2.63,237.7,-12.23,1.92,236.78,54]},
  fruit: {start:[10.91,2.47,213.08],lens:[10.91,2.47,213.08,12.23,1.91,213.91,47]},
  green: {start:[11.12,2.61,221.08],lens:[11.12,2.61,221.08,12.23,1.92,219.8,53]},
  garland: {start:[10.27,2.38,207.08],lens:[10.27,2.38,207.08,11.61,2.03,207.19,54]},
  olla: {start:[-8.74,1.52,244.63],lens:[-8.74,1.52,244.63,-9.61,1.193,244.3,57]},
  lay: {start:[9.87,2.69,221.94],lens:[9.87,2.69,221.94,12.89,2.51,205.17,62]},
  market: {start:[-6,3,236,0,18],lens:[-6.76,1.31,235.42,-12.02,1.67,222.4,62]},
  docks: {start:[7,2,225,0,18],lens:[4.22,1.28,226,11,1.67,215.3,52]},
  keep: {start:[7,2,167,0,18],lens:[6.03,1.8,169,11,1.63,156.8,63]},
  cross: {start:[-6,1,188,0,18],lens:[-2.54,0.54,188.53,-12.1,1.1,184.07,56]},
  gate: {start:[0,0.44,147,0,18],lens:[1.4,0.74,151,-2.4,1.19,139.8,53]},
  farm: {start:[-497,5,324,0,18],lens:[-489.22,1.94,325,-502,1,319.7,49]},
  above: {start:[0,21,224,0,18],lens:[0,30,226,0,1,215,73]},
  lifeline: {start:[0,4,258,0,18],lens:[-2.09,4.24,260,-1.7,3.85,229.7,53]},
  ferry: {start:[-6,1,246,0,17],lens:[-4.9,0.91,245,-11,0.96,242.29,47]},
  rock: {start:[3,1.2,213,0,18],lens:[7.9,0.68,213.4,11,1.19,212.5,61]},
  pilings: {start:[-7,2.3,218,0,19],lens:[-8.28,0.74,219,-11,1.3,214.4,63]},
  canal: {start:[-.91,3.33,231,-.018,25]},
  skim: {start:[-.94,.236,225,-.018,39],input:{stoop:true},steps:48},
  span: {start:[-.86,.236,187,0,35],input:{stoop:true},steps:67},
  stalls: {start:[-34.29,4.16,229,0,17]},
  sunwell: {start:[-43.117,5.567,210.804],lens:[-43.117,5.567,210.804,-33.718,3.228,210.88,59],at:7.91667},
  arcade: {start:[-30.59,2.782,216.114],lens:[-30.59,2.782,216.114,-26.06,2.398,215.827,65],at:7.91667},
  lintel: {start:[12.174,3.19,218.24],lens:[12.174,3.19,218.24,15.72,4.18,214.55,63],at:4.375},
  remnants: {start:[-31.68,2.695,218.36],lens:[-31.68,2.695,218.36,-29.14,1.741,216.578,53],at:4.382},
  harvest: {start:[-37.72,2.322,214.553],lens:[-37.72,2.322,214.553,-39.198,1.934,216.392,55],at:4.382},
  trader: {start:[-34.469,3.113,213.09],lens:[-34.469,3.113,213.09,-27.751,2.712,206.417,54],at:4.382},
  // Explicit review lenses keep the trading and cloth checks reproducible.
  coatl: {start:[-29.887,2.91,207.86],lens:[-29.887,2.91,207.86,-27.371,2.691,205.272,62],at:5.318},
  corn: {start:[-37.846,2.739,214.176],lens:[-37.846,2.739,214.176,-41.05,2.922,216.9,49],at:12.129},
  atole: {start:[-31.08,2.713,214.326],lens:[-31.08,2.713,214.326,-27.58,2.45,216.22,57],at:11.71},
  mercer: {start:[-37.363,2.963,207.48],lens:[-37.363,2.963,207.48,-41.2,2.834,205.3,58],at:13.428},
  matwork: {start:[-38.11,2.578,192.31],lens:[-38.11,2.578,192.31,-41.29,2.316,194.17,54],at:20.491},
  business: {start:[-34.469,3.113,213.09],lens:[-34.469,3.113,213.09,-27.751,2.712,206.417,54],at:4.382},
  lowwork: {start:[-40.001,2.128,193.353],lens:[-40.001,2.128,193.353,-41.43,2.074,194.046,43],at:3.1},
  rest: {start:[-41.798,2.251,195.434],lens:[-41.798,2.251,195.434,-41.536,2.098,194.148,53],at:4.91},
  hands: {start:[-28.751,2.15,221.06],lens:[-28.751,2.15,221.06,-27.26,2.09,221.484,52],at:0.77},
  feet: {start:[-26.337,1.892,222.121],lens:[-26.337,1.892,222.121,-27.363,1.943,221.473,55],at:5.61},
  elder: {start:[-33.35,3.248,210.32],lens:[-33.35,3.248,210.32,-33.03,3.226,211.11,39],at:3},
  cotton: {start:[-34.09,2.64,209.3],lens:[-34.09,2.64,209.3,-33.03,2.72,211.11,44],at:3},
  buyer: {start:[-29.02,3.128,206.87],lens:[-29.02,3.128,206.87,-29.46,3.07,206.44,37],at:3},
  weaver: {start:[-31.01,3.187,212],lens:[-31.01,3.187,212,-28,2.96,211.7,53],at:3},
  worker: {start:[-32.068,3.24,214.35],lens:[-32.068,3.24,214.35,-31.689,3.149,213.45,41],at:3},
  porter: {start:[-31,3.809,211.13],lens:[-31,3.809,211.13,-31.69,2.674,213.45,49],at:3},
  basket: {start:[-38,2.84,208.94],lens:[-38,2.84,208.94,-39.03,2.824,209.52,58],at:3},
  pair: {start:[-37.14,2.552,210.21],lens:[-37.14,2.552,210.21,-38.99,2.56,209.94,61],at:3},
  cape: {start:[-36.46,2.954,212.24],lens:[-36.46,2.954,212.24,-34.97,2.812,211.806,43],at:3},
  long: {start:[-36.9,2.54,213.65],lens:[-36.9,2.54,213.65,-34.96,2.51,211.807,57],at:3},
  textile: {start:[-35.97,2.798,212.18],lens:[-35.97,2.798,212.18,-35.24,2.886,212.49,47],at:3},
  hair: {start:[-33.47,3.016,215.242],lens:[-33.47,3.016,215.242,-33.08,2.992,216.01,39],at:3},
  plaza: {start:[.37,4.61,84,.008]},
  summit: {start:[42,74,-21,.76]},
  rooftops: {start:[-68,15.3,284,.58]},
  cooking: {start:[-88,5.8,210.86],lens:[-88,5.8,210.86,-87.12,4.79,207.14,57],at:4.18},
  draught: {start:[-83.17,6.62,210.77],lens:[-83.17,6.62,210.77,-86.21,5.64,207.74,63],at:5.593},
  copal: {start:[-25.22,49.82,-41.85],lens:[-25.22,49.82,-41.85,-29.14,49.056,-51.13,53],at:7.244},
  district: {start:[125,53,314,1.11]},
  aerial: {start:[53,108,80,.85]},
  basin: {start:[266,211,262,.69]},
  fields: {start:[-488,18,324,1.02]},
  // Inspection lens in the frame of the moving thorax. These poses
  // are reached with the same pilot, simulated time and traffic as live.
  crest: {start:launch,advance:47,live:true,track:[.455,.163,-.672,0,.055,-.322,34]},
  raking: {start:launch,advance:81,live:true,track:[.747,.687,.577,.522,.074,.029,42]},
  nape: {start:launch,advance:34,live:true,track:[.122,.443,.513,.0,.078,-.083,38]},
  breadth: {start:launch,advance:37,live:true,track:[-.095,1.283,2.279,0,.038,.03,35]},
  stoop: {start:[134.238,88.5,332.41,.331,15.4],advance:183,live:true,input:{stoop:true}},
  talon: {start:launch,advance:179,live:true,input:{stoop:true},track:[.594,.038,.449,0,-.163,.081,44]},
  spread: {start:launch,advance:408,live:true,keys:[[0,355,'stoop'],[364,463,'vertical',.82],[372,498,'soar']]},
  four: {start:launch,advance:148,live:true,input:{stoop:true},track:[-.937,.113,-.692,0,-.031,-.049,39]},
  portrait: {start:[.81,11.1,222],lens:[.479,11.3,220.94,.81,11.155,221.81,51],bird:true}
}
const neutral={steer:0,vertical:0,soar:false,brake:false,stoop:false,look:0,tilt:0}
export function survey(game,setTime,paint,freeze){
  const {camera,pilot,eagle,gpu}=game
  const {state}=pilot
  const halt=()=>{
    freeze(true)
    document.querySelector('#hud').style.visibility='hidden'
  }
  let time=3,guide=null,guideUntil=0,guideTick=0
  function take(input,dt){
    if(guide&&guideTick<guideUntil&&!guide(state,input))throw Error('Guided inspection extends beyond the route')
    guideTick+=60*dt
    return input
  }
  const present=async (dt=0)=>{
    setTime(time);paint(dt)
    await gpu.device.queue.onSubmittedWorkDone()
  }
  async function shot(options){
    halt()
    const {start,lens,track,bird=false,input={},keys,steps=0,at=3,mode=0,advance=0,settle=16,live=false,rate=60,guideTicks=0}=typeof options==='string'?stations[options]:options
    time=at
    guideTick=0
    guide=guideTicks?director():null
    guideUntil=guideTicks
    const dt=1/rate
    game.scene.reset()
    game.life.update(time,0,camera,state,true)
    pilot.reset(...start)
    const cmd={...neutral,...input}
    function inputAt(i){
      if(!keys)return {...cmd}
      const next={...cmd}
      for(const [a,b,code,value=true] of keys)if(i>=a&&i<b)next[code]=value
      return next
    }
    for(let i=0;i<44;i++)pilot.update(1/60,time,{...neutral},false,mode)
    // Advance the same nearby pedestrians and paddlers as normal flight
    // when seeking to a point in a recorded input stream.
    if(live){
      game.scene.reset()
      game.life.update(time,0,camera,state)
    }
    for(let i=0;i<advance;i++){
      if(!live){
        game.scene.reset()
        game.life.update(time,dt,camera,state,true)
      }
      const command=take(inputAt(i*60/rate),dt)
      time+=dt
      pilot.update(dt,time,command,true,mode)
      if(live){
        game.scene.reset()
        game.life.update(time,dt,camera,state)
      }
    }
    if(lens){
      camera.position.set(...lens.slice(0,3))
      camera.lookAt(new V3(...lens.slice(3,6)))
      camera.fov=lens[6]??51
      eagle.root.visible=bird
    }
    game.view.resetHistory()
    await present()
    for(let i=0;i<steps;i++){
      const command=take(inputAt((advance+i)*60/rate),dt)
      time+=dt
      pilot.update(dt,time,command,true,mode)
      await present(dt)
    }
    if(track){
      // The wildlife lens can follow a pose in the moving bird's frame.
      const m=eagle.palette
      const local=([x,y,z])=>new V3(...[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]))
      camera.position.copy(local(track))
      camera.lookAt(local(track.slice(3)))
      camera.fov=track[6]??51
      eagle.root.visible=true
      game.view.resetHistory()
    }
    for(let j=0;j<Math.max(settle,track?1:0);j++)await present(0)
    return {time,x:state.p.x,y:state.p.y,z:state.p.z,skim:state.skim,speed:state.speed}
  }
  // Advance the normal free-flight solver and the live scene together.
  // Used for A/B captures. No keyframed camera or control assistance.
  function tick(command={},dt=1/60,mode=0){
    const input=take({...neutral,...command},dt)
    time+=dt
    pilot.update(dt,time,input,true,mode)
    setTime(time)
    paint(dt)
    return time
  }
  // Dolly test for inspecting deformation and contact in simulation time.
  // A review-only moving lens. The chase camera is exercised by tick().
  function dolly(lens,t,dt=1/60){
    const [x,y,z,u,v,w,fov=46,dx=0,dz=0]=lens
    camera.position.set(x+t*dx,y,z+t*dz)
    camera.lookAt(new V3(u+t*dx,v,w+t*dz))
    camera.fov=fov
    eagle.root.visible=false
    time+=dt
    setTime(time)
    paint(dt)
    return time
  }
  return {shot,stations,halt,present,tick,dolly,release(){
    freeze(false)
    document.querySelector('#hud').style.removeProperty('visibility')
  }}
}
