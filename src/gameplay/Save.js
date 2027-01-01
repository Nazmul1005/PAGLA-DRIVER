import {city,divisions} from '../world/Bangladesh.js'
import { MAP_RADIUS } from '../world/CityPlan.js'
import { events } from './Race.js'
import { defaults } from '../core/Input.js'
import { cars } from '../vehicles/Cars.js'
import { touchDevice } from '../core/Device.js'
const slot = 'pagla-driver.1'
const legacySlot = 'shuto-eden.1'
export const settings = () => ({
  quality: touchDevice() ? 0 : 1,
  resolution: 0,
  scale: 1,
  clarity: 0,
  shadows: !touchDevice(),
  reflections: !touchDevice(),
  volume: 0.48,
  music: 0.7,
  mouse: 1,
  cam: 0,
  fov: 60,
  weather: -1,
  hour: -1,
  keys: { ...defaults },
})
export const profile = () => ({
  started: false,
  credits: 1800,
  index: 0,
  owned: [0],
  level: cars.map(() => 0),
  colors: cars.map((c) => c.color),
  wins: [],
  best: {},
  found: [],
  place: [-4,80,0],
  division:city.id,
  visits:{},
})
// A damaged preference or city record should never wipe unrelated progress.
function preferences(saved) {
  const opt = settings()
  const choices = {
    quality: [0, 1, 2], clarity: [0, 1, 2], resolution: [0, 720, 1080, 1440], cam: [0, 1, 2, 3, 4],
    weather: [-1, 0, 1, 2, 3, 4, 5], hour: [-1, 6, 12, 18, 21],
    shadows: [false, true], reflections: [false, true],
  }
  for (const [key, values] of Object.entries(choices))
    if (values.includes(saved?.[key])) opt[key] = saved[key]
  const ranges = { scale: [0.5, 1.5], volume: [0, 1], music: [0, 1], previousVolume: [0.01, 1], mouse: [0.25, 2], fov: [48, 86] }
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const n = saved?.[key]
    if (Number.isFinite(n) && n >= min && n <= max) opt[key] = n
  }
  const keys = { ...defaults }
  for (const action of Object.keys(keys)) {
    const code = saved?.keys?.[action]
    if (typeof code === 'string' && /^(Key[A-Z]|Digit[0-9]|Space|Shift(Left|Right))$/.test(code))
      keys[action] = code
  }
  // Leave a previously assigned F key intact when upgrading an older save.
  if (!saved?.keys?.vehicle && Object.values(keys).filter(k => k === defaults.vehicle).length > 1) {
    keys.vehicle = Array.from('FXVQZITUPOLKJHNGMBY', c => 'Key' + c).find(k => !Object.values(keys).includes(k))
  }
  // A partial remap must not make another action unreachable.
  if (new Set(Object.values(keys)).size === Object.keys(keys).length) opt.keys = keys
  return opt
}
function indices(values, count) {
  if (!Array.isArray(values)) return []
  return [...new Set(values.filter((i) => Number.isInteger(i) && i >= 0 && i < count))]
}
function cityState(state) {
  const place = state?.place
  const valid = Array.isArray(place) && place.length === 3 && place.every(Number.isFinite) &&
    Math.abs(place[0]) < MAP_RADIUS && Math.abs(place[1]) < MAP_RADIUS
  return { place: valid ? place : [-4, 80, 0], found: indices(state?.found, landmarks.length) }
}
export function load() {
  let data
  try {
    // Import on the next regular save and leave the old slot intact.
    data = JSON.parse(localStorage.getItem(slot) ?? localStorage.getItem(legacySlot))
  } catch {}
  const saved = data?.player
  const player = profile()
  if (saved) {
    player.started = saved.started === true
    if (Number.isSafeInteger(saved.credits) && saved.credits >= 0) player.credits = saved.credits
    player.owned = indices(saved.owned, cars.length)
    if (!player.owned.includes(0)) player.owned.unshift(0)
    if (player.owned.includes(saved.index)) player.index = saved.index
    for (const i of player.owned) {
      const level = saved.level?.[i], color = saved.colors?.[i]
      if ([0, 1, 2, 3].includes(level)) player.level[i] = level
      if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) player.colors[i] = color
    }
    player.wins = indices(saved.wins, events.length)
    for (const i of player.wins) {
      const best = saved.best?.[i]
      if (Number.isFinite(best) && best > 0) player.best[i] = best
    }
    if (divisions.some(({id}) => id === saved.division)) {
      player.division = saved.division
      Object.assign(player, cityState(saved))
    } else player.found = indices(saved.found, landmarks.length)
    for (const {id} of divisions)
      if (saved.visits?.[id]) player.visits[id] = cityState(saved.visits[id])
  }
  return { player, opt: preferences(data?.opt) }
}
export function save(g) {
  const { player, opt, s } = g
  if (g.mode === 'drive' && !g.race) player.place = [s.x, s.z, s.yaw]
  try {
    localStorage.setItem(slot, JSON.stringify({ player, opt }))
    return true
  } catch {
    return false
  }
}
export function travel(player, destination) {
  if (!divisions.some(c=>c.id===destination) || player.division===destination) return
  player.visits[player.division]={place:player.place,found:player.found}
  player.division = destination
  Object.assign(player, cityState(player.visits[destination]))
}
export const landmarks=[]
export function refreshLandmarks(){
  landmarks.splice(0,landmarks.length,
    [-960,120,city.districts[2]],[-118,240,'Underground parking'],[city.bridge,1370,city.river+' crossing'],
    [392,320,'Lakeside walk'],[1220,-320,city.districts[1]],[-320,-1120,city.districts[4]],[-4,-66,city.landmark])
}
refreshLandmarks()
