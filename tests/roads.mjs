import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Scene, Vector3 } from 'three/webgpu'
import { city, divisions, selectCity, metropolis } from '../src/world/Bangladesh.js'
import { height, Obstacles, parkingLot, surface } from '../src/world/Layout.js'
import { Roads } from '../src/world/Roads.js'
import { Physics } from '../src/vehicles/Physics.js'
import { tune } from '../src/vehicles/Cars.js'

const coast = { gas: 0, stop: 0, turn: 0, hand: false }
const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]]

function checkPavement(roads, world) {
  for (let line = -1600; line <= 1600; line += 160)
    for (let along = -1520; along < 1600; along += 160)
      for (const offset of [0, -3, 3, -8, 8, -10.75, 10.75]) {
        assert.equal(surface(line + offset, along), 1)
        assert.equal(surface(along, line + offset), 1)
        assert(!world.blocked(line + offset, 0, along))
        assert(!world.blocked(along, 0, line + offset))
      }
  assert(surface(12, 80) < 1 && surface(15, 15) < 1)
  assert.equal(surface(11.5, 11.5), 1)

  // The mesh approximates smooth road grades with short straight spans.
  const center = new Vector3(), point = new Vector3()
  for (const { geometry } of roads.segments) {
    const indices = geometry.index.array
    for (let i = 0; i < indices.length; i += 3) {
      center.set(0, 0, 0)
      for (let j = 0; j < 3; j++) center.add(point.fromBufferAttribute(geometry.attributes.position, indices[i + j]))
      center.divideScalar(3)
      assert(Math.abs(center.y - height(center.x, center.z)) < 0.04)
    }
  }
}

function checkPerimeter(roads, world, car) {
  const walls = new Map(), matrix = new Matrix4()
  const terrain = []
  for (const part of roads.parts)
    for (let i = 0; i < part.count; i++) {
      part.getMatrixAt(i, matrix)
      const m = matrix.elements, x = m[12], z = m[14]
      if (m[0] === 128 && m[10] === 128 && m[5] === 0.5) terrain.push({ x, z, part })
      if (Math.max(Math.abs(x), Math.abs(z)) === 1615 && m[5] >= 1)
        walls.set(x + ',' + z, { part, top: m[13] + m[5] / 2 })
    }
  assert.equal(terrain.length, 20 * 17 - 3) // Two lakes and the garage have their own surfaces.
  for (const { x, z, part } of terrain) {
    roads.update(x, z, 0, 0, false)
    assert(part.visible, 'ground at ' + [x, z])
  }
  for (const [dx, dz] of sides)
    for (let k = -1600; k <= 1600; k += 160) {
      const x = dx * 1600 + dz * k, z = dz * 1600 + dx * k
      const wall = walls.get([x + 15 * dx, z + 15 * dz].join(','))
      roads.update(x, z, 0, 0, false)
      if (metropolis().outlets.has(x + ',' + z)) {
        assert(!wall, 'open city connection at ' + [x, z])
        for (let d = 0; d <= 160; d += 2) {
          const u = x + dx * d, v = z + dz * d
          assert(!world.blocked(u, height(u, v) + 0.5, v), 'blocked city connection at ' + [u, v])
          assert(Math.abs(height(u, v) - height(u + dx * 0.1, v + dz * 0.1)) < 0.03)
        }
        continue
      }
      assert(wall?.part.visible && wall.top >= height(x, z) + 1, 'outer barrier at ' + [x, z])
      car.reset(x, z, Math.atan2(dx, -dz))
      car.speed = 105
      for (let i = 0; i < 30 && !car.impact; i++) car.tick(coast, world)
      assert(car.impact > 0 && Math.max(Math.abs(car.x), Math.abs(car.z)) < 1614)
    }
}

function checkWater(scene, roads, world, car) {
  scene.updateMatrixWorld(true)
  const water = scene.children.filter((m) => m.material === roads.water)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  function hasWater(x, z) {
    ray.ray.origin.set(x, 10, z)
    return ray.intersectObjects(water).length > 0
  }
  function checkBlock(x, z) {
    assert(hasWater(x, z))
    for (const [dx, dz] of sides)
      for (let k = -62; k <= 62; k += 31) {
        car.reset(x + dx * 80 + dz * k, z + dz * 80 + dx * k, Math.atan2(-dx, dz))
        car.speed = 105
        for (let i = 0; i < 30 && !car.impact; i++) car.tick(coast, world)
        assert(car.impact > 0 && Math.max(Math.abs(car.x - x), Math.abs(car.z - z)) >= 64)
      }
  }
  for (let x = -1520; x < 1600; x += 160)
    for (const z of [1200, 1360, 1520]) checkBlock(x, z)
  checkBlock(400, 240)
  checkBlock(400, 400)
  for (const z of [1170, 1350, 1540]) {
    const x = city.bridge, deck = height(x, z)
    assert(world.blocked(x - 14, deck + 40, z) && world.blocked(x + 14, deck + 40, z))
    assert(!world.blocked(x, deck + 1, z))
  }
  for (const x of [-143, -118, -60, -38.5, -17])
    for (const z of [177, 240, 303]) {
      assert(parkingLot(x, z) && !hasWater(x, z))
      assert.equal(surface(x, z), 1)
    }
  car.reset(0, 240, -Math.PI / 2)
  car.speed = 20
  for (let i = 0; i < 960 && car.x > -118 && !car.impact; i++) car.tick(coast, world)
  assert(!car.impact && car.x <= -118 && height(car.x, car.z) === -5)
}

for (const division of divisions)
  test(division.name + ' lanes, heights, walls, bridges, lakes and parking ramp', (t) => {
    const original = city.id
    t.after(() => selectCity(original))
    selectCity(division.id)
    // Only texture painting is stubbed. Use the same mesh generation and contacts as driving.
    const ctx = new Proxy({ data: [] }, { get: (target, key) => target[key] ?? (() => ctx) })
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    t.after(() => { delete globalThis.document })
    const scene = new Scene(), world = new Obstacles(), roads = new Roads(scene, world.add)
    const car = new Physics(tune(4, 3))
    checkPavement(roads, world)
    checkPerimeter(roads, world, car)
    checkWater(scene, roads, world, car)
    // Sliding sideways into an elevated road from an adjacent lot must stay at ground level.
    car.reset(659, -1550, 0)
    car.side = -12
    let impact = 0
    for (let i = 0; i < 120; i++) {
      car.tick(coast, world)
      impact = Math.max(impact, car.impact)
      assert.equal(height(car.x - 1, car.z), 0)
    }
    assert(impact > 0)
  })
