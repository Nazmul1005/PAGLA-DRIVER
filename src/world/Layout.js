import { city, districts } from './Bangladesh.js'
export {districts} from './Bangladesh.js'
export function district(x, z) {
  const fringe = city.density < .5 ? 480 : 640
  if (z > (city.id==='barishal'?640:800)) return 3
  if (x > (city.id==='chattogram'?480:800)) return 1
  if (x < -fringe) return 2
  if (z < -fringe) return 4
  return 0
}
// The rural belts of the western side. These do not change the five named
// city districts; they describe the scenery that surrounds the road as the
// player drives out of the city into the countryside.
export const ZONE = {CITY: 0, RIVER: 1, COUNTRYSIDE: 2, SOUTH: 3, NORTH: 4, FARMLAND: 5, FOREST: 6}
export function sceneryZone(x, z) {
  const fringe = city.density < .5 ? 480 : 640
  if (x < -fringe) {
    const west = -x
    // The belts run outward from the city: grazing country first, then the
    // forest, then the worked farmland on the far side of the trees. The
    // belts are sized against the edge of the world so that each one is a
    // landscape in its own right rather than a strip of scenery.
    if (west > fringe + 760) return ZONE.FARMLAND
    if (west > fringe + 560) return ZONE.FOREST
    return ZONE.COUNTRYSIDE
  }
  return district(x, z)
}
// A readable name for the zone under a point. The rural belts get their own
// names so the compass can say where the player is driving.
export function zoneName(x, z) {
  const d = sceneryZone(x, z)
  if (d === ZONE.FARMLAND) return 'Farmland'
  if (d === ZONE.FOREST) return 'Forest belt'
  if (d === ZONE.COUNTRYSIDE) return 'Countryside'
  return districts[d]
}
export const grid = (v) => Math.round(v / 160) * 160
export const gap = (v) => Math.abs(v - grid(v))
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const mix = (a, b, f) => a + (b - a) * f
export const parkingLot = (x, z) => x < -16 && x > -144 && z > 176 && z < 304
// The rural belts are reached by narrow lanes rather than the wide city
// streets, so the road ribbon tapers as it leaves the built-up area.
export const rural = (x, z) => {
  const zone = sceneryZone(x, z)
  return zone === ZONE.COUNTRYSIDE || zone === ZONE.FARMLAND || zone === ZONE.FOREST
}
// Half width of the carriageway. City streets are thirty-two metres across,
// the country lanes are twenty-two, so they read as cart tracks without
// becoming too narrow to drive.
export const roadHalf = (x, z) => (rural(x, z) ? 11 : 16)
export const ringRoad = (line) => Math.abs(line) === 640
// The countryside is not laid out on a city grid. A country lane runs where
// it serves a village or carries a through route, and the fields between are
// unbroken. The decision is stable for a given street so the lanes always
// meet at their junctions.
// The line is the street's own coordinate and the along value is a point on
// it, so the same street is judged the same way wherever it is measured.
export const countryLane = (line, along) => {
  // The main north-south and east-west routes cross the whole belt.
  if (Math.abs(line) % 640 === 0) return true
  // A lane that runs beside a village is always laid.
  if (villageNear(along, line, 220)) return true
  // Otherwise only a share of the lanes are, which breaks up the grid. The
  // share is stable for a block, so a lane runs for a stretch and then
  // stops, and it always meets the lanes that cross it.
  const seed = Math.round(line / 160) * 73856093 ^ (Math.round(along / 160) * 19349663)
  const pick = ((seed >>> 0) % 1000) / 1000
  return pick < 0.34
}
// The distance to the nearest village centre, used to keep the lanes that
// serve the settlements.
const villageNear = (x, z, reach) => {
  const cx = Math.round((x + 240) / 480) * 480 - 240,
    cz = Math.round((z + 240) / 480) * 480 - 240
  const fx = (x - cx) / 480,
    fz = (z - cz) / 480
  if (fx < 0) return false
  const ox = (fx / 0.5) * 320 - 160,
    oz = (fz - 0.5) * 300
  const d = Math.hypot(x - (cx + ox), z - (cz + oz))
  return d <= reach
}
// True when the street itself is a raised flyover. The western arc of the
// ring is the ground level road out to the villages, so it is not one. The
// rest of the ring stays a flyover over the built-up area.
export const streetElevated = (line, alongX) => ringRoad(line)
export function height(x, z) {
  // Elevated roads and ramps are confined to street corridors. Forest and depot lots stay level.
  // The raised ring is a city structure. Where it would run out into the
  // rural belts it settles back to the ground, so the countryside is not
  // overlooked by a flyover on stilts.
  const fringe = city.density < .5 ? 480 : 640
  const raisedX = Math.abs(Math.abs(x) - 640)
  const raisedZ = Math.abs(z) > fringe + 520 ? Infinity : Math.abs(Math.abs(z) - 640)
  const d = gap(x) > 16 && gap(z) > 16 ? Infinity : Math.min(raisedX, raisedZ)
  const f = clamp((d - 16) / 112, 0, 1)
  if (parkingLot(x, z)) return -5 * clamp((-16 - x) / 45, 0, 1)
  const rise = city.id==='chattogram' ? 12 : 3 + 5 * city.density
  // The west approach is the road out to the villages, so the flyover lands
  // before the city gives way to the country. The falloff is graded, so the
  // junction where the ring turns its corner stays level with the road that
  // climbs onto it.
  // The taper is smooth, so the road does not step as it lands. It completes
  // at the western corner of the ring, so the corner itself stays level.
  const t = clamp((-160 - x) / 440, 0, 1)
  const west = t * t * (3 - 2 * t)
  return rise * (1 - f * f * (3 - 2 * f)) * (1 - west)
}
export const tunnel = (x, z) => Math.abs(x) < 12 && z > 980 && z < 1100
export const parking = (x, z) => x < -60 && parkingLot(x, z)
export function surface(x, z) {
  // The driving surface is the marked lane: eleven metres either side of the
  // centre line. The country lane is narrower in the mesh, but the marked
  // band keeps its width so a cart track grips like a city street. The verge
  // beyond the line is loose ground and gives less grip.
  const dx = gap(x), dz = gap(z)
  if (Math.min(dx, dz) < 11 || parkingLot(x, z)) return 1
  // Junction corners follow the same quadratic curb as the painted intersection.
  // The curb stays inside the road ribbon, so a country crossroads is no wider
  // than the tracks that feed it.
  const half = roadHalf(x, z)
  if (dx <= half && dz <= half && Math.sqrt(Math.max(0, dx - 11)) + Math.sqrt(Math.max(0, dz - 11)) < Math.sqrt(87 / 32))
    return 1
  // The rural belts are grass. The forest floor sits lower and darker.
  const d = sceneryZone(x, z)
  if (d === ZONE.FOREST) return 0.42
  if (d >= ZONE.COUNTRYSIDE && d <= ZONE.FARMLAND) return 0.55
  return 0.77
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
