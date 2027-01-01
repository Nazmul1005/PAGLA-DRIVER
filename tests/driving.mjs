import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { gateRadius, Race } from '../src/gameplay/Race.js'
import { profile } from '../src/gameplay/Save.js'
import { cars } from '../src/vehicles/Cars.js'
import { Physics, step } from '../src/vehicles/Physics.js'
import { Obstacles } from '../src/world/Layout.js'
import { Life } from '../src/world/Life.js'
import { lines } from '../src/audio/Dialogue.js'
import { FixedClock } from '../src/core/Performance.js'

// The interface resolves its two canvas containers at module load.
globalThis.document = { getElementById: () => null }
const { Game } = await import('../src/core/Game.js')
delete globalThis.document

const coast = { gas: 0, stop: 0, turn: 0, hand: false }
function game() {
  return Object.assign(Object.create(Game.prototype), {
    s: new Physics(),
    simulation: new FixedClock(step),
    time: 0,
    player: profile(),
    world: new Obstacles(),
    life: new Life(new Scene()),
    ui: { note(message) { this.message = message }, show() {} },
    sound: { beep() {} },
    rig: {},
    persist() {},
  })
}

test('Rendered driving polls held input before bounded physics steps and clears paused time', () => {
  const g = game(), inputs = []
  g.mode = 'drive'
  g.input = { gas: 0, poll() { this.gas = 1 } }
  g.tick = () => inputs.push(g.input.gas)
  g.advance(1 / 30)
  assert.deepEqual(inputs, [1, 1, 1, 1])
  g.advance(0.5)
  assert.equal(inputs.length, 12, 'a stall adds at most eight physics steps')
  g.mode = 'pause'
  g.advance(10)
  assert.equal(inputs.length, 12)
  g.mode = 'drive'
  g.advance(1 / 60)
  assert.equal(inputs.length, 14, 'resume has no accumulated paused work')
  g.tick = () => { inputs.push(g.input.gas); g.mode = 'results' }
  g.advance(1 / 30)
  assert.equal(inputs.length, 15, 'a result stops the remaining physics steps')
})

test('Bengali reactions rotate and never stack during a crash, including in races', () => {
  for (const racing of [false, true]) {
    const g = game(), heard = []
    g.input = coast
    g.sky = { wet: 0 }
    g.sound.pedestrian = (key) => heard.push(key)
    g.sound.stopReaction = () => {}
    if (racing) {
      g.race = new Race(0, g.s)
      g.race.time = 0
    }
    g.s.reset(-12.6, 69.1)
    g.s.speed = 24
    for (let i = 0; i < 6; i++) g.tick()
    assert.equal(heard.length, 1)
    const first = lines[0].find(([key]) => key === heard[0])
    assert.equal(g.reaction.text, first[1])
    assert(g.s.pedestrianContact.hitTime > 0)
    // A different walker can still gesture while the first is speaking.
    g.s.reset(12.6, 80)
    g.s.speed = 24
    for (let i = 0; i < 6; i++) g.tick()
    assert(g.s.pedestrianContact.hitTime > 0)
    assert.equal(heard.length, 1)
    for (let i = 0; i < 440; i++) g.tick()
    assert.equal(g.reaction, null)
    for (const bank of lines) {
      const person = { seed: lines.indexOf(bank), react() {} }
      for (let i = 0; i < bank.length; i++) {
        g.pedestrianHit({ person, change: 4 })
        assert(bank.some(([key, text]) => key === heard.at(-1) && text === g.reaction.text))
        g.clearReaction()
      }
      assert.equal(new Set(heard.slice(-bank.length)).size, bank.length)
    }
    assert.notEqual(heard[0], heard[1])
  }
})

test('Rivals can pass an idle player at every starting line, including the second lap', () => {
  for (const index of [0, 1, 5]) {
    const { s, world } = game()
    const race = new Race(index, s)
    const [x, z] = race.event.points[0]
    for (let i = 0; i < 120 * 420 && race.rivals.some((r) => r.distance < race.total); i++) {
      race.tick(s, step, coast, world)
    }
    assert(race.rivals.every((r) => r.distance === race.total))
    assert.deepEqual([s.x, s.z, s.damage, race.next], [x, z, 0, 1])
  }
})

test('Rivals brake for a stopped car in their lane and absorb a rear-end impact', () => {
  const { s, world } = game()
  const race = new Race(0, s), rival = race.rivals[0]
  s.reset(rival.x, 0)
  for (let i = 0; i < 120 * 15; i++) {
    race.tick(s, step, coast, world)
  }
  assert.equal(s.z, 0)
  assert(rival.z > 4.5 && rival.speed === 0)
  s.reset(rival.x, rival.z + 4.5)
  s.speed = 24
  race.tick(s, step, coast, world)
  assert(s.panels.front > 0 && s.speed < 24)
  assert(rival.speed > 0 && rival.vz < 0)
})

test('A sudden cut-in can still cause rear damage without the rival passing under the car', () => {
  const { s, world } = game(), race = new Race(0, s)
  const rival = race.rivals[0]
  s.reset(rival.x, rival.z - 5)
  race.time = 0
  rival.speed = 21
  for (let i = 0; i < 120; i++) {
    race.tick(s, step, coast, world)
    assert(rival.z - s.z >= 4.64)
  }
  assert(s.panels.rear > 0 && s.panels.front === 0 && s.speed > 0)
})

