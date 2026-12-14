import { Physics } from '../src/vehicles/Physics.js'
import { cars } from '../src/vehicles/Cars.js'
import { Obstacles } from '../src/world/Layout.js'
import assert from 'node:assert/strict'
import test from 'node:test'
const walls = new Obstacles()
const coast = { gas: 0, stop: 0, turn: 0, hand: false }

test('Steering eases in, changes direction smoothly and recenters at low and high speeds', () => {
  for (const speed of [5, 70]) {
    const s = new Physics()
    s.speed = speed
    const right = { ...coast, turn: 1 }, left = { ...coast, turn: -1 }
    s.tick(right, walls)
    const first = s.steer
    s.tick(right, walls)
    assert(first > 0 && s.steer > 2 * first)
    for (let i = 0; i < 10; i++) s.tick(right, walls)
    const before = s.steer
    s.tick(left, walls)
    assert(s.steer > before * 0.9)
    for (let i = 0; i < 30; i++) s.tick(left, walls)
    assert(s.steer < 0)
    for (let i = 0; i < 60; i++) s.tick(coast, walls)
    assert(Math.abs(s.steer) < 0.001)
    s.reset()
    s.tick(coast, walls)
    assert.equal(s.steer, 0)
  }
})

test('Brakes build pressure, override gas and hold a full stop before reverse', () => {
  const s = new Physics(), both = { ...coast, stop: 1, gas: 1 }, stop = { ...coast, stop: 1 }
  s.speed = 15
  s.tick(both, walls)
  assert(s.brake > 0 && s.brake < 1 && s.throttle === 0)
  for (let i = 0; i < 240; i++) s.tick(both, walls)
  assert.equal(s.speed, 0)
  for (let i = 0; i < 24; i++) s.tick(stop, walls)
  assert(s.brake === 1 && s.speed === 0 && !s.reversing)
  s.tick(coast, walls)
  for (let i = 0; i < 24; i++) s.tick(stop, walls)
  assert.equal(s.speed, 0)
  for (let i = 0; i < 60; i++) s.tick(stop, walls)
  assert(s.reversing && s.speed < -1 && s.brake === 0)
})

for (const spec of cars) {
  const p = new Physics(spec)
  function run(t, gas = 1, turn = 0, hand = false) {
    for (let i = 0; i < t * 120; i++)
      p.tick({ gas: Math.max(0, gas), stop: Math.max(-gas, 0), turn, hand }, walls)
  }
  const initialX = p.x
  run(3)
  console.log(spec.name, p.speed * 3.6)
  assert(p.speed > 18 && p.z < 55)
  run(1, 1, 1)
  assert(p.yaw > 0.15 && p.x > initialX+1)
  run(1, 1, 1, true)
  assert(p.slip > 0.2)
  run(5, -1)
  assert(p.speed < 0)
  p.reset()
  walls.add(4, 20, 30, 2)
  let peak = 0
  for (let i = 0; i < 480; i++) {
    run(1 / 120)
    peak = Math.max(peak, p.impact)
    assert(p.z >= 23)
  }
  assert(peak > 15)
  walls.bins.clear()
}
