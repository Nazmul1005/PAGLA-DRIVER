import * as T from 'three'
import { clamp, district, grid, height, rural } from './Layout.js'
import { avenue, city, streetOpen } from './Bangladesh.js'
import { halfLength, halfWidth, pedestrianGap } from '../vehicles/Contacts.js'

const { cos, sin, abs, PI } = Math
const mod = (x, y) => x - y * Math.floor(x / y)
const sides = [-1, 1]
const pearl = 0xd6e5ee,
  carbon = 0x122038,
  steel = 0x485470,
  glass = 0x122744
const ruby = 0xff194a,
  milk = 0xd7ffff

// Every visible actor contributes parts to the same small set of shared draws.
// The occupied prefix of each buffer is marked for upload each frame.
const origin = new T.Matrix4(),
  chest = new T.Matrix4(),
  upperArm = new T.Matrix4(),
  forearm = new T.Matrix4(),
  face = new T.Matrix4(),
  part = new T.Matrix4(),
  rot = new T.Euler(),
  tint = new T.Color()
function pose(matrix, x, y, z, yaw = 0, pitch = 0, bank = 0) {
  return matrix.makeRotationFromEuler(rot.set(pitch, yaw, bank, 'YXZ')).setPosition(x, y, z)
}
class Pool {
  constructor(scene, name, geometry, material, capacity) {
    this.mesh = new T.InstancedMesh(geometry, material, capacity)
    this.mesh.name = 'Life / ' + name
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.setColorAt(0, tint)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    scene.add(this.mesh)
  }
  put(color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, parent = origin) {
    const m = this.mesh,
      i = m.count
    if (i >= m.instanceMatrix.count) return
    pose(part, x, y, z, ry, rx, rz)
      .scale(scale.set(w, h, d))
      .premultiply(parent)
    m.setMatrixAt(i, part)
    m.setColorAt(i, tint.setHex(color))
    m.count++
  }
  flush() {
    const m = this.mesh
    m.visible = m.count > 0
    if (!m.visible) return
    for (const a of [m.instanceMatrix, m.instanceColor]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, m.count * a.itemSize)
      a.needsUpdate = true
    }
  }
}
const scale = new T.Vector3()

// Beveled shells for vehicle bodies and garment hems.
function shellGeometry() {
  const g = new T.CylinderGeometry(0.45, 0.53, 1, 8, 1, false, PI / 8)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      z = p.getZ(i)
    if (abs(x) < 0.25) x *= 1.75
    if (abs(z) < 0.25) z *= 1.75
    p.setXYZ(i, x, p.getY(i), z + (p.getY(i) > 0 ? 0.05 : 0))
  }
  g.computeVertexNormals()
  return g
}
const coats = [0x2f7191, 0x754e7b, 0xc57242, 0xcfa743, 0x8b3347, 0x283544, 0x25746e, 0xede2ce]
const cars = [pearl, steel, 0xe3a534, 0x3967ae, 0x0e8393, 0xb02442, carbon, 0x968fb8]
const faces = [0x945e49, 0xc9805f, 0xf4c197, 0x724233]

// A soft shadow stays under each actor in shade, rain and low quality modes.
function groundShade() {
  const size = 48, pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) * 2 / size - 1, y = (Math.floor(i / size) + 0.5) * 2 / size - 1
    pixels[i * 4 + 3] = 210 * Math.max(0, 1 - x ** 4 - y ** 4) ** 3
  }
  const map = new T.DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

function jacketGeometry() {
  const profile = [[0, 0], [0.47, 0.02], [0.41, 0.36], [0.48, 0.75], [0.49, 0.86], [0.36, 0.95], [0.19, 1], [0, 1]]
  return new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 10)
}
// Rounded ends overlap at the joints. The taper keeps the knee and wrist
// slimmer than the thigh and shoulder, even when a limb is fully extended.
function limbGeometry() {
  const profile = [[0, -0.57], [0.34, -0.52], [0.38, -0.39], [0.5, 0.2], [0.48, 0.43], [0.36, 0.53], [0, 0.58]]
  return new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 8)
}

// A soft flared hem with subtle pleats, wide enough for the return stride.
function wrapGeometry() {
  const profile = [[0, 0], [0.5, 0], [0.468, 0.2], [0.37, 0.56], [0.31, 0.91], [0.307, 0.996], [0, 1]]
  const g = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 32)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const fold = 1 + 0.048 * cos(Math.floor(i / profile.length) * PI / 2) * (1 - p.getY(i))
    p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold * (1 - 0.34 * p.getY(i)))
  }
  g.computeVertexNormals()
  return g
}

// Blend into a passing line over the last couple of strides. Use the projected
// width of the parked car so a diagonally parked vehicle gets enough room.
function pass(a, b, axis, obstacle, side, length, narrow, curb) {
  if (!obstacle) return a
  const across = abs(axis ? sin(obstacle.yaw) : cos(obstacle.yaw))
  const along = abs(axis ? cos(obstacle.yaw) : sin(obstacle.yaw))
  const lead = abs(b - (axis ? obstacle.x : obstacle.z)) - length * across - side * along
  if (lead >= 2.5) return a
  const offset = axis ? obstacle.z : obstacle.x
  const width = side * across + length * along + 0.39
  if (abs(a - offset) >= width) return a
  // The kerb is the road the walker is on, not the nearest grid line, which
  // can be the far side of the block.
  const sign = Math.sign(a - curb)
  const outer = (offset - curb) * sign + width
  const limit = narrow ? 12.5 : 15.6
  const target = (a - offset) * sign > 0 && outer < limit
    ? offset + sign * width : offset - sign * width
  const t = clamp(1 - lead / 2.5, 0, 1)
  // The pavement is bounded. A walker steps around a parked car, but never
  // past the lamp posts or the guardrail at the kerb.
  const moved = a + (target - a) * t * t * (3 - 2 * t)
  const bound = curb + sign * limit
  return sign > 0 ? Math.min(moved, bound) : Math.max(moved, bound)
}

const reactionDuration = 2.35
class Pedestrian {
  constructor(id, seed, time) {
    this.id = id
    this.seed = seed
    this.time = time
    this.pathTime = time
    this.hitTime = -Infinity
    this.facing = 0
  }
  react(time, x, z) {
    this.hitTime = time
    this.facing = Math.atan2(this.x - x, this.z - z)
  }
  walkTime(time) {
    // Pause the route and gait together, also when the car leaves the area
    // before the gesture finishes and only the renderer can see us.
    return this.pathTime + Math.max(0, time - Math.max(this.time, this.hitTime + reactionDuration))
  }
  advance(time, walkTime, x, z, player) {
    // Wait at a stopped car instead of pushing it along the sidewalk.
    const wait = time > this.time && time - this.time < 0.25 &&
      pedestrianGap(player, { x, z }) < 0 && pedestrianGap(player, this) >= 0
    if (!wait) {
      this.x = x
      this.z = z
      this.pathTime = walkTime
    }
    this.time = time
  }
}

