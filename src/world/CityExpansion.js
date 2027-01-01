import { city, metropolis } from './Bangladesh.js'
import { inCore } from './CityPlan.js'

const facade = (i, floors) => [i * 256, 1024 - floors * 64, 256, floors * 64]
const sign = i => [(i % 4) * 512, 1024 + Math.floor(i / 4) * 128, 512, 128]
const shop = i => [(i % 4) * 256, 1536 + Math.floor(i / 4) * 256, 256, 256]
const white = [1996, 1792, 45, 256]
const colors = [0xd1c5b0, 0xb9b8ac, 0xc4ad91, 0x9faeaa, 0xbba490]

// Reuse the published atlas, shop signs, windows and material instances.
// Buildings occupy lots along the actual curved street frontage, not tiles.
export function populateCity(owner, scene, solid, Batch) {
  const plan = metropolis(), chunks = new Map(), occupied = new Map()
  const bin = (x, z) => Math.floor(x / 64) + ',' + Math.floor(z / 64)
  function chunk(x, z) {
    const key = Math.floor(x / 400) + ',' + Math.floor(z / 400)
    if (!chunks.has(key)) chunks.set(key, { x: Math.floor(x / 400) * 400 + 200, z: Math.floor(z / 400) * 400 + 200, far: new Batch(), near: new Batch(), lit: new Batch(), trees: new Batch() })
    return chunks.get(key)
  }
  function clear(x, z, radius) {
    for (let i = Math.floor((x - radius - 40) / 64); i <= Math.floor((x + radius + 40) / 64); i++)
      for (let j = Math.floor((z - radius - 40) / 64); j <= Math.floor((z + radius + 40) / 64); j++)
        for (const p of occupied.get(i + ',' + j) || []) if (Math.hypot(p.x - x, p.z - z) < p.radius + radius + 3) return false
    return true
  }
  function occupy(x, z, radius) {
    const key = bin(x, z)
    if (!occupied.has(key)) occupied.set(key, [])
    occupied.get(key).push({ x, z, radius })
  }
  let buildings = 0, trees = 0
  for (const e of plan.additions) {
    for (let distance = 45; distance < e.length - 32; distance += 37 + plan.hash(e.id, distance, 19) * 23) {
      const p = plan.at(e, distance)
      for (const side of [-1, 1]) {
        const rand = salt => plan.hash(e.id + side * 211, Math.floor(distance), salt)
        const w = 12 + rand(1) * 17, d = 12 + rand(2) * 20
        const setback = e.width / 2 + 6 + d / 2
        const nx = -p.dz * side, nz = p.dx * side
        const x = p.x + nx * setback, z = p.z + nz * setback
        const radius = Math.hypot(w, d) / 2
        if (inCore(x, z, radius + 20) || !plan.inside(x, z, radius + 60) || plan.water(x, z)) continue
        const nearest = plan.nearest(x, z, radius + 36, true)
        if (nearest && nearest.distance < radius + nearest.edge.width / 2 + 3 || !clear(x, z, radius)) continue
        const c = chunk(x, z), green = rand(3) < 0.13
        if (green) {
          for (let i = 0; i < 4; i++) c.trees.plant(x + (rand(11 + i) - 0.5) * 26, z + (rand(20 + i) - 0.5) * 26, 8 + rand(30 + i) * 10, Math.floor(rand(40 + i) * 3), rand(50 + i) * Math.PI)
          occupy(x, z, radius); trees += 4
          continue
        }
        const urban = Math.max(0.25, 1 - Math.hypot(x, z) / 6000)
        const floors = Math.min(16, 2 + Math.floor(rand(4) * (3 + city.density * 16 * urban)))
        const h = floors * 3.35, style = Math.floor(rand(5) * 8), tint = colors[Math.floor(rand(6) * colors.length)]
        const yaw = Math.atan2(-nx, -nz)
        const frame = { x, z, c: Math.cos(yaw), s: Math.sin(yaw) }
        for (const batch of [c.far, c.near, c.lit]) batch.frame = frame
        c.far.box(0, h / 2, 0, w, h, d, 0xffffff, 0.98, facade(style, floors))
        c.far.box(0, h + 0.25, 0, w + 0.5, 0.5, d + 0.5, tint)
        c.far.box(-w * 0.23, h + 1.05, 0, Math.min(5, w * 0.4), 1.6, d * 0.32, 0x77756d)
        if (rand(7) > 0.3) c.near.drum(w * 0.25, h + 0.5, d * 0.2, 1.1, 1.8, 0x282d2c)
        // Setbacks and a rear wing give some lots an L-shaped footprint.
        if (rand(8) > 0.74) c.far.box(w * 0.15, h * 0.25, d * 0.28, w * 0.68, h * 0.5, d * 0.6, 0xffffff, 1, facade((style + 2) % 8, Math.max(1, Math.floor(floors / 2))))
        const store = Math.floor(rand(9) * 8), bays = Math.max(1, Math.floor(w / 8))
        for (let b = 0; b < bays; b++) {
          const a = (b + 0.5) * w / bays - w / 2
          c.lit.quad(a, 1.45, d / 2 + 0.02, w / bays - 0.2, 2.9, 0, shop(store))
          c.lit.quad(a, 3.4, d / 2 + 0.035, w / bays - 0.2, 0.85, 0, sign(store))
        }
        c.near.box(0, 0.12, d / 2 + 1.1, w + 0.5, 0.24, 2.3, 0x999489)
        if (rand(10) > 0.5) for (let f = 2; f < Math.min(floors, 7); f++) {
          c.near.box(0, f * 3.35, d / 2 + 0.65, w * 0.62, 0.17, 1.4, tint)
          c.near.box(0, f * 3.35 + 0.6, d / 2 + 1.25, w * 0.62, 0.075, 0.06, 0x535e61)
        }
        for (const batch of [c.far, c.near, c.lit]) batch.frame = null
        solid(x, z, w, d, h + 0.5, yaw)
        occupy(x, z, radius); buildings++
      }
    }
    // Plant the verge at a separate rhythm, leaving junctions open.
    for (let distance = 35; distance < e.length - 30; distance += 53) {
      const p = plan.at(e, distance), side = plan.hash(e.id, distance) > 0.5 ? 1 : -1
      const offset = e.width / 2 + 4
      const x = p.x - p.dz * offset * side, z = p.z + p.dx * offset * side
      if (inCore(x, z, 24) || plan.water(x, z) || !plan.inside(x, z, 35)) continue
      const other = plan.nearest(x, z, 35, true)
      if (other && other.distance < other.edge.width / 2 + 2) continue
      chunk(x, z).trees.plant(x, z, 8 + plan.hash(x, z, 12) * 10, city.id === 'chattogram' || city.id === 'barishal' ? 3 : 1, e.id)
      solid(x, z, 0.45, 0.45, 6); trees++
    }
  }
  for (const c of chunks.values()) {
    const block = { x: c.x, z: c.z }
    for (const [key, material] of [['far', owner.lit], ['near', owner.lit], ['lit', owner.signs], ['trees', owner.plants]]) {
      if (!c[key].idx.length) continue
      block[key] = c[key].build(scene, material, 'Metropolitan ' + key)
      block[key].receiveShadow = true
    }
    owner.blocks.push(block)
  }
  owner.expansion = { buildings, trees, chunks: chunks.size, roads: plan.additions.length, roadKm: plan.roadKm }
}
