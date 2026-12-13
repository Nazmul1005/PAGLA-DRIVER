import {city,divisions} from '../world/Bangladesh.js'
import { defaults } from '../core/Input.js'
import { cars } from '../vehicles/Cars.js'
const slot = 'pagla-driver.1'
const legacySlot = 'shuto-eden.1'
export const settings = () => ({
  quality: 1,
  resolution: 0,
  scale: 1,
  shadows: true,
  reflections: true,
  volume: 0.48,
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
export function load() {
  let data
  try {
    // Import on the next regular save and leave the old slot intact.
    data = JSON.parse(localStorage.getItem(slot) ?? localStorage.getItem(legacySlot))
  } catch {}
  const opt = { ...settings(), ...data?.opt, keys: { ...defaults, ...data?.opt?.keys } }
  const player = { ...profile(), ...data?.player }
  const reset = () => ({ player: profile(), opt: settings() })
  for (const [k, defaultValue] of Object.entries(settings()))
    if (k !== 'keys' && typeof opt[k] !== typeof defaultValue) return reset()
  if (
    ![0, 1, 2, 3, 4].includes(opt.cam) ||
    ![-1, 0, 1, 2, 3, 4, 5].includes(opt.weather) ||
    ![0, 1, 2].includes(opt.quality)
  )
    return reset()
  if (
    Object.values(opt.keys).some(
      (k) => typeof k !== 'string' || !/^(Key[A-Z]|Digit[0-9]|Space|Escape|Shift(Left|Right))$/.test(k),
    )
  )
    return reset()
  if (
    !Number.isInteger(player.index) ||
    !cars[player.index] ||
    !['level', 'place', 'found', 'colors', 'wins', 'owned'].every((k) => Array.isArray(player[k]))
  )
    return reset()
  if (
    player.place.length !== 3 ||
    !player.place.every(Number.isFinite) ||
    !Number.isFinite(player.credits) ||
    !player.best
  )
    return reset()
  if (
    cars.some((_, i) => ![0, 1, 2, 3].includes(player.level[i]) || !/^#[0-9a-f]{6}$/i.test(player.colors[i]))
  )
    return reset()
  if(!divisions.some(c=>c.id===player.division)) player.division='dhaka'
  if(!data?.player?.division) player.place=[-4,80,0]
  if(!player.visits || typeof player.visits!=='object' || Array.isArray(player.visits)) player.visits={}
  return { player, opt }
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
  const state=player.visits[destination]
  player.division=destination
  player.place=Array.isArray(state?.place) && state.place.length===3 && state.place.every(Number.isFinite) ? state.place : [-4,80,0]
  player.found=Array.isArray(state?.found) ? state.found : []
}
export const landmarks=[]
export function refreshLandmarks(){
  landmarks.splice(0,landmarks.length,
    [-960,120,city.districts[2]],[-118,240,'Underground parking'],[city.bridge,1370,city.river+' crossing'],
    [392,320,'Lakeside walk'],[1220,-320,city.districts[1]],[-320,-1120,city.districts[4]],[-4,-66,city.landmark])
}
refreshLandmarks()
