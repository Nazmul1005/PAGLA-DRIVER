import { defaults } from '../core/Input.js'
import { cars } from '../vehicles/Cars.js'
const slot = 'shuto-eden.1'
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
  place: [4, 80, 0],
})
export function load() {
  let data
  try {
    data = JSON.parse(localStorage.getItem(slot))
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
export const landmarks = [
  [-880, 122, 'Glass Falls'],
  [-118, 240, 'The Underpass'],
  [320, 1520, 'Bluewater Pier'],
  [392, 320, 'Mirror Lake'],
  [1220, -320, 'Freight Junction'],
  [-320, -1120, 'Research Plaza'],
]
