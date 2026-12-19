import * as T from 'three'
import { attribute, float, positionLocal, sin as tslSin, time, uniform, vec3 } from 'three/tsl'
import { district, sceneryZone, ZONE } from './Layout.js'
import { city } from './Bangladesh.js'
import { cityAtlas } from './Atlas.js'
import { atlasUV, ATLAS_WIDTH, ATLAS_HEIGHT } from './AtlasSize.js'
import { village as villageTiles } from './Village.js'
import { ground as groundTiles } from './Ground.js'
import {
  facade,
  shop,
  sign,
  poster,
  flag,
  tree,
  plantTile as plant,
  white,
  shrub,
  water,
  trail,
} from './Tiles.js'
import { villageBlock } from './VillageBuilder.js'

const { PI, sin, cos } = Math
// Villages spread over a small cluster of rural blocks. The cluster centre
// is derived from the block coordinates so the same village always appears
// in the same place, without needing to store it. Only the countryside belt
// carries villages; the forest belt stays woodland and the farmland belt
// stays open, so the two reads do not blur into one another.
export function villageCluster(x, z, seed) {
  // Work in 480 m cells, which is three street blocks across.
  const cx = Math.floor(x / 480),
    cz = Math.floor(z / 480)
  const h = Math.sin(cx * 127.1 + cz * 311.7 + seed * 0.37) * 43758.5453
  const g = Math.sin(cx * 269.5 + cz * 183.3 + seed * 0.71) * 24634.6345
  const fx = h - Math.floor(h),
    fz = g - Math.floor(g)
  // The cluster sits inside the cell, and only about half of the cells
  // carry a village at all.
  if (fx > 0.5) return 0
  const ox = (fx / 0.5) * 320 - 160,
    oz = (fz - 0.5) * 300
  const du = x - (cx * 480 + 240 + ox),
    dv = z - (cz * 480 + 240 + oz)
  const d = Math.hypot(du, dv)
  // Blocks near the cluster centre hold the houses; the outer ring is
  // fields, so the village thins out naturally at its edge.
  if (d > 168) return 0
  return 1 - d / 168
}
const metal = 0x525d60,
  shadow = 0x292726,
  ivory = 0xe6ddc5
const cloth = [0x207d67, 0xcb492c, 0x397499, 0xe2a537, 0xa63530]
const color = new T.Color()

