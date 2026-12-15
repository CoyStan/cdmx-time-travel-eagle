// Time in seconds from R, followed by the full set of held controls.
// No position data, pilot calls, camera commands or waypoint follower.
export const takes={
  turnback:{course:'curl',duration:5.77,changes:[[0,'F'],[35/30,'F A'],[2,'Space'],[2.1,''],[79/30,'Shift']]},
  pivot:{start:0,duration:4.97,changes:[[0,'Shift'],[2.4,'Q A Space'],[3.4,'Shift']]},
  round:{course:'return',duration:5.37,changes:[[0,'Shift'],[2.4,'Q A Space'],[3.4,'Shift']]},
  skip:{start:0,duration:6.7,changes:[[0,'Shift'],[4.367,'Shift Space'],[4.467,'Shift'],
    [5.733,'Shift Space'],[5.833,'Shift']]},
  stones:{course:'sprint',duration:10.3,changes:[[0,'Shift'],[41/30,'Shift Space'],[44/30,'Shift'],
    [2.7,'Shift Space'],[2.8,'Shift'],[121/30,'Shift Space'],[124/30,'Shift'],
    [161/30,'Shift Space'],[164/30,'Shift'],[7.9,'F'],[8.7,'Space'],[8.8,'']]},
  sunraid:{start:10,duration:1010/60,changes:[
    [194,'Shift'],[232,''],[251,'Q'],[380,'Q A'],[418,'Q'],[432,'Q S'],
    [474,'S Shift'],[628,'S'],[681,'S D'],[688,'Shift D'],
    [710,'Shift'],[722,'F'],[822,'Space'],[828,'']
  ].map(([i,keys])=>[i/60,keys])},
  spin:{start:11,duration:6.6,changes:[[0,'S'],[3.05,'Shift D'],[3.64,'Shift']]},
  bowline:{start:11,duration:5.4,changes:[[0,'Shift']]},
  underpass:{start:11,duration:5.4,changes:[[0,'F'],[2.8,'Space'],[2.92,'']]},
  crossing:{start:0,duration:5.4,changes:[
    [0,'F'],[1.67,'Space'],[1.8,''],[3,'Shift']
  ]},
  flowers:{start:0,duration:11.7,changes:[
    [0,'Shift S'],[5.5,'S'],[6.5,'Shift']
  ]},
  grove:{start:5,duration:4,changes:[[0,'Shift']]},
  rebound:{start:0,duration:4.4,changes:[
    [0,'Shift A'],[1.2,'Shift'],[47/30,'Shift Space'],[50/30,'Shift']
  ]},
  potters:{start:6,duration:4.2,changes:[[0,'Shift S'],[1.4,'Shift']]},
  drapes:{start:6,duration:4.2,changes:[[0,'Shift S E'],[1.4,'Shift']]},
  blooms:{start:7,duration:5.8,changes:[[0,'Shift S'],[1.4,'Shift'],[2,'Shift F'],[3.2,'Shift']]},
  bowls:{start:8,duration:4,changes:[[0,'Shift S'],[.82,'Shift']]},
  rolls:{start:9,duration:4,changes:[[0,'Shift S'],[.82,'Shift']]},
  rapids:{course:'rapids',duration:8.2,changes:[
    [0,'Shift D'],[19/30,'Shift A'],[56/30,'Shift D'],[93/30,'Shift A'],
    [129/30,'Shift D'],[168/30,'Shift A'],[205/30,'Shift D'],[228/30,'Shift']
  ]},
  lane:{course:'lane',duration:4.6,changes:[
    [0,'Shift E A'],[10/30,'Shift E D'],[30/30,'Shift E A'],[52/30,'Shift E D'],
    [75/30,'Shift E A'],[101/30,'Shift E D'],[119/30,'Shift']
  ]},
  wakes:{course:'wakes',duration:13.4,changes:[
    [0,'Shift D'],[19/30,'Shift A'],[56/30,'Shift D'],[93/30,'Shift A'],
    [129/30,'Shift D'],[168/30,'Shift A'],[205/30,'Shift D'],[228/30,'Shift'],
    [241/30,'F'],[262/30,'Space'],[266/30,''],[327/30,'E'],[382/30,'']
  ]},
  portico:{start:1,duration:4,changes:[[0,'Shift S']]}
}

export function schedule(take,fps){
  const result=[]
  let held=new Set()
  for(const [t,keys] of take.changes){
    const i=Math.round(t*fps)
    const next=new Set(keys.trim().split(' ').filter(Boolean).map(k=>{
      if(k==='Shift')return 'ShiftLeft'
      if(k==='Space')return 'Space'
      if(!/^[AWSDQEFB]$/.test(k))throw Error('Unknown flight key '+k)
      return 'Key'+k
    }))
    for(const code of held)if(!next.has(code))result.push([i,code,false])
    for(const code of next)if(!held.has(code))result.push([i,code,true])
    held=next
  }
  return result
}
