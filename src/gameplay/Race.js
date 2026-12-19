import { city } from '../world/Bangladesh.js'
import { cars } from '../vehicles/Cars.js'
import { recoveryClear } from '../vehicles/Contacts.js'
import { clamp } from '../world/Layout.js'

// Keep start lines and finish lines on the same straight for lap events.
// Intermediate points are also gates, including each turn at an intersection.
export const events = [
  {
    get name(){return city.name+' Sprint'},
    type: 'Street race',
    reward: 1500,
    laps: 1,
    limit: 0,
    target: 0,
    points: [
      [0, 80],
      [0, -160],
      [0, -480],
      [320, -480],
      [640, -480],
    ],
  },
  {
    get name(){return 'Ring Road Loop'},
    type: 'Highway race',
    reward: 2200,
    laps: 2,
    limit: 0,
    target: 0,
    points: [
      [-640, 0],
      [-640, -640],
      [0, -640],
      [640, -640],
      [640, 0],
      [640, 640],
      [0, 640],
      [-640, 640],
      [-640, 0],
    ],
  },
  {
    get name(){return city.river+' Rush'},
    type: 'Time trial',
    reward: 2800,
    laps: 1,
    limit: 110,
    target: 0,
    points: [
      [0, 720],
      [0, 1120],
      [0, 1440],
      [640, 1440],
      [1280, 1440],
      [1280, 800],
    ],
  },
  {
    get name(){return city.districts[1]+' Slide'},
    type: 'Drift challenge',
    reward: 3500,
    laps: 1,
    limit: 0,
    target: 600,
    points: [
      [800, 80],
      [800, -160],
      [1120, -160],
      [1120, 160],
      [1280, 160],
      [1280, 480],
      [960, 480],
      [960, 160],
      [800, 160],
      [800, 80],
    ],
  },
  {
    get name(){return city.districts[2]+' Run'},
    type: 'Checkpoint race',
    reward: 4500,
    laps: 1,
    limit: 145,
    target: 0,
    // The circuit stays on the city grid. The country lanes beyond the fringe
    // are too narrow to race on, and the ring road is a raised ramp. The long
    // legs are kept so the racing line has room to run.
    // Every leg follows a real carriageway: the road mesh only exists on the
    // multiples of 160, and the streets at x and z of 640 are the raised ring.
    points: [
      [-160, 480],
      [-480, 480],
      [-480, 0],
      [-160, 0],
      [-160, -1120],
      [0, -1120],
      [0, -800],
    ],
  },
  {
    get name(){return city.name+' Grand Tour'},
    type: 'Long distance',
    reward: 6000,
    laps: 1,
    limit: 0,
    target: 0,
    // The tour runs a lap of the whole built-up area, from the southern
    // boulevards round the city and back through the centre. The long legs
    // are held on flat avenues so the racing line has room. The tour avoids
    // the raised ring at 640 and stays on the streets that actually exist.
    points: [
      [320, -1120],
      [-160, -1120],
      [-480, -1120],
      [-480, -320],
      [-480, 480],
      [-320, 480],
      [-320, 1280],
      [960, 1280],
      [960, 800],
      [1440, 800],
      [1440, -160],
      [1440, -800],
      [800, -800],
      [800, 0],
      [320, 0],
      [0, 0],
    ],
  },
]
export const gateRadius = 15
const bend = 22
function route(points) {
  const path = []
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      dx = points[i][0] - x,
      dz = points[i][1] - z
    const size = Math.hypot(dx, dz)
    path.push({ x, z, dx: dx / size, dz: dz / size, size, start: length, end: length + size, corner: false })
    length += size
    if (i > 1) {
      const prev = path[i - 2]
      prev.corner = prev.dx * dx + prev.dz * dz === 0
    }
  }
  return path
}

// AI drivers use distance along the course. A quadratic arc over each corner
// keeps the steering tangent continuous and avoids clipping building corners.
function locate(r, path, length, total) {
  const local = r.distance >= total ? length : r.distance % length
  let i = 0
  while (i + 1 < path.length && path[i].end < local) i++
  const p = path[i]
  let { dx, dz } = p,
    x = p.x + dx * (local - p.start),
    z = p.z + dz * (local - p.start)
  const k =
    p.corner && p.end - local < bend ? i : i > 0 && path[i - 1].corner && local - p.start < bend ? i - 1 : -1
  if (k >= 0) {
    const a = path[k],
      b = path[k + 1],
      u = 0.5 + (local - a.end) / (2 * bend),
      v = 1 - u
    x = b.x + bend * (u * u * b.dx - v * v * a.dx)
    z = b.z + bend * (u * u * b.dz - v * v * a.dz)
    dx = v * a.dx + u * b.dx
    dz = v * a.dz + u * b.dz
    const mag = Math.hypot(dx, dz)
    dx /= mag
    dz /= mag
  }
  r.x = x - r.lane * dz
  r.z = z + r.lane * dx
  const oldYaw = r.yaw
  r.yaw = Math.atan2(dx, -dz)
  r.vx = dx * r.speed
  r.vz = dz * r.speed
  if (oldYaw != null) {
    const delta = r.yaw - oldYaw
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    r.steer = clamp(Math.atan((2.65 * turn) / Math.max(0.01, r.advance)), -0.48, 0.48)
    r.roll = r.steer * 0.14
  }
  // Braking distance for the next bend, even when a straight contains gates.
  let until = Infinity
  if (k >= 0) until = 0
  else
    for (let n = i; n < path.length; n++) {
      if (path[n].corner) {
        until = path[n].end - local - bend
        break
      }
    }
  r.allowed = Math.min(r.max, Math.sqrt(r.cornerSpeed ** 2 + 18 * Math.max(until, 0)))
}