// Merge the static architecture of a block into indexed geometry at generation time.
class Batch {
  pos = []
  uv = []
  rgb = []
  idx = []
  // Per vertex wind data for the vegetation: height above the trunk and a
  // per plant phase, so neighbouring trees do not sway in lockstep.
  wind = []
  quad(x, y, z, w, h, angle, tile = white, tint = 0xffffff, level = 1) {
    const u = (cos(angle) * w) / 2,
      v = (-sin(angle) * w) / 2
    this.face(x - u, y - h / 2, z - v, x + u, y - h / 2, z + v, 0, h, 0, tile, tint, level)
  }
  face(x, y, z, u, v, w, a, b, c, [tx, ty, tw, th], tint, level) {
    const index = this.pos.length / 3
    this.pos.push(x, y, z, u, v, w, u + a, v + b, w + c, x + a, y + b, z + c)
    const { l, r, t, d } = atlasUV(tx, ty, tw, th)
    this.uv.push(l, d, r, d, r, t, l, t)
    // `level` was authored as baked directional shading for an unlit material.
    // Now that the city is lit for real, keep only the material variety it
    // also carried and let the sun supply the direction.
    color.setHex(tint).multiplyScalar(0.72 + (level - 0.5) * 0.34)
    for (let i = 0; i < 4; i++) this.rgb.push(color.r, color.g, color.b)
    this.idx.push(index, index + 1, index + 2, index, index + 2, index + 3)
    // Static geometry carries no wind response.
    for (let i = 0; i < 4; i++) this.wind.push(0, 0)
  }
  // A ground surface spread across a patch. The patch is cut into a grid of
  // squares, and every square repeats the atlas cell across itself, so the
  // grain of the surface keeps its scale instead of being stretched over the
  // whole patch.
  //
  // The cells meet exactly, and each one samples all the way to the edge of
  // its atlas cell. The ground surfaces are painted so they wrap, so the
  // texture continues across the seam and no line shows between the squares.
  ground(x0, z0, w, d, y, tile, tint = 0xffffff, level = 1, cell = 26, jitter = 0) {
    const [tx, ty, tw, th] = tile
    const cols = Math.max(1, Math.round(w / cell)),
      rows = Math.max(1, Math.round(d / cell))
    const stepX = w / cols,
      stepZ = d / rows
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const ax = x0 + i * stepX,
          az = z0 + j * stepZ
        // Each square repeats the atlas cell across itself, so a meadow
        // shows the same tufts of grass at a believable scale everywhere.
        const cellsX = Math.max(1, Math.round(stepX / cell)),
          cellsZ = Math.max(1, Math.round(stepZ / cell))
        const sx = stepX / cellsX,
          sz = stepZ / cellsZ
        // A small offset per square breaks up the repetition.
        const ox = jitter ? (Math.random() - 0.5) * jitter : 0
        const oz = jitter ? (Math.random() - 0.5) * jitter : 0
        const index = this.pos.length / 3
        for (let a = 0; a <= cellsX; a++)
          for (let b = 0; b <= cellsZ; b++) {
            const px = tx + (a / cellsX) * tw
            const py = ty + (b / cellsZ) * th
            this.pos.push(ax + ox + sx * a, y, az + oz + sz * b)
            this.uv.push(px / ATLAS_WIDTH, 1 - py / ATLAS_HEIGHT)
          }
        color.setHex(tint).multiplyScalar(0.72 + (level - 0.5) * 0.34)
        const count = (cellsX + 1) * (cellsZ + 1)
        for (let k = 0; k < count; k++) {
          this.rgb.push(color.r, color.g, color.b)
          this.wind.push(0, 0)
        }
        for (let a = 0; a < cellsX; a++)
          for (let b = 0; b < cellsZ; b++) {
            const p = index + b * (cellsX + 1) + a
            this.idx.push(p, p + 1, p + cellsX + 2, p, p + cellsX + 2, p + cellsX + 1)
          }
      }
  }
  // A foliage card. `sway` records how high above the trunk each vertex
  // sits and the phase of the plant, which the vertex shader uses to bend
  // the canopy without moving the trunk.
  leaf(x, y, z, u, v, w, a, b, c, tile, tint, level, base, phase) {
    const index = this.pos.length / 3
    this.pos.push(x, y, z, u, v, w, u + a, v + b, w + c, x + a, y + b, z + c)
    const { l, r, t, d } = atlasUV(tile[0], tile[1], tile[2], tile[3])
    this.uv.push(l, d, r, d, r, t, l, t)
    color.setHex(tint).multiplyScalar(0.72 + (level - 0.5) * 0.34)
    for (let i = 0; i < 4; i++) this.rgb.push(color.r, color.g, color.b)
    this.idx.push(index, index + 1, index + 2, index, index + 2, index + 3)
    // The canopy leans more the further it is from the trunk, so the bend
    // curves instead of shearing the whole card sideways.
    const heights = [0, 0, 1, 1].map((k) => Math.min(1, Math.max(0, (y + b * k - base) / Math.max(0.001, b))))
    for (const h of heights) this.wind.push(h, phase)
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
  drum(x, y, z, r, h, tint) {
    for (let j = 0; j < 8; j++) {
      const a = (j * PI) / 4,
        b = a + PI / 4
      this.face(
        x + sin(a) * r,
        y,
        z + cos(a) * r,
        x + sin(b) * r,
        y,
        z + cos(b) * r,
        0,
        h,
        0,
        white,
        tint,
        0.77 + 0.23 * cos(a),
      )
    }
    this.box(x, y + h, z, r * 1.8, 0.1, r * 1.8, tint)
  }
  plant(x, z, h, i, angle, y = 0) {
    const width = h * (i === 4 ? 1 : 0.92 + 0.18 * sin(angle * 4))
    // Each plant gets its own phase so a row of trees does not sway in
    // lockstep, and the wind rises from the trunk to the crown.
    const phase = (x * 12.9898 + z * 78.233) % 6.283185
    for (let j = 0; j < 2; j++) {
      const facing = angle + (j * PI) / 2,
        halfU = (cos(facing) * width) / 2,
        halfV = (-sin(facing) * width) / 2
      this.leaf(
        x - halfU,
        y,
        z - halfV,
        x + halfU,
        y,
        z + halfV,
        0,
        h,
        0,
        i === 4 ? shrub : plant(i),
        0xffffff,
        (j ? 0.75 : 1) * (0.94 + 0.14 * cos(x + z)),
        y,
        phase,
      )
    }
  }
  build(scene, mat, name) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.idx)
    // Every quad is wound counter-clockwise when seen from outside, so the
    // face normal can be read straight from the vertex order. Smooth shading
    // across a quad would round off the crisp masonry edges, so each quad
    // keeps a flat normal.
    const normal = new Float32Array(this.pos.length)
    for (let i = 0; i < this.idx.length; i += 3) {
      const a = this.idx[i] * 3,
        b = this.idx[i + 1] * 3,
        c = this.idx[i + 2] * 3
      const ux = this.pos[b] - this.pos[a],
        uy = this.pos[b + 1] - this.pos[a + 1],
        uz = this.pos[b + 2] - this.pos[a + 2]
      const vx = this.pos[c] - this.pos[a],
        vy = this.pos[c + 1] - this.pos[a + 1],
        vz = this.pos[c + 2] - this.pos[a + 2]
      let nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx
      const length = Math.hypot(nx, ny, nz)
      if (length < 1e-9) continue
      nx /= length
      ny /= length
      nz /= length
      for (const v of [a, b, c]) {
        normal[v] += nx
        normal[v + 1] += ny
        normal[v + 2] += nz
      }
    }
    for (let i = 0; i < normal.length; i += 3) {
      const length = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1
      normal[i] /= length
      normal[i + 1] /= length
      normal[i + 2] /= length
    }
    g.setAttribute('normal', new T.BufferAttribute(normal, 3))
    // The wind parameters let the vertex shader bend the foliage.
    if (this.wind.length === this.pos.length) {
      g.setAttribute('aWind', new T.BufferAttribute(new Float32Array(this.wind), 2))
    }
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

