import { halfLength, halfWidth } from '../vehicles/Contacts.js'
import { doorstep, doorOpen, strideLength } from '../vehicles/Driver.js'
import { step } from '../vehicles/Physics.js'
import { clamp, height } from '../world/Layout.js'

const { sin, cos, atan2, hypot, abs } = Math
const duration = 2.65
export const stopped = (s) => hypot(s.speed, s.side, s.omega * halfLength) < 0.5
const distance = (a, b) => hypot(b.x - a.x, b.z - a.z)
const angle = (d) => atan2(sin(d), cos(d))
function local(s, right, rear) {
  return {
    x: s.x + right * cos(s.yaw) - rear * sin(s.yaw),
    z: s.z + right * sin(s.yaw) + rear * cos(s.yaw),
  }
}
function overlaps(x, z, vehicle, padding) {
  const dx = x - vehicle.x, dz = z - vehicle.z
  if (abs(dx) > 7 || abs(dz) > 7) return false
  const c = cos(vehicle.yaw), a = sin(vehicle.yaw)
  return abs(dx * c + dz * a) < (vehicle.width ? vehicle.width / 2 : halfWidth) + padding &&
    abs(dz * c - dx * a) < (vehicle.length ? vehicle.length / 2 : halfLength) + padding
}
function clear(x, z, world, traffic) {
  // Ground obstacles include the guardrails at the edge of elevated streets.
  if (world.blocked(x, -Infinity, z)) return false
  for (const car of traffic) if (overlaps(x, z, car, 0.32)) return false
  return true
}
export function doorClear(s, world, traffic) {
  // Cover the door's swing as well as the place where both feet will land.
  for (const right of [1.27, 1.66, 2.04]) {
    for (const rear of [-0.69, -0.27, 0.15, 0.57, 0.96]) {
      const { x, z } = local(s, right, rear)
      if (!clear(x, z, world, traffic) || abs(height(x, z) - height(s.x, s.z)) > 0.45) return false
    }
  }
  return true
}
function walkable(x, z, s, world, traffic) {
  return !overlaps(x, z, s, 0.29) && clear(x, z, world, traffic)
}
// A short route around either bumper lets the player approach from either side.
function approach(walker, s, world, traffic) {
  const end = local(s, doorstep.x, doorstep.z)
  const routes = [[end]]
  for (const rear of [-2.84, 2.84]) {
    const corner = local(s, 1.52, rear)
    routes.push([corner, end], [local(s, -1.52, rear), corner, end])
  }
  let shortest = Infinity, best
  for (const path of routes) {
    let from = walker, length = 0
    for (const to of path) {
      const n = Math.max(1, Math.ceil(distance(from, to) / 0.09))
      for (let j = 1; j <= n; j++) {
        const x = from.x + (to.x - from.x) * j / n, z = from.z + (to.z - from.z) * j / n
        if (!walkable(x, z, s, world, traffic)) {
          length = Infinity
          break
        }
      }
      length += distance(from, to)
      if (length >= shortest) break
      from = to
    }
    if (length < shortest) {
      shortest = length
      best = path
    }
  }
  return best
}