// Leave 1.5 m between bumpers and plan for 6 m/s² of deceleration.
const followingSpeed = (lead, gap) => Math.sqrt(lead ** 2 + 12 * Math.max(0, gap - 1.5))
const fleet = {
  car: { mass: 1350, width: 2.08, length: 4.73 },
  bus: { mass: 10800, width: 2.6, length: 10.56 },
  cng: { mass: 510, width: 1.42, length: 2.86 },
  rickshaw: { mass: 210, width: 1.28, length: 2.74 },
}
// Keep impact velocity and displacement attached to the vehicle's route, even
// as it moves between spatial bins. Damped steering returns it to the lane.
class TrafficBody {
  constructor(kind, seed, x, z, axis, dir, speed, time) {
    Object.assign(this, fleet[kind], { kind, seed, x, z, speed, time, cruise: speed })
    this.dirX = axis ? dir : 0
    this.dirZ = axis ? 0 : dir
    this.heading = this.yaw = axis ? (dir * PI) / 2 : dir === 1 ? PI : 0
    this.vx = this.dirX * speed
    this.vz = this.dirZ * speed
    this.omega = 0
    this.distance = speed * time
    this.dx = this.dz = this.spin = this.angle = this.ux = this.uz = 0
  }
  hit(dvx, dvz, spin = 0) {
    this.vx += dvx
    this.vz += dvz
    this.omega += spin
    this.ux = clamp(this.ux + dvx, -27, 27)
    this.uz = clamp(this.uz + dvz, -27, 27)
    this.spin = clamp(this.spin + spin, -6, 6)
  }
  advance(t, player, traffic, walker) {
    const dt = t - this.time
    if (dt <= 0) return
    this.time = t
    const { dirX, dirZ } = this
    let allowed = this.cruise, clearance = Infinity
    if (player) {
      // Project the player's footprint and velocity onto this lane, including turns.
      const dx = player.x - this.x, dz = player.z - this.z
      const ahead = dx * dirX + dz * dirZ
      const along = cos(player.yaw - this.heading), across = sin(player.yaw - this.heading)
      const extent = halfWidth * abs(along) + halfLength * abs(across)
      if (ahead > 0 && abs(dx * dirZ - dz * dirX) < extent + this.width / 2 + 0.1) {
        const gap = ahead - this.length / 2 - halfLength * abs(along) - halfWidth * abs(across)
        const lead = Math.max(0, player.speed * along - player.side * across)
        allowed = Math.min(allowed, followingSpeed(lead, gap))
        if (walker) clearance = gap
      }
      if (walker) {
        // Project the pedestrian onto this lane. Reserve extra space for the
        // door while it swings, and anticipate somebody about to cross.
        const door = walker.phase !== 'foot'
        const wx = walker.x - this.x + (door ? 0.75 * sin(player.yaw) : 0)
        const wz = walker.z - this.z - (door ? 0.75 * cos(player.yaw) : 0)
        const front = wx * dirX + wz * dirZ - this.length / 2
        const lateral = wx * dirZ - wz * dirX
        const radius = door ? 1.24 : 0.42
        if (front > 0 && front < 36) {
          const cross = walker.speed * (sin(walker.yaw) * dirZ + cos(walker.yaw) * dirX)
          const margin = this.width / 2 + radius
          if (abs(lateral) < margin) clearance = Math.min(clearance, front - radius)
          if (abs(lateral) < margin || abs(lateral + cross * 0.8) < margin)
            allowed = Math.min(allowed, followingSpeed(0, front - radius))
        }
      }
      // A queue can extend into a junction. Yield to vehicles occupying it.
      for (const other of traffic.values()) {
        const x = other.x - this.x, z = other.z - this.z
        const distance = x * dirX + z * dirZ
        if (distance <= 0 || distance > 30) continue
        const crossing = dirX * other.dirX + dirZ * other.dirZ === 0
        const span = crossing ? other.length : other.width
        if (abs(x * dirZ - z * dirX) > (this.width + span) / 2) continue
        const gap = distance - (this.length + (crossing ? other.width : other.length)) / 2
        allowed = Math.min(allowed, followingSpeed(crossing ? 0 : other.speed, gap))
        if (walker && gap >= 0) clearance = Math.min(clearance, gap)
      }
    }
    this.braking = this.speed > allowed || allowed === 0
    this.speed += clamp(allowed - this.speed, -10 * dt, 4 * dt)
    // A late step off the curb can be inside the normal stopping distance.
    if (this.speed * dt >= clearance) this.speed = 0
    this.distance += this.speed * dt
    const vx = dirX * this.speed, vz = dirZ * this.speed
    const x = this.x - this.dx + vx * dt, z = this.z - this.dz + vz * dt
    // Exact critically damped spring update keeps the recoil frame-rate independent.
    const k = 2.75,
      f = Math.exp(-k * dt)
    const sx = this.ux + k * this.dx,
      sz = this.uz + k * this.dz,
      sa = this.spin + k * this.angle
    this.dx = (this.dx + sx * dt) * f
    this.dz = (this.dz + sz * dt) * f
    this.angle = (this.angle + sa * dt) * f
    this.ux = (this.ux - k * dt * sx) * f
    this.uz = (this.uz - k * dt * sz) * f
    this.spin = (this.spin - k * dt * sa) * f
    this.x = x + this.dx
    this.z = z + this.dz
    this.vx = vx + this.ux
    this.vz = vz + this.uz
    this.omega = this.spin
    this.yaw = this.heading + this.angle
  }
}

// Hand-painted panel and bus route boards are shared by all vehicles.
function panel(scene, bus) {
  if (typeof document === 'undefined') return
  const c = document.createElement('canvas')
  c.width = 512
  c.height = bus ? 96 : 256
  const g = c.getContext('2d')
  g.fillStyle = bus ? '#092f29' : '#f8be29'
  g.fillRect(0, 0, 512, c.height)
  g.textAlign = 'center'
  if (bus) {
    g.font = 'bold 64px Bangla, sans-serif'
    g.fillStyle = '#fff3bf'
    g.fillText(city.bn + ' পরিবহন', 256, 68, 490)
  } else {
    g.fillStyle = '#be1235'
    g.fillRect(9, 9, 494, 238)
    for (const x of [86, 426]) {
      g.save()
      g.translate(x, 117)
      for (let i = 0; i < 10; i++) {
        g.rotate(PI / 5)
        g.fillStyle = i % 2 ? '#ffd040' : '#70f5ea'
        g.beginPath()
        g.ellipse(0, 42, 10, 28, 0, 0, 2 * PI)
        g.fill()
      }
      g.fillStyle = '#052d4c'
      g.beginPath()
      g.arc(0, 0, 23, 0, 2 * PI)
      g.fill()
      g.restore()
    }
    g.fillStyle = '#17895b'
    g.fillRect(159, 30, 194, 112)
    g.fillStyle = '#fc213a'
    g.beginPath()
    g.arc(251, 86, 37, 0, PI * 2)
    g.fill()
    g.fillStyle = '#fffbc7'
    g.font = 'bold 64px Bangla, sans-serif'
    g.fillText(city.bn, 256, 220, 230)
    for (let i = 28; i < 502; i += 20) for (const y of [20, 236]) g.fillRect(i, y, 10, 6)
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return new Pool(
    scene,
    bus ? 'Route boards' : 'Rickshaw art',
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map }),
    96,
  )
}