// A raised public exhibit faces the discovery point on the main avenue. All
// structures sit inside the same solid plinth, clear of the surrounding roads.
function landmark(far, lit, trees, solid) {
  const { id } = city
  const x = -39, z = -66
  const box = (dx, y, dz, w, h, d, color) => far.box(x + dx, y + 3, z + dz, w, h, d, color)
  const red = 0xc63932, gold = 0xf9ae38, blue = 0x234d62, white = 0xfff8e7
  box(0, -1.5, 0, 30, 3, 54, 0x305447)
  solid(x, z, 30, 54, 3.24)
  box(0, 0.12, 0, 30, 0.24, 54, ivory)
  const plaque = [1280, 1792, 256, 80]
  lit.quad(x + 15.04, 1.5, z, 9, 2.75, PI / 2, plaque)
  lit.quad(x, 1.5, z + 27.04, 9, 2.75, 0, plaque)
  const emblem = [1280, 1880, 160, 160]
  if (id === 'dhaka') {
    // The central frame and red disc are flanked by four shorter pairs.
    trees.quad(x - 1, 12, z, 14, 14, PI / 2, emblem)
    for (let i = -2; i <= 2; i++) {
      const h = i ? 15 - 3 * Math.abs(i) : 19
      const u = i ? 3 + Math.abs(i) * 2 : 2
      for (const side of i ? [-1, 1] : [-1, 0, 1])
        box(u, h / 2, i * 9 + side * (i ? 2 : 4), 1.3, h, 0.94, white)
      box(u, h, i * 9, 1.3, 1, i ? 5 : 9, white)
    }
  } else if (id === 'sylhet') {
    box(0, 9, 0, 7, 18, 7, red)
    for (const y of [1, 10, 17.7]) box(0, y, 0, 8, 0.6, 8, ivory)
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2
      lit.quad(x + 3.53 * sin(a), 17, z + 3.53 * cos(a), 6, 6, a, emblem)
      box(0, 18.5 + i, 0, 8 - 1.6 * i, 1, 8 - 1.6 * i, blue)
    }
    far.drum(x, 25, z, 0.24, 3, gold)
  } else if (id === 'chattogram') {
    for (const side of [-1, 1]) {
      const u = side * 12
      for (const s of [-1, 1]) {
        box(0, 11, u + s * 7, 3, 22, 2, gold)
        box(0, 17, u + s * 3, 0.2, 10, 0.2, metal)
      }
      box(0, 22, u, 3, 2, 22, gold)
      box(0, 12, u, 4, 3.5, 10, red)
      for (let i = -1; i <= 1; i++) box(i * 5, 2, u, 4.8, 4, 13, cloth[i + 1])
    }
  } else if (id === 'rajshahi') {
    box(-3, 4, 0, 14, 8, 45, 0xbc6444)
    for (let i = -5; i <= 5; i++) {
      box(7, 7, i * 4, 7, 0.6, 4, cloth[(i + 5) % 5])
      for (let j = 0; j < 4; j++) {
        const u = i * 4 + j - 1.5
        box(5, 3.8, u, 0.4, 5.9, 0.96, cloth[(i + j + 5) % 5])
        box(5.24, 1.6, u, 0.1, 0.28, 0.96, gold)
      }
    }
  } else if (id === 'khulna' || id === 'barishal') {
    const ferry = id === 'barishal'
    box(0, 1, 0, 11, 2, 39, red)
    box(0, 3, 0, 14, 2, 44, blue)
    for (let i = 0; i < (ferry ? 3 : 1); i++) {
      const y = 4 + i * 3, u = ferry ? 0 : -12, d = ferry ? 36 - i * 4 : 14
      box(0, y + 1.5, u, 10, 3, d, white)
      box(0, y + 1.9, u, 10.2, 1.2, d + 0.2, blue)
      box(0, y + 3, u, 13, 0.24, d + 2, ferry ? red : ivory)
    }
    if (!ferry) for (let j = 0; j < 3; j++) box(0, 6, 8 * j, 10, 4, 7, cloth[j])
    far.drum(x, ferry ? 16 : 10, z - 12, 1.3, 4, red)
  } else {
    const palace = id === 'rangpur', h = palace ? 13 : 9
    box(-3, h / 2, 0, 14, h, 46, palace ? 0xe8ad91 : 0xd07554)
    for (let i = -5; i <= 5; i++) {
      box(4.1, h / 2, i * 4, 0.4, h * 0.68, 2.2, blue)
      far.drum(x + 7, 3, z + i * 4, 0.62, h, ivory)
    }
    box(0, h, 0, 19, 1, 48, white)
    for (const u of palace ? [0] : [-17, 17]) {
      far.drum(x, h + 3.5, z + u, 4, 3, ivory)
      for (let j = 0; j < 4; j++) far.drum(x, h + 6.5 + j, z + u, 4 - j * 0.85, 1, palace ? red : blue)
    }
  }
}

