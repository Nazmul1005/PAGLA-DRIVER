import { city, metropolis } from './Bangladesh.js'
import { inCore } from './CityPlan.js'
export {districts} from './Bangladesh.js'
export function district(x, z) {
  const fringe = city.density < .5 ? 480 : 640
  return z > (city.id==='barishal'?640:800) ? 3 : x > (city.id==='chattogram'?480:800) ? 1 : x < -fringe ? 2 : z < -fringe ? 4 : 0
}
export const grid = (v) => Math.round(v / 160) * 160
export const gap = (v) => Math.abs(v - grid(v))
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const mix = (a, b, f) => a + (b - a) * f
export const parkingLot = (x, z) => x < -16 && x > -144 && z > 176 && z < 304
export function height(x, z) {
  const edge = Math.max(Math.abs(x), Math.abs(z))
  if (edge >= 1744) return 0
  // Elevated roads and ramps are confined to street corridors. Forest and depot lots stay level.
  const d =
    gap(x) > 16 && gap(z) > 16 ? Infinity : Math.min(Math.abs(Math.abs(x) - 640), Math.abs(Math.abs(z) - 640))
  const f = clamp((d - 16) / 112, 0, 1)
  if (parkingLot(x, z)) return -5 * clamp((-16 - x) / 45, 0, 1)
  const rise = city.id==='chattogram' ? 12 : 3 + 5 * city.density
  // Perimeter flyovers descend smoothly onto the metropolitan extensions.
  const ramp = clamp((1744 - edge) / 128, 0, 1)
  return rise * (1 - f * f * (3 - 2 * f)) * ramp * ramp * (3 - 2 * ramp)
}
export const tunnel = (x, z) => Math.abs(x) < 12 && z > 980 && z < 1100
export const parking = (x, z) => x < -60 && parkingLot(x, z)
export function surface(x, z) {
  if (!inCore(x, z, 16)) {
    const road = metropolis().nearest(x, z, 45, true)
    return road && road.distance < road.edge.width * 0.344 ? 1 : 0.55
  }
  // Every asphalt tile has 352 px of road on each side of center at 32 px/m.
  const dx = gap(x), dz = gap(z)
  if (Math.min(dx, dz) < 11 || parkingLot(x, z)) return 1
  // Junction corners follow the same quadratic curb as the painted intersection.
  if (dx <= 16 && dz <= 16 && Math.sqrt(dx - 11) + Math.sqrt(dz - 11) < Math.sqrt(87 / 32)) return 1
  return district(x, z) === 2 ? 0.55 : 0.77
}
export class Obstacles {
  bins = new Map()
  key(x, z) {
    return Math.floor(x / 40) * 1000 + Math.floor(z / 40)
  }
  add = (x, z, w, d, h = 12, yaw = 0) => {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw))
    const a = (w * c + d * s) / 2, b = (d * c + w * s) / 2
    const box = { l: x - a, r: x + a, t: z - b, b: z + b, h, x, z, w, d, yaw }
    for (let a = Math.floor((box.l - 4) / 40); a <= Math.floor((box.r + 4) / 40); a++)
      for (let b = Math.floor((box.t - 4) / 40); b <= Math.floor((box.b + 4) / 40); b++) {
        const k = a * 1000 + b
        if (!this.bins.has(k)) this.bins.set(k, [])
        this.bins.get(k).push(box)
      }
  }
  near(x, z) {
    return this.bins.get(this.key(x, z)) || empty
  }
  blocked(x, y, z) {
    return this.near(x, z).some(
      (b) => {
        if (y >= b.h) return false
        if (!b.yaw) return x > b.l - 0.35 && x < b.r + 0.35 && z > b.t - 0.35 && z < b.b + 0.35
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z
        return Math.abs(dx * c - dz * s) < b.w / 2 + 0.35 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.35
      },
    )
  }
}
const empty = []
