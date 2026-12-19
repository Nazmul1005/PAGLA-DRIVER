// Report how much built geometry sits in each scenery zone, so the city
// boundary can be checked against the layout rules.
import { Scene } from 'three/webgpu'
import { Obstacles, sceneryZone, zoneName } from '../src/world/Layout.js'
import { City } from '../src/world/City.js'

const ctx = new Proxy({ data: [] }, { get: (t, k) => t[k] ?? (() => ctx) })
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }

const scene = new Scene()
const city = new City(scene, new Obstacles().add)

const byZone = new Map()
for (const b of city.blocks) {
  const zone = zoneName(b.x, b.z)
  if (!byZone.has(zone)) byZone.set(zone, { blocks: 0, far: 0, near: 0, trees: 0 })
  const e = byZone.get(zone)
  e.blocks++
  e.far += b.far?.count ?? 0
  e.near += b.near?.count ?? 0
  e.trees += b.trees?.count ?? 0
}
console.log('zone        blocks  farVerts  nearVerts  treeVerts')
for (const [zone, e] of [...byZone].sort((a, b) => b[1].far - a[1].far))
  console.log(
    zone.padEnd(12),
    String(e.blocks).padStart(5),
    String(e.far).padStart(9),
    String(e.near).padStart(10),
    String(e.trees).padStart(10),
  )

// The x extent that still carries building geometry.
let westMost = null
for (const b of city.blocks)
  if ((b.far?.count ?? 0) > 0 && (westMost === null || b.x < westMost)) westMost = b.x
console.log('westernmost block with buildings:', westMost)

const built = city.blocks.filter((b) => (b.far?.count ?? 0) > 0)
const xs = built.map((b) => b.x)
console.log('built blocks:', built.length, 'x range', Math.min(...xs), '->', Math.max(...xs))
console.log('villages:', city.villages.length)
