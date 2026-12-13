import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { City } from '../src/world/City.js'
import { city, divisions, selectCity } from '../src/world/Bangladesh.js'
import { Obstacles } from '../src/world/Layout.js'
import { landmarks, refreshLandmarks } from '../src/gameplay/Save.js'

test('Each division has a signed landmark inside the west lot with an accessible waypoint', (t) => {
  const original = city.id
  const labels = []
  const ctx = new Proxy({ fillText: (label) => labels.push(label) }, { get: (obj, key) => obj[key] ?? (() => ctx) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    delete globalThis.document
    selectCity(original)
    refreshLandmarks()
  })
  const shapes = new Set()
  for (const division of divisions) {
    selectCity(division.id)
    refreshLandmarks()
    labels.length = 0
    const world = new Obstacles()
    const buildings = new City(new Scene(), world.add)
    const [x, z, name] = landmarks[6]
    buildings.update(x, z, 0, 0, 0)
    const block = buildings.blocks.find((b) => b.x === -80 && b.z === -80)
    assert(block?.far.visible && block.lit.visible, name)
    assert(labels.includes(name.toUpperCase()) && labels.includes(division.landmarkBn), name)
    assert(!world.blocked(x, 1, z), name)
    const { geometry } = block.far
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    assert(min.x > -144 && max.x < -16 && min.z > -144 && max.z < -16, name)
    assert.equal(min.y, 0)
    assert(max.y > 6 && Number.isFinite(max.y), name)
    const obstacle = world.near(max.x, z).find((b) => b.r === max.x)
    assert.deepEqual([obstacle.l, obstacle.t, obstacle.b], [min.x, min.z, max.z], name)
    shapes.add(geometry.attributes.position.array.join())
  }
  assert.equal(shapes.size, divisions.length)
})
