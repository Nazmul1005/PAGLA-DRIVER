import { clamp } from '../world/Layout.js'

// Half-extents in meters including the low front splitter and rear diffuser.
const width = 1.04, length = 2.34, radius = Math.hypot(width, length)
export { width as halfWidth, length as halfLength }
export const pedestrianRadius = 0.35
const edge = (u) => Math.abs(u) < 0.025 ? 0 : Math.sign(u)

// Distance from a point to the player's oriented footprint, used on arrival
// and to re-arm dialogue only after the car has left the walker.
export function pedestrianGap(s, person) {
  const a = Math.cos(s.yaw), b = Math.sin(s.yaw)
  const dx = person.x - s.x, dz = person.z - s.z
  const x = Math.max(0, Math.abs(dx * a + dz * b) - width)
  const z = Math.max(0, Math.abs(dz * a - dx * b) - length)
  return Math.hypot(x, z) - pedestrianRadius
}

// Sweep a circle past the car in chassis coordinates. At top speed the
// bumper travels farther than a walker's diameter in a single step.
export function resolvePedestrians(s, people, oldX, oldZ, oldYaw) {
  if (s.pedestrianContact && pedestrianGap(s, s.pedestrianContact) > 0.35) s.pedestrianContact = null
  if (!people.length) return
  const cos = Math.cos(oldYaw), sin = Math.sin(oldYaw)
  const a = Math.cos(s.yaw), b = Math.sin(s.yaw)
  for (const person of people) {
    const dx = person.x - s.x, dz = person.z - s.z
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue
    const x = (person.x - oldX) * cos + (person.z - oldZ) * sin
    const z = (person.z - oldZ) * cos - (person.x - oldX) * sin
    const vx = dx * a + dz * b - x, vz = dz * a - dx * b - z
    let t = 0
    // Advance to the nearest supporting plane. Repeat around rounded corners.
    for (let i = 0; i < 8 && t <= 1; i++) {
      const right = x + vx * t, rear = z + vz * t
      let nx = right - clamp(right, -width, width), nz = rear - clamp(rear, -length, length)
      let distance = Math.hypot(nx, nz)
      if (distance > 0) {
        nx /= distance
        nz /= distance
      } else {
        // An initial overlap (e.g. a change in crowd density) needs a way out.
        const side = Math.abs(right) - width, end = Math.abs(rear) - length
        if (side > end) nx = right < 0 ? -1 : 1
        else nz = rear < 0 ? -1 : 1
        distance = Math.max(side, end)
      }
      const approach = -(vx * nx + vz * nz), gap = distance - pedestrianRadius
      if (gap > 0.00001) {
        if (approach <= 0) break
        t += gap / approach
        continue
      }
      const depth = approach * (1 - t) - gap
      if (depth <= 0) break
      s.x -= (depth + 0.0001) * (nx * a - nz * b)
      s.z -= (depth + 0.0001) * (nx * b + nz * a)
      // Stop the closing motion, leaving the car free to slide or back off.
      // A pedestrian bump gets a small recoil without metal sparks or dents.
      const closing = s.side * nx - s.speed * nz
      const turn = s.omega * (right * nz - rear * nx)
      if (closing > 0) {
        const change = closing + Math.min(1.6, Math.max(0, closing - 2) * 0.09)
        s.side -= change * nx
        s.speed += change * nz
      }
      if (turn > 0) s.omega = 0
      const speed = closing + turn
      if (speed > 0.35 && person !== s.pedestrianContact) {
        s.pedestrianContact = person
        s.pedestrianHit = { person, change: speed }
        s.impact = Math.max(s.impact, speed)
        s.pitch = clamp(s.pitch + nz * Math.min(0.07, speed * 0.004), -0.105, 0.105)
        s.roll = clamp(s.roll - nx * Math.min(0.08, speed * 0.006), -0.145, 0.145)
      }
      break
    }
  }
  // A second corner can deflect the car back into the first walker. Keep
  // the last clear pose if there is no room for that sideways movement.
  if (s.pedestrianHit && people.length > 1 && people.some(p => pedestrianGap(s, p) < 0)) {
    s.x = oldX
    s.z = oldZ
    s.yaw = oldYaw
    s.speed = s.side = s.omega = 0
  }
}

// Check a recovered or returning car’s projected footprint against
// walls and the space each vehicle will sweep out over the next second.
export function recoveryClear(x, z, yaw, world, traffic) {
  const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw))
  const w = width * cos + length * sin + 0.25
  const l = length * cos + width * sin + 0.25
  for (const wall of world?.near(x, z) ?? []) {
    if (x + w > wall.l && x - w < wall.r && z + l > wall.t && z - l < wall.b) return false
  }
  for (const t of traffic) {
    const vx = t.vx || 0, vz = t.vz || 0
    const heading = t.yaw ?? Math.atan2(vx, -vz)
    const c = Math.abs(Math.cos(heading)), d = Math.abs(Math.sin(heading))
    const tw = (t.width ?? 2 * width) / 2, tl = (t.length ?? 2 * length) / 2
    const dx = w + c * tw + d * tl, dz = l + d * tw + c * tl
    if (x + dx >= t.x + Math.min(0, vx) && x - dx <= t.x + Math.max(0, vx) &&
        z + dz >= t.z + Math.min(0, vz) && z - dz <= t.z + Math.max(0, vz)) return false
  }
  return true
}

