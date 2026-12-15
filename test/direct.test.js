import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
function line({fps=60,boat=false,wall=false,street=false,side=0,press=false,vault=false,tuck=false,late=1.066}={}){
  let fire,paid=false
  const path=[]
  const {s}=glide({instinct:true,fps,duration:2.1,start:[0,.53,29,0,23],layout(g,c){
    if(boat)c.boats.push({id:21,x:0,z:0,a:0,size:1,kind:0,speed:0,moving:0})
    if(wall)g.cover.block(0,0,0,90,8,2)
    if(street)for(const x of [-2.21,2.06])g.cover.block(x,0,26,1.6,9,55)
  },controls(t,p){
    const s=p.state
    if(fire==null&&((vault&&s.boatETA<.422)||(press&&s.wall)))fire=t+(vault?0:.103)
    if(fire!=null&&t+1e-6>=fire&&!paid){p.beat();paid=true}
    path.push(s.p.array())
    return {steer:t>=late?side:0,tuck,stoop:!tuck,soar:paid&&t<fire+.087}
  }})
  return {s,path}
}
test('an unsteered line stays in the street instead of turning towards the middle or climbing',()=>{
  for(const fps of [30,60,120]){
    const {s,path}=line({fps,street:true,tuck:true})
    assert.equal(s.hitCount,0)
    for(const [x,y] of path){assert.ok(Math.abs(x)<.03);assert.ok(y<.66)}
  }
})
test('a manual skim meets the hull and a timed stroke earns the vault',()=>{
  for(const fps of [30,60,120]){
    const {s,path}=line({fps,boat:true})
    assert.ok(s.hitCount||s.moments.some(e=>e.kind==='wreck'))
    assert.ok(path.slice(0,fps).every(p=>p[1]<.56))
    assert.ok(!s.line.counts.vault)
    const clean=line({fps,boat:true,vault:true}).s
    assert.equal(clean.hitCount,0)
    assert.equal(clean.line.counts.vault,1)
  }
})
test('a square approach runs over the wall. A late bank rides the face and a fresh beat kicks off',()=>{
  for(const fps of [30,60,120]){
    const straight=line({fps,wall:true}).s
    assert.equal(straight.hitCount,0)
    assert.equal(straight.wallClamps,1)
    assert.ok(!straight.wallChoice&&straight.speed>20)
    assert.ok(straight.p.y>8&&straight.vz< -21)
    assert.equal(straight.pushCount,1)
    assert.ok(straight.moments.some(e=>e.kind==='push'&&e.climb))
    for(const side of [-1,1]){
      const slide=line({fps,side,wall:true}).s
      assert.equal(slide.hitCount+slide.wingHits,0)
      assert.ok(side*slide.p.x>9)
      assert.ok(slide.wallMetres>3)
      assert.ok(slide.moments.some(e=>e.kind==='scuff'&&e.fixed))
      const kick=line({fps,side,wall:true,press:true}).s
      assert.equal(kick.hitCount+kick.wingHits,0)
      assert.equal(kick.pushCount,1)
      assert.ok(kick.speed>slide.speed+2)
    }
  }
})
