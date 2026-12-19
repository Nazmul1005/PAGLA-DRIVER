import test from 'node:test'
import assert from 'node:assert/strict'
import { divisions, selectCity, avenue, streetOpen } from '../src/world/Bangladesh.js'
import { grid } from '../src/world/Layout.js'
import { Scene } from 'three'
import { Life } from '../src/world/Life.js'
import { pedestrianGap } from '../src/vehicles/Contacts.js'

function nearbyInstances({ mesh }, point, radius) {
  const positions = [], m = mesh.instanceMatrix.array
  for (let i = 0; i < mesh.count * 16; i += 16) {
    const x = m[i + 12], y = m[i + 13], z = m[i + 14]
    if (Math.hypot(x - point.x, z - point.z) <= radius) positions.push({ x, y, z })
  }
  return positions
}

test('Fixed-step pedestrian contacts match rendered positions with ambient traffic off', () => {
  const life = new Life(new Scene())
  let compared = 0
  for (const quality of [0, 1, 2]) {
    for (const [x, z] of [[-4, 80], [74, -308], [-148, -565]]) {
      const car = { x, z, yaw: 0 }
      for (let tick = 0; tick < 120; tick++) {
        const time = quality + tick / 120
        const people = life.tickPedestrians(car, time, quality)
        if (tick % 24) continue
        life.update(x, z, time, 0, quality, false)
        const shadows = nearbyInstances(life.shade, car, 18)
        assert.equal(people.length, shadows.length)
        for (const p of people) {
          assert(shadows.some(s => Math.hypot(s.x - p.x, s.z - p.z) < 0.0001))
          compared++
        }
      }
    }
  }
  assert(compared > 40)
})

test('A walker stops, raises a hand toward the car and resumes walking without jumping ahead', () => {
  const life = new Life(new Scene()), car = { x: -12.6, z: 69, yaw: 0 }
  const person = life.tickPedestrians(car, 0).find(p => p.z === 66)
  const { x, z } = person
  person.react(0, car.x, car.z)
  assert(life.tickPedestrians(car, 0.71).includes(person))
  life.update(car.x, car.z, 0.71, 0, 1, false)
  assert(nearbyInstances(life.figure, person, 0.6).some(p => p.y > 1.75 && p.z > z + 0.1))
  // Leave the physics radius and come back after the gesture.
  life.tickPedestrians({ x: 160, z: 160, yaw: 0 }, 1.2)
  life.update(car.x, car.z, 2, 0, 1, false)
  assert.equal(nearbyInstances(life.shade, { x, z }, 0.001).length, 1)
  assert(life.tickPedestrians(car, 3).includes(person))
  assert(person.z < z - 0.5 && person.z > z - 1)
})

test('Walking into a parked bumper cannot push the car or slip through it', () => {
  const life = new Life(new Scene()), car = { x: -12.6, z: 62, yaw: 0 }
  const person = life.tickPedestrians(car, 0).find(p => p.z === 66)
  for (let tick = 1; tick <= 600; tick++) {
    life.tickPedestrians(car, tick / 120)
    assert(pedestrianGap(car, person) >= 0)
    assert(person.z > car.z)
  }
  assert(pedestrianGap(car, person) < 0.02)
  const { z } = person
  car.x = -7
  life.tickPedestrians(car, 5.1)
  assert(person.z < z - 0.1 && person.z > z - 0.2)
})

test('Traffic follows separated lanes, and the actor pools track moving districts', () => {
  const scene = new Scene(),
    life = new Life(scene)
  let encounters = 0
  for (let i = 0; i < 360; i++) {
    const x = 1450 * Math.sin(i * 0.13),
      z = 1450 * Math.cos(i * 0.033)
    life.update(x, z, i / 6, 0.6, i % 3)
    for (const m of scene.children) {
      assert(m.count < m.instanceMatrix.count)
      for (let j = 0; j < m.count * 16; j++) assert(Number.isFinite(m.instanceMatrix.array[j]))
    }
    for (const car of life.traffic) {
      encounters++
      assert(Math.hypot(car.x - x, car.z - z) < 80)
      assert(Math.hypot(car.vx, car.vz) > 0)
      const horizontal = !!car.vx
      const cross = horizontal ? car.z : car.x,
        k = grid(cross),
        block = Math.floor((horizontal ? car.x : car.z) / 160) * 160
      assert(streetOpen(horizontal ? block : k, horizontal ? k : block, horizontal))
      assert.equal(
        cross - k,
        Math.sign(horizontal ? -car.vx : car.vz) * (car.kind === 'rickshaw' ? 8 : 3),
        'left-hand traffic',
      )
      assert(car.kind !== 'rickshaw' || avenue(k))
      assert(car.x !== -3 || horizontal, 'launch lane obstructed')
      assert(car.mass > 0 && car.width > 0 && car.length > 0)
      for (const other of life.traffic)
        if (car !== other) assert(Math.hypot(car.x - other.x, car.z - other.z) > 4.9)
    }
  }
  assert(encounters > 50)
  life.update(0, 0, 0, 1, 0, false)
  assert.equal(life.traffic.length, 0)
})

