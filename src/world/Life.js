import * as T from 'three'
import { clamp, district, grid, height } from './Layout.js'
import { avenue, city, streetOpen } from './Bangladesh.js'
import { halfLength, halfWidth } from '../vehicles/Contacts.js'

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
  advance(t, player, traffic) {
    const dt = t - this.time
    if (dt <= 0) return
    this.time = t
    const { dirX, dirZ } = this
    let allowed = this.cruise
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
      }
    }
    this.braking = this.speed > allowed || allowed === 0
    this.speed += clamp(allowed - this.speed, -10 * dt, 4 * dt)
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
  constructor(scene, solid) {
    const paint = new T.MeshStandardMaterial({ roughness: 0.47, metalness: 0.2 })
    this.lights = new T.MeshBasicMaterial({ toneMapped: false })
    const box = new T.BoxGeometry()
    this.box = new Pool(scene, 'Bodywork', box, paint, 2400)
    this.lamp = new Pool(scene, 'Running lights', box, this.lights, 800)
    this.shell = new Pool(scene, 'Fairings', shellGeometry(), paint, 950)
    this.round = new Pool(scene, 'Wheels', new T.CylinderGeometry(0.5, 0.5, 1, 16), paint, 760)
    this.rim = new Pool(scene, 'Cycle tires', new T.TorusGeometry(0.46, 0.042, 5, 16), paint, 288)
    const cloth = new T.MeshStandardMaterial({ roughness: 0.94 })
    this.jacket = new Pool(scene, 'Clothing', jacketGeometry(), cloth, 240)
    this.figure = new Pool(scene, 'Heads and limbs', new T.SphereGeometry(0.5, 8, 6), cloth, 1300)
    this.shade = new Pool(scene, 'Contact shadows', new T.PlaneGeometry(), groundShade(), 240)
    for (const p of [this.shell, this.box, this.jacket, this.figure, this.round]) {
      p.mesh.castShadow = p.mesh.receiveShadow = true
    }
    this.sign = panel(scene, true)
    this.art = panel(scene, false)
    this.pools = [this.box, this.lamp, this.shell, this.round, this.rim, this.jacket, this.figure, this.shade, this.sign, this.art].filter(Boolean)
    this.traffic = []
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
  update(x, z, t, night = 0, quality = 1, traffic = true) {
    this.x = x
    this.z = z
    this.t = t
    this.q = quality
    this.lights.color.setScalar(1.25 + 1.3 * night)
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
  tickTraffic(player, time) {
    for (const c of this.bodies.values()) c.advance(time, player, this.bodies)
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
              const block = Math.floor(a / 160) * 160
              if (!streetOpen(axis ? block : k, axis ? k : block, !!axis)) continue
              const seed = i * 71 + (k / 160) * 37 + dir * 19 + axis * 13 + city.seed
              if (lane && mod(seed, 3) !== 0 && !(city.density > 0.75 && mod(seed, 3) === 1)) continue
              if (!lane && k !== 0 && mod(seed, 11) > 6 + city.density * 5) continue
              const laneId = (k / 160) * 32 + dir * 8 + axis * 2 + lane
              const key = i * 1000 + laneId
              scheduled.add(key)
              if (blocked.has(laneId) || this.scheduled.has(key) || this.bodies.has(key)) continue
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
      if (c.kind === 'rickshaw') this.rickshaw(c.seed, close)
      else if (c.kind === 'bus') this.bus(c.seed, close)
      else if (c.kind === 'cng') this.cng(close)
      else this.sedan(mod(c.seed, 8), close)
    }
  }
  sedan(id, close) {
    const { box, shell, lamp, round } = this,
      color = cars[id],
      h = 0.53
    shell.put(color, 0, 0.62, 0, 2.06, 0.72, 4.65)
    shell.put(glass, 0, 0.91 + h / 2, 0.1, 1.77, h, 2.9)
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
  bus(id, close) {
    const { box, lamp, round } = this,
      paint = [0xea3b23, 0x077259, 0x1a71ac, 0xcc2b1b, 0x04a37e][mod(id, 5)]
    const trim = 0xffc332,
      body = 0xeee6c9
    box.put(body, 0, 1.8, 0, 2.47, 2.79, 10.38)
    box.put(paint, 0, 0.89, 0, 2.5, 0.88, 10.42)
    box.put(glass, 0, 2.26, 0, 2.5, 1.19, 10.41)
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
    for (let j = -4; j <= 4; j++) box.put(body, 0, 2.25, j, 2.53, 1.24, 0.082)
    for (const h of [1.84, 2.62]) box.put(steel, 0, h, 0, 2.524, 0.038, 10.43)
    for (let i = -2; i <= 2; i++) box.put(steel, 0, 1.19 + i * 0.078, 5.238, 1.36, 0.037, 0.023)
    for (const z of [-2.5, 2.5]) box.put(body, 0, 3.256, z, 1.54, 0.13, 1.8)
    for (const side of sides) {
      box.put(body, side * 1.18, 2.21, 0, 0.16, 1.46, 10.45)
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
  cng(close) {
    const { box, round, shell, lamp } = this,
      green = 0x05784d
    shell.put(green, 0, 0.65, 0.14, 1.42, 0.72, 2.51)
    shell.put(glass, 0, 1.28, 0.17, 1.36, 0.73, 2.35)
    shell.put(0x1e2422, 0, 1.68, 0.24, 1.47, 0.29, 2.4)
    box.put(green, 0, 0.99, 1.18, 1.28, 0.92, 0.34)
    box.put(0x343636, 0, 0.47, 1.31, 1.33, 0.13, 0.13)
    for (const s of sides) {
      round.put(0x141a17, s * 0.598, 0.238, 0.78, 0.49, 0.18, 0.49, 0, 0, PI / 2)
      lamp.put(this.tail, 0.51 * s, 0.68, 1.36, 0.14, 0.28, 0.07)
      lamp.put(milk, 0.29 * s, 0.77, -1.06, 0.26, 0.13, 0.09)
    }
    round.put(carbon, 0, 0.24, -1.07, 0.5, 0.157, 0.5, 0, 0, PI / 2)
    if (!close) return
    box.put(0x1b2525, 0, 1.29, -0.993, 1.19, 0.55, 0.045, 0.16)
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
  rickshaw(id, close) {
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
          box.put(pearl, s * 0.59, 0.345, z, 0.012, 0.65, 0.011, (j * PI) / 5 + (this.t * 4) / 0.345)
    }
    const phase = this.t * 5 + id
    const shirt = coats[id & 7],
      skin = faces[(id >> 2) & 3]
    jacket.put(shirt, 0, 0.86, -0.42, 0.425, 0.64, 0.31, -0.3)
    figure.put(skin, 0, 1.568, -0.642, 0.215, 0.297, 0.235)
    box.put(steel, 0, 0.78, -0.95, 0.065, 0.92, 0.068, 0.14)
    box.put(steel, 0, 1.21, -0.88, 0.62, 0.051, 0.064)
    if (!close) return
    figure.put(0x251b16, 0, 1.663, -0.634, 0.227, 0.165, 0.26)
    box.put(carbon, 0, 0.87, -0.42, 0.26, 0.12, 0.32)
    box.put(steel, 0, 0.64, -0.42, 0.062, 0.44, 0.062)
    for (const s of sides) {
      box.put(brass, s * 0.49, 1.1, 0.34, 0.059, 0.59, 0.068)
      figure.put(shirt, s * 0.194, 1.29, -0.65, 0.119, 0.138, 0.33, -0.43)
      figure.put(skin, s * 0.202, 1.226, -0.824, 0.094, 0.09, 0.25)
      const foot = 0.38 + s * 0.139 * sin(phase)
      figure.put(
        carbon,
        s * 0.119,
        0.78 + (foot - 0.38) * 0.45,
        -0.53,
        0.166,
        0.19,
        0.37,
        0.45 - s * 0.39 * sin(phase),
      )
      figure.put(skin, s * 0.119, foot + 0.15, -0.64, 0.118, 0.36, 0.13, -0.23 + s * 0.26 * cos(phase))
      box.put(steel, s * 0.119, foot, -0.64, 0.16, 0.084, 0.255)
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

  crowds() {
    const { x, z, t, q } = this,
      range = 84 + q * 32
    // Each walker has a stable phase derived from the road segment, so
    // moving between sectors never restarts a visible walk cycle.
    for (let i = grid(x) - 160; i <= grid(x) + 160; i += 160) {
      for (let j = grid(z) - 160; j <= grid(z) + 160; j += 160) {
        if (abs(i) > 1440 || abs(j) > 1440 || j > 960) continue
        const region = district(i, j)
        for (let axis = 0; axis < 2; axis++) {
          if (abs(axis ? j : i) === 640 || !streetOpen(i, j, !!axis)) continue
          if (!axis && i === 0 && j === 960) continue // No sidewalk inside the tunnel.
          // Paths on ramps and below the metro pass on either side of the lamps,
          // inside the rail or pillars. Turn around before reaching the first lamp.
          const narrow = (this.train && axis && j === -320) || height(i, j) > 0 ||
            height(i + (axis ? 160 : 0), j + (axis ? 0 : 160)) > 0
          const count = region === 2 ? 2 : Math.round((region === 0 ? 8 + q : 5) * (0.5 + city.density * 0.6))
          for (let n = 0; n < count; n++) {
            const id = (i * 7 + j * 3) / 160 + n * 17 + axis * 9 + city.seed
            // A shared pace per sidewalk keeps the fixed phase gaps between walkers.
            const speed = 1.12 + 0.11 * (id & 1),
              phase = id * 53 + 19
            const u = mod(t * speed + phase, 228),
              dir = u < 114 ? 1 : -1
            const lane = dir * Math.min(1, Math.min(u, abs(114 - u), 228 - u) / 3)
            const offset = narrow ? 11.97 + lane * 0.51 : 13.7 + lane * 1.1
            const a = (n % 2 === 0 ? 1 : -1) * offset,
              b = 137 - abs(u - 114)
            const cx = i + (axis ? b : a),
              cz = j + (axis ? a : b),
              d2 = (cx - x) ** 2 + (cz - z) ** 2
            if (d2 > range * range) continue
            pose(origin, cx, height(cx, cz), cz, axis ? (-dir * PI) / 2 : dir > 0 ? PI : 0)
            const stridePhase = t * speed * 4.66 + id
            this.walker(sin(stridePhase), id, d2 < 55 * 55, cos(stridePhase))
          }
        }
      }
    }
  }
  walker(step, id, near, swing = 0) {
    const { shell, jacket, figure } = this
    const top = coats[id & 7],
      skin = faces[(id >> 1) & 3],
      wrap = id & 1,
      cloth = coats[(id + 3) & 7]
    const hip = 0.86 + 0.038 * (1 - step * step) + ((id & 3) - 1) * 0.018
    const pants = [0x1d2430, 0x52473d, 0x344458, 0x282a31][(id >> 3) & 3]
    const hair = 0x211b1a, scarf = (id & 3) === 1
    shell.put(wrap ? cloth : pants, 0, hip, 0, 0.354, 0.19, 0.247)
    jacket.put(top, 0, hip - 0.015, 0, wrap ? 0.389 : 0.434, 0.63, 0.287, -0.047, step * 0.14)
    figure.put(skin, 0, hip + 0.728, -0.041, 0.194, 0.272, 0.217)
    figure.put(hair, 0, hip + 0.811, -0.021, 0.216, 0.161, 0.235)
    if (wrap) {
      shell.put(cloth, 0, hip - 0.29, 0, 0.421, 0.79, 0.412)
      if (near) shell.put(0xbf994d, 0, hip - 0.645, 0, 0.43, 0.025, 0.425)
    }
    if (near) {
      this.shade.put(0xffffff, 0, 0.028, 0, 0.86, 1.22, 1, -PI / 2)
      figure.put(skin, 0, hip + 0.602, -0.027, 0.127, 0.196, 0.138)
      figure.put(hair, 0, hip + 0.763, 0.034, 0.199, 0.202, 0.136)
      figure.put(skin, 0, hip + 0.713, -0.145, 0.035, 0.066, 0.037)
      if (scarf) {
        figure.put(cloth, 0, hip + 0.74, 0.037, 0.258, 0.36, 0.222)
        figure.put(cloth, 0, hip + 0.376, -0.135, 0.131, 0.748, 0.066, 0, 0, 0.45)
        figure.put(cloth, 0.105, hip + 0.24, 0.13, 0.191, 0.87, 0.09, 0.14)
      }
      if ((id & 7) === 4) shell.put(pearl, 0, hip + 0.844, -0.014, 0.224, 0.1, 0.233)
    }
    for (const s of sides) {
      // Plant each shoe during the stride and bend the knee on the return stroke.
      const stride = step * s * (wrap ? 0.204 : 0.294)
      const lift = Math.max(0, -swing * s) ** 2 * 0.115
      const ankle = 0.087 + lift, knee = (ankle + hip) / 2
      const bend = stride * 0.5 - 0.047 - lift * 1.35
      const legX = 0.091 * s, legH = (hip - ankle) / 2
      if (!wrap) figure.put(pants, legX, (hip + knee) / 2, bend / 2, 0.166, 0.54, 0.188, -Math.atan2(bend, legH))
      figure.put(pants, legX, (knee + ankle) / 2, (stride + bend) / 2, 0.132, 0.52, 0.144, Math.atan2(bend - stride, legH))
      if (!near) continue
      figure.put(hair, legX, ankle - 0.031, stride - 0.051, 0.132, 0.112, 0.274, -lift * 1.54)
      figure.put(0x312624, s * 0.042, hip + 0.749, -0.138, 0.027, 0.012, 0.016)
      const elbow = -stride * 0.49 + 0.042, hand = -stride - 0.093
      figure.put(top, s * 0.205, hip + 0.392, elbow / 2, 0.131, 0.374, 0.142, -Math.atan2(elbow, 0.31))
      figure.put(wrap ? top : skin, s * 0.227, hip + 0.133, (elbow + hand) / 2, 0.101, 0.348, 0.106, Math.atan2(elbow - hand, 0.25))
      figure.put(skin, s * 0.224, hip - 0.018, hand, 0.084, 0.144, 0.089)
    }
  }
}