test('Traffic brakes behind the player and stays behind when the player drives away', () => {
  for (const frameTicks of [2, 24]) {
    const g = game(), { s, life } = g
    g.input = coast
    g.sky = { wet: 0 }
    s.reset(3, 18, Math.PI)
    life.update(s.x, s.z, 0)
    const follower = life.traffic.find(c => c.x === 3 && c.z === 0)
    for (let tick = 1; tick <= 27 * 120; tick++) {
      if (tick === 2056) {
        assert.equal(s.z, 18)
        assert(follower.braking && follower.speed === 0 && follower.z > 12)
        g.input = { ...coast, gas: 1 }
      }
      g.tick()
      if (tick % frameTicks === 0) life.update(s.x, s.z, g.time)
      assert(s.z - follower.z > 5 && s.impact === 0)
    }
    assert(follower.speed > 0 && s.z > 330 && s.damage === 0)
  }
})

test('A rival just outside the circular finish gate cannot beat a player inside it', () => {
  const s = new Physics(), race = new Race(0, s)
  race.next = race.path.length
  race.time = 90
  const [x, z] = race.point
  s.reset(x - gateRadius, z)
  race.rivals[0].distance = race.total - gateRadius + 0.1
  race.tick(s, step)
  assert(race.won)
})

test('Recovery avoids crossing traffic and preserves a full second of clearance', () => {
  const g = game(), { s, life, world } = g
  const t = 13.125
  s.reset(3, 2.5, Math.PI / 2)
  s.damage = 0.55
  life.update(s.x, s.z, t)
  assert(life.traffic.some((c) => c.x === 3 && Math.abs(c.z + 2.5) < 0.01))
  g.recover()
  assert.equal(s.z, 0)
  assert.notEqual(s.x, 3)
  const x = s.x
  for (let i = 0; i < 120; i++) {
    life.update(s.x, s.z, t + i * step)
    s.tick(coast, world, life.traffic)
    assert.deepEqual([s.x, s.z, s.damage, s.impact], [x, 0, 0, 0])
  }
})

test('Recovery at a crowded bend keeps the timer, checkpoint and fresh bodywork', () => {
  const g = game(), { s, world } = g
  const race = g.race = new Race(1, s)
  while (race.time < 19.25) race.tick(s, step)
  race.next = 2
  const time = race.time
  s.damage = 0.5
  g.recover()
  assert.equal(race.time, time)
  const { x, z } = s
  assert(Math.hypot(x + 640, z + 640) <= gateRadius)
  for (let i = 0; i < 120; i++) {
    race.tick(s, step, coast, world)
    assert.deepEqual([s.x, s.z, s.damage, s.impact, race.next], [x, z, 0, 0, 2])
  }
})

test('Blocked recovery leaves the car alone and gives accurate feedback', () => {
  for (const racing of [false, true]) {
    const g = game()
    if (racing) g.race = new Race(0, g.s)
    g.world.add(0, 80, 90, 90)
    g.s.damage = 0.7
    const { x, z } = g.s
    g.recover()
    assert.deepEqual([g.s.x, g.s.z, g.s.damage], [x, z, 0.7])
    assert.match(g.ui.message, /blocked/i)
  }
})

test('A newly equipped vehicle keeps its location and starts repaired and stationary', () => {
  const g = game(), { s, world, player } = g
  world.add(0, 70, 30, 0.14)
  s.speed = 30
  for (let i = 0; i < 60 && !s.impact; i++) s.tick(coast, world)
  assert(s.damage > 0 && s.speed < 0)
  const { x, z, yaw } = s
  player.credits = cars[1].cost
  g.preview = 1
  g.do('select')
  assert.equal(s.spec.name, cars[1].name)
  assert.deepEqual([s.x, s.z, s.yaw], [x, z, yaw])
  assert.deepEqual([s.speed, s.side, s.omega, s.damage, s.panels.front, s.collision], [0, 0, 0, 0, 0, null])
  assert.equal(player.credits, 0)
  assert.deepEqual(player.owned, [0, 1])
})

test('The parking reward requires entering the garage, even beside the west wall', () => {
  const g = game()
  g.input = coast
  g.sky = { wet: 0 }
  g.timer = 0
  g.s.reset(-147, 240)
  const balance = g.player.credits
  g.tick()
  assert.equal(g.player.credits, balance)
  g.s.reset(-118, 240)
  g.tick()
  g.tick()
  assert.deepEqual(g.player.found, [1])
  assert.equal(g.player.credits, balance + 650)
})

test('Returning to a city avoids new traffic, solid scenery and water while keeping safe stops', () => {
  const g = game()
  g.time = 13.125
  g.opt = { quality: 1 }
  g.sky = { night: 0 }
  g.world.add(-39, -66, 30, 54, 3)
  for (const [x, z] of [[3, -2.5], [-39, -66], [400, 240], [80, 1200]]) {
    g.s.reset(x, z)
    g.checkArrival()
    assert.notDeepEqual([g.s.x, g.s.z], [x, z])
    g.s.tick(coast, g.world, g.life.traffic)
    assert.equal(g.s.damage, 0)
  }
  g.s.reset(-117, 240, 1.1)
  g.checkArrival()
  assert.deepEqual([g.s.x, g.s.z, g.s.yaw], [-117, 240, 1.1])
})
