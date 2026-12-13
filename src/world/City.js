import * as T from 'three'
import { district } from './Layout.js'
import { cityAtlas } from './Atlas.js'

const { PI, sin, cos } = Math
const facades = Array.from({ length: 8 }, (_, i) => [i * 256, 0, 256, 1024])
const shop = (i) => [i * 512, 1024, 512, 256],
  poster = (i) => [i * 512, 1280, 512, 256],
  sign = (i) => [i * 128, 1536, 128, 512]
const tree = (i) => [1024 + i * 256, 1536, 256, 256]
const white = [1996, 1792, 45, 256],
  shrub = [1536, 1792, 256, 256]
const water = [1792, 1792, 96, 256],
  trail = [1888, 1792, 96, 256]
const metal = 0x263048,
  shadow = 0x101724,
  steel = 0x505774,
  ivory = 0xb1cfdc
const neon = [0x00cbff, 0xff1363, 0x7364ff, 0x19ffa0, 0xff6d22, 0x9958ff]
const color = new T.Color()

// Merge the static architecture of a block into indexed geometry at generation time.
class Batch {
  pos = []
  uv = []
  rgb = []
  idx = []
  quad(x, y, z, w, h, angle, tile = white, tint = 0xffffff, level = 1) {
    const u = (cos(angle) * w) / 2,
      v = (-sin(angle) * w) / 2
    this.face(x - u, y - h / 2, z - v, x + u, y - h / 2, z + v, 0, h, 0, tile, tint, level)
  }
  face(x, y, z, u, v, w, a, b, c, [tx, ty, tw, th], tint, level) {
    const index = this.pos.length / 3
    this.pos.push(x, y, z, u, v, w, u + a, v + b, w + c, x + a, y + b, z + c)
    const l = (tx + 3) / 2048,
      r = (tx + tw - 3) / 2048,
      t = 1 - (ty + 3) / 2048,
      d = 1 - (ty + th - 3) / 2048
    this.uv.push(l, d, r, d, r, t, l, t)
    color.setHex(tint).multiplyScalar(level)
    for (let i = 0; i < 4; i++) this.rgb.push(color.r, color.g, color.b)
    this.idx.push(index, index + 1, index + 2, index, index + 2, index + 3)
  }
  box(x, y, z, w, h, d, tint, level = 1, tile = white) {
    const a = x - w / 2,
      b = x + w / 2,
      c = z - d / 2,
      e = z + d / 2,
      f = y - h / 2,
      g = y + h / 2
    this.face(a, f, e, b, f, e, 0, h, 0, tile, tint, level)
    this.face(b, f, c, a, f, c, 0, h, 0, tile, tint, level * 0.74)
    this.face(a, f, c, a, f, e, 0, h, 0, tile, tint, level * 0.84)
    this.face(b, f, e, b, f, c, 0, h, 0, tile, tint, level * 0.58)
    this.face(a, g, e, b, g, e, 0, 0, -d, white, tile === white ? tint : metal, level * 1.18)
    if (f > 0.3) this.face(a, f, c, b, f, c, 0, 0, d, white, tile === white ? tint : shadow, level * 0.5)
  }
  plant(x, z, h, i, angle, y = 0) {
    for (let j = 0; j < 2; j++)
      this.quad(
        x,
        h / 2 + y,
        z,
        h,
        h,
        angle + (j * PI) / 2,
        i === 4 ? shrub : tree(i),
        0xffffff,
        j ? 0.74 : 1,
      )
  }
  build(scene, mat, name) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, mat)
    mesh.name = name
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
}
function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

