import { clamp } from '../world/Layout.js'

// Half-extents in meters including the low front splitter and rear diffuser.
const width = 1.04, length = 2.34, radius = Math.hypot(width, length)
export { width as halfWidth, length as halfLength }
const edge = (u) => Math.abs(u) < 0.025 ? 0 : Math.sign(u)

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
      (wall.r - wall.l) / 2, (wall.b - wall.t) / 2, 1, 0)
  }
}