export class Walker {
  phase = 'exit'
  progress = 0
  door = 0
  time = 0
  speed = 0
  pace = 0
  stride = 0
  close = false
  pitch = 0
  constructor(s) {
    Object.assign(this, local(s, doorstep.x, doorstep.z))
    this.yaw = s.yaw + doorstep.yaw
    this.view = s.yaw
    // Keep the parked pose, wheel angle and dents, even on a grade.
    Object.assign(s, { speed: 0, side: 0, omega: 0, throttle: 0, ax: 0, steerRate: 0,
      shift: 0, reversing: false, reverseHold: 0, gear: 1, brake: 0, scrape: 0, slip: 0, impact: 0 })
  }
  nearby(s) {
    return distance(this, s) < 4.25
  }
  enter(s, world, traffic) {
    if (this.phase !== 'foot') return
    if (this.path) {
      this.path = null
      return
    }
    if (!this.nearby(s)) return 'Move closer to your car'
    if (!doorClear(s, world, traffic)) return 'Driver’s door blocked · Wait for a gap'
    this.path = approach(this, s, world, traffic)
    if (!this.path) return 'Walk around to the driver’s door'
  }
  tick(s, input, world, traffic, sound, ui) {
    this.time += step
    if (s.collision) s.collision.age += step
    for (const key of ['pitch', 'roll', 'heave', 'bounce']) s[key] *= 1 - 9 * step
    s.rpm += (850 - s.rpm) * 12 * step
    if (this.phase === 'foot') {
      this.walk(s, input, world, traffic, sound, ui)
      return true
    }
    const previous = this.progress
    this.progress = Math.min(1, previous + step / duration)
    this.door = doorOpen(this.phase, this.progress)
    const opening = this.phase === 'exit' ? 0.08 : 0.06
    const closing = this.phase === 'exit' ? 0.94 : 0.92
    if (previous < opening && this.progress >= opening) sound.door(false)
    if (previous < closing && this.progress >= closing) sound.door(true)
    if (this.progress < 1) return true
    if (this.phase === 'enter') return false
    this.phase = 'foot'
    return true
  }
  walk(s, input, world, traffic, sound, ui) {
    const target = this.path?.[0]
    let heading, pace
    if (target) {
      const d = distance(this, target)
      if (d < 0.012) {
        this.x = target.x
        this.z = target.z
        if (this.path.length > 1) {
          this.path.shift()
          return
        }
        const turn = angle(s.yaw + doorstep.yaw - this.yaw)
        this.yaw += clamp(turn, -step * 9, step * 9)
        this.speed = Math.max(0, this.speed - 10 * step)
        this.pace = this.speed
        if (abs(turn) < 0.03 && !this.speed) {
          this.path = null
          if (!doorClear(s, world, traffic)) return ui.note('Driver’s door blocked · Wait for a gap')
          this.phase = 'enter'
          this.progress = 0
        }
        return
      }
      heading = atan2(target.x - this.x, this.z - target.z)
      pace = Math.min(2.2, Math.sqrt(13 * d))
    } else {
      this.view += (input.lookX || 0) * step * 2.8
      this.pitch = clamp(this.pitch + (input.lookY || 0) * step * 1.5, -0.24, 0.8)
      const forward = input.forward ?? ((input.gas || 0) - (input.stop || 0)), right = input.turn || 0
      const effort = Math.min(1, hypot(forward, right))
      heading = effort ? this.view + atan2(right, forward) : this.yaw
      pace = effort * (input.hand ? 4.8 : 1.75)
    }
    const turn = angle(heading - this.yaw)
    this.yaw += clamp(turn, -step * 10, step * 10)
    // Keep acceleration separate from the distance covered while sliding against a wall.
    this.pace += clamp(pace - this.pace, -step * 15, step * 9)
    let travel = this.pace * step * Math.max(0, cos(turn))
    if (target) travel = Math.min(travel, distance(this, target))
    const dx = sin(heading) * travel, dz = -cos(heading) * travel
    const open = (x, z) => walkable(x, z, s, world, traffic)
    let x = this.x + dx, z = this.z + dz
    if (!open(x, z)) {
      if (target) {
        this.path = null
        this.pace = this.speed = 0
        return ui.note('Path blocked · Try again when clear')
      }
      // Slide along the side of a rotated car, or along a world-aligned wall.
      if (overlaps(x, z, s, 0.29)) {
        const c = cos(s.yaw), a = sin(s.yaw), side = c * dx + a * dz
        if (open(x - c * side, z - a * side)) {
          x -= c * side
          z -= a * side
        } else {
          x = this.x + c * side
          z = this.z + a * side
        }
      } else if (open(x, this.z)) z = this.z
      else x = this.x
      if (!open(x, z)) {
        x = this.x
        z = this.z
      }
    }
    const moved = hypot(x - this.x, z - this.z)
    this.x = x
    this.z = z
    this.speed = moved / step
    const before = Math.floor(this.stride * 2)
    this.stride += moved / strideLength(this.speed)
    if (Math.floor(this.stride * 2) !== before) sound.footstep(this.speed)
  }
}
