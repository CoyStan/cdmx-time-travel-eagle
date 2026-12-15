import {smooth} from './math.js'

// When the thumb is travelling hard along one axis, a few millimetres
// of drift across it should not cancel a skim or tip an intended dive.
export function stickAxis(v,cross){
  const dead=.079+.153*smooth(.32,.88,Math.abs(cross))
  const u=Math.abs(v)
  if(u<=dead)return 0
  if(u>=1)return Math.sign(v)
  const travel=(u-dead)/(1-dead)
  return Math.sign(v)*travel*(1+.65*dead*(1-travel))
}

// A downward command often accompanies a nearly horizontal drag.
// Keep a shallow centre while the player steers across the screen.
// Give back the travel by full pitch, including the digital endpoints.
export function pitchAxis(input,launch=false){
  const v=input.vertical||0,u=Math.abs(v)
  if(!u||u>=1)return v
  const aiming=launch||input.stoop||input.plunge||input.brake&&input.soar
  const across=smooth(.29,.91,Math.abs(input.steer||0))
  const dead=aiming?.091+.046*across:.016+.038*across
  const lift=Math.max(0,(u-dead)/(1-dead))
  return Math.sign(v)*lift*(1+dead*(1-lift))
}

// Slide up on Skim to fold the wings with the same grip. Use separate
// thresholds so vibration between the two controls cannot flap them.
export function slideTuck(travel,held){
  return travel>=(held?21:39)
}

// From Brake the Flap button is about 52 px right and 72 px down.
// Allow either thumb to stay captured through the turn. Moving toward
// Skim or letting go of the brake must not start another stroke.
export function brakeAction(right,down,held=''){
  if(held==='Space'&&down>=19&&right>=7)return 'Space'
  return down>=37&&right>=Math.max(15,.278*down)?'Space':''
}

// Slide from Tuck towards Focus. Keep the capture while the other
// thumb steers. Return to the button to release just the time bend.
export function tuckAction(right,down,held=''){
  // A downward diagonal reaches Flap instead. Latch the intended
  // button until the thumb comes home to avoid an unwanted beat on
  // the return from a turn, or a time bend while pushing off.
  if(held==='KeyZ')return right>=21?'KeyZ':''
  if(held==='Space')return right>=25&&down>=12?'Space':''
  if(right>=47&&down>Math.max(20,.398*right)&&down<1.38*right)return 'Space'
  if(right>=47&&down<=.398*right&&down>-Math.max(36,.59*right))return 'KeyZ'
  return ''
}

// The other thumb can stay on the stick. Slide away from Skim along
// the direction of a neighbouring button, then back into the centre to
// let go of just that action. Retain the old upward stroke to tuck.
export function skimAction(right,up,held=''){
  // The upper right diagonal reaches Focus. Distinguish it from
  // the steeper stroke towards Brake and the flat one towards Flap.
  // A return through the middle must not add a wingbeat.
  if(held==='KeyZ')return right>=19&&up>=13?'KeyZ':''
  if(!held&&right>=32&&up>=26&&up>=right*.61&&up<right*1.39)return 'KeyZ'
  if(held==='Space'&&right>=23&&up<Math.max(22,.89*right))return 'Space'
  // Crossing down from Brake to Flap needs a deliberate sideways pull.
  // Coming down onto Skim again should not queue a wingbeat.
  if(right>=(held?52:43)&&up<(held?.36:.61)*right)return 'Space'
  if(held==='KeyQ'&&right>5&&up>=23)return 'KeyQ'
  // The centre of Brake is only 27 px right of Skim, but 72 px up.
  // Classify the initial stroke by its slope. A fixed x threshold at
  // half height would grab Tuck before most diagonal strokes arrive.
  if(up>=38&&right>=(held==='KeyE'?26:Math.max(7.5,.19*up)))return 'KeyQ'
  if(!held&&right>6&&up<51)return ''
  if(slideTuck(up,held==='KeyE'))return 'KeyE'
  return ''
}
