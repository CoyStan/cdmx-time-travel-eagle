// Standard Gamepad layout. Read once before the physics step, with no
// frame smoothing on the hands. The bird has its own roll inertia.
// A pad press and a key press own separate holds throughout.
const {abs,min,max,sign}=Math
const arrow=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
const map={
  fly:['Space','KeyF','KeyQ','KeyB','KeyZ','KeyJ','KeyE','ShiftLeft','KeyH','Escape','Enter','KeyC','KeyX','KeyC','KeyR','KeyN'],
  home:['Enter',null,'KeyG','Windows',null,null,'KeyE','ShiftLeft',null,'Escape'],
  menu:['Select','Escape','KeyV','Quality','ArrowLeft','ArrowRight',null,null,'Escape','Escape'],
  replay:['Space','Escape','KeyC','KeyY','KeyR',null,null,null,'KeyH','Escape',null,'KeyC'],
  photo:['KeyC','Escape',null,null,null,null,null,null,'KeyH','Escape',null,'KeyC']
}
const held={Space:0,KeyF:1,KeyQ:2,KeyB:3,KeyZ:4,KeyJ:5,KeyE:6,ShiftLeft:7}
const flight=255
export function padAxis(x,y=0){
  // Preserve fine movement near centre. A bank against the rim of the
  // stick can wander a little vertically without asking for a dive.
  const centre=.134+.084*max(0,(abs(y)-.47)/.53)
  const v=min(1,max(0,(abs(x)-centre)/(.918-centre)))
  return sign(x)*v*(.655+.345*v)||0
}
function read(pad,was){
  let bits=0
  for(let i=0;i<16;i++){
    const b=pad.buttons[i],bit=1<<i
    const threshold=(was&bit) ? .069 : .175
    if((i===6||i===7)&&b?.value!=null?b.value>threshold:b?.pressed||b?.value>.56)bits|=bit
  }
  return bits
}
function axes(a){
  return max(abs(a[0]),abs(a[1]),abs(a[2]||0),abs(a[3]||0))
}
function usable(p){
  return p&&p.connected!==false&&p.mapping==='standard'&&p.buttons?.length>=16&&p.axes?.length>=2
}
function direction(buttons,x,y){
  for(let i=0;i<4;i++)if(buttons&(4096<<i))return arrow[i]
  if(max(abs(x),abs(y))<.58)return ''
  return abs(y)>=abs(x)?arrow[y<0?0:1]:arrow[x<0?2:3]
}
export function flightPad(){
  let index=-1,pressed=0,ignore=0,blockStick=false,blockMenu=false
  let last='',next=0,phase='',axesLive=false
  const api={active:false,dropped:false,connected:false,steer:0,vertical:0,look:0,tilt:0,code:'',start:false,mask:0,
    down(key){return key in held&&!!(api.mask&1<<held[key])},
    reset,release,step}
  function neutral(){
    api.mask=api.steer=api.vertical=api.look=api.tilt=0
    api.code=''
    api.start=api.dropped=false
  }
  function reset(){
    ignore=pressed
    blockStick=axesLive
    blockMenu=!!last
    last=''
    neutral()
  }
  function release(){
    // A keyboard or touch gesture returns ownership of the prompts.
    if(api.active){api.active=false;reset()}
  }
  function step(now,pads,mode){
    neutral()
    if(phase!==mode){
      const continuous=phase==='home'&&mode==='fly'
      phase=mode
      if(!continuous)reset()
    }
    let p=pads?.[index]
    if(!usable(p)){
      api.dropped=api.active&&api.connected
      api.active=api.connected=axesLive=blockMenu=blockStick=false
      index=-1;last='';pressed=ignore=0
      if(api.dropped)return api
      if(!pads)return api
      // Do not let a sleeping controller in slot zero eat another
      // player's first press or steal control when it wakes later.
      for(let i=0;i<pads.length;i++){
        const q=pads[i]
        if(usable(q)&&(read(q,0)||axes(q.axes)>.25)){index=i;p=q;break}
      }
      if(index<0)return api
      api.connected=true
    }
    const a=p.axes,x=a[0],y=a[1],u=a[2]||0,v=a[3]||0
    const bits=read(p,pressed),edge=bits&~pressed
    pressed=bits
    ignore&=bits
    const heldNow=bits&~ignore
    axesLive=axes(a)>.147
    if(!axesLive)blockStick=false
    if(edge||!blockStick&&axes(a)>.25)api.active=true
    if(!api.active)return api
    const binding=map[mode]
    if(mode==='fly'||mode==='home'){
      api.mask=heldNow&flight
      if(!blockStick){
        api.steer=padAxis(x,y);api.vertical=padAxis(y,x)
        api.look=-2.79*padAxis(u,v);api.tilt=-1.089*padAxis(v,u)
      }
      api.start=!!(api.steer||api.vertical||api.mask)
    }else{
      const dir=direction(heldNow,blockStick?0:x,blockStick?0:y)
      if(!dir)blockMenu=false
      if(dir&&!blockMenu&&(last!==dir||now>=next)){
        next=now+(last===dir?(mode==='replay'?71:126):332)
        api.code=dir
      }
      last=dir
    }
    // One action per poll. A menu or replay edge wins over a simultaneous
    // wingbeat. Held shoulder controls are still sampled independently.
    for(const i of [9,8,14,15,12,13,10,11,0,1,2,3,4,5,6,7]){
      if(edge&(1<<i)&&binding[i]){api.code=binding[i];break}
    }
    if(mode==='home'&&api.code!=='ShiftLeft'&&api.code!=='KeyE'){
      // Using Y to choose a window, or A to start gliding, must not
      // also turn to look behind the eagle or fire a double stroke.
      ignore|=bits&63
      api.mask&=~63
      api.start=!!api.mask
    }
    return api
  }
  return api
}
