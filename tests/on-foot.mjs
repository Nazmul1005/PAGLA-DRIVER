import assert from 'node:assert/strict'
import test from 'node:test'
import { Walker, stopped, doorClear } from '../src/gameplay/OnFoot.js'
import { Physics, step } from '../src/vehicles/Physics.js'
import { halfLength, halfWidth } from '../src/vehicles/Contacts.js'
import { doorstep } from '../src/vehicles/Driver.js'
import { Obstacles } from '../src/world/Layout.js'

const idle = { forward: 0, turn: 0, hand: false, lookX: 0, lookY: 0 }
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' differs from ' + b)

function scene(x = 0, z = 0, yaw = 0) {
  const car = new Physics(),
    world = new Obstacles(),
    traffic = []
  car.reset(x, z, yaw)
  Object.assign(car, {
    speed: 0.24,
    side: 0.12,
    omega: 0.03,
    steer: 0.24,
    damage: 0.3,
    heave: 0.041,
    rpm: 2840,
  })
  const walker = new Walker(car)
  const doors = [],
    steps = [],
    notes = []
  const sound = { door: (shut) => doors.push(shut), footstep: (speed) => steps.push(speed) }
  const ui = { note: (message) => notes.push(message) }
  const enter = () => walker.enter(car, world, traffic)
  function tick(frames = 1, input = {}) {
    const keys = { ...idle, ...input }
    for (let i = 0; i < frames; i++) if (!walker.tick(car, keys, world, traffic, sound, ui)) return false
    return true
  }
  function leave() {
    for (let i = 0; walker.phase === 'exit' && i < 4 / step; i++) tick()
    assert.equal(walker.phase, 'foot')
  }
  return { car, walker, world, traffic, doors, steps, notes, tick, leave, enter }
}

test('Speed, lateral drift, and spin each prevent getting out', () => {
  const car = new Physics()
  assert(stopped(car))
  for (const key of ['speed', 'side', 'omega']) {
    for (const sign of [-1, 1]) assert(!stopped({ ...car, [key]: sign * 0.51 }))
  }
  assert(!stopped({ ...car, speed: 0.35, side: 0.35, omega: 0.09 }))
})

test('The driver checks the right door arc, traffic, railing and the drop beside a garage', () => {
  const { car, world, traffic } = scene(0, 640, Math.PI / 2)
  world.add(0, 638, 1, 0.2)
  assert(doorClear(car, world, traffic))
  traffic.push({ x: 0, z: 643, yaw: 0, width: 1.8, length: 4.6 })
  assert(!doorClear(car, world, traffic))
  traffic.length = 0
  world.add(0.68, 642.04, 0.1, 0.1, 0.8)
  assert(!doorClear(car, world, traffic))
  car.reset(-70, 177, -Math.PI / 2)
  assert(!doorClear(car, world, traffic))
  car.reset(-39, 240, -Math.PI / 2)
  assert(doorClear(car, world, traffic))
})

test('A car on a ramp stays parked through both animations, with a single open and close sound per action', () => {
  const { car, walker, doors, steps, tick, leave, enter } = scene(-39, 240, Math.PI / 2)
  assert.deepEqual([car.speed, car.side, car.omega], [0, 0, 0])
  for (const phase of ['exit', 'enter']) {
    assert.equal(walker.phase, phase)
    assert.equal(walker.door, 0)
    assert(tick(145, { forward: 1, hand: true }))
    assert.equal(walker.door, 1)
    enter()
    assert.equal(walker.phase, phase)
    near(walker.x, car.x - doorstep.z)
    near(walker.z, car.z + doorstep.x)
    if (phase === 'exit') {
      leave()
      assert.equal(walker.door, 0)
      assert.deepEqual(doors, [false, true])
      enter()
      tick()
    } else assert(!tick(200))
  }
  assert.equal(walker.door, 0)
  assert.deepEqual(doors, [false, true, false, true])
  assert.deepEqual(steps, [])
  assert.deepEqual([car.x, car.z, car.yaw, car.damage, car.steer], [-39, 240, Math.PI / 2, 0.3, 0.24])
  near(car.heave, 0)
  near(car.rpm, 850)
})

