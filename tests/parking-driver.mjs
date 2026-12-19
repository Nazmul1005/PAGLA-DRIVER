import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { ParkingDriver } from '../src/world/ParkingDriver.js'
import { Obstacles, height } from '../src/world/Layout.js'
import { Roads } from '../src/world/Roads.js'
import { recoveryClear, pedestrianGap } from '../src/vehicles/Contacts.js'
import { Physics, step } from '../src/vehicles/Physics.js'
import { Life } from '../src/world/Life.js'
import { profile } from '../src/gameplay/Save.js'
import { Walker } from '../src/gameplay/OnFoot.js'

const ramp = { x: -36, z: 240, yaw: 0 }
const street = { x: -4, z: 80, yaw: 0 }
function advance(actor, seconds, player = ramp, walker = null) {
  for (let i = 0; i < seconds / step; i++) actor.tick(player, walker, step)
}

test('A garage driver walks in, drives around the pillars, gets out and returns without teleporting', t => {
  const ctx = new Proxy({ data: [] }, { get: (obj, key) => obj[key] ?? (() => ctx) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => { delete globalThis.document })
  const world = new Obstacles()
  new Roads(new Scene(), world.add)
  const scene = new Scene(), actor = new ParkingDriver(scene)
  actor.tick(street, null, step)
  actor.update(street.x, street.z, step, 0, true)
  assert.equal(scene.children.length, 0)
  assert.equal(actor.vehicle, null)
  actor.tick(ramp, null, 0)
  const v = actor.vehicle
  const phases = [], arrivals = []
  let openings = 0, opened = false
  for (let i = 0; i < 70 / step; i++) {
    const { x, z } = v
    actor.tick(ramp, null, step)
    assert.equal(actor.vehicle, v)
    assert(Math.hypot(v.x - x, v.z - z) <= 4.5 * step + 1e-7)
    assert(Math.abs(Math.hypot(v.vx, v.vz) - v.speed) < 1e-6)
    assert.equal(height(v.x, v.z), -5)
    assert(recoveryClear(v.x, v.z, v.yaw, world, []))
    if (actor.person) {
      const p = actor.person
      assert(!world.blocked(p.x, -5, p.z))
      assert(pedestrianGap(v, p) > 0)
    }
    if (actor.driver.door > 0.01) assert.equal(v.speed, 0)
    if (actor.driver.door === 1 && !opened) openings++
    opened = actor.driver.door === 1
    if (actor.phase !== phases.at(-1)) {
      phases.push(actor.phase)
      if (actor.phase === 'exit') arrivals.push([v.x, v.z])
      actor.update(ramp.x, ramp.z, step, 0, true)
      assert.equal(scene.children.length, 1)
    }
  }
  assert.deepEqual(arrivals, [[-88, 251.75], [-88, 214.25]])
  assert.equal(openings, 4)
  assert.deepEqual(phases, ['approach', 'enter', 'drive', 'exit', 'leave', 'approach', 'enter', 'drive', 'exit', 'leave', 'approach'])
  actor.tick(street, null, step)
  actor.update(street.x, street.z, step, 0, true)
  assert(!scene.children[0].visible)
  actor.tick(ramp, null, step)
  assert.equal(actor.vehicle, v)
})

test('The garage car brakes for both the parked player car and the player on foot, then resumes', () => {
  const actor = new ParkingDriver()
  const car = { x: -77, z: 242, yaw: 0 }
  const walker = { x: -77, z: 230, phase: 'foot' }
  advance(actor, 20, car, walker)
  const v = actor.vehicle
  assert.equal(actor.phase, 'drive')
  assert.equal(v.speed, 0)
  assert(v.z < 227 && v.z > 224 && v.brake)
  advance(actor, 9, car)
  assert.equal(v.speed, 0)
  assert(v.z < 237 && v.z > 234 && v.brake)
  advance(actor, 9)
  assert.equal(v.z, 251.75)
  assert.equal(v.speed, 0)
})

test('The garage driver waits to approach an obstructed door', () => {
  const actor = new ParkingDriver()
  advance(actor, 9, ramp, { x: -88.88, z: 215.71, phase: 'foot' })
  assert.equal(actor.phase, 'approach')
  assert.equal(actor.driver.speed, 0)
  assert.equal(actor.driver.door, 0)
  advance(actor, 6)
  assert.equal(actor.phase, 'drive')
})

test('Free roam includes garage arrivals, vehicle contacts, pedestrians and door clearance', async () => {
  globalThis.document = { getElementById: () => null }
  const { Game } = await import('../src/core/Game.js')
  delete globalThis.document
  const scene = new Scene(), parkingDriver = new ParkingDriver(scene), s = new Physics()
  const game = Object.assign(Object.create(Game.prototype), {
    s, parkingDriver, life: new Life(scene), world: new Obstacles(), player: profile(),
    rig: {}, time: 0, timer: 0, sky: { wet: 0, night: 0 }, opt: { quality: 1 },
    sound: { pedestrian() {}, footstep() {} }, input: { gas: 0, stop: 0, turn: 0, hand: false },
    ui: { note(message) { this.message = message } }, persist() {},
  })
  s.reset(-88, 214.25)
  game.checkArrival()
  assert.notDeepEqual([s.x, s.z], [-88, 214.25])
  s.reset(-91.1, 214.25)
  game.tick()
  assert(game.traffic.includes(parkingDriver.vehicle))
  assert(!game.life.traffic.includes(parkingDriver.vehicle))
  game.vehicle()
  assert.match(game.ui.message, /room/)
  const person = parkingDriver.person
  assert(!game.traffic.includes(person))
  assert(game.footObstacles.includes(person))
  s.reset(person.x - 1.5, person.z)
  game.vehicle()
  assert.match(game.ui.message, /room/)
  s.reset(person.x - 8, person.z)
  game.walker = Object.assign(new Walker(s), {
    x: person.x, z: person.z + 1, yaw: 0, view: 0, phase: 'foot',
  })
  Object.assign(game.input, { forward: 1, lookX: 0, lookY: 0 })
  for (let i = 0; i < 120; i++) game.tick()
  assert(game.walker.z - person.z >= 0.64)
  game.walker = null
  s.reset(person.x, person.z + 2.75)
  s.speed = 16
  game.tick()
  assert.equal(s.pedestrianContact, person)
  assert(s.speed <= 0 && game.reaction)
  s.reset(-88, 217.72)
  s.speed = 19
  game.tick()
  assert(s.impact > 0 && s.damage > 0)
  s.reset()
  game.tick()
  assert.equal(game.traffic, game.life.traffic)
})
