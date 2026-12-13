import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {events,Race} from '../src/gameplay/Race.js'
import {Physics,step} from '../src/vehicles/Physics.js'
import {Obstacles,clamp,gap} from '../src/world/Layout.js'

// Run the production generators once with the game's Three.js alias. Only the
// canvas used for painting textures is stubbed. No browser or GPU is required.
async function generateWorld(){
  const {outputFiles:[bundle]}=await build({
    stdin:{resolveDir:fileURLToPath(new URL('../src/world/',import.meta.url)),contents:
      "export {Scene} from 'three'; export {Roads} from './Roads.js'; export {City} from './City.js'"},
    bundle:true,write:false,format:'iife',globalName:'Generators',
    plugins:[{name:'three',setup(b){
      b.onResolve({filter:/^three$/},()=>({path:fileURLToPath(import.meta.resolve('three/webgpu'))}))
    }}]
  })
  const ctx=new Proxy({data:[]},{get:(target,key)=>target[key]??(()=>ctx)})
  const document={createElement:()=>({getContext:()=>ctx})}
  const {Scene,City,Roads}=Function('document',bundle.text+';return Generators')(document)
  const scene=new Scene(),world=new Obstacles()
  for(const Generator of [City,Roads]){
    let boxes=0
    new Generator(scene,(...args)=>{boxes++;world.add(...args)})
    assert(boxes>0,Generator.name+' registered no obstacles')
  }
  return world
}
const world=await generateWorld()

// Exercise whole routes with real throttle, steering, brakes and tire forces.
// A simple lookahead controller aims along the current road and slows at bends.
for(const [idx,event] of events.entries())test(event.name+' can be won in the starter car',()=>{
  const s=new Physics(),race=new Race(idx,s)
  for(let i=0;i<120*550&&!race.finished;i++){
    if(race.time>=0){
      const [x,z]=race.point, segment=race.path[race.next-1]
      const distance=Math.hypot(x-s.x,z-s.z)
      const offset=Math.max(0,distance-clamp(s.speed*.4,8,20))
      const tx=x-segment.dx*offset,tz=z-segment.dz*offset
      const diff=Math.atan2(tx-s.x,s.z-tz)-s.yaw
      const error=Math.atan2(Math.sin(diff),Math.cos(diff)), angle=Math.abs(error)
      const turn=clamp((error-.13*s.omega)*2.1,-1,1)
      const corner=segment.corner?Math.sqrt((event.target?190:100)+15*Math.max(0,distance-15)):100
      const max=idx===0?33:62
      const speed=Math.min(max,corner,angle>.38?10:angle>.16?17:max)
      const gas=clamp((speed-s.speed)*.7,-1,1)
      const hand=event.target>0&&angle>.27&&angle<.99&&Math.abs(s.side)<3.05
      s.tick({gas:Math.max(0,gas),stop:Math.max(-gas,0),turn,hand},world,race.rivals)
      assert.equal(s.impact,0,'collision approaching gate '+race.next)
      assert(Math.min(gap(s.x),gap(s.z))<10,'car left road')
    }
    race.tick(s,step)
  }
  assert(race.finished&&race.won)
  assert.equal(race.reward,event.reward)
  assert.equal(race.lap,event.laps)
  assert.equal(race.next,event.points.length-1)
  assert(race.score>=event.target)
  assert(race.time>0)
})

test('Countdown, skipped checkpoints, recovery and timeout',()=>{
  const s=new Physics(),race=new Race(2,s)
  ;[s.x,s.z]=race.point
  for(let i=0;i<359;i++)race.tick(s,step)
  assert.equal(race.next,1)
  race.tick(s,step)
  assert.equal(race.next,2)
  ;[s.x,s.z]=race.event.points.at(-1)
  race.tick(s,step)
  assert.equal(race.next,2)
  race.recover(s)
  assert.deepEqual([s.x,s.z],race.event.points[1])
  for(let i=0;i<120*(race.event.limit+1);i++)race.tick(s,step)
  assert(race.finished&&!race.won)
  assert.equal(race.reward,0)
})

test('AI can win, and finished races freeze',()=>{
  const s=new Physics(),race=new Race(0,s)
  for(let i=0;i<120*120;i++)race.tick(s,step)
  assert.equal(race.position,4)
  for(const [x,z] of race.event.points.slice(1)){
    s.reset(x,z)
    race.tick(s,step)
  }
  assert(race.finished&&!race.won)
  const finalTime=race.time
  race.tick(s,step)
  assert.equal(race.time,finalTime)
})

test('Handbrake without sideways motion does not earn drift points',()=>{
  const s=new Physics(),race=new Race(3,s)
  s.speed=35; s.slip=1
  for(let i=0;i<120*10;i++)race.tick(s,step)
  assert.equal(race.score,0)
})