test('Walking and running limit diagonal speed and play footsteps only for distance traveled', () => {
  const { walker, steps, tick, leave, enter } = scene()
  leave()
  walker.yaw = walker.view = Math.PI / 2
  tick(120, { forward: 1 })
  near(walker.speed, 1.75)
  assert(walker.x > doorstep.x + 1.4)
  near(walker.z, doorstep.z)
  tick(120, { forward: 1, turn: 1, hand: true })
  near(walker.speed, 4.8)
  assert(walker.z > doorstep.z + 1)
  tick(60)
  const count = steps.length
  assert(count >= 4 && steps.some((speed) => speed > 4))
  tick(120)
  assert.equal(walker.speed, 0)
  assert.equal(steps.length, count)
  assert.match(enter(), /closer/i)
  assert(!walker.path)
})

test('The walker stops at traffic and walls and can slide along a rotated parked car', () => {
  for (const moving of [false, true]) {
    const { walker, traffic, world, tick, steps, leave } = scene()
    leave()
    walker.yaw = walker.view = Math.PI / 2
    if (moving) traffic.push({ x: 6, z: 0, yaw: Math.PI / 2, width: 3, length: 4 })
    else world.add(4, 0, 0.1, 12)
    tick(150, { forward: 1, hand: true })
    assert(walker.x > 3.5 && walker.x < 3.7)
    const count = steps.length
    tick(100, { forward: 1, hand: true })
    assert.equal(steps.length, count)
    assert.equal(walker.speed, 0)
  }
  const { car, walker, tick, leave } = scene(0, 0, 0.67)
  leave()
  walker.yaw = walker.view = car.yaw - Math.PI / 4
  tick(90, { forward: 1 })
  const across = walker.x * Math.cos(car.yaw) + walker.z * Math.sin(car.yaw)
  const rear = walker.z * Math.cos(car.yaw) - walker.x * Math.sin(car.yaw)
  assert(across >= halfWidth + 0.28 && across < halfWidth + 0.32)
  assert(rear < doorstep.z - 0.45)
})

test('Entry walks around the nearest clear bumper from either side without cutting through the vehicle', () => {
  for (const side of [1, -1])
    for (const blocked of [-1, 1]) {
      const { walker, world, tick, leave, enter } = scene()
      leave()
      walker.x = side * 2
      walker.z = 0
      world.add(0, blocked * 2.84, 1, 0.2)
      assert.equal(enter(), undefined)
      let crossing = false
      for (let j = 0; j < 10 / step && walker.phase === 'foot'; j++) {
        tick()
        if (Math.abs(walker.x) < halfWidth + 0.28) {
          assert(-blocked * walker.z > halfLength + 0.28)
          crossing = true
        }
      }
      assert.equal(crossing, side === -1)
      assert.equal(walker.phase, 'enter')
      near(walker.x, doorstep.x)
      near(walker.z, doorstep.z)
    }
})

test('Return can be canceled and stops safely when a path or door becomes blocked', () => {
  const { walker, traffic, world, tick, leave, enter, notes, doors } = scene()
  leave()
  walker.x = -2
  enter()
  tick(10)
  assert(walker.path)
  enter()
  assert(!walker.path)
  for (const sign of [-1, 1]) world.add(0, sign * 2.84, 1, 0.2)
  assert.match(enter(), /around/i)
  walker.x = 3.8
  walker.z = 0
  enter()
  assert(walker.path)
  traffic.push({ x: 2.9, z: 0.4, yaw: 0, width: 0.5, length: 1 })
  tick(120)
  assert(!walker.path)
  assert.match(notes.at(-1), /blocked/i)
  traffic.length = 0
  Object.assign(walker, doorstep)
  enter()
  traffic.push({ x: 2.4, z: 0, yaw: 0, width: 1, length: 4 })
  tick(120)
  assert.equal(notes.length, 2)
  assert.match(notes.at(-1), /door/i)
  assert.match(enter(), /blocked/i)
  assert.equal(walker.phase, 'foot')
  assert.deepEqual(doors, [false, true])
})
