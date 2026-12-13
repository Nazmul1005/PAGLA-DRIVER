import test from 'node:test'
import assert from 'node:assert/strict'
import { drawMap, mapTarget } from '../src/ui/Map.js'
import { district, gap } from '../src/world/Layout.js'
import { city, divisions, selectCity } from '../src/world/Bangladesh.js'

test('Map icons resolve to actual destinations and arbitrary clicks resolve to roads', () => {
  const g = { player: { wins: [], found: [1] }, s: { x: 4, z: 80 } }
  const canvas = { getBoundingClientRect: () => ({ left: 40, top: 20, width: 440, height: 440 }) }
  assert.deepEqual(mapTarget(canvas, g, 278, 258), [0, 80])
  assert.deepEqual(mapTarget(canvas, g, 245, 270), [-118, 240])
  g.player.found = []
  for (let i = 0; i < 160; i++) {
    const [x, z] = mapTarget(canvas, g, 40 + i * 2.75, 20 + ((i * 13) % 440))
    assert(Math.max(Math.abs(x), Math.abs(z)) <= 1600)
    assert(Math.min(gap(x), gap(z)) === 0)
  }
})

test('World map labels match each district after switching divisions', (t) => {
  const original = city.id
  t.after(() => selectCity(original))
  const labels = []
  const context = new Proxy(
    { fillText: (name, x, y) => labels.push({ name, x, y }) },
    { get: (target, key) => target[key] ?? (() => {}) },
  )
  const canvas = { width: 880, height: 880, getContext: () => context }
  const game = { player: { wins: [], found: [] }, s: { x: -4, z: 80, yaw: 0 } }
  for (const division of divisions) {
    selectCity(division.id)
    labels.length = 0
    drawMap(canvas, game, true)
    const names = labels.filter(({ name }) => typeof name === 'string' && name !== 'N')
    assert.deepEqual(names.map(({ name }) => name).sort(), [...division.districts].sort(), division.name)
    for (const { name, x, y } of names) {
      const worldScale = 3520 / canvas.width
      assert.equal(name, division.districts[district(x * worldScale, y * worldScale)])
    }
  }
})