export class City {
  blocks = []
  stacks = []
  cranes = []
  orbs = []
  falls = []
  screens = []
  constructor(scene, addBox) {
    this.scene = scene
    this.solid = addBox
    const map = cityAtlas(seeded(7844))
    this.fx = new Effects(scene, map)
    this.lit = new T.MeshBasicMaterial({ map, vertexColors: true })
    this.plants = new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide, alphaTest: 0.47 })
    for (let x = -1520; x < 1600; x += 160) {
      for (let z = -1520; z < 1120; z += 160) {
        if ((x === -80 && z === 240) || (x === 400 && (z === 240 || z === 400))) continue
        this.block(x, z)
      }
    }
  }
  block(x, z) {
    const kind = district(x, z),
      far = new Batch(),
      near = new Batch(),
      trees = new Batch()
    const rng = seeded((x + 1600) * 119011 + (z + 1600) * 2179)
    const rand = (a, b) => a + (b - a) * rng(),
      pick = (n) => Math.floor(rng() * n)
    const solid = this.solid
    const hero = x === 80 && z === 80
    const tower = (u, v, w, h, d, accent, style) => {
      const tech = kind === 4,
        roof = tech ? ivory : metal
      far.box(u, h / 2, v, w, h, d, 0xffffff, tech ? 1.24 : 1, facades[style])
      solid(u, v, w, d, h)
      far.box(u, h + 0.5, v, w + 0.5, 1, d + 0.5, roof)
      far.box(u, h - 1.5, v, w + 0.8, 0.5, d + 0.8, accent, 2.7)
      for (const i of [-1, 1]) {
        far.box(u + i * w * 0.495, h * 0.56, v + i * d * 0.495, 1.6, h * 0.9, 1.6, roof)
        far.box(u + i * w * 0.51, h * 0.55, v + i * d * 0.51, 0.4, h * 0.85, 0.4, accent, 2)
      }
      if (tech) {
        for (let j = 16; j < h; j += 16) far.box(u, j, v, w + 2, 2.5, d + 2, ivory)
      } else if (style === 0 || style === 5) {
        for (let j = 0; j < 3; j++) {
          const f = 0.8 - j * 0.19,
            y = h + 14 * j
          far.box(u, y + 7, v, w * f, 14, d * f, 0xffffff, 1, facades[style])
          far.box(u, y + 14, v, w * f + 0.6, 0.46, d * f + 0.6, accent, 2.2)
        }
        for (let j = -1; j <= 1; j++) far.box(u + j * 2, h + 52, v, 0.44, 24 - j * j * 8, 0.44, ivory)
      } else if (style % 2) {
        far.box(u, h + 6, v, 0.5 * w, 12, 0.56 * d, steel)
        far.box(u, h + 18, v, 1.2, 27, 1.2, metal)
        far.box(u, h + 32, v, 1.5, 1.5, 1.5, 0xff3515, 4)
      } else {
        far.box(u, h * 0.72, v, w + 0.8, 2, d + 0.8, metal)
        far.box(u, h * 0.7, v, w + 0.9, 0.35, d + 0.9, accent, 2)
      }
    }
    const street = (u, v, w, d, side, accent, signature) => {
      // Shopfront axis follows the exterior face of each tower.
      const nx = Math.round(sin(side)),
        nz = Math.round(cos(side)),
        span = nx ? d : w
      const baseX = u + (nx * w) / 2,
        baseZ = v + (nz * d) / 2
      const panel = (a, b, y, width, height, tile, level) =>
        near.quad(
          baseX + nz * a + nx * b,
          y,
          baseZ - nx * a + nz * b,
          width,
          height,
          side,
          tile,
          0xffffff,
          level,
        )
      const trim = (a, b, y, width, height, depth, color, power) =>
        near.box(
          baseX + nz * a + nx * b,
          y,
          baseZ - nx * a + nz * b,
          nx ? depth : width,
          height,
          nz ? depth : width,
          color,
          power,
        )
      trim(0, 0.14, 4.6, span, 9.2, 0.32, shadow)
      const count = Math.round(span / 13)
      for (let i = 0; i < count; i++) {
        const center = span * ((i + 0.5) / count - 0.5),
          size = span / count
        panel(center, 0.34, 3, size - 0.22, 6, shop(signature ? i % 4 : pick(4)), 1.6)
        trim(center - size * 0.5, 0.33, 4, 0.44, 8, 0.77, steel)
        for (let k = -2; k <= 2; k++) trim(center + k * 2, 0.36, 7.42, 1.63, 1, 0.18, metal)
      }
      trim(0, 1, 6.48, span, 0.67, 2.15, metal)
      trim(0, 2.1, 6.53, span, 0.12, 0.08, accent, 3)
      trim(0, 0.61, 8.48, span, 0.2, 1.5, accent, 2.8)
      const big = signature ? 0 : pick(4),
        offset = signature ? 0 : rand(-0.08, 0.08) * span
      trim(offset, 0.38, 15, 23, 12, 0.84, metal)
      panel(offset, 0.86, 15, 22, 11, poster(big), 1.75)
      this.screens.push({ x: baseX + nz * offset + nx * 0.96, z: baseZ - nx * offset + nz * 0.96, side })
      for (const s of [-1, 1]) {
        const p = s * (span / 2 - 3.7),
          height = signature ? 15 : rand(13, 21)
        const id = signature ? (s > 0 ? 0 : 1) : pick(8)
        trim(p, 0.58, 9 + height / 2, 5.2, height + 0.45, 1.25, shadow)
        panel(p, 1.25, 9 + height / 2, 4.74, height, sign(id), 2.3)
        trim(p, 1.68, 12, 0.8, 12, 3.5, metal)
        for (const dir of [-1, 1])
          near.quad(
            baseX + nz * (p + dir * 0.42) + nx * 1.69,
            12,
            baseZ - nx * (p + dir * 0.42) + nz * 1.69,
            3.46,
            11.88,
            side + (dir * PI) / 2,
            sign((id + 3) % 8),
            0xffffff,
            2.2,
          )
      }
    }
    if (kind === 0 || kind === 4) {
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const skyline = kind === 4,
            prime = hero && a < 0 && b < 0
          const w = prime ? 47 : rand(36, 49),
            d = prime ? 49 : rand(36, 49)
          const u = x + a * 33,
            v = z + b * 33
          const h = skyline ? rand(47, 154) : rand(78, 255)
          const accent = prime ? neon[0] : skyline ? neon[pick(2) * 3] : neon[pick(6)]
          tower(u, v, w, h, d, accent, prime ? 1 : pick(8))
          if (skyline) {
            near.box(u, 7, v, w + 2, 2, d + 2, ivory)
            near.box(u, 6, v, w + 2.1, 0.23, d + 2.1, accent, 3)
            near.quad(u + a * (w / 2 + 1.2), 13, v, 19, 9.5, (a * PI) / 2, poster(1), 0xffffff, 1.35)
            for (let j = -1; j <= 1; j++) near.box(u + j * 13, 3, v + b * (d * 0.5 + 1), 2, 6, 2, ivory)
          } else {
            street(u, v, w, d, (a * PI) / 2, accent, prime)
            street(u, v, w, d, b < 0 ? PI : 0, accent, false)
          }
          for (let i = -1; i <= 1; i++) {
            trees.plant(x + a * 62, v + i * 21, rand(7, 12), skyline ? 2 : i === 0 ? 0 : 3, rng())
            trees.plant(u + i * 21, z + b * 62, rand(7, 12), skyline ? 2 : i === 0 ? 0 : 3, rng())
          }
        }
      if (kind === 4) {
        this.orbs.push({ x, z })
        far.box(x, 12, z, 8, 24, 8, ivory)
        solid(x, z, 8, 8, 24)
        far.box(x, 24, z, 16, 2, 16, neon[0], 2)
      } else if (hero || rng() < 0.48) {
        tower(x, z, 18, hero ? 342 : rand(201, 300), 18, neon[0], 1)
      }
    } else if (kind === 2) {
      const waterfall = [
        [-880, 80],
        [-1200, -560],
        [-1360, 560],
      ].some(([u, v]) => u === x && v === z)
      if (waterfall) {
        for (let i = -5; i <= 5; i++) {
          const h = Math.abs(i) < 2 ? 49 : rand(26, 62),
            u = x + i * 9
          far.box(u, h / 2, z - 30, 9.1, h, 23, 0x354450, rand(0.7, 1.3))
          far.box(u, h, z - 30, 9.1, 1.3, 23, 0x326136)
          if (Math.abs(i) >= 2) trees.plant(u, z - 27, rand(6, 13), 1, rng(), h)
          solid(u, z - 30, 9, 23, h)
        }
        // Snowmelt pools drain into a shallow winding channel alongside the dirt turnout.
        near.face(x - 17, 0.04, z + 24.5, x + 17, 0.04, z + 24.5, 0, 0, -43, water, 0xffffff, 1)
        const bank = (k) => x - 12 - 6 * sin(k * 0.78) - 0.42 * k
        for (let k = 0; k < 10; k++) {
          const u = bank(k + 1),
            v = z + 28 + 4 * k
          near.face(u - 3, 0.013, v, u + 3, 0.013, v, bank(k) - u, 0, -4, water, 0xffffff, 1)
          near.face(x - 5, 0.001, v, x + 5, 0.001, v, 0, 0, -4, trail, 0xffffff, 1)
          for (const j of [-1, 1]) {
            trees.plant(u + j * 3, v, rand(1, 3), 4, rng())
            near.box(u + j * 3, 0.06, v - 1, rand(0.7, 2), rand(0.3, 0.8), 1.9, 0x495c5b)
          }
        }
        for (const s of [-1, 1]) {
          for (let j = 0; j < 4; j++) {
            const u = x + s * 7,
              v = z + 29 + j * 10
            near.box(u, 0.65, v, 0.27, 1.3, 0.27, metal)
            near.box(u, 1.27, v, 0.3, 0.17, 0.3, neon[3], 2)
          }
          trees.plant(x + s * 11, z + 27, 14, 0, rng())
          for (let j = 0; j < 35; j++) {
            const u = x + s * rand(15, 38),
              y = rand(0, 38),
              v = z - rand(11, 17)
            const w = rand(3.6, 8),
              h = rand(2, 7)
            near.box(u, y, v, w, h, 7, 0x415056, rand(0.47, 1.1))
            near.box(u, y + h * 0.5, v, w + 0.15, 0.38, 7.15, 0x3e753e)
            trees.plant(u, v + 1, rand(1.5, 5), 4, rng(), y + h * 0.5)
          }
        }
        solid(x, z + 3, 34, 43, 0.2)
        for (let i = -5; i <= 5; i++)
          for (const s of [-1, 1]) {
            const u = x + s * 17,
              v = z + 3 + i * 4
            near.box(u, 0.36, v, rand(2, 4), rand(1, 3), 4.2, 0x425563)
            trees.plant(u, v, rand(2, 4), 4, rand(0, PI))
          }
        // A set of offset curtains gives the cascade a broken surface and depth.
        for (let i = -7; i <= 7; i++) {
          const u = x + i * 1.75,
            v = z - 17 + rand(0, 0.9),
            drop = rand(47, 51)
          far.quad(
            u,
            drop * 0.5,
            v,
            rand(1.45, 3),
            drop,
            0,
            [1024, 1792, 256, 256],
            0xffffff,
            rand(0.47, 1.1),
          )
        }
        this.falls.push({ x, z: z - 16 })
      }
      for (let i = 0; i < 147; i++) {
        const u = x + rand(-62, 62),
          v = z + rand(-62, 62),
          h = rand(8, 37)
        if (waterfall && (Math.abs(u - x) < 28 || v < z - 16)) continue
        trees.plant(u, v, h, pick(9) ? 1 + pick(3) : 0, rand(0, PI))
        trees.plant(u + 1.1, v + 1.1, rand(1.2, 4.8), 4, rng())
        if (h > 18) solid(u, v, h * 0.044, h * 0.044, h * 0.5)
      }
    } else if (kind === 3) {
      for (let i = 0; i < 41; i++) trees.plant(x + rand(-62, 62), z + rand(-62, 62), rand(7, 18), 3, rng())
      if (x < -640 || x > 640) {
        for (let i = -4; i <= 4; i++) {
          let h = rand(24, 69),
            u = x + i * 12,
            v = z - 26 + rand(-7, 7)
          far.box(u, h / 2, v, 12, h, 28, 0x58637a, rand(0.48, 0.91))
          far.box(u, h, v, 12, 1, 28, 0x44633a)
          solid(u, v, 12, 28, h)
          trees.plant(u, v, rand(10, 18), 3, rng(), h)
        }
      } else if (x !== 80 && x !== -80) {
        // Observation lighthouse and cantilevered hotel decks.
        far.box(x, 24, z, 9, 48, 9, ivory)
        solid(x, z, 9, 9, 48)
        for (let i = 0; i < 3; i++) far.box(x, 9 + i * 14, z, 9.2, 6, 9.2, 0xc03137)
        far.box(x, 48, z, 14, 1, 14, shadow)
        far.box(x, 51, z, 9, 5, 9, 0xffdc77, 3)
        far.box(x, 54, z, 12, 1.5, 12, metal)
        far.box(x + 33, 9, z - 18, 28, 18, 48, 0xffffff, 1.3, facades[5])
        solid(x + 33, z - 18, 28, 48, 18)
        for (let j = 1; j <= 6; j++) far.box(x + 33, j * 3, z - 18, 32, 0.46, 51, ivory)
      }
    } else {
      // Ore processing halls, cargo stacks and an actuated gantry.
      for (const a of [-1, 1]) {
        const u = x + 30 * a,
          v = z - 30,
          h = rand(16, 37)
        far.box(u, h / 2, v, 49, h, 52, 0x8c7679)
        solid(u, v, 49, 52, h)
        far.box(u, h * 0.61, v, 49.2, h * 0.34, 52.2, 0xffffff, 1.8, facades[2])
        far.box(u, h, v, 51, 1.8, 54, steel)
        for (let i = -4; i <= 4; i++) near.box(u + i * 5.4, h / 2, v, 1, h, 53, metal)
        for (const s of [-1, 1]) {
          far.box(u + 7 * s, h + 16, v, 5, 32, 5, 0x685b64)
          for (let k = 0; k < 3; k++)
            far.box(u + 7 * s, h + 30 - 5 * k, v, 5.16, 2, 5.16, k === 1 ? ivory : 0xff4423)
        }
        this.stacks.push({ x: u + 7, z: v, y: h + 32 })
        for (let j = 0; j < 4; j++)
          for (let k = 0; k < 2; k++) {
            const height = 3 * (1 + pick(5)),
              cx = u + j * 3.7 - 6,
              cz = z + 12 + k * 36
            far.box(cx, height / 2, cz, 3.52, height, 13, [0xb13d25, 0x96301d, 0x1a4a75, 0x53777e][pick(4)])
            for (let t = 3; t < height; t += 3) near.box(cx, t, cz, 3.6, 0.2, 13.1, metal)
            solid(cx, cz, 3.52, 13, height)
          }
        for (const s of [-1, 1]) {
          far.box(x + 47 * a, 13, z + 29 + s * 9, 3, 26, 3, 0xc95328)
          solid(x + 47 * a, z + 29 + s * 9, 3, 3, 26)
        }
        far.box(x + 47 * a, 25, z + 29, 5, 3, 23, 0xe89616)
        far.box(x, 26, z + 29 + a * 9, 98, 2, 2, 0xff9621)
        far.box(x, 25, z + 29 + a * 9, 98, 0.23, 2.1, 0xff5811, 2)
      }
      this.cranes.push({ x, z: z + 29 })
    }
    const block = { x, z }
    if (far.idx.length) block.far = far.build(this.scene, this.lit, 'Skyline')
    if (near.idx.length) block.near = near.build(this.scene, this.lit, 'Shopping promenade')
    if (trees.idx.length) block.trees = trees.build(this.scene, this.plants, 'Canopy')
    this.blocks.push(block)
  }
  update(x, z, time, night, quality = 1) {
    this.lit.color.setScalar(1.15 + 0.09 * night)
    this.plants.color.setRGB(1.04 - 0.45 * night, 1.07 - 0.54 * night, 1.03 - 0.32 * night)
    const far = (480 + quality * 178) ** 2,
      near = (235 + quality * 65) ** 2
    this.fx.update(this, x, z, time, near)
    for (const b of this.blocks) {
      const d = (x - b.x) ** 2 + (z - b.z) ** 2
      if (b.far) b.far.visible = d < far
      if (b.near) b.near.visible = d < near
      if (b.trees) b.trees.visible = d < near * 1.72
    }
  }
}

