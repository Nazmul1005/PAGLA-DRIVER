import test from 'node:test'
import assert from 'node:assert/strict'
import { divisions, selectCity, avenue, streetOpen } from '../src/world/Bangladesh.js'
import { grid } from '../src/world/Layout.js'
import { Scene } from 'three'
import { Life } from '../src/world/Life.js'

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
