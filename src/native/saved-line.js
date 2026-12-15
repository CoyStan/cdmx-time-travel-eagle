// Save only short, active aerodynamic effects. Timers are relative to
// the chosen frame. A new run gets no old hits, marks, points or cargo.
// Geometry and people are looked up in the live city after restart.
const time=(a,t)=>a==null?a:a-t
function face(a){
  if(!a)return null
  const {solid,...plane}=a
  return plane
}
export function saveLine(s){
  const t=s.elapsed,win=s.lastWindow,pass=s.threshold,drive=s.exitDrive
  const edge=win&&(t-win.at<.33||drive?.pass===win.pass)?win:null
  const palm=s.wallPalm&&t-s.wallPalm.at<.18?s.wallPalm:null
  const ride=s.wall||s.lastPress&&t-s.lastPress.last<.253&&s.lastPress
  const push=s.lastPush&&t-s.lastPush.at<3.46&&s.lastPush
  const hit=s.hitCount+s.touches+s.wingHits
  if(!(pass||drive||edge||palm||ride||push||s.wallAim||s.sidePush||s.corner||s.target))return null
  const record={}
  if(s.target){
    const {id,boat,foot,start,height,eta,x,y,z,at}=s.target
    record.resumeLock={id,boat,foot,start,height,eta,x,y,z,at:at-t,contacts:0}
  }
  if(s.corner){
    const q=s.corner
    record.corner={...q,touches:0,at:q.at-t,release:q.release?q.release-t:0,
      inherited:true,apex:q.apex?.slice()}
  }
  if(pass)record.pass={room:pass.r.id,side:pass.side,entry:pass.entry.slice(),at:pass.at-t,fold:pass.fold,
    minSpeed:pass.minSpeed,clean:pass.clean&&pass.hits===hit,hits:0,inherited:true}
  if(edge)record.lastWindow={room:edge.room,tucked:edge.tucked&&edge.contacts===hit,contacts:0,
    at:edge.at-t,pass:edge.pass-t,inherited:true}
  if(drive)record.exitDrive={...drive,start:time(drive.start,t),request:drive.request-t,
    pass:drive.pass-t,contacts:0,inherited:true}
  if(s.exitUsed!=null&&(edge&&s.exitUsed===edge.pass||pass&&s.exitUsed===pass.at))record.exitUsed=s.exitUsed-t
  if(palm)record.wallPalm={...palm,at:palm.at-t}
  // One primary can still touch the old course on the very sample
  // when the palm moves to the new one. Preserve just that seam.
  const last=s.lastPalm
  if(palm&&s.wall&&last?.side===palm.side&&last.at<palm.at&&t-last.at<=.014&&palm.skin>=last.skin+.042)
    record.lastPalm={...last,at:last.at-t}
  if(s.wallAim)record.wallAim=face(s.wallAim)
  if(s.sidePush)record.sidePush=face(s.sidePush)
  if(ride){
    record.lastPress={...ride,last:ride.last-t,at:ride.at-t,hits:0,incoming:ride.metres,awarded:false}
    record.planted=!!s.wall
  }
  if(push&&push.hits===hit)record.lastPush={...push,at:push.at-t,braceUntil:push.braceUntil-t,
    momentum:push.momentum??push.chain,chain:0,hits:0}
  if(s.wallTap>=t){
    record.wallTap=s.wallTap-t
    record.pushSide=s.pushSide
    record.inheritedTap=true
  }
  return record
}
export function copyLine(saved){
  if(!saved)return null
  const m={...saved}
  for(const k of ['resumeLock','lastWindow','exitDrive','wallPalm','lastPalm','wallAim','sidePush','lastPress','lastPush']){
    if(m[k])m[k]={...m[k]}
  }
  if(m.corner)m.corner={...m.corner,apex:m.corner.apex?.slice()}
  if(m.pass)m.pass={...m.pass,entry:m.pass.entry.slice()}
  return m
}
export function resumeLine(s,saved){
  if(!saved)return
  const {planted,pass,...line}=copyLine(saved)
  Object.assign(s,line)
  if(planted)s.wall=s.lastPress
  if(pass)s.resumePass=pass
}
