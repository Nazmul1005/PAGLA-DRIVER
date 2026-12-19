import assert from 'node:assert/strict'
import test from 'node:test'
import { atlasRegions, ATLAS_WIDTH, ATLAS_HEIGHT, plantTile, village } from '../src/world/Tiles.js'

// The city and the village share one atlas texture. A tile that is claimed
// twice means one of them silently renders the other's paint, so the layout
// has to stay free of overlaps.
function overlaps(a, b) {
  return a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]
}

test('No two atlas tiles share the same pixels', () => {
  const regions = atlasRegions()
  for (let i = 0; i < regions.length; i++) {
    for (let j = i + 1; j < regions.length; j++) {
      const a = regions[i],
        b = regions[j]
      assert(!overlaps(a.tile, b.tile), `${a.name} [${a.tile}] overlaps ${b.name} [${b.tile}]`)
    }
  }
})

test('Every atlas tile sits inside the texture', () => {
  for (const { name, tile } of atlasRegions()) {
    const [x, y, w, h] = tile
    assert(x >= 0 && y >= 0, name)
    assert(x + w <= ATLAS_WIDTH, `${name} runs past the right edge`)
    assert(y + h <= ATLAS_HEIGHT, `${name} runs past the bottom edge`)
  }
})

test('The village keeps its own band of the atlas, clear of the city tiles', () => {
  const city = atlasRegions().filter((r) => !r.name.startsWith('village.'))
  for (const { name, tile } of atlasRegions().filter((r) => r.name.startsWith('village.'))) {
    for (const other of city) {
      assert(!overlaps(tile, other.tile), `${name} overlaps ${other.name}`)
    }
  }
})

test('Plant kinds resolve to distinct tiles, and the village species are tropical', () => {
  const tiles = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => plantTile(i).join(','))
  assert.equal(new Set(tiles).size, tiles.length)
  // Kinds five and up are the village species.
  assert.deepEqual(plantTile(5), village.banana)
  assert.deepEqual(plantTile(6), village.palm)
  assert.deepEqual(plantTile(7), village.bamboo)
})
