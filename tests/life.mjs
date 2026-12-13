import test from 'node:test'
import assert from 'node:assert/strict'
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
      assert(car.x < 0 || car.x > 10 || car.vz === 0, 'launch lane obstructed')
      for (const other of life.traffic)
        if (car !== other) assert(Math.hypot(car.x - other.x, car.z - other.z) > 5)
    }
  }
  assert(encounters > 50)
  life.update(0, 0, 0, 1, 0, false)
  assert.equal(life.traffic.length, 0)
})