export class Life {
  // Tracks the wetness already applied so the surface response only
  // touches the materials when the film actually changes.
  wet = -1
  constructor(scene, solid) {
    const paint = new T.MeshStandardMaterial({ roughness: 0.47, metalness: 0.2 })
    // Kept on the instance so the rain response can adjust the shared
    // bodywork and clothing materials.
    this.paint = paint
    this.lights = new T.MeshBasicMaterial({ toneMapped: false })
    const box = new T.BoxGeometry()
    const tint = new T.MeshStandardMaterial({ transparent: true, opacity: 0.31, depthWrite: false, roughness: 0.18 })
    this.window = new Pool(scene, 'Windows', box, tint, 240)
    this.box = new Pool(scene, 'Bodywork', box, paint, 2400)
    this.lamp = new Pool(scene, 'Running lights', box, this.lights, 800)
    this.shell = new Pool(scene, 'Fairings', shellGeometry(), paint, 950)
    this.round = new Pool(scene, 'Wheels', new T.CylinderGeometry(0.5, 0.5, 1, 16), paint, 760)
    this.rim = new Pool(scene, 'Cycle tires', new T.TorusGeometry(0.46, 0.042, 5, 16), paint, 288)
    const cloth = new T.MeshStandardMaterial({ roughness: 0.94 })
    this.cloth = cloth
    this.jacket = new Pool(scene, 'Clothing', jacketGeometry(), cloth, 240)
    this.limb = new Pool(scene, 'Sleeves and legs', limbGeometry(), cloth, 780)
    this.wrap = new Pool(scene, 'Draped cloth', wrapGeometry(), cloth, 144)
    this.figure = new Pool(scene, 'Heads and limbs', new T.SphereGeometry(0.5, 8, 6), cloth, 1300)
    this.shade = new Pool(scene, 'Contact shadows', new T.PlaneGeometry(), groundShade(), 240)
    for (const p of [this.shell, this.box, this.jacket, this.figure, this.limb, this.wrap, this.round]) {
      p.mesh.castShadow = p.mesh.receiveShadow = true
    }
    this.sign = panel(scene, true)
    this.art = panel(scene, false)
    this.pools = [this.box, this.lamp, this.shell, this.round, this.rim, this.jacket, this.limb,
      this.figure, this.wrap, this.shade, this.window, this.sign, this.art].filter(Boolean)
    this.traffic = []
    this.pedestrians = []
    this.walkers = new Map()
    this.bodies = new Map()
    this.scheduled = new Set()
    this.train = null
    if (city.id !== 'dhaka') return
    this.train = { x: 0, z: -320 }
    this.rail = new Pool(scene, 'Viaduct', box, paint, 220)
    pose(origin, 0, 0, -320)
    this.rail.put(carbon, 0, 15, 0, 3280, 1.2, 9)
    for (const s of sides) {
      this.rail.put(steel, 0, 15.6, 4.45 * s, 3280, 0.6, 0.2)
      this.rail.put(pearl, 0, 15.65, 2.15 * s, 3280, 0.5, 2)
    }
    for (let i = -1560; i < 1600; i += 80) {
      this.rail.put(steel, i, 14, 0, 2.5, 1, 28)
      for (const s of sides) {
        solid?.(i, -320 + 13.5 * s, 1.8, 1.25, 14)
        this.rail.put(steel, i, 7, 13.5 * s, 1.8, 14, 1.25)
        this.rail.put(steel, i, 12.25, 11.7 * s, 1.3, 5, 0.85, s * 0.78)
      }
    }
    this.rail.flush()
  }
  update(x, z, t, night = 0, quality = 1, traffic = true, walker = null, wet = 0) {
    this.x = x
    this.z = z
    this.t = t
    this.q = quality
    this.walkerPlayer = walker
    if (!walker) this.parked = null
    this.lights.color.setScalar(1.25 + 1.3 * night)
    // Rain darkens clothing and slicks the bodywork of every road user.
    if (this.wet !== wet) {
      this.wet = wet
      this.paint.roughness = 0.47 * (1 - wet * 0.42)
      this.paint.envMapIntensity = 1 + wet * 0.85
      this.cloth.roughness = 0.94 * (1 - wet * 0.34)
      this.cloth.envMapIntensity = 1 + wet * 0.4
    }
    for (const p of this.pools) p.mesh.count = 0
    this.traffic.length = 0
    if (traffic) this.cars()
    else {
      this.bodies.clear()
      this.scheduled.clear()
    }
    if (this.train) this.trains()
    this.birds()
    this.crowds()
    for (const p of this.pools) p.flush()
  }
  tickTraffic(player, time, walker = null) {
    this.parked = walker ? player : null
    for (const c of this.bodies.values()) c.advance(time, player, this.bodies, walker)
  }
  // Left-hand traffic. Motor traffic crosses a block in one signal cycle,
  // pedal rickshaws use three. Cross streets enter junctions half a cycle later.
  cars() {
    const { x, z, t, q } = this
    const radius = 164 + 46 * q,
      near = 64 + 22 * q
    // Skip new arrivals on blocked lanes so a long stop cannot exhaust the
    // instance buffers. Each scheduled arrival gets only one chance to spawn.
    const blocked = new Set(), scheduled = new Set()
    for (const c of this.bodies.values()) if (c.speed === 0) blocked.add(c.lane)
    for (let axis = 0; axis < 2; axis++) {
      const cross = axis ? z : x,
        along = axis ? x : z
      for (let k = grid(cross) - 320; k <= grid(cross) + 320; k += 160) {
        if (abs(k) > 1440 || (axis && k > 960) || abs(k - cross) > radius + 9) continue
        const wide = avenue(k),
          high = abs(k) === 640
        for (const dir of sides)
          for (let lane = 0; lane <= (wide && !high ? 1 : 0); lane++) {
            if (!axis && k === 0 && dir === -1 && !lane) continue // Keep launch lane clear.
            const speed = lane ? 4 : 12
            const line = k + dir * (axis ? -1 : 1) * (lane ? 8 : 3)
            const offset = dir * speed * (t + (axis * 80) / 12)
            const spacing = lane ? 160 / 3 : 160
            const start = Math.ceil((along - radius - offset) / spacing)
            for (let i = start; i * spacing + offset <= along + radius; i++) {
              const a = i * spacing + offset,
                px = axis ? a : line,
                pz = axis ? line : a
              if ((px - x) ** 2 + (pz - z) ** 2 > radius ** 2 || abs(px) > 1590 || pz > 980 || pz < -1590)
                continue
              // The country lanes are cart tracks, not bus routes. City traffic
              // keeps to the built-up streets so the countryside stays quiet.
              if (rural(px, pz)) continue
              const block = Math.floor(a / 160) * 160
              if (!streetOpen(axis ? block : k, axis ? k : block, !!axis)) continue
              const seed = i * 71 + (k / 160) * 37 + dir * 19 + axis * 13 + city.seed
              if (lane && mod(seed, 3) !== 0 && !(city.density > 0.75 && mod(seed, 3) === 1)) continue
              if (!lane && k !== 0 && mod(seed, 11) > 6 + city.density * 5) continue
              const laneId = (k / 160) * 32 + dir * 8 + axis * 2 + lane
              const key = i * 1000 + laneId
              scheduled.add(key)
              if (blocked.has(laneId) || this.scheduled.has(key) || this.bodies.has(key)) continue
              // The parked car can be far outside the actor pool while on foot.
              // Leave it room to reappear when walking back into its district.
              if (this.parked && Math.hypot(px - this.parked.x, pz - this.parked.z) < 10) continue
              const id = mod(seed, 8)
              const kind = lane ? 'rickshaw' : wide && id < 2 ? 'bus' : !high && id < 5 ? 'cng' : 'car'
              const c = new TrafficBody(kind, seed, px, pz, axis, dir, speed, t)
              c.lane = laneId
              this.bodies.set(key, c)
            }
          }
      }
    }
    this.scheduled = scheduled
    // The periodic schedule spawns vehicles. Keep stopped cars at their actual
    // positions even after their scheduled positions leave the visible area.
    for (const [key, c] of this.bodies) {
      c.advance(t)
      const d2 = (c.x - x) ** 2 + (c.z - z) ** 2
      if (d2 > radius ** 2 || abs(c.x) > 1590 || c.z > 980 || c.z < -1590) {
        this.bodies.delete(key)
        continue
      }
      if (d2 < 80 * 80) this.traffic.push(c)
      const { dirX, dirZ } = c
      const slope = (height(c.x + dirX, c.z + dirZ) - height(c.x - dirX, c.z - dirZ)) / 2
      pose(origin, c.x, 0.012 + height(c.x, c.z), c.z, -c.yaw, slope)
      const close = d2 < near ** 2
      if (close) this.shade.put(0xffffff, 0, 0.022, 0, c.width * 1.48, c.length * 1.36, 1, -PI / 2)
      this.tail = c.braking ? 0xff8792 : ruby
      const cabin = d2 < 32 ** 2
      if (c.kind === 'rickshaw') this.rickshaw(c.seed, close, cabin, c.distance)
      else if (c.kind === 'bus') this.bus(c.seed, close, cabin)
      else if (c.kind === 'cng') this.cng(c.seed, close, cabin)
      else this.sedan(c.seed, close, cabin)
    }
  }
  motorist(id, x, y, z, bars = false) {
    const top = coats[id & 7], skin = faces[(id >> 2) & 3]
    this.box.put(carbon, x, y - 0.32, z + 0.17, 0.47, 0.66, 0.124, 0.11)
    this.jacket.put(top, x, y - 0.686, z, 0.45, 0.56, 0.31, -0.09)
    this.head(id, skin, x, y, z - 0.078, true, true)
    if (bars) this.box.put(steel, x, y - 0.34, z - 0.444, 0.54, 0.036, 0.037)
    else this.rim.put(carbon, x, y - 0.376, z - 0.444, 0.38, 0.38, 0.38, -0.48)
    for (const s of sides) {
      this.limb.put(top, x + s * 0.201, y - 0.304, z - 0.146, 0.12, 0.291, 0.13, 0.734)
      this.figure.put(skin, x + s * 0.195, y - 0.37, z - 0.336, 0.098, 0.105, 0.29, -0.398)
      this.figure.put(skin, x + s * 0.18, y - 0.338, z - 0.445, 0.074, 0.089, 0.091)
    }
  }
  sedan(id, close, cabin) {
    const { box, shell, lamp, round } = this,
      color = cars[mod(id, 8)],
      h = 0.53
    shell.put(color, 0, 0.62, 0, 2.06, 0.72, 4.65)
    if (cabin) {
      this.window.put(glass, 0, 1.17, -1.01, 1.577, 0.596, 0.017, 0.61)
      this.window.put(glass, 0, 1.17, 1.28, 1.577, 0.572, 0.017, -0.51)
      box.put(carbon, 0, 0.949, -0.81, 1.52, 0.107, 0.713)
      box.put(color, 0, 1.42, 0.15, 1.616, 0.068, 2.04)
      box.put(carbon, -0.399, 0.956, 0.05, 0.47, 0.68, 0.124, 0.11)
      for (const s of sides) this.window.put(glass, s * 0.79, 1.169, 0.124, 0.022, 0.476, 1.999)
      this.motorist(id, 0.399, 1.229, -0.12)
    } else shell.put(glass, 0, 0.91 + h / 2, 0.1, 1.77, h, 2.9)
    box.put(carbon, 0, 0.77, 2.23, 1.67, 0.19, 0.22)
    lamp.put(this.tail, 0, 0.78, 2.34, 1.62, 0.096, 0.05)
    for (const side of sides) lamp.put(milk, 0.63 * side, 0.72, -2.116, 0.43, 0.104, 0.19)
    if (!close) return
    box.put(carbon, 0, 0.18, 0, 1.77, 0.24, 3.93)
    shell.put(color, 0, 0.91 + h, 0.22, 1.58, 0.09, 2.19)
    box.put(glass, 0, 0.53, -2.23, 1.14, 0.23, 0.12)
    box.put(pearl, 0, 0.51, 2.26, 0.49, 0.19, 0.04)
    box.put(carbon, 0, 0.73, 2.24, 0.74, 0.16, 0.04)
    box.put(pearl, 0, 0.43, -2.32, 0.49, 0.15, 0.03)
    for (let i = 0; i < 3; i++) box.put(steel, 0, 0.48 + 0.062 * i, -2.303, 0.97, 0.014, 0.035)
    for (const s of sides) {
      box.put(carbon, 0.9 * s, 0.46, 0.02, 0.12, 0.32, 2.6)
      box.put(color, 0.99 * s, 1, -0.82, 0.23, 0.11, 0.19)
      box.put(carbon, 0.84 * s, 1.11, 0.15, 0.06, 0.49, 0.13)
      box.put(color, 0.76 * s, 1.16, -1.01, 0.066, 0.72, 0.09, 0.61)
      box.put(color, 0.76 * s, 1.16, 1.28, 0.11, 0.69, 0.19, -0.51)
      box.put(steel, 0.91 * s, 0.95, 0.12, 0.045, 0.034, 2.58)
      for (const end of sides) {
        round.put(0x080c18, 0.904 * s, 0.35, 1.46 * end, 0.707, 0.23, 0.707, 0, 0, PI / 2)
        round.put(steel, 1.024 * s, 0.35, 1.46 * end, 0.47, 0.032, 0.47, 0, 0, PI / 2)
        round.put(0x252628, 1.046 * s, 0.35, 1.46 * end, 0.32, 0.015, 0.32, 0, 0, PI / 2)
      }
    }
  }
  bus(id, close, cabin) {
    const { box, lamp, round } = this,
      paint = [0xea3b23, 0x077259, 0x1a71ac, 0xcc2b1b, 0x04a37e][mod(id, 5)]
    const trim = 0xffc332,
      body = 0xeee6c9
    box.put(body, 0, 1.8, cabin ? 0.8 : 0, 2.47, 2.79, cabin ? 8.78 : 10.38)
    box.put(paint, 0, 0.89, 0, 2.5, 0.88, 10.42)
    if (cabin) {
      box.put(body, 0, 1.518, -4.398, 2.47, 0.39, 1.6)
      box.put(body, 0, 2.974, -4.398, 2.47, 0.24, 1.6)
      box.put(glass, 0, 2.26, 0.8, 2.5, 1.19, 8.81)
      this.window.put(glass, 0, 2.26, -5.193, 2.5, 1.19, 0.024)
      for (const s of sides) this.window.put(glass, s * 1.235, 2.26, -4.4, 0.026, 1.19, 1.6)
      this.motorist(id, 0.554, 2.326, -4.419)
    } else box.put(glass, 0, 2.26, 0, 2.5, 1.19, 10.41)
    box.put(trim, 0, 1.45, 0, 2.51, 0.15, 10.42)
    box.put(paint, 0, 3.15, 0, 2.5, 0.14, 10.4)
    box.put(carbon, 0, 0.54, 0, 2.55, 0.23, 10.56)
    for (const s of sides) {
      lamp.put(milk, s * 0.89, 0.9, -5.23, 0.52, 0.19, 0.05)
      lamp.put(this.tail, s * 1.04, 0.94, 5.23, 0.2, 0.68, 0.05)
      for (const end of sides) {
        const z = end * 3.16
        round.put(0x131617, 1.13 * s, 0.49, z, 0.99, 0.33, 0.99, 0, 0, PI / 2)
        if (close) round.put(steel, 1.31 * s, 0.49, z, 0.66, 0.035, 0.66, 0, 0, PI / 2)
      }
    }
    if (!close) return
    for (let j = cabin ? -3 : -4; j <= 4; j++) box.put(body, 0, 2.25, j, 2.53, 1.24, 0.082)
    for (const h of [1.84, 2.62]) {
      box.put(steel, 0, h, cabin ? 0.8 : 0, 2.524, 0.038, cabin ? 8.83 : 10.43)
      if (cabin) box.put(steel, 0, h, -5.212, 2.524, 0.038, 0.038)
    }
    for (let i = -2; i <= 2; i++) box.put(steel, 0, 1.19 + i * 0.078, 5.238, 1.36, 0.037, 0.023)
    for (const z of [-2.5, 2.5]) box.put(body, 0, 3.256, z, 1.54, 0.13, 1.8)
    for (const side of sides) {
      box.put(body, side * 1.18, 2.21, cabin ? 0.8 : 0, 0.16, 1.46, cabin ? 8.85 : 10.45)
      if (cabin) box.put(body, side * 1.18, 2.21, -5.146, 0.16, 1.46, 0.158)
      box.put(carbon, side * 1.32, 2.38, -5.4, 0.23, 0.41, 0.13)
      box.put(steel, side * 1.21, 2.65, -5.34, 0.31, 0.06, 0.46)
      box.put(trim, side * 1.26, 1.05, 0, 0.04, 0.18, 4.51, -0.14)
      box.put(0x078153, 0, 0.82, side * 5.23, 0.59, 0.22, 0.06)
      this.sign?.put(0xffffff, 0, 2.95, side * 5.24, 2.04, 0.375, 1, 0, side < 0 ? PI : 0)
    }
    box.put(carbon, 0, 1.17, -5.22, 1.31, 0.23, 0.05)
    box.put(glass, -1.26, 1.7, -4.46, 0.07, 2.36, 0.99)
    box.put(steel, -1.31, 1.7, -4.46, 0.04, 2.36, 0.045)
    box.put(steel, 0, 2.13, -5.22, 0.077, 1.39, 0.044)
  }
  cng(id, close, cabin) {
    const { box, round, shell, lamp } = this,
      green = 0x05784d
    shell.put(green, 0, 0.65, 0.14, 1.42, 0.72, 2.51)
    if (cabin) {
      shell.put(glass, 0, 1.28, 0.657, 1.36, 0.73, 1.351)
      this.motorist(id, 0, 1.413, -0.375, true)
      box.put(0x1e2422, 0, 1.551, -0.831, 1.286, 0.086, 0.302)
      box.put(green, 0, 0.967, -0.988, 1.294, 0.118, 0.151)
    } else shell.put(glass, 0, 1.28, 0.17, 1.36, 0.73, 2.35)
    shell.put(0x1e2422, 0, 1.68, 0.24, 1.47, 0.29, 2.4)
    box.put(green, 0, 0.99, 1.18, 1.28, 0.92, 0.34)
    box.put(0x343636, 0, 0.47, 1.31, 1.33, 0.13, 0.13)
    for (const s of sides) {
      round.put(0x141a17, s * 0.598, 0.238, 0.78, 0.49, 0.18, 0.49, 0, 0, PI / 2)
      lamp.put(this.tail, 0.51 * s, 0.68, 1.36, 0.14, 0.28, 0.07)
      lamp.put(milk, 0.29 * s, 0.77, -1.07, 0.26, 0.13, 0.09)
    }
    round.put(carbon, 0, 0.24, -1.07, 0.5, 0.157, 0.5, 0, 0, PI / 2)
    if (!close) return
    const screen = cabin ? this.window : box
    screen.put(0x1b2525, 0, 1.29, -0.993, 1.19, 0.55, 0.045, 0.16)
    box.put(0x637372, 0, 1.26, -1.027, 1.13, 0.035, 0.03, 0.16)
    box.put(0x171b1c, -0.11, 1.18, -1.066, 0.52, 0.024, 0.025, 0.12, 0, 0.27)
    box.put(steel, 0, 0.91, -1.107, 0.98, 0.055, 0.1)
    box.put(0x233533, 0, 0.7, -1.122, 0.24, 0.25, 0.082)
    box.put(0x0f5137, 0, 0.59, -1.154, 0.36, 0.12, 0.032)
    for (const s of sides) {
      box.put(0x292e2e, s * 0.29, 0.76, -1.075, 0.32, 0.19, 0.06)
      box.put(0xf89f26, s * 0.488, 0.776, -1.05, 0.076, 0.089, 0.086)
      box.put(steel, s * 0.11, 0.38, -1.064, 0.025, 0.27, 0.046, 0.19)
    }
    shell.put(green, 0, 0.51, -1.1, 0.27, 0.12, 0.63, 0.3)
    box.put(0x06824d, 0, 0.73, 1.38, 0.56, 0.23, 0.03)
    for (let j = 0; j < 4; j++) box.put(0x153830, 0, 1.08 + j * 0.067, 1.365, 0.75, 0.033, 0.03)
    for (const s of sides) {
      box.put(green, s * 0.62, 1.21, -0.87, 0.089, 0.86, 0.13, 0.21)
      box.put(0xf6c951, s * 0.676, 0.81, 0.15, 0.04, 0.087, 1.92)
      round.put(pearl, s * 0.687, 0.24, 0.78, 0.25, 0.04, 0.25, 0, 0, PI / 2)
      box.put(steel, s * 0.73, 1.17, -0.96, 0.17, 0.12, 0.085)
      for (let j = -4; j <= 4; j++) box.put(0x69776b, s * 0.65, 1.17, j * 0.18, 0.032, 0.73, 0.021)
    }
  }
  rickshaw(id, close, cabin, distance) {
    const { box, rim, figure, jacket } = this
    const cloth = [0xb0312d, 0x1684a6, 0x26794b, 0xb91d56][mod(id, 4)],
      brass = 0xc89027
    const frame = 0x23878a
    box.put(frame, 0, 0.44, 0.03, 0.11, 0.11, 2.09)
    box.put(brass, 0, 0.57, 0.68, 1.11, 0.35, 0.91)
    box.put(0xaf1921, 0, 0.82, 0.68, 1.08, 0.18, 0.86)
    box.put(brass, 0, 1.13, 1.12, 1.11, 0.75, 0.12)
    this.art?.put(0xffffff, 0, 1.12, 1.19, 1.06, 0.55, 1)
    // Curved folding hood, alternating stitched bands and bright valance.
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.48
      box.put(
        i === -2 || i === 2 ? brass : cloth,
        0.55 * sin(a),
        1.4 + 0.55 * cos(a),
        0.68,
        0.29,
        0.066,
        0.99,
        0,
        0,
        -a,
      )
      if (close) box.put(brass, 0.55 * sin(a), 1.35 + 0.55 * cos(a), 0.18, 0.29, 0.14, 0.031, 0, 0, -a)
    }
    for (const s of [-1, 0, 1]) {
      const z = s ? 0.71 : -1.01
      rim.put(0x111519, s * 0.59, 0.345, z, 0.7, 0.7, 0.7, 0, PI / 2)
      if (close)
        for (let j = 0; j < 5; j++)
          box.put(pearl, s * 0.59, 0.345, z, 0.012, 0.65, 0.011, (j * PI) / 5 - distance / 0.345)
    }
    const phase = distance * 1.25 + id
    const shirt = coats[id & 7],
      skin = faces[(id >> 2) & 3]
    jacket.put(shirt, 0, 0.86, -0.42, 0.425, 0.64, 0.31, -0.3)
    this.head(id, skin, 0, 1.568, -0.642, close, cabin)
    box.put(steel, 0, 0.78, -0.95, 0.065, 0.92, 0.068, 0.14)
    box.put(steel, 0, 1.21, -0.88, 0.62, 0.051, 0.064)
    if (!close) return
    box.put(carbon, 0, 0.87, -0.42, 0.26, 0.12, 0.32)
    box.put(steel, 0, 0.64, -0.42, 0.062, 0.44, 0.062)
    for (const s of sides) {
      box.put(brass, s * 0.49, 1.1, 0.34, 0.059, 0.59, 0.068)
      figure.put(shirt, s * 0.194, 1.29, -0.65, 0.119, 0.138, 0.33, -0.43)
      figure.put(skin, s * 0.202, 1.226, -0.824, 0.094, 0.09, 0.25)
      const foot = 0.38 + s * 0.139 * sin(phase), z = -0.557 + s * 0.139 * cos(phase)
      const knee = 0.744 + s * 0.121 * sin(phase), shin = knee - foot - 0.08
      this.limb.put(carbon, s * 0.119, (knee + 0.881) / 2, -0.56, 0.165,
        Math.hypot(0.296, 0.881 - knee), 0.186, Math.atan2(0.296, 0.881 - knee))
      this.limb.put(skin, s * 0.119, knee - shin / 2, (z - 0.71) / 2, 0.118,
        Math.hypot(shin, z + 0.71), 0.131, -Math.atan2(z + 0.71, shin))
      figure.put(carbon, s * 0.119, foot + 0.054, z - 0.023, 0.132, 0.105, 0.249)
      box.put(steel, s * 0.119, foot, z, 0.16, 0.034, 0.119)
      box.put(steel, s * 0.071, (foot + 0.38) / 2, (z - 0.557) / 2, 0.029, 0.139, 0.031, PI / 2 - phase)
    }
  }
  trains() {
    const { x, z, t, box, shell, lamp } = this
    this.rail.mesh.visible = abs(z + 320) < 800
    let closest = Infinity
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 ? -1 : 1
      const front = mod(dir * t * 21 + i * 480 + 1740, 3840) - 1920
      const line = -320 - dir * 2.15,
        d = abs(front - 50 * dir - x)
      if (d < closest) {
        closest = d
        this.train.x = front - 50 * dir
        this.train.z = line
      }
      if (abs(z + 320) > 610 || d > 670) continue
      for (let j = 0; j < 6; j++) {
        pose(origin, front - 17 * j * dir, 16, line, (-dir * PI) / 2)
        box.put(carbon, 0, 0.51, 0, 3, 0.95, 17.05)
        shell.put(pearl, 0, 1.92, 0, 3.65, 3, 16.88)
        box.put(glass, 0, 2.31, 0, 3.44, 1.48, 12.7)
        for (let k = -5; k <= 5; k += 2) lamp.put(0xffe7bd, 0, 2.28, k, 3.47, 0.92, 1.68)
        box.put(0x007a46, 0, 1.22, 0, 3.62, 0.32, 15.4)
        box.put(0xd8223a, 0, 1.46, 0, 3.61, 0.1, 15.4)
        if (!j) {
          box.put(glass, 0, 2.4, -7.92, 2.8, 1.7, 0.37, 0.43)
          lamp.put(milk, 0, 1.36, -8.39, 2.58, 0.24, 0.28)
        }
      }
    }
  }

  birds() {
    const { x, z, t, q, box } = this
    for (let i = grid(x) - 160; i <= grid(x) + 160; i += 160) {
      const j = grid(z),
        forest = district(i, j) === 2,
        a = t * (forest ? 0.28 : 0.71) + i + j,
        n = forest ? 17 : 6 + q
      for (let b = 0; b < n; b++) {
        const angle = a - (forest ? 0.055 : 0.19) * b,
          radius = (forest ? 61 : 9) + sin(b) * 2
        pose(
          origin,
          i + radius * cos(angle),
          40 + b * 0.8 + sin(angle * 2) * 4,
          j + radius * sin(angle),
          PI - angle,
          0,
          -0.4,
        )
        const color = b % 3 ? pearl : carbon
        box.put(color, 0, 0, 0, 0.21, 0.24, 0.84)
        for (const s of sides) {
          const flap = 0.52 * sin(6 * t + 0.86 * b)
          box.put(
            color,
            s * 0.56 * cos(flap),
            0.56 * sin(flap),
            0.04,
            1.14,
            0.084,
            0.42,
            0,
            -s * 0.19,
            flap * s,
          )
        }
      }
    }
  }

  tickPedestrians(player, time, quality = this.q ?? 1) {
    this.pedestrians.length = 0
    this.crowds(player, time, quality)
    return this.pedestrians
  }
  crowds(player = null, t = this.t, q = this.q) {
    const { x, z } = player ?? this, range = player ? 18 : 84 + q * 32
    // Each walker has a stable phase derived from the road segment, so
    // moving between sectors never restarts a visible walk cycle.
    for (let i = grid(x) - 160; i <= grid(x) + 160; i += 160) {
      for (let j = grid(z) - 160; j <= grid(z) + 160; j += 160) {
        if (abs(i) > 1440 || abs(j) > 1440 || j > 960) continue
        const region = district(i, j)
        for (let axis = 0; axis < 2; axis++) {
          // The nearest sidewalk is at most 15 m off the road center and
          // ends 23 m short of each intersection. Skip distant blocks at 120 Hz.
          if (player && (abs(axis ? z - j : x - i) > 15 + range ||
              abs((axis ? x - i : z - j) - 80) > 57 + range)) continue
          if (abs(axis ? j : i) === 640 || !streetOpen(i, j, !!axis)) continue
          if (!axis && i === 0 && j === 960) continue // No sidewalk inside the tunnel.
          // Paths on ramps and below the metro pass on either side of the lamps,
          // inside the rail or pillars. Turn around before reaching the first lamp.
          const narrow = (this.train && axis && j === -320) || height(i, j) > 0 ||
            height(i + (axis ? 160 : 0), j + (axis ? 0 : 160)) > 0
          const count = region === 2 ? 2 : Math.round((region === 0 ? 8 + q : 5) * (0.5 + city.density * 0.6))
          for (let n = 0; n < count; n++) {
            const id = (i * 7 + j * 3) / 160 + n * 17 + axis * 9 + city.seed
            // Appearance seeds repeat across blocks. Key contacts by sidewalk and slot.
            const key = ((i * 32 + j) / 160 * 2 + axis) * 16 + n
            const person = this.walkers.get(key)
            const walkTime = person ? person.walkTime(t) : t
            // A shared pace per sidewalk keeps the fixed phase gaps between walkers.
            const speed = 1.12 + 0.11 * (id & 1),
              phase = id * 53 + 19
            const u = mod(walkTime * speed + phase, 228),
              dir = u < 114 ? 1 : -1
            // Walk a semicircle at each end of the sidewalk.
            const side = n % 2 ? -1 : 1, width = narrow ? 0.51 : 1.1
            const end = abs(114 - u) < 57 ? -1 : 1
            const distance = Math.min(u, abs(114 - u), 228 - u)
            const angle = Math.min(PI / 2, distance / width)
            const forward = dir * sin(angle), lateral = side * end * cos(angle)
            // The village lanes are narrow, so the people walk beside the
            // track rather than along a pavement that is not there. The zone
            // is read from the stretch of road the walker is on, which runs
            // along the length of the street. An elevated street keeps the
            // width of the city no matter where it runs.
            const across = axis ? j : i
            const along = (axis ? i : j) + 137 - abs(u - 114) + end * width * (PI / 2 - cos(angle) - angle)
            const country = !narrow && rural(axis ? along : across, axis ? across : along)
            // A country lane has no pavement, so the people walk on the verge
            // just beyond the edge of the track rather than along a marked
            // lane that is not there. The city pavements sit between the
            // lamp posts and the guardrail, clear of the painted lane and of
            // the trees along the kerb.
            // A country lane has no pavement, so the people walk on the verge
            // just beyond the edge of the track rather than along a marked
            // lane that is not there. A raised street keeps to the narrow
            // strip between the lane and the rail.
            const lane = side * ((country ? 12.4 : narrow ? 11.97 : 13.7) + width * forward)
            const b = along
            let a = (axis ? j : i) + lane
            if (!player) {
              a = pass(a, b, axis, this.parked, halfWidth, halfLength, narrow, axis ? j : i)
              a = pass(a, b, axis, this.walkerPlayer, 0.32, 0.32, narrow, axis ? j : i)
            }
            const cx = axis ? b : a, cz = axis ? a : b
            const d2 = (cx - x) ** 2 + (cz - z) ** 2
            if (d2 > range * range) continue
            if (player) {
              const body = person ?? new Pedestrian(key, id, t)
              if (!person) this.walkers.set(key, body)
              body.advance(t, walkTime, cx, cz, player)
              this.pedestrians.push(body)
              continue
            }
            let yaw = axis ? Math.atan2(-forward, -lateral) : Math.atan2(-lateral, -forward)
            const age = person ? t - person.hitTime : Infinity
            const turn = clamp(Math.min(age / 0.27, (reactionDuration - age) / 0.35), 0, 1)
            const gesture = turn * turn * (3 - 2 * turn)
            if (gesture) yaw += (mod(person.facing - yaw + PI, 2 * PI) - PI) * gesture
            const build = 0.94 + 0.039 * ((id >> 4) & 3), size = 0.93 + 0.035 * ((id >> 2) & 3)
            pose(origin, cx, height(cx, cz), cz, yaw).scale(scale.set(build, size, 1))
            const length = (id & 1 ? 1.07 : 1.22) + 0.052 * ((id >> 3) & 3)
            const cycle = mod(walkTime * speed / length + id * 0.41, 1)
            this.walker(sin(cycle * PI * 2), id, d2 < 55 ** 2, cycle, length, d2 < 23 ** 2, gesture, age)
          }
        }
      }
    }
  }
  // Share the same moving head and facial features with nearby drivers.
  head(id, skin, x, y, z, near, close, scarf = false, parent = origin) {
    const { figure } = this, hair = (id & 16) ? 0x261e1c : 0x171822
    const look = near ? 0.19 * sin(this.t * 0.83 + id) + 0.09 * sin(this.t * 1.71 + id) : 0
    pose(face, x, y, z, look, -0.05).premultiply(parent)
    const detail = (color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) =>
      figure.put(color, x, y, z, w, h, d, rx, ry, rz, face)
    detail(skin, 0, 0, 0, 0.183, 0.247, 0.213)
    detail(hair, 0, 0.074, 0.012, 0.203, 0.134, 0.232)
    if (!near) return
    detail(skin, 0, -0.117, 0.016, 0.116, 0.18, 0.131)
    detail(hair, 0, 0.021, 0.055, 0.196, 0.186, 0.144)
    detail(skin, 0, -0.014, -0.1, 0.03, 0.056, 0.035, 0.25)
    if (scarf) detail(scarf, 0, 0.005, 0.041, 0.245, 0.332, 0.249, -0.14)
    else if ((id & 7) === 4) detail(pearl, 0, 0.103, 0.006, 0.213, 0.116, 0.229)
    else if (id & 1) detail(hair, 0, -0.002, 0.141, 0.139, 0.141, 0.137)
    if (!close) return
    if ((id & 7) === 2) detail(hair, 0, -0.082, -0.02, 0.162, 0.116, 0.15, -0.3)
    const blink = mod(this.t + id * 0.63, 3.7) < 0.108
    for (const i of sides) {
      detail(skin, i * 0.089, -0.006, 0.001, 0.036, 0.063, 0.035)
      detail(hair, i * 0.036, 0.026, -0.085, 0.045, 0.009, 0.018, 0, -i * 0.41, -i * 0.058)
      detail(0x261c1a, i * 0.036, 0.007, -0.09, 0.027, blink ? 0.003 : 0.012, 0.016, 0, -i * 0.41)
    }
    detail(0x783c36, 0, -0.054, -0.09, 0.046, 0.01, 0.012)
  }
  walker(step, id, near, cycle = 0, length = 1.2, close = false, gesture = 0, age = Infinity) {
    const { shell, jacket, figure, limb, box } = this
    const top = coats[id & 7], skin = faces[(id >> 1) & 3], wrap = id & 1
    const cloth = coats[(id + 3) & 7], scarf = (id & 3) === 1
    const pants = [0x1d2430, 0x52473d, 0x344458, 0x282a31][(id >> 3) & 3]
    // Plant both feet, flinch at the hips, then raise a hand toward the driver.
    const recoil = age < 0.42 ? sin(age * PI / 0.42) : 0
    step *= 1 - gesture
    const hip = 0.851 + 0.041 * step * step - 0.055 * recoil
    // Transfer weight over the supporting shoe. Counter-rotate the shoulders.
    const sway = 0.026 * step, twist = 0.126 * cos(cycle * PI * 2) * (1 - gesture)
    shell.put(wrap ? cloth : pants, sway, hip - 0.061, 0, 0.325, 0.147, 0.215, 0, twist)
    pose(chest, sway, hip - 0.055, 0, -twist, -0.055 + 0.29 * recoil, step * 0.048).premultiply(origin)
    jacket.put(top, 0, 0, 0, wrap ? 0.41 : 0.449, 0.616, 0.315, 0, 0, 0, chest)
    this.head(id, skin, 0, 0.718, -0.024, near, close, scarf && cloth, chest)
    if (wrap) {
      const depth = 0.591 + 0.171 * abs(twist / 0.126)
      this.wrap.put(cloth, 0, hip - 0.579, -0.01, 0.556, 0.535, depth, 0, twist * 0.21, -sway)
      if (near) this.wrap.put(0xd5a14d, 0, hip - 0.59, -0.018, 0.56, 0.041, depth * 1.033, 0, twist * 0.21, -sway)
    }
    if (near) {
      this.shade.put(0xffffff, 0, 0.028, 0, 0.86, 1.22, 1, -PI / 2)
      if (scarf) {
        figure.put(cloth, 0, 0.322, -0.12, 0.124, 0.585, 0.076, 0, 0, 0.45, chest)
        figure.put(cloth, -0.094, 0.324, 0.118, 0.171, 0.597, 0.106, -0.1, 0, 0, chest)
        figure.put(cloth, -0.105, 0.565, 0, 0.145, 0.125, 0.256, 0, 0, 0, chest)
      } else if (close) {
        box.put(top, 0, 0.478, -0.136, 0.031, 0.169, 0.031, 0, 0, 0, chest)
        box.put(top, 0.091, 0.381, -0.114, 0.081, 0.087, 0.031, 0, -0.29, 0, chest)
        const pack = (id & 7) === 0
        if (pack) shell.put(carbon, 0, 0.307, 0.167, 0.336, 0.426, 0.242, 0, 0, 0, chest)
        for (const i of sides) {
          box.put(top, i * 0.056, 0.553, -0.117, 0.073, 0.084, 0.038, 0.48, 0, i * 0.36, chest)
          if (pack) figure.put(carbon, i * 0.131, 0.32, -0.09, 0.05, 0.52, 0.075, 0, 0, i * 0.12, chest)
        }
      }
    }
    for (const s of sides) {
      // Move backwards at walking speed through stance to plant the shoe.
      const phase = (cycle + (s === 1 ? 0 : 0.5)) % 1
      const swing = Math.max(0, (phase - 0.55) / 0.45)
      const stride = length * (phase - 0.275 - swing * swing * (3 - 2 * swing)) * (1 - gesture) + gesture * s * 0.09
      const lift = sin(swing * PI) * (0.093 + 0.029 * cos(swing * PI)) * (1 - gesture)
      const ankle = 0.085 + lift, knee = (ankle + hip) / 2
      const bend = stride * 0.5 - 0.047 - lift * 1.35
      const legX = 0.085 * s, legH = (hip - ankle) / 2
      if (!wrap) limb.put(pants, legX, (hip + knee - 0.05) / 2, bend / 2, 0.164,
        Math.hypot(legH - 0.05, bend), 0.188, -Math.atan2(bend, legH - 0.05))
      limb.put(pants, legX, (knee + ankle) / 2, (stride + bend) / 2, 0.131,
        Math.hypot(legH, stride - bend), 0.142, Math.atan2(bend - stride, legH))
      if (!near) continue
      const toe = -lift * 2.58
      figure.put(0x211b1a, legX, ankle - 0.023, stride - 0.051, 0.13, 0.115, 0.267, toe)
      if (close) figure.put(id & 4 ? 0xaba39a : 0x17191e, legX, ankle - 0.062, stride - 0.051, 0.138, 0.043, 0.273, toe)
      const elbow = -stride * 0.39 + 0.064, hand = -stride * 0.86 - 0.084
      if (gesture && s === (id & 2 ? 1 : -1)) {
        const pitch = -Math.atan2(elbow, 0.29) * (1 - gesture) + (1.93 + 0.3 * sin(11 * age)) * gesture
        pose(upperArm, s * 0.18, 0.53, 0, 0, pitch, s * (0.12 + gesture * 0.29)).premultiply(chest)
        pose(forearm, 0, -0.29, 0, 0, 0.63 + gesture * 0.65, -s * 0.19).premultiply(upperArm)
        limb.put(top, 0, -0.145, 0, 0.122, 0.307, 0.141, 0, 0, 0, upperArm)
        limb.put(wrap ? top : skin, 0, -0.13, 0, 0.103, 0.27, 0.109, 0, 0, 0, forearm)
        figure.put(skin, 0, -0.31, 0, 0.09, 0.155, 0.079, 0, 0, 0, forearm)
        continue
      }
      limb.put(top, s * 0.195, 0.38, elbow / 2, 0.122, 0.307, 0.141, -Math.atan2(elbow, 0.29), 0, s * 0.12, chest)
      limb.put(wrap ? top : skin, s * 0.223, 0.115, (elbow + hand) / 2, 0.103,
        Math.hypot(0.246, elbow - hand), 0.109, Math.atan2(elbow - hand, 0.246), 0, 0, chest)
      figure.put(skin, s * 0.224, -0.035, hand, 0.075, 0.135, 0.092, 0.13, 0, 0, chest)
    }
  }
}
