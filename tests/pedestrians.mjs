import assert from 'node:assert/strict'
import test from 'node:test'
import { Race } from '../src/gameplay/Race.js'
import { cars, tune } from '../src/vehicles/Cars.js'
import { halfLength, halfWidth, pedestrianGap, pedestrianRadius } from '../src/vehicles/Contacts.js'
import { Physics, step } from '../src/vehicles/Physics.js'
import { Obstacles } from '../src/world/Layout.js'

const world = new Obstacles()
const coast = { gas: 0, turn: 0, stop: 0, hand: false }
const bumper = halfLength + pedestrianRadius, flank = halfWidth + pedestrianRadius

test('Every car stops at the pedestrian at full speed regardless of heading, without dents or sparks', () => {
  for (let i = 0; i < cars.length; i++) {
    const s = new Physics(tune(i, 3))
    for (const yaw of [0, 0.68, -Math.PI / 2, Math.PI, 4.12]) {
      const person = { x: 3.1 * Math.sin(yaw), z: -3.1 * Math.cos(yaw) }
      s.reset(0, 0, yaw)
      s.speed = s.spec.top / 3.6
      s.tick(coast, world, [], 0, [person])
      assert.equal(s.pedestrianHit?.person, person)
      assert(s.speed <= 0 && Math.abs(s.speed) < 3 && s.impact > 0)
      assert(Math.hypot(s.x, s.z) <= 3.1 - bumper)
      assert.deepEqual([s.damage, s.scrape, s.collision], [0, 0, null])
    }
  }
})

test('Reversing and sliding sideways both stop against a walker', () => {
  const s = new Physics()
  s.reset(0, 0)
  s.speed = -12
  const behind = { x: 0, z: bumper + 0.05 }
  s.tick(coast, world, [], 0, [behind])
  assert.equal(s.pedestrianHit?.person, behind)
  assert(s.speed >= 0 && behind.z - s.z >= bumper)
  for (const dir of [-1, 1]) {
    s.reset(0, 0)
    s.side = 10 * dir
    const beside = { x: dir * (flank + 0.04), z: 0 }
    s.tick(coast, world, [], 0, [beside])
    assert.equal(s.pedestrianHit?.person, beside)
    assert(s.side * dir <= 0 && (beside.x - s.x) * dir >= flank)
  }
})

test('A sliding bumper clips a corner between ticks while a close pass stays clear', () => {
  const s = new Physics(tune(4, 3))
  const person = { x: 1.28, z: -2.86 }
  for (const walkers of [[], [person]]) {
    s.reset(0, 0)
    s.speed = s.spec.top / 3.6
    s.side = -18
    // This diagonal path would be clear at both endpoints with no sweep.
    assert(pedestrianGap(s, person) > 0)
    s.tick(coast, world, [], 0, walkers)
    assert(pedestrianGap(s, person) > 0)
    if (walkers.length) {
      assert.equal(s.pedestrianHit?.person, person)
      assert(s.speed > 0 && s.speed < s.spec.top / 3.6)
    }
  }
  s.reset(0, 0)
  s.speed = s.spec.top / 3.6
  const beside = { x: flank + 0.01, z: -3 }
  for (let i = 0; i < 10; i++) {
    s.tick(coast, world, [], 0, [beside])
    assert.equal(s.pedestrianHit, null)
  }
  assert(s.z < beside.z - bumper && s.x === 0)
})

test('Sustained throttle gives one reaction until the car backs away and returns', () => {
  const s = new Physics(), person = { x: 0, z: 0 }
  s.reset(0, 3)
  s.speed = 30
  function drive(input, seconds) {
    let hits = 0
    for (let tick = 0; tick < seconds / step; tick++) {
      s.tick(input, world, [], 0, [person])
      if (s.pedestrianHit) hits++
      assert(s.z >= bumper)
    }
    return hits
  }
  assert.equal(drive({ ...coast, gas: 1 }, 5), 1)
  assert.equal(drive({ ...coast, stop: 1 }, 1), 0)
  assert(s.z > bumper + 0.5)
  assert.equal(drive({ ...coast, gas: 1 }, 2), 1)
})

test('Opposite corners cannot push the car through either walker in the same tick', () => {
  const people = [{ x: 1.4, z: -2.4 }, { x: -1.2, z: -2.7 }]
  for (const order of [people, [...people].reverse()]) {
    const s = new Physics(tune(4, 3))
    s.reset(0, 0)
    s.speed = 100
    s.side = 10
    s.tick(coast, world, [], 0, order)
    assert(s.pedestrianHit)
    assert(people.every(person => pedestrianGap(s, person) >= 0))
  }
})

test('An initial overlap separates a parked car without reporting an impact', () => {
  const s = new Physics(), person = { x: s.x, z: s.z }
  s.tick(coast, world, [], 0, [person])
  assert(pedestrianGap(s, person) >= 0)
  assert.deepEqual([s.speed, s.side, s.pedestrianHit, s.impact], [0, 0, null, 0])
})

test('Racing with rivals still checks pedestrians after the countdown', () => {
  const s = new Physics(), race = new Race(0, s)
  const person = { x: s.x, z: s.z - bumper - 0.1 }
  s.speed = 22
  race.time = -step
  race.tick(s, step, coast, world, 0, [person])
  assert.equal(s.pedestrianHit, null)
  race.tick(s, step, coast, world, 0, [person])
  assert.equal(s.pedestrianHit?.person, person)
  assert(s.z - person.z >= bumper && s.speed <= 0)
})