test('Local traffic runs across all divisions, and only Dhaka has elevated metro trains', () => {
  try {
    for (const d of divisions) {
      selectCity(d.id)
      const life = new Life(new Scene())
      const kinds = new Set()
      for (let i = 0; i < 120; i++) {
        life.update(0, 0, i * 1.2)
        for (const c of life.traffic) kinds.add(c.kind)
      }
      assert.equal(!!life.train, d.id === 'dhaka')
      assert.deepEqual([...kinds].sort(), ['bus', 'car', 'cng', 'rickshaw'])
    }
  } finally {
    selectCity('dhaka')
  }
})

test('Traffic absorbs impact and steers back to its route over subsequent frames', () => {
  const life = new Life(new Scene())
  life.update(0, 0, 0)
  const c = life.traffic.find((c) => c.vz > 0)
  const { x, vx } = c
  c.hit(8, 0, 1)
  assert.equal(c.vx, vx + 8)
  assert.equal(c.omega, 1)
  life.update(0, 0, 0.2)
  assert(life.traffic.includes(c))
  assert(c.x > x + 0.5 && c.yaw > Math.PI)
  for (let frame = 13; frame <= 300; frame++) life.update(0, 0, frame / 60)
  assert(life.traffic.includes(c))
  assert(Math.abs(c.x - x) < 0.01 && Math.abs(c.yaw - Math.PI) < 0.01)
})

test('Traffic yields independently to the parked car and the player crossing on foot', () => {
  const life = new Life(new Scene())
  const car = { x: -8, z: -18, yaw: 0, side: 0, speed: 0 }
  const person = { x: 3, z: 18, yaw: 0, phase: 'foot', speed: 0 }
  life.update(0, 0, 0)
  const motorist = life.traffic.find((c) => c.x === 3 && c.z === 0)
  const cyclist = life.traffic.find((c) => c.x === -8 && c.z === 0)
  for (let tick = 1; tick <= 1200; tick++) {
    life.tickTraffic(car, tick / 120, person)
    if (tick % 10 === 0) life.update(person.x, person.z, tick / 120, 0, 1, true, person)
  }
  assert.equal(motorist.speed, 0)
  assert.equal(cyclist.speed, 0)
  assert(motorist.z + motorist.length / 2 < person.z - 1)
  assert(cyclist.z - cyclist.length / 2 > car.z + 3)
  const stopped = cyclist.distance
  person.x = 13
  for (let tick = 1201; tick <= 1500; tick++) life.tickTraffic(car, tick / 120, person)
  assert(motorist.z > person.z)
  assert.equal(cyclist.distance, stopped, 'wheels and pedals remain at rest')
})

test('An open door or a late step into a lane stops traffic before contact', () => {
  for (const phase of ['enter', 'exit', 'foot']) {
    const life = new Life(new Scene())
    life.update(0, 0, 0)
    const c = life.traffic.find((c) => c.x === 3 && c.z === 0)
    const car = { x: 0, z: 6, yaw: 0, side: 0, speed: 0 }
    const person = { x: phase === 'foot' ? 3 : 1.46, z: 6.88, yaw: 0, phase, speed: 0 }
    for (let tick = 1; tick <= 300; tick++) life.tickTraffic(car, tick / 120, person)
    assert.equal(c.speed, 0, phase)
    assert(c.z + c.length / 2 < (phase === 'foot' ? person.z - 0.4 : car.z - 0.69), phase)
    assert(c.braking)
  }
})

test('Sidewalk walkers make room for a person standing in their path', () => {
  const life = new Life(new Scene())
  life.update(13, 80, 0, 0, 2, false)
  const positions = () => {
    const { count, instanceMatrix } = life.shade.mesh
    return Array.from({ length: count }, (_, i) => ({
      x: instanceMatrix.array[i * 16 + 12], z: instanceMatrix.array[i * 16 + 14],
    }))
  }
  const spot = positions().find(({ x }) => x > 12 && x < 15)
  assert(spot)
  life.update(13, 80, 0, 0, 2, false, { ...spot, yaw: 0, phase: 'foot' })
  assert(positions().every(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) > 0.6))
})