// Test the four separating axes of the two oriented rectangles. The right
// vector is (a,b) and the local rear vector is (-b,a). Match traffic and
// roadside obstacles to the same solver, using zero inverse mass for walls.
function contact(s, a, b, inertia, x, z, w, l, c, d, other) {
  const dx = s.x - x, dz = s.z - z
  let depth = Infinity, nx, nz, arm, reach
  for (let i = 0; i < 4; i++) {
    const u = [a, -b, c, -d][i], v = [b, a, d, c][i]
    const distance = dx * u + dz * v
    const radius = width * Math.abs(a * u + b * v) + length * Math.abs(a * v - b * u)
    const span = w * Math.abs(c * u + d * v) + l * Math.abs(c * v - d * u)
    const overlap = radius + span - Math.abs(distance)
    if (overlap <= 0) return
    if (overlap < depth) {
      const sign = distance < 0 ? -1 : 1
      nx = u * sign
      nz = v * sign
      depth = overlap
      arm = -radius
      reach = span
    }
  }
  // Separate even when inside a thin pole. Leave 0.1 mm for roundoff.
  s.x += nx * (depth + 0.0001)
  s.z += nz * (depth + 0.0001)

  // Project touching faces or corners onto the common tangent. The middle
  // of the shared patch is the pressure center and fixes the yaw lever.
  const across = a * nx + b * nz, back = a * nz - b * nx
  const acrossB = c * nx + d * nz, backB = c * nz - d * nx
  const lateral = dx * nz - dz * nx
  const center = -width * edge(across) * back + length * edge(back) * across
  const centerB = w * edge(acrossB) * backB - l * edge(backB) * acrossB - lateral
  const half = (edge(across) ? 0 : width) + (edge(back) ? 0 : length)
  const halfB = (edge(acrossB) ? 0 : w) + (edge(backB) ? 0 : l)
  const lever = (Math.max(center - half, centerB - halfB) + Math.min(center + half, centerB + halfB)) / 2
  const leverB = lever + lateral
  const vx = s.side * a + s.speed * b - (other?.vx || 0)
  const vz = s.side * b - s.speed * a - (other?.vz || 0)
  const spinB = other?.omega || 0
  const closing = -(vx * nx + vz * nz + s.omega * lever - spinB * leverB)
  if (closing <= 0) return
  const invA = 1 / s.spec.mass, invB = other ? 1 / (other.mass || 1350) : 0
  const invI = 1 / inertia, invJ = 3 * invB / (w * w + l * l)
  // Crush absorbs more of a fast impact. Solve the normal impulse first,
  // then cap sliding friction by the available normal force.
  const restitution = closing < 2 ? 0 : 0.21 / (1 + closing / 16)
  const j = (1 + restitution) * closing / (invA + invB + lever ** 2 * invI + leverB ** 2 * invJ)
  const slide = vz * nx - vx * nz + s.omega * arm - spinB * reach +
    j * (arm * lever * invI + reach * leverB * invJ)
  const grip = j * (other ? 0.24 : 0.32)
  const jt = clamp(-slide / (invA + invB + arm ** 2 * invI + reach ** 2 * invJ), -grip, grip)
  s.speed += (-j * back - jt * across) * invA
  s.side += (j * across - jt * back) * invA
  s.omega = clamp(s.omega + (lever * j + arm * jt) * invI, -5, 5)
  other?.hit?.((jt * nz - j * nx) * invB, (-j * nz - jt * nx) * invB, -(leverB * j + reach * jt) * invJ)

  const change = j * invA
  s.impact = Math.max(s.impact, change)
  s.scrape = Math.max(s.scrape, Math.min(1, Math.abs(slide) / 20, change * 6))
  if (change < 1.7) return
  const right = arm * across + lever * back, rear = arm * back - lever * across
  s.collision = { change, right, rear, age: 0 }
  const p = s.panels, crush = Math.min(1, ((change - 1.7) / 22) ** 1.4)
  const end = rear > 0 ? 'rear' : 'front', side = right > 0 ? 'right' : 'left'
  p[end] = Math.min(1, p[end] + crush * Math.max(Math.abs(back), (Math.abs(rear) - 1) * 0.35))
  p[side] = Math.min(1, p[side] + crush * Math.max(Math.abs(across), Math.abs(right) * 0.5))
  s.damage = Math.min(1, (p.front + p.rear + p.left + p.right) * 0.55)
  s.pitch = clamp(s.pitch - change * back * 0.004, -0.105, 0.105)
  s.roll = clamp(s.roll + change * across * 0.006, -0.145, 0.145)
  s.bounce = Math.min(1.3, s.bounce + change * 0.037)
}

export function resolveContacts(s, world, traffic, inertia, dt) {
  s.impact = Math.max(0, s.impact - 45 * dt)
  s.scrape = Math.max(0, s.scrape - 7 * dt)
  if (s.collision) s.collision.age += dt
  const a = Math.cos(s.yaw), b = Math.sin(s.yaw)
  for (const t of traffic) {
    const w = (t.width ?? 2 * width) / 2, l = (t.length ?? 2 * length) / 2
    if (Math.abs(s.x - t.x) > w + l + radius || Math.abs(s.z - t.z) > w + l + radius) continue
    const yaw = t.yaw ?? Math.atan2(t.vx, -t.vz)
    contact(s, a, b, inertia, t.x, t.z, w, l, Math.cos(yaw), Math.sin(yaw), t)
  }
  for (const wall of world.near(s.x, s.z)) {
    if (s.x < wall.l - radius || s.x > wall.r + radius || s.z < wall.t - radius || s.z > wall.b + radius) continue
    contact(s, a, b, inertia, (wall.l + wall.r) / 2, (wall.t + wall.b) / 2,
      wall.yaw ? wall.w / 2 : (wall.r - wall.l) / 2, wall.yaw ? wall.d / 2 : (wall.b - wall.t) / 2, Math.cos(wall.yaw || 0), -Math.sin(wall.yaw || 0))
  }
}