// Nearby movement uses one machinery draw and one soft-particle draw.
const mat4 = new T.Matrix4(),
  size = new T.Vector3(),
  base = new T.Euler()
class Effects {
  constructor(scene, map) {
    const smoke = new T.PlaneGeometry(1, 1)
    const uv = smoke.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (1280 + uv.getX(i) * 256) / 2048, (uv.getY(i) * 256) / 2048)
    const pool = (count, geo, mat) => {
      const mesh = new T.InstancedMesh(geo, mat, count)
      mesh.frustumCulled = false
      mesh.count = 0
      mesh.setColorAt(0, color)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
      scene.add(mesh)
      return mesh
    }
    this.rig = pool(540, new T.BoxGeometry(), new T.MeshBasicMaterial())
    this.cloud = pool(
      330,
      smoke,
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        opacity: 0.46,
        side: T.DoubleSide,
      }),
    )
  }
  put(mesh, x, y, z, w, h, d, tint, angle = 0, power = 1, tilt = 0) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    mat4
      .makeRotationFromEuler(base.set(tilt, angle, 0, 'YXZ'))
      .scale(size.set(w, h, d))
      .setPosition(x, y, z)
    mesh.setMatrixAt(mesh.count, mat4)
    mesh.setColorAt(mesh.count++, color.setHex(tint).multiplyScalar(power))
  }
  update(city, x, z, t, r) {
    const { rig, cloud } = this
    rig.count = cloud.count = 0
    for (const s of city.screens) {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 > r) continue
      const phase = (t * 0.28 + Math.abs(s.x * 0.03 + s.z * 0.07)) % 1
      this.put(rig, s.x, 20.5 - phase * 11, s.z, 21.9, 0.066, 0.02, 0xeaffff, s.side, 2.7)
    }
    for (const s of city.cranes) {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 > r) continue
      const phase = t * 0.31 + s.x + s.z,
        cx = s.x + 32 * cos(phase),
        len = 9 + 4 * cos(phase * 2)
      this.put(rig, cx, 26, s.z, 6, 3.5, 17, 0xd33212)
      this.put(rig, cx, 24 - len, s.z, 4.2, 3.1, 11, 0xdf8912)
      for (const side of [-1, 1]) this.put(rig, cx, 24.4 - len / 2, s.z + side * 4, 0.13, len, 0.13, shadow)
    }
    for (const s of city.stacks) {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 > r) continue
      for (let i = 0; i < 8; i++) {
        const p = (t * 0.1 + i / 8 + Math.abs(s.x * 0.013)) % 1,
          w = 6 + 26 * p
        this.put(
          cloud,
          s.x + p * p * 36,
          s.y + p * 48,
          s.z + cos(i + p) * 6 * p,
          w,
          w,
          1,
          0x8296ad,
          Math.atan2(x - s.x, z - s.z),
          0.1 + sin(PI * p),
        )
      }
    }
    for (const s of city.falls) {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 > r) continue
      for (let i = 0; i < 98; i++) {
        const p = (t * 0.45 + i * 0.6169) % 1,
          u = s.x + 12.85 * cos(311 * i),
          v = s.z + 0.3 + sin(i) * 0.6
        this.put(rig, u, 49.5 - 47 * p * p, v, 0.17, 0.2 + 4 * p, 0.16, 0xabf7ff, 0, 1.48)
        if (i < 44)
          this.put(cloud, u, 1.35 + p * 2.6, v + p * 6, 7, 5, 1, ivory, Math.atan2(x - u, z - v), 1.5)
      }
    }
    for (const s of city.orbs) {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 > r) continue
      for (let i = 0; i < 32; i++) {
        const angle = (i * PI) / 16,
          phase = t * 0.56 + s.x
        const u = 16 * sin(angle),
          v = 16 * cos(angle)
        this.put(
          rig,
          s.x + u,
          47 + v * cos(phase),
          s.z + v * sin(phase),
          1.4,
          1.4,
          1.4,
          0x03dcee,
          t + angle,
          1.8,
        )
        this.put(
          rig,
          s.x + u * cos(phase * 0.74),
          47 + v,
          s.z + u * sin(phase * 0.74),
          0.8,
          0.8,
          0.8,
          0xb471ff,
          t + angle,
          2.6,
        )
      }
    }
    for (const mesh of [rig, cloud]) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}
