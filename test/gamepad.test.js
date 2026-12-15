import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flightPad,padAxis} from '../src/native/gamepad.js'

const sample=(codes=[],axes=[0,0,0,0])=>({mapping:'standard',connected:true,axes,
  buttons:Array.from({length:17},(_,i)=>({pressed:codes.includes(i),value:+codes.includes(i)}))})
function roll(){
 const pad=flightPad()
 const frame=(buttons,axes,ms=16,mode='fly')=>pad.step(ms,[sample(buttons,axes)],mode)
 return {frame,pad}
}
test('small deflections aim precisely, rim banks tolerate diagonal thumb drift',()=>{
 assert.equal(padAxis(.12),0)
 assert.ok(padAxis(.2)>.04&&padAxis(.2)<.08)
 for(const sign of [1,-1]){
   assert.equal(padAxis(sign,.21),sign)
   assert.equal(padAxis(.21,sign),0)
   assert.ok(Math.abs(padAxis(.66*sign,.66))>.51)
 }
 for(let i=1;i<=100;i++){
   const v=i/100
   assert.ok(padAxis(v)>=padAxis(v-.01)-1e-12)
   assert.ok(padAxis(v)===-padAxis(-v))
 }
})
test('pull back to climb keeps forward menu navigation and free look independent',()=>{
 const {frame}=roll()
 assert.equal(frame([],[0,1,0,0],10).vertical,1)
 assert.equal(frame([],[0,-1,0,0],38).vertical,-1)
 frame([],undefined,61,'menu')
 assert.equal(frame([],[0,-1,0,0],92,'menu').code,'ArrowUp')
 frame([],undefined,132,'menu')
 assert.equal(frame([],[0,1,0,0],166,'menu').code,'ArrowDown')
})
test('dead sticks and unmapped devices do not steal the first command',()=>{
 const {pad}=roll()
 pad.step(0,[sample(),{...sample([6]),mapping:''}],'fly')
 assert.ok(!pad.active)
 pad.step(17,[null,sample(),sample([6,4],[.958,.175,.698,-.574])],'fly')
 assert.ok(pad.active&&pad.down('KeyE')&&pad.down('KeyZ'))
 assert.equal(pad.steer,1)
 assert.ok(!pad.vertical&&pad.look<0&&pad.tilt>0)
 pad.step(35,[sample([0]),null,sample([6,4])],'fly')
 assert.equal(pad.code,'')
 assert.ok(!pad.down('Space'))
 pad.step(52,[sample([0]),null,null],'fly')
 assert.ok(pad.dropped&&!pad.active&&!pad.down('KeyE')&&!pad.steer)
})
test('squeezing the triggers crosses a lower release threshold than the press',()=>{
 const p=flightPad()
 for(const [value,expected] of [[.11,false],[.24,true],[.09,true],[.04,false],[.105,false],[.2,true]]){
   const pad=sample()
   pad.buttons[7].value=value
   p.step(10,[pad],'fly')
   assert.equal(p.down('ShiftLeft'),expected)
 }
})
test('a held wingbeat fires a single edge. The other hand can stay tucked',()=>{
 const {frame,pad}=roll()
 assert.equal(frame([6,0]).code,'Space')
 for(let i=0;i<75;i++){
   assert.equal(frame([6,0]).code,'')
   assert.ok(pad.down('Space')&&pad.down('KeyE'))
 }
 frame([6])
 assert.equal(frame([6,0]).code,'Space')
 pad.release()
 assert.ok(!pad.active&&!pad.down('Space'))
 frame([6,0]);assert.ok(!pad.active&&!pad.mask)
 frame([6])
 assert.equal(frame([0,6]).code,'Space')
 assert.ok(!pad.down('KeyE'))
})
test('entering the menu cannot repeat a held action or dip a wing on the way out',()=>{
 const {frame,pad}=roll()
 assert.equal(frame([7,9],[.97,0]).code,'Escape')
 frame([7],[.97,0],18,'menu')
 assert.equal(pad.code,'')
 assert.ok(!pad.steer&&!pad.down('ShiftLeft'))
 assert.equal(frame([],[],36,'menu').code,'')
 assert.equal(frame([13],undefined,57,'menu').code,'ArrowDown')
 assert.equal(frame([13],undefined,120,'menu').code,'')
 assert.equal(frame([13],undefined,474,'menu').code,'ArrowDown')
 assert.equal(frame([0],undefined,550,'menu').code,'Select')
 frame([0]);assert.ok(!pad.down('Space')&&!pad.start)
 assert.ok(!frame().mask)
})
test('looking at a window start does not hold look back on the launch',()=>{
 const {frame,pad}=roll()
 assert.equal(frame([3],undefined,25,'home').code,'Windows')
 assert.ok(!frame([3],undefined,43).down('KeyB'))
 frame()
 assert.equal(frame([3]).code,'KeyB')
 assert.ok(pad.down('KeyB'))
})