export class Race {
  constructor(index, s) {
    this.index = index
    this.event = events[index]
    this.path = route(this.event.points)
    this.length = this.path.at(-1).end
    this.total = this.length * this.event.laps
    this.time = -3
    this.lap = 1
    this.next = 1
    this.position = 1
    this.score = 0
    this.drift = 0
    this.reward = 0
    this.finished = false
    this.won = false
    this.rivals = []
    const pace = [21, 48, 0, 0, 0, 51][index]
    if (pace)
      for (let i = 0; i < 3; i++) {
        const rival = {
          distance: -5 - i * 4,
          speed: 0,
          // Leave room for a stationary car on the centerline, including lap two.
          lane: [-5.5, 5.5, -2.75][i],
          mass: cars[i + 1].mass,
          hit(dvx, dvz) {
            // Rivals stay on their racing lines. Apply the impulse along the tangent.
            const dx = Math.sin(this.yaw), dz = -Math.cos(this.yaw)
            this.speed = clamp(this.speed + dx * dvx + dz * dvz, 0, this.max)
            this.vx = dx * this.speed
            this.vz = dz * this.speed
          },
          max: pace * (1 - i * 0.075),
          cornerSpeed: 11 - i * 0.6,
          acceleration: (index === 0 ? 5.5 : 8.6) - i * 0.42,
        }
        locate(rival, this.path, this.length, this.total)
        this.rivals.push(rival)
      }
    this.recover(s)
  }
  get point() {
    return this.event.points[this.next]
  }
  recover(s, world) {
    const p = this.path[this.next - 1]
    const yaw = Math.atan2(p.dx, -p.dz)
    // At a turn, the outside racing line can pass through the gate center.
    // Prefer the open side of the junction if a rival is approaching the bend.
    const prev = this.path[this.next - 2]
    const spots = [0, -9, 9, -4, 4].map((offset) => [p.x - p.dz * offset, p.z + p.dx * offset])
    if (prev?.corner && this.rivals.some((r) => Math.hypot(r.x - p.x, r.z - p.z) < 48)) {
      spots.unshift([p.x + (prev.dx - p.dx) * 8, p.z + (prev.dz - p.dz) * 8])
    }
    for (const [x, z] of spots) {
      if (!recoveryClear(x, z, yaw, world, this.rivals)) continue
      s.reset(x, z, yaw)
      return true
    }
    return false
  }
  tick(s, dt, input, world, wet, pedestrians) {
    if (this.finished) return
    const driving = this.time >= 0
    this.time += dt
    if (this.time < -1e-8) return
    if (this.time < 0) this.time = 0
    const { event, path } = this
    if (event.limit && this.time > event.limit) {
      this.finished = true
      return
    }
    for (const r of this.rivals) {
      if (r.distance >= this.total) continue
      // Brake for a slower car on this line. A sudden cut-in can still cause a crash.
      const dx = s.x - r.x, dz = s.z - r.z
      const sin = Math.sin(r.yaw), cos = Math.cos(r.yaw)
      const ahead = dx * sin - dz * cos
      let allowed = r.allowed
      if (ahead > 0 && Math.abs(dx * cos + dz * sin) < 2.15) {
        const lead = Math.max(0, s.speed * Math.cos(s.yaw - r.yaw))
        allowed = Math.min(allowed, Math.sqrt(lead ** 2 + 18 * Math.max(0, ahead - 6)))
      }
      r.brake = r.speed > allowed + 0.1 ? 1 : 0
      r.speed += clamp(allowed - r.speed, -10 * dt, r.acceleration * dt)
      r.advance = dt * r.speed
      r.distance += r.advance
      if (r.distance >= this.total) {
        r.distance = this.total
        r.speed = 0
        r.hit = null
      }
      locate(r, path, this.length, this.total)
    }
    // Resolve contact against the positions that will be drawn for this step.
    if (driving && input) s.tick(input, world, this.rivals, wet, pedestrians)
    if (event.target) {
      const angle = Math.atan2(Math.abs(s.side), Math.max(1, s.speed))
      if (s.speed > 7 && angle > 0.09 && s.impact < 2) {
        this.drift += dt * s.speed * Math.min(1, angle * 2.4) * 14
        this.score = Math.floor(this.drift)
      }
    }
    const p = path[this.next - 1],
      [x, z] = this.point
    const dist = Math.hypot(x - s.x, z - s.z)
    const progress = (this.lap - 1) * this.length + p.end - dist
    this.position = 1
    // Both players and rivals must enter the same circular finish gate.
    const finishing = this.lap === event.laps && this.next === path.length && dist <= gateRadius
    for (const r of this.rivals) {
      const finish = this.total - Math.sqrt(gateRadius ** 2 - r.lane ** 2)
      if (r.distance >= finish || (!finishing && r.distance > progress)) this.position++
    }
    if (dist > gateRadius) return
    if (this.next < path.length) this.next++
    else if (this.lap < event.laps) {
      this.lap++
      this.next = 1
    } else {
      this.finished = true
      this.won = this.position === 1 && this.score >= event.target
      this.reward = this.won ? event.reward : this.rivals.length ? Math.round(event.reward * 0.1) : 0
    }
  }
}
