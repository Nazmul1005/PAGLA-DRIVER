export const districts = [
  'Neon Downtown',
  'Industrial Sector',
  'Eden Forest',
  'Coastal Highway',
  'Technology District',
]
export function district(x, z) {
  return z > 800 ? 3 : x > 640 ? 1 : x < -640 ? 2 : z < -640 ? 4 : 0
}
export const grid = (v) => Math.round(v / 160) * 160
export const gap = (v) => Math.abs(v - grid(v))
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const mix = (a, b, f) => a + (b - a) * f
export function height(x, z) {
  // Elevated roads and ramps are confined to street corridors. Forest and depot lots stay level.
  const d =
    gap(x) > 16 && gap(z) > 16 ? Infinity : Math.min(Math.abs(Math.abs(x) - 640), Math.abs(Math.abs(z) - 640))
  const f = clamp((d - 16) / 112, 0, 1)
  if (x < -16 && x > -144 && z > 176 && z < 304) return -5 * clamp((-16 - x) / 45, 0, 1)
  return 8 * (1 - f * f * (3 - 2 * f))
}
export const tunnel = (x, z) => Math.abs(x) < 12 && z > 980 && z < 1100
export const parking = (x, z) => x < -60 && x > -144 && z > 176 && z < 304
export function surface(x, z) {
  return Math.min(gap(x), gap(z)) < 11 || parking(x, z) ? 1 : district(x, z) === 2 ? 0.55 : 0.77
}
export class Obstacles {
  bins = new Map()
  key(x, z) {
    return Math.floor(x / 40) * 1000 + Math.floor(z / 40)
  }
  add = (x, z, w, d, h = 12) => {
    const box = { l: x - w / 2, r: x + w / 2, t: z - d / 2, b: z + d / 2, h }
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
      (b) => y < b.h && x > b.l - 0.35 && x < b.r + 0.35 && z > b.t - 0.35 && z < b.b + 0.35,
    )
  }
}
const empty = []
