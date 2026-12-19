// Every tile of the world atlas is addressed here. The city and the village
// share one texture, so a tile that is claimed twice means one of them
// silently renders the other's paint. Keeping the addresses in one place
// lets the layout be checked.
import { ATLAS_WIDTH, ATLAS_HEIGHT } from './AtlasSize.js'
import { village } from './Village.js'
import { ground } from './Ground.js'

export { ATLAS_WIDTH, ATLAS_HEIGHT, village, ground }

// Building fronts. Eight styles, each sixteen storeys tall.
export const facade = (i, floors) => [i * 256, 1024 - floors * 64, 256, floors * 64]
// Shop interiors, eight of them packed into the lower left.
export const shop = (i) => [(i % 4) * 256, 1536 + Math.floor(i / 4) * 256, 256, 256]
// Painted shop signs, eight of them in a band.
export const sign = (i) => [(i % 4) * 512, 1024 + Math.floor(i / 4) * 128, 512, 128]
// Billboards.
export const poster = (i) => [i * 512, 1280, 512, 256]
// A national flag hung on the corner buildings.
export const flag = [1024, 1792, 256, 256]
// Broadleaf trees. Three kinds, then a palm.
export const tree = (i) => [1024 + i * 256, 1536, 256, 256]
// The tropical species the village plants.
export const banana = village.banana,
  palm = village.palm,
  bamboo = village.bamboo
// Plant kind to atlas tile. Kinds above four are the village species.
export const plantTile = (i) => (i > 4 ? [banana, palm, bamboo][i - 5] : tree(i))
// A plain white tile, used wherever a surface takes its colour from the
// vertex colour rather than from the paint.
export const white = [1996, 1792, 45, 256]
// Low shrubs.
export const shrub = [1536, 1792, 256, 256]
// A narrow column of river water and one of wet earth.
export const water = [1792, 1792, 96, 256],
  trail = [1888, 1792, 96, 256]

// Every tile the world paints, with the region it covers. The test suite
// uses this list to prove that no two of them overlap.
export function atlasRegions() {
  const regions = []
  const add = (name, tile) => regions.push({ name, tile })
  for (let i = 0; i < 8; i++) add('facade' + i, facade(i, 16))
  for (let i = 0; i < 8; i++) add('shop' + i, shop(i))
  for (let i = 0; i < 8; i++) add('sign' + i, sign(i))
  for (let i = 0; i < 4; i++) add('poster' + i, poster(i))
  for (let i = 0; i < 4; i++) add('tree' + i, tree(i))
  add('flag', flag)
  add('shrub', shrub)
  add('white', white)
  add('water', water)
  add('trail', trail)
  for (const [name, tile] of Object.entries(village)) add('village.' + name, tile)
  for (const [name, tile] of Object.entries(ground)) add('ground.' + name, tile)
  return regions
}