export class City {
  blocks = []
  // Where the villages ended up, so the capture scripts and the map can
  // point at real settlements rather than guessing at coordinates.
  villages = []
  // Tracks the wetness already applied so the surface response only
  // touches the materials when the film actually changes.
  wet = -1
  // The uniform that carries the wind strength into the foliage shader.
  windStrength = uniform(0.3)
  constructor(scene, addBox) {
    this.scene = scene
    this.solid = addBox
    const map = cityAtlas(seeded(city.seed))
    // The city is lit for real. Buildings take a dry masonry response, shop
    // fronts stay self-luminous at night, and foliage keeps its cutout edge.
    this.lit = new T.MeshStandardMaterial({
      map,
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.02,
      envMapIntensity: 0.34,
    })
    this.signs = new T.MeshStandardMaterial({
      map,
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.04,
      emissiveMap: map,
      emissive: new T.Color(0xffffff),
      emissiveIntensity: 0.22,
      envMapIntensity: 0.28,
    })
    this.plants = new T.MeshStandardMaterial({
      map,
      vertexColors: true,
      side: T.DoubleSide,
      alphaTest: 0.47,
      roughness: 0.88,
      metalness: 0,
      // Foliage is a thin cutout card, so a strong environment reflection
      // washes the sky's blue across the whole plant.
      envMapIntensity: 0.14,
    })
    // Wind bends the foliage. Each plant carries its own phase and its height
    // above the trunk, so the canopy leans and recovers while the trunk stays
    // planted. The sway grows with the square of the height, which curves the
    // bend instead of shearing the card sideways.
    const wind = attribute('aWind', 'vec2'),
      strength = this.windStrength,
      phase = wind.y,
      reach = wind.x.mul(wind.x)
    // A slow body lean plus a faster flutter on the leaves.
    const gust = tslSin(time.mul(0.9).add(phase)).mul(0.62).add(tslSin(time.mul(2.7).add(phase.mul(1.7))).mul(0.38))
    const sway = gust.mul(reach).mul(strength)
    this.plants.positionNode = positionLocal.add(vec3(sway.mul(0.34), 0, sway.mul(0.2)))
    for (let x = -1520; x < 1600; x += 160)
      for (let z = -1520; z < 1120; z += 160) {
        if (
          (x === 80 && z === -80) ||
          (x === -80 && z === 240) ||
          (x === 400 && (z === 240 || z === 400))
        )
          continue
        this.block(x, z)
      }
  }
  block(x, z) {
    const { id, density } = city
    const kind = district(x, z),
      zone = sceneryZone(x, z),
      far = new Batch(),
      near = new Batch(),
      trees = new Batch(),
      lit = new Batch()
    const rng = seeded((x + 1600) * 119011 + (z + 1600) * 2179 + city.seed * 971)
    const rand = (a, b) => a + (b - a) * rng(),
      pick = (n) => Math.floor(rng() * n)
    const solid = this.solid
    const hero = Math.abs(x) === 80 && z === 80
    const southern = ['khulna', 'barishal', 'chattogram'].includes(id)
    const treeKind = () => (rng() < (southern ? 0.45 : 0.1) ? 3 : pick(12) === 0 ? 0 : 1 + pick(2))
    const trunks = []
    function plant(u, v, h, i = treeKind(), y = 0) {
      // Consume the angle even when rejecting a tree so the rest of the lot stays unchanged.
      const angle = rng() * PI, radius = h * 0.02
      for (const p of trunks) {
        const clearance = radius + p.radius
        if (Math.abs(p.u - u) < clearance && Math.abs(p.v - v) < clearance) return
      }
      trunks.push({ u, v, radius })
      trees.plant(u, v, h, i, angle, y)
      if (!y && kind === 0 && h > 6) {
        const r = Math.min(0.74, radius * 2.4)
        near.face(u - r, 0.012, v + r, u + r, 0.012, v + r, 0, 0, -2 * r, trail, 0x8b8069, 0.65)
      }
      if (h > 6 && !y) solid(u, v, 2 * radius, 2 * radius, h * 0.52)
    }
    // Local frame looking at a street-facing wall. a runs along the pavement, b toward the road.
    function frontage(u, v, nx, nz) {
      const point = (a, b) => [u + nz * a + nx * b, v - nx * a + nz * b]
      const angle = Math.atan2(nx, nz)
      function box(a, b, y, w, h, d, c, p = 1, collide = false) {
        const [X, Z] = point(a, b)
        near.box(X, y, Z, nx ? d : w, h, nz ? d : w, c, p)
        if (collide) solid(X, Z, nx ? d : w, nz ? d : w, y + h / 2)
      }
      function panel(a, b, y, w, h, tile, level = 1) {
        const [X, Z] = point(a, b)
        lit.quad(X, y, Z, w, h, angle, tile, 0xffffff, level)
      }
      return { point, angle, box, panel }
    }
    // Storeys, ground-floor retail, cross-slab balconies and rooftop utilities.
    function apartment(u, v, w, d, nx, nz, main = false) {
      const floors = Math.min(16, (main ? 4 : 2) + pick(1 + Math.floor(density * (kind === 4 ? 7 : 14))))
      const style = main && id === 'dhaka' ? 4 : pick(8)
      const h = floors * 3.35
      far.box(u, h / 2, v, w, h, d, 0xffffff, rand(0.88, 1.2), facade(style, floors))
      solid(u, v, w, d, h)
      far.box(u, h + 0.33, v, w + 0.47, 0.66, d + 0.47, ivory)
      const roofY = h + 0.66
      const roofX = u - nx * w * 0.28,
        roofZ = v - nz * d * 0.28
      far.box(roofX, roofY + 1.38, roofZ, 5.2, 2.76, 5.2, style === 1 ? 0xb57056 : 0xb7af9f)
      if (rng() > 0.25) near.drum(roofX, roofY + 2.76, roofZ, 1.23, 2.05, 0x20282c)
      if (main || pick(8) === 0) {
        const X = u + nx * w * 0.41,
          Z = v + nz * d * 0.41
        far.box(X, h + 3, Z, 0.12, 6, 0.12, metal)
        for (const side of [0, PI])
          far.quad(X + 2.5 * nz, h + 4.46, Z - 2.5 * nx, 5, 3, Math.atan2(nx, nz) + side, flag)
      }
      const span = nx ? d : w,
        { box, panel, point } = frontage(u + nx * w * 0.5, v + nz * d * 0.5, nx, nz)
      const count = Math.max(2, Math.round(span / 8)),
        bay = span / count
      // Keep decorative choices independent of the lot and traffic seeds.
      const first = main ? (nx > 0 ? 7 : 1) : pick(8)
      const stride = 1 + 2 * (Math.floor(Math.abs(u * 1.7 + v)) % 4)
      for (let i = 0; i < count; i++) {
        const a = (i + 0.5) * bay - span * 0.5,
          shopId = (first + i * stride) % 8
        const depth = 0.55 + 0.28 * sin(u * v + i)
        panel(a, 0.04, 1.36, bay - 0.13, 2.72, shop(shopId), 1.05)
        panel(a, 0.21, 3.44, bay - 0.18, 1.58, sign(shopId), 0.75 + 0.18 * sin(u + i))
        box(a, depth, 2.57, bay - 0.09, 0.16, depth * 2 + 0.1, cloth[shopId % cloth.length], 0.55)
        box(a - bay / 2, 0.2, 1.3, 0.25, 2.6, 0.46, metal)
      }
      // A worn concrete doorstep. The inner edge darkens under the canopy.
      const [x0, z0] = point(-span / 2, 0.88), [x1, z1] = point(span / 2, 0.88)
      near.face(x0, 0.065, z0, x1, 0.065, z1, -nx * 0.88, 0, -nz * 0.88, white, 0x817a6e, 0.84)
      for (let j = near.rgb.length - 6; j < near.rgb.length; j++) near.rgb[j] *= 0.16
      near.face(x0, -0.02, z0, x1, -0.02, z1, 0, 0.085, 0, white, 0x45423c, 0.74)
      box(0, 0.13, 4.36, span + 0.14, 0.23, 1.04, ivory)
      if (style !== 4)
        for (let floor = 2; floor < floors; floor++) {
          const a = (style % 2 ? 1 : -1) * span * 0.245,
            y = floor * 3.35
          box(a, 0.57, y, span * 0.45, 0.24, 1.3, ivory)
          box(a, 1.12, y + 0.52, span * 0.45, 0.86, 0.18, style % 2 ? 0xc89475 : 0xbbd3c4)
        }
      if (main || (floors >= 5 && pick(4) === 0)) {
        const pw = Math.min(13, span * 0.8),
          y = main ? 8.7 : h + pw / 4 + 1
        box(0, 1.42, y, pw + 0.35, pw * 0.5 + 0.35, 0.25, metal)
        panel(0, 1.57, y, pw, pw * 0.5, poster(main ? (x > 0 ? 0 : 3) : pick(4)))
        for (const k of [-1, 1]) box(k * pw * 0.3, 0.68, y - pw * 0.22, 0.22, 1.65, 1.45, metal)
      }
    }
    function bazaar(nx, nz) {
      const { point, box, panel } = frontage(x + nx * 62, z + nz * 62, nx, nz)
      // Utility poles, insulators and separate service bundles with parabolic sag.
      for (let a = -54; a <= 54; a += 36) {
        box(a, 0, 4.7, 0.26, 9.4, 0.26, 0x908d82, 1, true)
        box(a, 0, 8.66, 0.18, 0.16, 2.1, metal)
        for (let j = 0; j < 4; j++) {
          const b = j === 3 ? 0 : (j - 1) * 0.72,
            y = j === 3 ? 7.65 : 8.93
          if (j !== 3) box(a, b, 8.81, 0.18, 0.36, 0.18, 0x34312a)
          if (a === 54) continue
          const sag = j === 3 ? 1.72 : 0.54 + 0.17 * j
          const thickness = j === 3 ? 0.105 : 0.057
          const Y = (k) => y - sag * (1 - (k / 2 - 1) ** 2)
          for (let k = 0; k < 4; k++) {
            const [u, v] = point(a + k * 9, b),
              [s, t] = point(a + k * 9 + 9, b)
            // Both faces share the support poles' draw distance and single-sided material.
            near.face(u, Y(k), v, s, Y(k + 1), t, 0, thickness, 0, white, 0x242424, 1)
            near.face(s, Y(k + 1), t, u, Y(k), v, 0, thickness, 0, white, 0x242424, 1)
          }
        }
      }
      box(-18, -0.33, 6, 1.05, 1.54, 0.72, 0x596b60)
      for (let j = -2; j <= 2; j++) box(-18 + 0.2 * j, -0.72, 6, 0.09, 1.24, 0.17, metal)
      if (hero || rng() < 0.58) {
        const a = hero ? 0 : rand(-9, 9)
        box(a, 0.3, 0.62, 3.42, 1.24, 1.73, 0x774d2f, 1, true)
        for (let k of [-1, 1]) box(a + k * 1.65, -0.3, 1.35, 0.085, 2.7, 0.085, metal)
        box(a, 0, 2.68, 4, 0.18, 2.63, cloth[pick(5)])
        panel(a, 1.34, 2.59, 3.95, 0.65, sign(pick(2) + 6))
        for (let i = -3; i <= 3; i++)
          box(a + i * 0.45, 0.23, 1.35, 0.38, rand(0.21, 0.55), 1, [0xf4b625, 0x617e25, 0xd4461e][pick(3)])
      }
      for (const a of [-38, 33]) plant(...point(a, 0), rand(8, 14))
    }
    if (x === -80 && z === -80) {
      landmark(far, lit, trees, solid)
    } else if (kind === 0 || kind === 4) {
      // A permeable courtyard block with narrow passages between buildings.
      for (const side of [-1, 1]) {
        for (let j = -2; j <= 2; j++) {
          if (!hero && j !== 0 && rng() > 0.48 + density * 0.47) {
            for (let i = -1; i <= 1; i++) plant(x + side * rand(39, 53), z + j * 23 + i * 6, rand(8, 16))
            continue
          }
          const width = rand(17, 22.5),
            depth = rand(18, 26)
          apartment(
            x + side * (rand(56.5, 58) - depth / 2),
            z + j * 23,
            depth,
            width,
            side,
            0,
            hero && side * x < 0 && j === -1,
          )
        }
        for (let j = -1; j <= 1; j++) {
          const depth = rand(16, 24)
          apartment(x + j * 19, z + side * (rand(56, 58) - depth / 2), rand(16, 18.5), depth, 0, side)
        }
        if (hero || rng() < 0.31 + density * 0.63) bazaar(side, 0)
        if (rng() < 0.6) bazaar(0, side)
      }
      if (kind === 4 || rng() < 0.4) {
        for (let j = 0; j < 13; j++) plant(x + rand(-24, 24), z + rand(-23, 23), rand(10, 22))
      } else {
        const floors = 5 + pick(12)
        far.box(x, 1.8 * floors, z, 24, 3.6 * floors, 26, 0xffffff, 1, facade(pick(8), floors))
        solid(x, z, 24, 26, 3.6 * floors)
      }
    } else if (kind === 1) {
      // Corrugated sheds and loading yards. The port districts carry more container freight.
      const dock = id === 'chattogram' || id === 'khulna'
      for (let a of [-1, 1]) {
        const u = x + a * 30,
          h = rand(7, 14),
          v = z - 31
        far.box(u, h / 2, v, 50, h, 52, 0xb59c85)
        far.box(u, h, v, 52, 0.8, 54, 0x637b80)
        solid(u, v, 50, 52, h)
        for (let j = -4; j <= 4; j++) near.box(u + j * 5.6, h / 2, v, 0.43, h, 52.4, metal)
        for (let j = -1; j <= 1; j++) {
          near.box(u + j * 16, 2.7, v + 26, 11, 5.4, 0.43, 0x444d54)
          lit.quad(u + j * 16, h - 1, v + 26.12, 12, 1.37, 0, sign(pick(8)))
        }
        if (dock || pick(3) === 0) {
          for (let j = -2; j <= 2; j++)
            for (let k = 0; k < 2; k++) {
              const height = 2.62 * (1 + pick(dock ? 5 : 2)),
                cx = u + j * 5.1,
                cz = z + 14 + k * 32
              far.box(cx, height / 2, cz, 3.16, height, 12, [0xb43923, 0x83321b, 0x16516e, 0x509e91][pick(4)])
              for (let t = 2.62; t < height - 0.1; t += 2.62) near.box(cx, t, cz, 3.23, 0.13, 12.13, metal)
              solid(cx, cz, 3.16, 12, height)
            }
        } else {
          for (let i = 0; i < 10; i++) plant(u + rand(-24, 24), z + rand(10, 56), rand(8, 23))
          far.drum(u, h, v, 2.5, 24, 0x96583b)
          for (let j = 0; j < 3; j++) far.drum(u, h + 12 + j * 4, v, 2.56, 1.4, ivory)
        }
        if (dock) {
          for (let s of [-1, 1]) {
            far.box(x + a * 51, 12, z + 31 + s * 9, 3, 24, 3, 0xec7d2c)
            solid(x + a * 51, z + 31 + s * 9, 3, 3, 24)
          }
          far.box(x + a * 51, 24, z + 31, 4, 2, 23, 0xba5615)
          far.box(x, 25, z + 31 + a * 9, 104, 2, 2, 0xef9822)
          const offset = rand(-35, 35)
          for (const k of [-1, 1]) near.box(x + offset, 21, z + 31 + k * 8, 0.23, 8, 0.23, shadow)
          far.box(x + offset, 17, z + 31, 3.5, 2.7, 17, 0xb84524)
        }
      }
    } else {
      // Rural lots and riverbank markets. Stepped gardens have a physical perimeter.
      const hills = id === 'chattogram' || id === 'sylhet'
      if (kind === 3) {
        for (let a of [-1, 1]) {
          for (let i = -2; i <= 2; i++) {
            const u = x + i * 22,
              v = z + a * 32
            const roof = cloth[pick(5)]
            far.box(u, 2.32, v, 18, 4.64, 11, 0xb39a73)
            far.box(u, 4.67, v, 20, 0.45, 13, roof)
            solid(u, v, 18, 11, 4.64)
            const { panel } = frontage(u, v + 5.57 * a, 0, a)
            for (let j of [-1, 1]) {
              const level = rand(0.79, 1.05), shopId = pick(8)
              panel(j * 4.5, 0, 1.45, 8.85, 2.9, shop(shopId), level)
              panel(j * 4.5, 0, 3.65, 8.85, 1.5, sign(shopId))
            }
          }
          for (let i = -3; i <= 3; i++)
            plant(x + i * 17 + rand(-3, 3), z + a * 52, rand(11, 22), southern ? 3 : treeKind())
        }
        for (let i = 0; i < 24; i++) trees.plant(x + rand(-61, 61), z + rand(-14, 14), rand(1.5, 4), 4, rng())
      } else if (hills) {
        const tea = id === 'sylhet',
          rise = tea ? rand(8, 13) : rand(19, 52)
        for (let i = 0; i < 9; i++) {
          const w = 94 - i * 9,
            d = 96 - i * 9,
            h = (rise * (i + 1)) / 9
          far.box(x, h / 2, z, w, h, d, tea ? 0x568238 : 0x466832, rand(0.88, 1.15))
          if (tea)
            for (const s of [-1, 1]) {
              for (let j = -1; j <= 1; j++)
                near.box(
                  x + j * w * 0.32,
                  h + 0.35,
                  z + s * (d / 2 - 2),
                  w * 0.3,
                  0.81,
                  2.68,
                  0x82a945,
                  rand(0.77, 1.08),
                )
              for (let j = -2; j <= 2; j++)
                trees.plant(x + j * w * 0.18, z + s * (d / 2 - 2), 1.72, 4, rng(), h)
            }
          if (i % 2 === 0)
            for (const s of [-1, 1])
              plant(x + s * (w / 2 - 2), z + rand(-d * 0.36, d * 0.36), rand(8, 17), 1, h)
        }
        solid(x, z, 94, 96, rise)
        for (let s of [-1, 1])
          for (let i = -3; i <= 3; i++) plant(x + s * rand(51, 60), z + i * 17, rand(12, 24))
      } else if (id === 'rangpur') {
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            const u = x + a * 30,
              v = z + b * 30
            far.box(u, 0.04, v, 56, 0.16, 56, rng() > 0.5 ? 0xaab552 : 0xbda748)
            for (let i = -12; i <= 12; i++)
              near.box(u + i * 2.16, 0.26, v, 1.69, 0.34, 55, 0x9ebc49, rand(0.75, 1.11))
            for (let i = 0; i < 65; i++) trees.plant(u + rand(-27, 27), v + rand(-27, 27), 1.37, 4, rng())
            plant(u + a * 29, v, rand(9, 16))
          }
      } else if (id === 'rajshahi' || id === 'barishal') {
        if (id === 'barishal') {
          near.face(x - 7, 0.03, z + 62, x + 7, 0.03, z + 62, 0, 0, -124, water, 0xffffff, 1)
          solid(x, z, 14, 124, 0.15)
        }
        for (let i = -4; i <= 4; i++)
          for (let j = -4; j <= 4; j++)
            if (i && j) {
              const u = x + i * 13 + rand(-2, 2),
                v = z + j * 13 + rand(-2, 2)
              plant(u, v, id === 'rajshahi' ? rand(10, 15) : rand(7, 11), 1)
              trees.plant(u + 1, v, 2, 4, rng())
            }
      } else {
        // The rural blocks carry the villages. A village spreads over a
        // handful of neighbouring blocks, so the grid of streets thins out
        // into dirt tracks and the plots open into paddy fields.
        const cluster = zone === ZONE.COUNTRYSIDE ? villageCluster(x, z, city.seed) : 0
        if (cluster) {
          villageBlock({ far, near, trees, lit, solid, rng, rand, pick, x, z, cluster })
          this.villages.push([x, z, cluster])
        } else if (zone === ZONE.FARMLAND) {
          // Open farmland. Wide fields of crop, hedgerows and the odd
          // farmhouse with its yard.
          near.face(x - 62, 0.04, z + 4, x + 62, 0.04, z + 4, 0, 0, -8, trail, 0xffffff, 1)
          near.face(x - 4, 0.03, z + 62, x + 4, 0.03, z + 62, 0, 0, -124, trail, 0xffffff, 1)
          // The ground of the belt is meadow, so the fields read as plots cut
          // out of a green landscape rather than as bare soil.
          near.ground(x - 80, z - 80, 160, 160, 0.012, groundTiles.turf, 0xffffff, 1, 14, 2)
          // The fields are large plots separated by earthen bunds. Each plot
          // carries a crop of its own, so the belt is worked land throughout.
          for (let i = 0; i < 4; i++) {
            const fu = x + rand(-64, 64),
              fv = z + rand(-64, 64)
            near.face(fu - rand(14, 30), 0.025, fv + rand(14, 30), fu + rand(14, 30), 0.025, fv + rand(14, 30), 0, 0, -rand(28, 60), villageTiles.paddy, 0xffffff, 1)
            // The bund that separates this plot from the next.
            near.ground(fu - 31, fv - 31, 62, 62, 0.03, groundTiles.bund, 0xffffff, 1, 12, 1.5)
          }
          // A field of standing crop between the plots.
          near.ground(x + rand(-58, 58), z + rand(-58, 58), 52, 52, 0.02, groundTiles.crop, 0xffffff, 1, 13, 2)
          // A field of cut stubble, so the belt carries both a standing crop
          // and a harvested one.
          near.ground(x + rand(-58, 58), z + rand(-58, 58), 48, 48, 0.02, groundTiles.stubble, 0xffffff, 1, 13, 2)
          // The hedgerows follow the bunds, so the fields are divided by
          // living boundaries rather than by a scatter of scrub.
          for (let i = 0; i < 3; i++) {
            const along = rng() < 0.5
            const offset = rand(-60, 60)
            for (let t = -64; t <= 64; t += 3.2) {
              const u = along ? x + t : x + offset,
                v = along ? z + offset : z + t
              if (rng() < 0.2) continue
              if (Math.abs(u - x) < 7 || Math.abs(v - z) < 7) continue
              trees.plant(u, v, rand(2.6, 4.4), 4, rng())
            }
          }
          // A shelter belt of tall trees along the field edges, set back
          // from the lane so the belt has a near edge and a far edge.
          for (let i = 0; i < 20; i++) {
            const u = x + rand(-72, 72),
              v = z + rand(-72, 72)
            if (Math.abs(u - x) < 12 || Math.abs(v - z) < 12) continue
            plant(u, v, rand(12, 23), treeKind())
          }
          // A farmhouse and its outbuilding stand beside the lane.
          if (rng() < 0.5) {
            const hu = x + rand(-50, 50),
              hv = z + rand(-50, 50)
            far.box(hu, 1.9, hv, 8.4, 3.8, 6.6, 0xffffff, rand(0.9, 1.08), villageTiles.brick)
            far.box(hu, 4.2, hv, 9, 0.7, 7.2, 0xffffff, 0.88, villageTiles.tin)
            far.box(hu, 1.05, hv + 3.4, 1.1, 2.1, 0.12, 0x4a3524, 0.55)
            solid(hu, hv, 8.4, 6.6, 3.8)
            far.box(hu + 8, 1.4, hv + 4, 5, 2.8, 4.4, 0xffffff, 0.94, villageTiles.mud)
            far.box(hu + 8, 3, hv + 4, 5.4, 0.5, 4.8, 0xffffff, 0.86, villageTiles.tin)
          }
        } else if (zone === ZONE.FOREST) {
          // The forest belt. Dense stands of trees close in on the road,
          // with a wide clearing for the highway.
          near.face(x - 4, 0.03, z + 62, x + 4, 0.03, z + 62, 0, 0, -124, trail, 0xffffff, 1)
          near.face(x - 62, 0.04, z + 4, x + 62, 0.04, z + 4, 0, 0, -8, trail, 0xffffff, 1)
          // The ground is leaf litter rather than open soil. The litter runs
          // right up to the verge so the treeline stands on the forest floor
          // instead of hanging over bare dirt.
          near.ground(x - 80, z - 80, 160, 160, 0.05, groundTiles.litter, 0xffffff, 1, 5, 0.7)
          // The stand is layered. Undergrowth fills the floor, mid trees
          // stand between, and the canopy trees close over the top. The
          // heights are graded by distance from the road, so the wood has
          // a wall of trunks at its edge and opens out behind them.
          for (let i = 0; i < 130; i++) {
            const u = x + rand(-74, 74),
              v = z + rand(-74, 74)
            // Leave the road corridor clear.
            if (Math.abs(u - x) < 9 || Math.abs(v - z) < 9) continue
            const clearing = rng() < 0.45
            if (clearing) trees.plant(u, v, rand(1.4, 3.4), 4, rng())
            else plant(u, v, rand(11, 25), treeKind())
          }
          // A second, taller stand set back from the first, so the treeline
          // reads as two walls of trees rather than one flat row.
          for (let i = 0; i < 34; i++) {
            const u = x + rand(-76, 76),
              v = z + rand(-76, 76)
            if (Math.abs(u - x) < 26 || Math.abs(v - z) < 26) continue
            plant(u, v, rand(19, 30), treeKind())
          }
        } else if (zone === ZONE.COUNTRYSIDE) {
          // The countryside belt. The street grid loosens into a narrow
          // lane with grass verges, scattered homesteads and paddy plots
          // between the fields.
          near.face(x - 4, 0.03, z + 62, x + 4, 0.03, z + 62, 0, 0, -124, trail, 0xffffff, 1)
          near.face(x - 62, 0.04, z + 4, x + 62, 0.04, z + 4, 0, 0, -8, trail, 0xffffff, 1)
          // Grass verges on both sides of the lane.
          near.ground(x - 9, z + 53, 18, 18, 0.02, groundTiles.turf, 0xffffff, 1, 12, 1)
          near.ground(x - 53, z - 9, 18, 18, 0.02, groundTiles.turf, 0xffffff, 1, 12, 1)
          // The belt between the lanes is open meadow, so the countryside
          // reads as grazing land rather than bare earth.
          near.ground(x - 80, z - 80, 160, 160, 0.012, groundTiles.turf, 0xffffff, 1, 14, 2)
          // Paddy plots and the odd grove.
          for (let i = 0; i < 3; i++) {
            const fu = x + rand(-58, 58),
              fv = z + rand(-58, 58)
            near.face(fu - rand(12, 24), 0.025, fv + rand(12, 24), fu + rand(12, 24), 0.025, fv + rand(12, 24), 0, 0, -rand(22, 46), villageTiles.paddy, 0xffffff, 1)
          }
          // A field of standing crop and a strip of cut stubble.
          near.ground(x + rand(-56, 56), z + rand(-56, 56), 46, 46, 0.02, groundTiles.crop, 0xffffff, 1, 12, 2)
          near.ground(x + rand(-56, 56), z + rand(-56, 56), 46, 46, 0.02, groundTiles.stubble, 0xffffff, 1, 12, 2)
          // The trees are not scattered at random. A hedgerow follows each
          // field boundary, a line of taller trees stands back from the
          // lane, and a few groves fill the corners. The layering is what
          // gives the belt its depth: the near hedgerow, the trees behind
          // it, and the grove beyond that.
          for (let i = 0; i < 3; i++) {
            // A hedgerow running along one edge of the block.
            const along = rng() < 0.5
            const offset = rand(-58, 58)
            for (let t = -62; t <= 62; t += 3.4) {
              const u = along ? x + t : x + offset,
                v = along ? z + offset : z + t
              // The hedge is broken where a gap lets the cattle through.
              if (rng() < 0.14) continue
              if (Math.abs(u - x) < 7 || Math.abs(v - z) < 7) continue
              trees.plant(u, v, rand(2.4, 4.6), 4, rng())
            }
          }
          // A line of mature trees standing back from the lane.
          for (let i = 0; i < 16; i++) {
            const u = x + rand(-70, 70),
              v = z + rand(-70, 70)
            if (Math.abs(u - x) < 11 || Math.abs(v - z) < 11) continue
            plant(u, v, rand(11, 22), treeKind())
          }
          // Two or three groves, so the belt has stands of real depth.
          for (let g = 0; g < 3; g++) {
            const gu = x + rand(-64, 64),
              gv = z + rand(-64, 64)
            for (let i = 0; i < 14; i++) {
              const u = gu + rand(-13, 13),
                v = gv + rand(-13, 13)
              if (Math.abs(u - x) < 9 || Math.abs(v - z) < 9) continue
              // The grove rises from low scrub to the tall canopy in the
              // middle, the way a real wood thickens at its heart.
              const height = rand(9, 24) * (1 - Math.min(1, Math.hypot(u - gu, v - gv) / 15) * 0.45)
              plant(u, v, height, treeKind())
            }
          }
          // A homestead with a courtyard wall beside the lane.
          if (rng() < 0.34) {
            const hu = x + rand(-46, 46),
              hv = z + rand(-46, 46)
            far.box(hu, 1.9, hv, 7.6, 3.8, 6.2, 0xffffff, rand(0.92, 1.06), villageTiles.brick)
            far.box(hu, 4.1, hv, 8.2, 0.6, 6.8, 0xffffff, 0.87, villageTiles.tin)
            far.box(hu, 1.0, hv + 3.2, 1.0, 2.0, 0.12, 0x4a3524, 0.55)
            solid(hu, hv, 7.6, 6.2, 3.8)
            // Courtyard wall with a gap for the gate.
            far.box(hu - 4.6, 0.75, hv, 0.3, 1.5, 8, 0xffffff, 0.82, villageTiles.mud)
            far.box(hu + 4.6, 0.75, hv, 0.3, 1.5, 8, 0xffffff, 0.82, villageTiles.mud)
          }
        } else {
          const mangrove = id === 'khulna'
          if (mangrove) {
            near.face(x - 56, 0.035, z + 56, x + 56, 0.035, z + 56, 0, 0, -112, water, 0xffffff, 1)
            solid(x, z, 112, 112, 0.3)
          } else {
            near.face(x - 4, 0.03, z + 62, x + 4, 0.03, z + 62, 0, 0, -124, trail, 0xffffff, 1)
            near.face(x - 62, 0.04, z + 4, x + 62, 0.04, z + 4, 0, 0, -8, trail, 0xffffff, 1)
          }
          for (let i = 0; i < 102; i++) {
            const u = x + rand(-60, 60),
              v = z + rand(-60, 60)
            if (!mangrove && (Math.abs(u - x) < 5 || Math.abs(v - z) < 5)) continue
            plant(u, v, rand(7, 23), mangrove ? 2 : treeKind())
            trees.plant(u + 1.4, v, rand(1, 4.5), 4, rng())
          }
        }
      }
    }
    const block = { x, z }
    if (far.idx.length) block.far = far.build(this.scene, this.lit, 'Buildings')
    if (near.idx.length) block.near = near.build(this.scene, this.lit, 'Street details')
    if (lit.idx.length) block.lit = lit.build(this.scene, this.signs, 'Shop signs')
    if (trees.idx.length) block.trees = trees.build(this.scene, this.plants, 'Vegetation and cutouts')
    // Lit surfaces now take part in the shadow map, so the street receives
    // the shadows the buildings and the trees throw across it.
    for (const mesh of [block.far, block.near, block.lit, block.trees]) {
      if (mesh) mesh.receiveShadow = true
    }
    this.blocks.push(block)
  }
  update(x, z, time, night, quality = 1, cover = 0.15, wet = 0, wind = 0.3) {
    const sun = (1 - night) * (1 - 0.61 * cover)
    // Drive the foliage sway from the current wind.
    this.windStrength.value = wind
    // The sun and sky now light the city directly, so these tints only carry
    // the residual ambient mood. Keep them close to neutral or the masonry
    // would drift away from the atlas colours.
    // Rain darkens and slicks every outdoor surface, so the wetness folds
    // into the same tint rather than compounding frame after frame.
    const dim = 1 - wet * 0.3
    this.lit.color.setRGB(
      (0.86 + sun * 0.16) * dim,
      (0.88 + sun * 0.13) * dim,
      (0.93 + sun * 0.09) * dim,
    )
    this.signs.color.setScalar(0.96 + 0.48 * night - 0.23 * cover)
    this.plants.color.setRGB(
      (0.84 + sun * 0.19) * (1 - wet * 0.26),
      (0.9 + sun * 0.14) * (1 - wet * 0.26),
      (0.84 + sun * 0.13) * (1 - wet * 0.26),
    )
    // Rain darkens and slicks every outdoor surface. Wet masonry and wet
    // leaves both deepen in colour and gain a specular sheen.
    if (wet !== this.wet) {
      this.wet = wet
      this.lit.roughness = 0.93 * (1 - wet * 0.55)
      this.lit.envMapIntensity = 0.34 + wet * 0.5
      this.signs.roughness = 0.58 * (1 - wet * 0.45)
      this.signs.envMapIntensity = 0.28 + wet * 0.45
      this.plants.roughness = 0.88 * (1 - wet * 0.42)
      this.plants.envMapIntensity = 0.42 + wet * 0.4
    }
    const far = (480 + quality * 178) ** 2,
      near = (235 + quality * 65) ** 2
    for (const b of this.blocks) {
      const d = (x - b.x) ** 2 + (z - b.z) ** 2
      if (b.far) b.far.visible = d < far
      if (b.near) b.near.visible = d < near
      if (b.lit) b.lit.visible = d < near
      if (b.trees) b.trees.visible = d < near * 1.72
      // Only blocks close enough to affect the sun's local shadow map cast shadows.
      const casts = d < 125 ** 2
      if (b.far) b.far.castShadow = casts
      if (b.near) b.near.castShadow = casts
      if (b.trees) b.trees.castShadow = casts
    }
  }
}
