import test from 'node:test'
import assert from 'node:assert/strict'
import { mapTarget } from '../src/ui/Map.js'
import { gap } from '../src/world/Layout.js'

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
