import * as T from 'three'
import { district, grid, height } from './Layout.js'

const { cos, sin, abs, PI } = Math
const mod = (x, y) => x - y * Math.floor(x / y)
const sides = [-1, 1]
const pearl = 0xd6e5ee,
  carbon = 0x122038,
  steel = 0x485470,
  glass = 0x122744
const aqua = 0x28ecff,
  ruby = 0xff194a,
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

// The same beveled shell is used for cabins, armor plating and fuselages.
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
const coats = [0x208ec7, 0x7049a0, 0xff7835, 0xf2ca49, 0x96304d, 0x182439, 0x14857d, pearl]
const cars = [pearl, steel, 0xe3a534, 0x3967ae, 0x0e8393, 0xb02442, carbon, 0x968fb8]
const faces = [0x945e49, 0xc9805f, 0xf4c197, 0x724233]
const joint = new T.Matrix4(),
  tip = new T.Matrix4(),
  hinge = new T.Matrix4()

export class Life {
  constructor(scene, solid) {
    const paint = new T.MeshStandardMaterial({ roughness: 0.38, metalness: 0.32 })
    this.lights = new T.MeshBasicMaterial({ toneMapped: false })
    const box = new T.BoxGeometry(),
      shell = shellGeometry()
    this.box = new Pool(scene, 'Bodywork', box, paint, 1200)
    this.lamp = new Pool(scene, 'Running lights', box, this.lights, 800)
    this.shell = new Pool(scene, 'Fairings', shell, paint, 710)
    this.round = new Pool(scene, 'Wheels', new T.CylinderGeometry(0.5, 0.5, 1, 10), paint, 128)
    this.pools = [this.box, this.lamp, this.shell, this.round]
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
    this.traffic = []
    this.colliders = Array.from({ length: 32 }, () => ({ x: 0, z: 0, vx: 0, vz: 0 }))
    this.train = { x: 0, z: -320 }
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
    this.trains()
    this.flyers()
    this.crowds()
    for (const p of this.pools) p.flush()
  }
  // Autonomous lanes are phase locked. Offset east/west platoons by half a
  // block so the intersections are clear of cross traffic when they arrive.
  cars() {
    const { x, z, t, q, box, lamp, round, shell } = this
    const radius = 190 + q * 65,
      near = 56 + q * 28
    for (let axis = 0; axis < 2; axis++) {
      const cross = axis ? z : x,
        along = axis ? x : z
      const bound = axis ? 960 : 1440
      for (let k = grid(cross) - 320; k <= grid(cross) + 320; k += 160) {
        if (abs(k) > 1440 || k > bound || abs(k) === 640 || abs(k - cross) > radius + 8) continue
        for (const dir of sides) {
          if (!axis && k === 0 && dir === -1) continue // open launch lane
          const line = k + dir * (axis ? 1 : -1) * 7.3
          const offset = (t * 16 + 80 * axis + k) * dir
          const from = Math.ceil((along - radius - offset) / 320)
          for (let i = from; i <= from + 2; i++) {
            const a = i * 320 + offset,
              cx = axis ? a : line,
              cz = axis ? line : a
            const d2 = (cx - x) ** 2 + (cz - z) ** 2
            if (d2 > radius * radius || abs(cx) > 1590 || cz > 980 || cz < -1590) continue
            const vx = axis ? dir * 16 : 0,
              vz = axis ? 0 : dir * 16
            if (d2 < 80 * 80) {
              const c = this.colliders[this.traffic.length]
              c.x = cx
              c.z = cz
              c.vx = vx
              c.vz = vz
              this.traffic.push(c)
            }
            const slope = (height(cx + vx / 16, cz + vz / 16) - height(cx - vx / 16, cz - vz / 16)) / 2
            pose(origin, cx, 0.04 + height(cx, cz), cz, axis ? (-dir * PI) / 2 : dir === 1 ? PI : 0, slope)
            const id = (i * 5 + k / 160 + dir + axis) & 7,
              color = cars[id],
              taxi = id === 2
            const h = taxi ? 0.71 : 0.53
            shell.put(color, 0, 0.62, 0, 2.06, 0.72, 4.65)
            shell.put(glass, 0, 0.91 + h / 2, 0.1, 1.77, h, 2.9)
            box.put(carbon, 0, 0.77, 2.23, 1.67, 0.19, 0.22)
            lamp.put(ruby, 0, 0.78, 2.34, 1.62, 0.096, 0.05)
            lamp.put(milk, 0, 0.72, -2.01, 1.62, 0.084, 0.19)
            if (d2 > near * near) continue
            box.put(carbon, 0, 0.18, 0, 1.77, 0.24, 3.93)
            shell.put(color, 0, 0.91 + h, 0.22, 1.58, 0.09, 2.19)
            box.put(glass, 0, 0.53, -2.23, 1.14, 0.23, 0.12)
            box.put(pearl, 0, 0.51, 2.26, 0.49, 0.19, 0.04)
            box.put(carbon, 0, 0.73, 2.24, 0.74, 0.16, 0.04)
            if (taxi) lamp.put(0xffcc34, 0, 1.75, 0.09, 0.8, 0.16, 0.24)
            for (const s of sides) {
              box.put(carbon, 0.9 * s, 0.46, 0.02, 0.12, 0.32, 2.6)
              lamp.put(aqua, 1.002 * s, 0.35, 0, 0.02, 0.045, 2.2)
              box.put(color, 0.99 * s, 1, -0.82, 0.23, 0.11, 0.19)
              box.put(carbon, 0.84 * s, 1.11, 0.15, 0.06, 0.49, 0.13)
              for (const end of sides) {
                round.put(0x080c18, 0.904 * s, 0.35, 1.46 * end, 0.707, 0.23, 0.707, 0, 0, PI / 2)
                round.put(steel, 1.024 * s, 0.35, 1.46 * end, 0.47, 0.032, 0.47, 0, 0, PI / 2)
              }
            }
          }
        }
      }
    }
  }
  trains() {
    const { x, z, t, box, shell, lamp } = this
    this.rail.mesh.visible = abs(z + 320) < 800
    let closest = Infinity
    for (let i = 0; i < 8; i++) {
      const freight = i % 2,
        dir = freight ? -1 : 1
      const front = mod(dir * t * (freight ? 28 : 44) + i * 480 + 1740, 3840) - 1920
      const line = -320 + dir * 2.15,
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
        if (freight && j) {
          const paint = cars[(i + j) & 7]
          box.put(paint, 0, 2.36, 0, 3.3, 2.92, 16.5)
          for (let k = -7; k <= 7; k++) box.put(steel, 0, 2.36, k, 3.39, 2.9, 0.08)
          lamp.put(0xffb533, 0, 2.3, 0, 3.41, 0.13, 16)
        } else {
          shell.put(pearl, 0, 1.92, 0, 3.65, 3, 16.88)
          box.put(glass, 0, 2.31, 0, 3.44, 1.48, 12.7)
          for (let k = -5; k <= 5; k += 2) lamp.put(0xffe7bd, 0, 2.28, k, 3.47, 0.92, 1.68)
          lamp.put(aqua, 0, 1.22, 0, 3.62, 0.18, 14.2)
          if (!j) {
            box.put(glass, 0, 2.4, -7.92, 2.8, 1.7, 0.37, 0.43)
            lamp.put(milk, 0, 1.36, -8.39, 2.58, 0.24, 0.28)
          }
        }
      }
    }
  }

  // Spine segments sample the same flight path with successively delayed
  // phases. Roll banks the torso and both wing hinges share its frame.
  dragon(x, z, yaw, phase, glow) {
    const { box, lamp, shell, round } = this
    const base = 34 + sin(phase * 0.51) * 6
    const detail = (this.x - x) ** 2 + (this.z - z) ** 2 < 110000
    pose(origin, x, base, z, yaw)
    for (let i = 0; i < 24; i++) {
      const a = phase - i * 0.42,
        w = 1.9 - i * 0.063 + Math.max(0, 1 - abs(i - 6) * 0.26)
      const dx = sin(a) * (0.48 + i * 0.05),
        dy = cos(a * 0.86) * 1.12
      pose(joint, dx, dy, 1.18 * i, sin(a - 1.5) * 0.28, -sin(a * 0.86) * 0.31, 0.18 * cos(a)).premultiply(
        origin,
      )
      shell.put(i % 2 === 0 ? pearl : steel, 0, 0, 0, w, w * 0.9, 1.71, 0, 0, 0, joint)
      lamp.put(glow, 0, 0, 0.57, 0.96 * w, w * 0.63, 0.25, 0, 0, 0, joint)
      box.put(carbon, 0, 0.62 * w, 0.33, w * 0.15, 0.75 * w, 0.47, 0.75, 0, 0, joint)
      if (detail) lamp.put(glow, 0, 0.8 * w, 0.55, w * 0.1, 0.43 * w, 0.49, 0.75, 0, 0, joint)
      if (!i) {
        shell.put(carbon, 0, -0.13, -1.26, 1.65, 0.85, 2.7, 0, 0, 0, joint)
        shell.put(pearl, 0, 0.3, -1.62, 1.58, 0.82, 2.44, 0, 0, 0, joint)
        for (const s of sides) {
          lamp.put(glow, s * 0.89, 0.24, -0.92, 0.37, 0.47, 1.39, -0.27, s * 0.19, 0, joint)
          box.put(pearl, s * 0.93, 1.05, 0.53, 0.32, 0.42, 3.12, -0.64, s * 0.32, 0, joint)
          lamp.put(glow, s * 1.14, 1.5, 1.33, 0.19, 0.24, 1.72, -0.64, s * 0.32, 0, joint)
          box.put(steel, s * 1.41, -0.36, -0.99, 0.13, 0.13, 4.14, 0.22, s * 0.42, 0, joint)
          for (let k = 0; k < 3; k++)
            shell.put(milk, s * 0.64, -0.24, -2.54 + k * 0.41, 0.24, 0.43, 0.23, PI, 0, 0, joint)
        }
      }
      if (i === 6) {
        for (const s of sides) {
          const flap = 0.36 + 0.64 * sin(phase * 1.63)
          pose(tip, s, 0, 0, s * 0.22, 0, s * flap).premultiply(joint)
          box.put(pearl, s * 2.1, 0, 0, 4.42, 0.7, 1.25, 0, 0, 0, tip)
          round.put(steel, s * 4.22, 0, 0, 1.17, 1.44, 1.17, PI / 2, 0, 0, tip)
          lamp.put(glow, s * 2.1, -0.31, 0, 4.28, 0.15, 0.42, 0, 0, 0, tip)
          // Outer span folds on each upstroke. Tapered blades trail behind.
          const fold = -0.36 + 0.53 * sin(phase * 1.63 - 1.26)
          pose(hinge, s * 4.21, 0, 0, -s * 0.46, 0, s * fold).premultiply(tip)
          box.put(steel, s * 3.25, 0, 0, 6.6, 0.42, 0.7, 0, 0, 0, hinge)
          lamp.put(glow, s * 3.25, 0, -0.35, 6.6, 0.16, 0.13, 0, 0, 0, hinge)
          for (let j = 0; j < 10; j++) {
            const span = 7.1 - j * 0.42
            const dx = j * 0.73 - 1.22
            shell.put(
              j % 2 ? steel : pearl,
              s * dx,
              0,
              span * 0.43,
              1.16,
              0.36,
              span,
              0.04,
              -s * 0.19,
              0,
              hinge,
            )
            lamp.put(
              glow,
              s * (dx - 0.09),
              -0.18,
              span * 0.54,
              0.145,
              0.09,
              span * 0.81,
              0.04,
              -s * 0.19,
              0,
              hinge,
            )
          }
        }
      }
    }
  }
  flyers() {
    const { x, z, t, q, box, lamp, shell } = this
    for (let i = -4; i <= 3; i++) {
      const line = i * 320
      if (abs(z - line) > 280 + 90 * q) continue
      const dir = i % 2 === 0 ? 1 : -1
      for (let j = 0; j < 5; j++) {
        const a = mod(t * 15 + j * 640 + line * 0.44 + 1555, 3200) - 1600
        if (abs(x - a * dir) < 290 + 85 * q)
          this.dragon(a * dir, line, (-dir * PI) / 2, t * 1.65 + i + j, dir < 0 ? 0xff438d : aqua)
      }
    }
    for (let k = grid(x) - 320; k <= grid(x) + 320; k += 160) {
      if (abs(k) > 1600) continue
      for (let j = 0; j < 10; j++) {
        const dir = j % 2 ? 1 : -1,
          az = mod(dir * 32 * t + j * 320 + k * 2.63, 3200) - 1600
        if (abs(az - z) > 370) continue
        pose(
          origin,
          k + dir * 8,
          56 + dir * 6 + 3 * sin(t + j),
          az,
          dir === 1 ? PI : 0,
          0.06,
          0.08 * sin(0.7 * t + j),
        )
        shell.put(pearl, 0, 0, 0, 3.36, 1.21, 6.5)
        shell.put(glass, 0, 0.79, -0.42, 2.41, 0.95, 3.95)
        for (const s of sides) {
          box.put(steel, s * 2.32, 0, 0.4, 1.86, 0.27, 1.71, 0, -s * 0.32)
          shell.put(carbon, s * 3, -0.13, 0.64, 1.21, 1, 3.74)
          lamp.put(aqua, s * 3, -0.15, 2.41, 0.78, 0.57, 0.43)
          lamp.put(milk, s * 3, -0.15, -1.02, 0.69, 0.27, 0.41)
        }
      }
    }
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
          if (abs(axis ? j : i) === 640) continue
          const count = region === 2 ? 2 : region === 0 ? 6 + q : 4
          for (let n = 0; n < count; n++) {
            const id = (i * 7 + j * 3) / 160 + n * 17 + axis * 9
            const across = n === 0 && region !== 2 && abs(i) <= 800 && abs(j) <= 800
            // Walk through only in the gap between two car platoons.
            const length = across ? 28 : 114,
              speed = across ? 1.4 : 1.12 + 0.11 * (id & 3)
            const phase = across ? ((80 * axis + i + j) / 16) * speed : id * 53 + 19
            const u = mod(t * speed + phase, 2 * length),
              dir = u < length ? 1 : -1
            const along = length - abs(u - length) - length * 0.5
            const offset = across ? 13 : (n % 2 === 0 ? 1 : -1) * (12.7 + mod(id, 3) * 0.87)
            const a = across ? along : offset,
              b = across ? offset : 80 + along
            const cx = i + (axis ? b : a),
              cz = j + (axis ? a : b),
              d2 = (cx - x) ** 2 + (cz - z) ** 2
            if (d2 > range * range) continue
            pose(
              origin,
              cx,
              height(cx, cz),
              cz,
              Boolean(axis) !== across ? (-dir * PI) / 2 : dir > 0 ? PI : 0,
            )
            const step = sin(t * speed * 4.66 + id)
            if (region === 2) this.deer(step)
            else this.walker(step, id, region === 4 ? n % 2 === 0 : (id & 7) === 3, d2 < 55 * 55)
          }
        }
      }
    }
  }
  walker(step, id, robot, near) {
    const { box, shell, lamp } = this
    const top = robot ? pearl : coats[id & 7],
      skin = robot ? steel : faces[(id >> 1) & 3]
    const hip = 0.82 + 0.04 * (1 - step * step)
    shell.put(top, 0, hip + 0.32, 0, robot ? 0.61 : 0.47, 0.67, 0.34, PI)
    shell.put(skin, 0, hip + 0.84, 0, robot ? 0.49 : 0.28, 0.31, 0.3)
    if (robot) {
      lamp.put(aqua, 0, hip + 0.87, -0.146, 0.35, 0.064, 0.046)
      lamp.put(aqua, 0, hip + 0.44, 0.17, 0.24, 0.07, 0.03)
    } else if (near) {
      shell.put(carbon, 0, hip + 0.94, 0.02, 0.31, 0.16, 0.32)
      box.put(steel, 0, hip + 0.33, 0.19, 0.29, 0.44, 0.16)
    }
    for (const s of sides) {
      const a = step * s * 0.36
      pose(joint, 0.104 * s, hip, 0, 0, a).premultiply(origin)
      box.put(carbon, 0, -0.4, 0, 0.156, 0.83, 0.18, 0, 0, 0, joint)
      if (!near) continue
      box.put(robot ? pearl : steel, 0, -0.793, -0.052, 0.16, 0.126, 0.31, 0, 0, 0, joint)
      pose(joint, s * (robot ? 0.33 : 0.257), hip + 0.55, 0, 0, -a).premultiply(origin)
      box.put(top, 0, -0.24, 0, 0.122, 0.55, 0.16, 0, 0, 0, joint)
      box.put(skin, 0, -0.57, -0.034, 0.115, 0.15, 0.135, 0.2, 0, 0, joint)
    }
  }
  deer(step) {
    const { box, shell } = this,
      fawn = 0xb87044
    shell.put(fawn, 0, 0.83, 0, 0.47, 0.48, 1.24)
    shell.put(fawn, 0, 1.15, -0.46, 0.23, 0.76, 0.26, -0.35)
    shell.put(fawn, 0, 1.53, -0.68, 0.32, 0.33, 0.48)
    shell.put(pearl, 0, 0.96, 0.58, 0.12, 0.23, 0.15, -0.48)
    for (const s of sides) {
      box.put(fawn, s * 0.16, 1.73, -0.57, 0.08, 0.21, 0.094, 0, 0, -s * 0.58)
      for (const e of sides) {
        const a = s * e * step * 0.45
        box.put(0x844021, s * 0.134, 0.37, e * 0.39 - 0.35 * sin(a), 0.077, 0.79, 0.096, a)
      }
    }
  }
}
