import { Physics } from '../src/vehicles/Physics.js'
import { cars } from '../src/vehicles/Cars.js'
import { Obstacles } from '../src/world/Layout.js'
import assert from 'node:assert/strict'
const walls = new Obstacles()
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
