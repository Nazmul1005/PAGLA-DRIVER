import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { halfLength, halfWidth } from './Contacts.js'

const PI = Math.PI,
  V = T.Vector3,
  sides = [-1, 1]

function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

// Falloff baked once for the LED halos and light reflected off the road.
let falloff
function halo(color) {
  if (!falloff) {
    const size = 64,
      data = new Uint8Array(size * size * 4)
    for (let i = 0; i < size * size; i++) {
      const r = (Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2) * 2) / size
      data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - r) ** 2)], 4 * i)
    }
    falloff = new T.DataTexture(data, size, size)
    falloff.magFilter = T.LinearFilter
    falloff.needsUpdate = true
  }
  return new T.MeshBasicMaterial({
    color,
    map: falloff,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })
}

function carbonWeave() {
  const pixels = new Uint8Array(16 * 16 * 4)
  for (let i = 0; i < 256; i++) {
    const x = i % 16,
      y = i >> 4,
      row = ((x >> 2) + (y >> 2)) % 4
    const v = [14, 30, 34, 17][(row < 2 ? x : y) % 4] + (row < 2 ? 2 : 0)
    pixels.set([v, v + 3, v + 10, 255], i * 4)
  }
  const map = new T.DataTexture(pixels, 16, 16)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.repeat.set(12, 3)
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  return new T.MeshStandardMaterial({ map, metalness: 0.54, roughness: 0.38 })
}

// Bake each rigid assembly by material. Keep the moving joints as ordinary groups.
function batch(parent) {
  const parts = new Map()
  function add(m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed()
    if (rx || ry || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)))
    g.translate(x, y, z)
    if (!g.attributes.uv)
      g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m).push(g)
  }
  function box(m, x, y, z, w, h, d, r = 0, ...rot) {
    add(m, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z, ...rot)
  }
  function bar(m, a, b, r, n = 6) {
    const p = new V(...a),
      q = new V(...b),
      c = p.clone().lerp(q, 0.5)
    const g = new T.CylinderGeometry(r, r, p.distanceTo(q), n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), q.sub(p).normalize()))
    add(m, g, c.x, c.y, c.z)
  }
  function strip(m, rows) {
    const g = new T.BufferGeometry(),
      indices = [],
      n = rows[0].length
    for (let i = 1; i < rows.length; i++)
      for (let j = 1; j < n; j++) {
        const k = i * n + j
        indices.push(k - n - 1, k - n, k, k, k - 1, k - n - 1)
      }
    g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(m, g)
  }
  function finish() {
    for (const [m, p] of parts) {
      const mesh = new T.Mesh(mergeGeometries(p), m)
      mesh.castShadow = m.isMeshStandardMaterial && !m.transparent
      mesh.receiveShadow = false
      parent.add(mesh)
    }
    parts.clear()
  }
  return { add, box, bar, strip, finish }
}

// Nose and deck heights, canopy stations, half-track, wheelbase, and rear wing.
const shapes = [
  [0.64, 0.87, 1.32, -0.29, 0.53, 1.57, 0.856, 1.34, 1.09],
  [0.67, 0.89, 1.39, -0.24, 0.68, 1.76, 0.829, 1.38, 0.95],
  [0.52, 0.81, 1.22, -0.44, 0.28, 1.36, 0.885, 1.31, 1.13],
  [0.72, 0.91, 1.43, -0.37, 0.76, 1.63, 0.846, 1.41, 1.03],
  [0.49, 0.85, 1.24, -0.49, 0.36, 1.45, 0.898, 1.36, 1.03],
]

// The same cars can travel between divisions. Keep the registration on the car.
function registration(index) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f3f7f1'
  ctx.fillRect(0, 0, 384, 160)
  ctx.fillStyle = '#142322'
  ctx.textAlign = 'center'
  ctx.font = '700 64px Bangla'
  ctx.fillText('ঢাকা মেট্রো-গ', 192, 65, 366)
  ctx.font = '700 72px Bangla'
  ctx.fillText(['১২-৭০৩১', '১৪-৮২৬৪', '১৫-২৭৪৯', '১৯-৪০৮২', '২০-৬৯১৫'][index], 192, 142)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return new T.MeshBasicMaterial({ map })
}

// The tire shoulder, tread channels and bead turn around the same axis as
// the concave alloy rim, while the brake caliper stays on the steering knuckle.
function buildWheel(rim, side, index, { tire, chrome, black }) {
  const r = batch(rim)
  const turn = (m, profile) =>
    r.add(m, new T.LatheGeometry(profile.map(([radius, x]) => new T.Vector2(radius, x)), 36),
      0, 0, 0, 0, 0, -side * PI / 2)
  const disc = (m, radius, x, depth) =>
    r.add(m, new T.CylinderGeometry(radius, radius, depth, 32), x * side, 0, 0, 0, 0, PI / 2)
  const at = (x, radius, angle) => [x * side, radius * Math.cos(angle), radius * Math.sin(angle)]
  turn(tire, [
    [0.24, -0.116], [0.308, -0.127], [0.335, -0.118], [0.346, -0.098],
    [0.346, -0.044], [0.337, -0.038], [0.346, -0.032], [0.346, 0.032],
    [0.337, 0.038], [0.346, 0.044], [0.346, 0.098], [0.338, 0.115],
    [0.32, 0.128], [0.299, 0.132], [0.27, 0.13], [0.263, 0.119],
  ])
  turn(chrome, [[0.264, 0.105], [0.268, 0.131], [0.264, 0.14], [0.255, 0.141], [0.253, 0.119]])
  turn(black, [[0.266, -0.117], [0.242, -0.115], [0.247, 0.119], [0.255, 0.137]])
  disc(tire, 0.245, -0.104, 0.017)
  disc(chrome, 0.2, 0.062, 0.025)
  disc(black, 0.096, 0.077, 0.016)
  disc(black, 0.067, 0.104, 0.042)
  disc(chrome, 0.033, 0.128, 0.008)
  disc(black, 0.027, 0.134, 0.007)
  for (let i = 0; i < 5; i++) {
    const angle = i * 2 * PI / 5
    r.add(chrome, new T.CylinderGeometry(0.009, 0.01, 0.014, 6), ...at(0.129, 0.046, angle), 0, 0, PI / 2)
    for (let j = 0; j < 6; j++) {
      const radius = j % 2 ? 0.158 : 0.18
      r.add(tire, new T.CircleGeometry(0.007, 6), ...at(0.075, radius, angle + j * PI / 15), 0, PI / 2)
    }
  }
  const count = [6, 8, 5, 10, 7][index]
  for (let i = 0; i < count; i++) {
    const angle = i * 2 * PI / count
    for (const offset of sides) {
      const section = (x, radius, spread, half) => {
        const a = angle + offset * spread
        return [at(x - 0.023, radius, a - half), at(x, radius, a - half),
          at(x, radius, a + half), at(x - 0.023, radius, a + half)]
      }
      const spoke = [section(0.121, 0.054, 0.115, 0.14), section(0.144, 0.138, 0.066, 0.077),
        section(0.137, 0.257, index === 3 ? 0.04 : 0.127, 0.048)]
      r.strip(black, spoke.map((row) => row.slice(0, 2)))
      r.strip(chrome, spoke.map((row) => row.slice(1, 3)))
      r.strip(black, spoke.map((row) => row.slice(2, 4)))
    }
  }
  r.finish()
}

// Work from the original vertices on each impact so damage is reversible and
// independent of frame rate. A shared displacement field keeps adjoining
// panels, lights, trim and glass in contact as the hood or trunk buckles.
function damageModel(body) {
  let parts, previous
  const unit = (v) => Math.min(1, Math.max(0, v))
  return (s) => {
    if (previous === s.collision || (!previous && !s.collision)) return
    previous = s.collision
    parts ??= body.children.filter((mesh) => mesh.isMesh).map(({ geometry }) => ({
      geometry,
      rest: geometry.attributes.position.array.slice(),
      normals: geometry.attributes.normal.array.slice(),
    }))
    for (const { geometry, rest, normals } of parts) {
      const { position, normal } = geometry.attributes
      if (!s.damage) {
        position.array.set(rest)
        normal.array.set(normals)
        normal.needsUpdate = true
      } else {
        const p = s.panels
        for (let i = 0; i < rest.length; i += 3) {
          const x = rest[i], y = rest[i+1], z = rest[i+2]
          const side = x < 0 ? p.left : p.right
          const end = z < 0 ? p.front : p.rear
          const edge = unit((Math.abs(z) - 1.14) / 1.08)
          const crush = end * edge * (1 + 0.27 * side * Math.abs(x))
          const dent = side * unit((Math.abs(x)-0.61)/0.36) * unit(1.26-Math.abs(z)*0.45)
          const fold = Math.sin(z * 18 + x * 3) * Math.sin(y * 8 + z)
          position.array[i] = x * (1 - dent * (0.18 + fold * 0.055))
          const buckled = y + crush * (0.062 * fold + (y - 0.38) * (1-edge) * 1.45) + dent * fold * 0.051
          // Animated cabin pieces use local coordinates centered on their joints.
          position.array[i+1] = Math.max(Math.min(y, 0.055), buckled)
          position.array[i+2] = z - Math.sign(z) * crush * (0.35 + 0.051 * fold)
        }
        geometry.computeVertexNormals()
      }
      position.needsUpdate = true
    }
  }
}

// Ballistic metal sparks. Hold the point of contact in world space, even if
// the chassis spins or bounces away during the next few frames.
function sparks(root) {
  const count = 26, point = new V(), direction = new V()
  const start = new V(), scale = new V(), target = new V(), transform = new T.Matrix4(), m = new T.Matrix4()
  let object, previous
  return (s) => {
    const hit = s.collision
    if (!hit || hit.age > 0.45 || hit.change < 5) {
      if (object) object.visible = false
      return
    }
    if (!object) {
      object = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({
        color: new T.Color(5, 2.6, 0.43), toneMapped: false,
      }), count)
      object.frustumCulled = false
      root.add(object)
    }
    if (hit !== previous) {
      start.set(hit.right, 0.42, hit.rear).applyQuaternion(root.quaternion).add(root.position)
      previous = hit
    }
    object.visible = true
    object.count = 0
    const t = hit.age, size = Math.min(1, hit.change / 23)
    transform.compose(root.position, root.quaternion, root.scale).invert()
    for (let i = 0; i < count * size; i++) {
      if (t > 0.16 + (i % 7) * 0.045) continue
      const speed = 1.5 + 0.63 * (i % 8)
      direction.set(Math.cos(i * 2.4) * speed, 0.44 * (i % 9) - t * 4.905, Math.sin(i * 2.4) * speed)
      point.copy(start).addScaledVector(direction, t).applyMatrix4(transform)
      if (point.y < 0.03) continue
      direction.y -= t * 4.905
      direction.transformDirection(transform)
      m.lookAt(point, target.copy(point).add(direction), object.up)
      m.scale(scale.set(0.015, 0.015, 0.14 - 0.25 * t)).setPosition(point)
      object.setMatrixAt(object.count++, m)
    }
    object.instanceMatrix.needsUpdate = true
  }
}

export function createCar(index = 0, paintHex = 0xf2f6ff) {
  const [nose, tail, roof, front, rear, end, track, base, wing] = shapes[index]
  const root = new T.Group(),
    body = group(root)
  const b = batch(body),
    { box, bar, strip } = b
  const pbr = (color, metalness, roughness) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const led = (color) => new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide })
  const paint = new T.MeshPhysicalMaterial({
    color: paintHex, metalness: 0.54, roughness: 0.3, clearcoat: 0.95,
    clearcoatRoughness: 0.115, side: T.DoubleSide,
  })
  const black = pbr(0x11151a, 0.45, 0.36),
    tire = pbr(0x15171a, 0.02, 0.84)
  const chrome = pbr(0xb7bbbf, 0.86, 0.23),
    glass = pbr(0x101e25, 0.34, 0.085)
  glass.transparent = true
  glass.depthWrite = false
  const red = led(0xff2016),
    light = led(0xe8f6ff),
    cyan = led(0x68d9e3),
    lens = pbr(0x690908, 0.35, 0.13)
  const glow = halo(0xff2412),
    beam = halo(0xc7e4ff),
    carbon = carbonWeave()
  const caliperColor = pbr(0xe53534, 0.25, 0.51)
  const bounce = batch(root)
  const wheels = [],
    w = track + 0.14,
    belt = 0.818
  const wind = front - 0.703,
    supercar = index === 2 || index === 4
  function skin(m, rows, s) {
    strip(m, s === 1 ? rows.reverse() : rows)
  }
  const bumperEdges = []
  for (const s of sides) {
    let wheelTemplate
    const stations = [-2.21, -2.17, -2.07, -1.99, wind, -0.66, -0.37, 0, 0.31, 0.58, end, 1.95, 2.04]
    for (const f of sides) {
      for (let k = 0; k <= 24; k++) stations.push(f * base + 0.397 * Math.sin((PI * k) / 24 - PI / 2))
      stations.push(f * base - 0.418, f * base + 0.418)
      const axle = group(root, track * s, 0.346, f * base),
        rim = group(axle)
      wheels.push({ axle, rim, front: f === -1, side: s })
      const caliper = new T.Mesh(new RoundedBoxGeometry(0.036, 0.194, 0.072, 1, 0.012), caliperColor)
      caliper.position.set(0.093 * s, 0, 0.165)
      axle.add(caliper)
      if (wheelTemplate) {
        rim.copy(wheelTemplate)
        continue
      }
      wheelTemplate = rim
      buildWheel(rim, s, index, { tire, chrome, black })
    }
    const rows = stations
      .sort((a, b) => a - b)
      .map((z) => {
        const d = Math.abs(z) - base,
          gap = Math.abs(d) < 0.3971
        const arch = gap ? 0.344 + Math.sqrt(Math.max(0, 0.397 ** 2 - d * d)) : 0.152
        const bulge = Math.exp(-4 * d * d)
        const taper = 0.127 * Math.max(0, (Math.abs(z) - 1.97) / 0.24) ** 2
        const edge = w + 0.029 * bulge - (supercar ? 0.102 : 0.061) * (1 - bulge) - taper
        const y =
          z < wind
            ? T.MathUtils.lerp(nose, belt, (z + 2.21) / (wind + 2.21))
            : z > end
              ? tail
              : T.MathUtils.lerp(belt, tail, (z - wind) / (end - wind))
        const height = Math.max(y - 0.022 + 0.052 * bulge, arch + 0.056)
        const pt = (a, b) => [a * s, b, z]
        return {
          z,
          y,
          top: [
            pt(0, y + 0.014),
            pt(0.44, y + 0.019),
            pt(0.62, y + 0.011),
            pt(0.79 * edge, height + 0.003),
            pt(0.912 * edge, height),
          ],
          side: [
            pt(0.912 * edge, height),
            pt(0.976 * edge, height - 0.022),
            pt(edge, height - 0.05),
            pt(edge - 0.009, arch + (height - arch) * 0.74),
            pt(edge - (gap ? 0.01 : supercar ? 0.071 : 0.036), arch + (height - arch) * 0.28),
            pt(edge - 0.024, arch),
          ],
          sill: [pt(edge - 0.024, arch), pt(0.653, arch)],
        }
      })
    skin(
      paint,
      rows.filter((row) => row.z <= wind).map((row) => row.top),
      s,
    )
    const corner = rows.at(-1)
    // Match the last fender section to the curves in the rear bumper. One
    // continuous surface around the corner avoids intersecting trim pieces.
    const edgeAt = (i, j, t) => corner.side[i].map((v, k) => T.MathUtils.lerp(v, corner.side[j][k], t))
    bumperEdges.push([corner.top[3], corner.top[4], corner.side[1], corner.side[2],
      edgeAt(2, 3, 0.4), corner.side[3], edgeAt(3, 4, 0.11), edgeAt(3, 4, 0.26),
      edgeAt(3, 4, 0.5), corner.side[4], edgeAt(4, 5, 0.18), edgeAt(4, 5, 0.46), corner.side[5]])
    skin(
      paint,
      rows.filter((row) => row.z >= end).map((row) => row.top),
      s,
    )
    const cabin = rows.filter((row) => row.z >= wind && row.z <= end)
    skin(
      paint,
      cabin.map((row) => [[s * 0.82, row.y - 0.005, row.z], row.top[4]]),
      s,
    )
    skin(
      paint,
      rows.map((row) => row.side),
      s,
    )
    skin(
      black,
      rows.map((row) => row.sill),
      s,
    )
    for (const f of sides) {
      // A dark inner fender closes the opening behind the tire, even at full lock.
      const arch = rows.filter((row) => Math.abs(row.z - f * base) < 0.4)
      skin(
        tire,
        arch.map((row) => [[s * 0.652, 0.175, row.z], row.sill[1]]),
        s,
      )
    }
    const glassRows = [
      [wind, 0.808, belt],
      [front - 0.12, 0.725, roof - 0.069],
      [front, 0.691, roof - 0.017],
      [front + 0.19, 0.676, roof],
      [rear - 0.13, 0.684, roof],
      [rear, 0.693, roof - 0.015],
      [end, 0.848, tail],
    ]
    const upper = glassRows.map(([z, width, y]) => [
      [0, y + 0.026, z],
      [0.42 * s, y + 0.022, z],
      [width * s, y, z],
    ])
    skin(glass, upper.slice(0, 3), s)
    skin(index === 4 ? black : paint, upper.slice(2, 6), s)
    skin(glass, upper.slice(5), s)
    const windows = glassRows.map(([z, width, y]) => [
      [width * s, y, z],
      [0.843 * s, T.MathUtils.lerp(belt, tail, (z - wind) / (end - wind)), z],
    ])
    skin(glass, windows.slice(0, -1), s)
    skin(paint, windows.slice(-2), s)
    for (let i = 1; i < windows.length; i++) {
      bar(black, windows[i - 1][1], windows[i][1], 0.022)
      bar(paint, windows[i - 1][0], windows[i][0], i < 3 ? 0.033 : 0.04)
    }
    bar(black, windows[4][0], windows[4][1], 0.039)
    // Keep the cabin-facing surfaces dark even on a white or red car.
    const lining = upper.slice(2, 6).map((row) => row.map(([x, y, z]) => [x, y - 0.019, z]))
    skin(tire, lining, s)
    for (let i = 1; i < 3; i++) {
      const trim = ([x, y, z]) => [x - s * 0.018, y - 0.019, z + 0.023]
      bar(tire, trim(windows[i - 1][0]), trim(windows[i][0]), 0.033, 10)
    }
    bar(black, windows[5][0], windows[6][0], 0.043)
    bar(black, upper[6][0], upper[6][2], 0.016)
    box(carbon, 0.93 * s, 0.158, 0, 0.133, 0.09, 1.99, 0.024)
    box(paint, 0.966 * s, 0.217, 0, 0.061, 0.052, 1.89, 0.016)
    box(black, s * (w - (supercar ? 0.094 : 0.054)), 0.717, 0.435, 0.026, 0.038, 0.183, 0.011)
    // Door crease follows the varying plan width of the haunches.
    const doors = cabin.filter((row) => row.z >= -0.66 && row.z <= 0.58)
    const edge = (k) => [k[0] + s * 0.002, k[1], k[2]]
    for (let i = 1; i < doors.length; i++) {
      bar(black, edge(doors[i - 1].side[4]), edge(doors[i].side[4]), 0.004)
    }
    for (const door of [doors[0], doors.at(-1)])
      for (let i = 2; i <= 4; i++) {
        bar(black, edge(door.side[i - 1]), edge(door.side[i]), 0.004)
      }
    if (supercar) {
      const x = s * (w - 0.066)
      strip(black, [
        [
          [x, 0.312, 0.276],
          [x, 0.589, 0.629],
        ],
        [
          [s * w, 0.298, 0.87],
          [s * w, 0.662, 0.907],
        ],
      ])
      bar(paint, [x, 0.322, 0.276], [s * w, 0.65, 0.899], 0.023)
    }
    bar(black, [0.84 * s, 0.841, wind + 0.17], [1.005 * s, 0.927, wind + 0.132], 0.027)
    box(paint, 1.018 * s, 0.942, wind + 0.132, 0.205, 0.092, 0.119, 0.043, 0, -s * 0.24)
    box(black, 1.018 * s, 0.942, wind + 0.184, 0.19, 0.083, 0.026, 0.012, 0, -s * 0.24)
    box(chrome, 1.018 * s, 0.942, wind + 0.198, 0.167, 0.067, 0.009, 0.004, 0, -s * 0.24)
  }
  box(black, 0, 0.299, 0.02, 1.37, 0.278, 4.27, 0.07)
  box(paint, 0, nose / 2 + 0.072, -2.106, 1.75, nose - 0.16, 0.23, 0.064)
  // The trunk lid rolls over the lamp recess and the plate sits in a pocket.
  const widths = [0.23, 0.27, 0.31, 0.37, 0.52, 0.68, 0.76, 0.828, 0.87]
  const fascia = [...widths.map((x) => -x).reverse(), 0, ...widths].map((x) => {
    const u = Math.abs(x)
    const corner = Math.max(0, (u - 0.68) / 0.19) ** 2
    const pocket = T.MathUtils.smoothstep(u, 0.27, 0.37)
    const point = (y, z) => [x, y, z - 0.09 * corner]
    const lid = tail + 0.011 - 0.043 * corner
    return [point(lid, 2.115), point(lid - 0.008, 2.192), point(lid - 0.024, 2.208),
      point(lid - 0.066, 2.209), point(tail - 0.106, 2.186), point(tail - 0.213, 2.186),
      point(tail - 0.23, 2.208), point(0.571, 2.202 + 0.031 * pocket),
      point(0.49, 2.192 + 0.057 * pocket), point(0.415, 2.193 + 0.051 * pocket),
      point(0.376 - 0.05 * pocket, 2.21 + 0.019 * pocket), point(0.285, 2.192), point(0.153, 2.11)]
  })
  strip(paint, [bumperEdges[0], ...fascia, bumperEdges[1]])
  strip(paint, [fascia.map((row) => [row[0][0] * 0.83, tail + 0.013, 2.038]), fascia.map((row) => row[0])])
  box(black, 0, nose - 0.122, -2.215, 1.646, 0.142, 0.052, 0.024)
  box(black, 0, 0.269, -2.198, 1.476, 0.19, 0.089, 0.042)
  box(carbon, 0, 0.135, -2.104, 1.855, 0.05, 0.39, 0.024)
  box(black, 0, tail - 0.157, 2.177, 1.719, 0.181, 0.101, 0.049)
  box(black, 0, 0.259, 2.14, 1.735, 0.243, 0.208, 0.067)
  box(carbon, 0, 0.161, 2.049, 1.734, 0.062, 0.405, 0.026)
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.208
    box(black, x, 0.151, 2.092, 0.022, 0.118, 0.34, 0.006, -0.155, i * 0.079)
  }
  for (let i = -11; i <= 11; i++) box(tire, i * 0.059, 0.269, -2.242, 0.012, 0.179, 0.017, 0, 0, 0, 0.28)
  const jet = batch(group(body)),
    flame = led(0x79e8ff)
  flame.transparent = true
  flame.depthWrite = false
  flame.blending = T.AdditiveBlending
  // Plate, badge and contrasting side vents.
  box(black, 0, 0.478, 2.19, 0.503, 0.213, 0.05, 0.018)
  for (const s of sides) {
    box(lens, s * 0.557, tail - 0.155, 2.219, 0.54, 0.144, 0.025, 0.012)
    box(lens, s * 0.839, tail - 0.149, 2.148, 0.155, 0.105, 0.029, 0.012, 0, 1.113 * s)
    box(black, s * 0.629, 0.471, 2.236, 0.276, 0.109, 0.044, 0.021, 0, 0.06 * s, s * 0.067)
    for (let i = -1; i <= 1; i++)
      box(tire, s * 0.63, 0.47 + i * 0.025, 2.261, 0.252, 0.011, 0.01, 0, 0.25, 0.06 * s, s * 0.067)
    box(lens, s * 0.613, 0.403, 2.247, 0.245, 0.019, 0.018, 0.006, 0, 0.038 * s, s * 0.067)
    box(chrome, s * 0.024, tail - 0.163, 2.261, 0.031, 0.074, 0.014, 0, 0, 0, -0.47)
    box(black, s * 0.645, 0.301, -2.242, 0.187, 0.146, 0.038, 0.018)
    box(cyan, s * 0.653, 0.269, -2.264, 0.107, 0.012, 0.014)
    const hoodY = (z) => nose + ((0.818 - nose) * (z + 2.21)) / (wind + 2.21) + 0.021
    const slope = -Math.atan2(0.818 - nose, wind + 2.21)
    if (index === 3) {
      box(black, s * 0.18, hoodY(-1.6), -1.6, 0.233, 0.013, 1.203, 0.006, slope)
      box(black, s * 0.18, roof + 0.017, (rear + front) / 2, 0.229, 0.023, rear - front - 0.12, 0.007)
    } else {
      const slots = index === 1 ? 2 : index === 2 ? 7 : 4
      for (let j = 0; j < slots; j++) {
        const z = wind - 0.14 - j * 0.051
        box(black, s * (0.425 + j * 0.009), hoodY(z), z, 0.259 - 0.014 * j, 0.017, 0.038, 0.008, slope)
      }
      bar(black, [s * 0.618, nose + 0.01, -2.19], [s * 0.6, 0.835, wind], 0.004)
    }
    const n = index === 2 ? 1 : 2
    for (let j = 0; j < n; j++) {
      const x = s * ((supercar ? 0.143 : 0.596) + j * 0.133)
      bar(chrome, [x, 0.288, 2.151], [x, 0.288, 2.291], 0.061, 18)
      bar(tire, [x, 0.288, 2.291], [x, 0.288, 2.295], 0.052, 18)
      jet.add(flame, new T.ConeGeometry(0.048, 0.27, 12), x, 0.288, 2.427, PI / 2)
    }
  }
  jet.finish()
  const plate = registration(index)
  b.add(plate, new T.PlaneGeometry(0.465, 0.194), 0, 0.478, 2.219)
  b.add(plate, new T.PlaneGeometry(0.434, 0.18), 0, 0.27, -2.258, 0, PI)
  if (index === 0 || index === 4) box(red, 0, tail - 0.125, 2.235, 1.61, 0.015, 0.014)
  for (const s of sides) {
    b.add(glow, new T.PlaneGeometry(0.98, 0.376), s * 0.597, tail - 0.144, 2.279)
    b.add(beam, new T.PlaneGeometry(0.886, 0.348), s * 0.621, nose - 0.105, -2.284, 0, PI)
    bounce.add(glow, new T.PlaneGeometry(1.7, 2.2), s * 0.579, 0.036, 2.084, -PI / 2)
    bounce.add(beam, new T.PlaneGeometry(2.28, 4.3), s * 0.67, 0.04, -3.102, -PI / 2)
    if (index === 1) {
      for (let j = 0; j < 2; j++) {
        b.add(red, new T.TorusGeometry(0.052, 0.015, 6, 24), s * (0.537 + 0.171 * j), tail - 0.157, 2.241)
        b.add(light, new T.TorusGeometry(0.05, 0.012, 6, 24), s * (0.537 + 0.171 * j), nose - 0.118, -2.242)
      }
    } else if (index === 3) {
      for (let j = 0; j < 3; j++) {
        box(red, s * (0.462 + 0.122 * j), tail - 0.153, 2.234, 0.077, 0.115, 0.014, 0.006, 0, 0, -s * 0.24)
        box(light, s * (0.471 + 0.117 * j), nose - 0.118, -2.242, 0.091, 0.061, 0.024, 0.012)
      }
    } else {
      box(light, s * 0.61, nose - 0.091, -2.244, 0.38, 0.026, 0.021, 0.01, 0, 0, 0.089 * s)
      box(light, s * 0.735, nose - 0.128, -2.244, 0.114, 0.018, 0.021, 0.008)
      for (let j = 0; j < 4; j++)
        box(light, s * (0.48 + 0.049 * j), nose - 0.147, -2.244, 0.026, 0.031, 0.021)
      if (index === 0) {
        for (let j = 0; j < 8; j++)
          box(red, s * (0.445 + j * 0.047), tail - 0.182, 2.235, 0.036, 0.028 + 0.003 * j, 0.012, 0, 0, 0, s * 0.33)
        box(red, s * 0.798, tail - 0.16, 2.235, 0.016, 0.083, 0.012)
      } else
        for (let j = 0; j < 11; j++)
          box(
            red,
            s * (0.21 + j * 0.055),
            tail - 0.169,
            2.24,
            0.029,
            index === 4 ? 0.048 : 0.076 + 0.044 * Math.cos(j),
            0.014,
            0.005,
            0,
            0,
            s * 0.44,
          )
    }
    if (index === 1 || index === 3) {
      box(paint, s * 0.425, wing - 0.059, 2.074, 0.866, 0.093, 0.219, 0.036, -0.23)
    } else {
      bar(black, [s * 0.484, tail, 1.935], [s * 0.573, wing, 2.062], 0.032)
      if (index !== 4) box(black, s * 0.923, wing, 2.033, 0.024, 0.129, 0.36, 0.011, -0.13)
    }
  }
  if (index !== 1 && index !== 3) box(carbon, 0, wing, 2.032, 1.86, 0.041, 0.274, 0.019, -0.129)
  if (index === 2 || index === 3)
    for (let i = 1; i < 7; i++) {
      const z = rear + ((end - rear) * i) / 7
      box(black, 0, T.MathUtils.lerp(roof, tail, i / 7) + 0.026, z, 1.395, 0.028, 0.084, 0.01, 0.26)
    }
  const driver = buildCabin(body, b, roof, wind, { black, paint, cyan, chrome, tire, light })
  bounce.finish()
  b.finish()
  const deform = damageModel(body), particles = sparks(root)
  const eye = new V()
  function update(s, dt, cockpit = false, night = 0) {
    deform(s)
    particles(s)
    // Limit suspension travel at the lowest corner, keeping the wheels planted.
    body.position.y = Math.max(-0.05, s.heave || 0)
    const pitch = s.pitch || 0, roll = s.roll || 0
    const clearance = 0.06 + body.position.y
    const tilt = clearance / Math.max(clearance, halfLength * Math.abs(pitch) + halfWidth * Math.abs(roll))
    body.rotation.set(pitch * tilt, 0, roll * tilt)
    const t = Math.tan(s.steer || 0)
    for (const wheel of wheels) {
      if (wheel.front) wheel.axle.rotation.y = -Math.atan(t / (1 - (wheel.side * track * t) / (2 * base)))
      wheel.rim.rotation.x -= ((s.speed || 0) * dt) / 0.346
    }
    const braking = s.brake > 0.05
    red.color.set(braking ? 0xff4527 : 0xf9120b)
    lens.emissive.set(braking ? 0xb40703 : 0x310102)
    glow.opacity = (braking ? 0.31 + 0.46 * night : 0.025 + 0.22 * night) * (1 - (s.panels?.rear || 0))
    beam.opacity = (0.018 + 0.26 * night) * (1 - (s.panels?.front || 0))
    flame.opacity =
      s.shift > 0 && s.throttle > 0.4
        ? 0.94
        : s.rpm > 5500 && s.throttle > 0.76
          ? 0.46 + 0.161 * Math.sin(s.rpm * 0.12)
          : 0
    flame.visible = flame.opacity > 0 && !(s.panels?.rear > 0.12)
    glass.opacity = cockpit ? 0.018 : 0.79
    driver(s, cockpit)
    eye
      .set(0.399, Math.min(1.11, roof - 0.14) - 0.016, 0.292)
      .applyQuaternion(body.quaternion)
      .add(body.position)
  }
  update({}, 0)
  return {
    root,
    eye,
    update,
    setPaint(hex) {
      paint.color.set(hex)
    },
  }
}

// Update the display only inside the cockpit and when a displayed value changes.
function instruments(body) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const screen = new T.Mesh(new T.PlaneGeometry(0.332, 0.083), new T.MeshBasicMaterial({ map, toneMapped: false }))
  screen.position.set(0.399, 0.9, -0.322)
  body.add(screen)
  let lastSpeed, lastGear, lastRPM
  return (s, cockpit) => {
    screen.visible = cockpit
    if (!cockpit) return
    const speed = Math.round(Math.abs(s.speed || 0) * 3.6)
    const rpm = Math.round((s.rpm || 850) / 100)
    const gear = s.gear < 0 ? 'R' : s.gear || 1
    if (speed === lastSpeed && gear === lastGear && rpm === lastRPM) return
    lastSpeed = speed
    lastGear = gear
    lastRPM = rpm
    ctx.fillStyle = '#080e14'
    ctx.fillRect(0, 0, 512, 128)
    for (let i = 0; i < 48; i++) {
      const lit = i < rpm * 0.6
      ctx.fillStyle = i >= 41 ? (lit ? '#ff3b13' : '#70281b') : (lit ? '#80f8d1' : '#263a47')
      ctx.fillRect(17 + i * 10, 8, 8, i % 6 ? 12 : 20)
    }
    ctx.textAlign = 'right'
    ctx.font = 'italic 800 87px Cond, sans-serif'
    ctx.fillStyle = '#f2f8ff'
    ctx.fillText(String(speed), 139, 107)
    ctx.font = '800 26px Body, sans-serif'
    ctx.fillStyle = '#a9bece'
    ctx.fillText('KM/H', 209, 106)
    ctx.fillText('RPM', 492, 105)
    ctx.font = 'italic 800 51px Cond, sans-serif'
    ctx.fillStyle = '#f2f8ff'
    ctx.fillText(String(100 * rpm), 432, 105)
    ctx.fillStyle = '#80f8d1'
    ctx.fillRect(225, 37, 65, 79)
    ctx.fillStyle = '#06171d'
    ctx.textAlign = 'center'
    ctx.font = 'italic 800 72px Cond, sans-serif'
    ctx.fillText(String(gear), 255, 102)
    map.needsUpdate = true
  }
}

function buildCabin(body, b, roof, wind, { black, paint, cyan, chrome, tire, light }) {
  const { box, bar } = b
  const height = Math.min(1.11, roof - 0.14)
  // Door cards, sills, bucket seats, rear shelf, center tunnel and dash.
  for (const side of sides) {
    const x = side * 0.399
    box(black, 0.81 * side, 0.61, 0.095, 0.115, 0.45, 2.06, 0.047)
    box(cyan, 0.75 * side, 0.763, 0.075, 0.008, 0.008, 1.28)
    box(chrome, 0.749 * side, 0.701, -0.273, 0.032, 0.029, 0.171, 0.012)
    box(black, x, 0.474, 0.202, 0.47, 0.127, 0.475, 0.056)
    box(tire, x, 0.735, 0.478, 0.454, 0.562, 0.136, 0.054, 0.19)
    box(black, x, 1.045, 0.538, 0.25, 0.179, 0.141, 0.061, 0.13)
    for (const j of sides) {
      box(black, x + j * 0.18, 0.709, 0.433, 0.104, 0.479, 0.186, 0.044, 0.23)
      box(paint, x + j * 0.18, 0.76, 0.344, 0.019, 0.353, 0.026, 0.009, 0.23)
      box(black, x + j * 0.187, 0.52, 0.228, 0.079, 0.148, 0.39, 0.038)
    }
  }
  box(black, 0, 0.66, 1.204, 1.617, 0.297, 1.18, 0.051)
  box(black, 0, 0.573, 0.032, 0.221, 0.281, 1.135, 0.04)
  box(tire, 0, 0.657, (wind - 0.411) / 2, 1.705, 0.327, -wind - 0.382, 0.062)
  box(black, 0, 0.707, -0.391, 1.529, 0.168, 0.087, 0.024)
  box(chrome, 0, 0.726, -0.345, 1.512, 0.008, 0.015)
  box(cyan, 0, 0.731, -0.336, 1.491, 0.004, 0.007)
  // Recessed vents and a stitched seam following the top of the dash.
  for (const x of [-0.43, 0, 0.669]) {
    const width = x === 0 ? 0.287 : 0.148
    box(black, x, 0.76, -0.34, width, 0.056, 0.026, 0.011)
    for (let i = -1; i <= 1; i++) box(tire, x, 0.76 + i * 0.014, -0.325, width - 0.019, 0.007, 0.017, 0, -0.28)
    box(chrome, x, 0.76, -0.314, 0.043, 0.009, 0.008)
    box(black, x, 0.821, wind + 0.124, width * 1.16, 0.008, 0.059)
  }
  for (let i = -47; i <= 47; i++) box(black, i * 0.016, 0.818, -0.448, 0.011, 0.003, 0.004)
  for (let i = 0; i < 3; i++) {
    bar(chrome, [-0.106 + i * 0.106, 0.668, -0.35], [-0.106 + i * 0.106, 0.668, -0.334], 0.028, 16)
    bar(tire, [-0.106 + i * 0.106, 0.668, -0.334], [-0.106 + i * 0.106, 0.668, -0.323], 0.022, 16)
    box(light, -0.106 + i * 0.106, 0.682, -0.321, 0.004, 0.009, 0.003)
  }
  const display = instruments(body)
  box(tire, 0.399, 0.861, -0.447, 0.407, 0.208, 0.21, 0.046)
  box(black, 0.399, 0.89, -0.343, 0.365, 0.123, 0.034, 0.015)
  box(tire, 0.399, 0.96, -0.38, 0.382, 0.015, 0.154, 0.007)
  const column = group(body, 0.399, 0.72, -0.132),
    wheel = group(column)
  column.rotation.x = -0.25
  bar(black, [0.399, 0.676, -0.46], [0.399, 0.743, -0.132], 0.047, 16)
  const hub = batch(wheel)
  hub.add(tire, new T.TorusGeometry(0.161, 0.019, 10, 44))
  hub.add(black, new T.TorusGeometry(0.15, 0.0023, 5, 44), 0, 0, 0.015)
  hub.box(black, 0, 0, 0, 0.135, 0.108, 0.059, 0.027)
  hub.box(chrome, 0, 0, 0.03, 0.056, 0.036, 0.007, 0.003)
  hub.box(cyan, 0, 0.16, 0.001, 0.015, 0.038, 0.038, 0.007)
  hub.bar(black, [0, 0, 0], [0, -0.151, 0], 0.016)
  for (const i of sides) {
    hub.bar(black, [0, 0, 0], [i * 0.16, 0, 0], 0.022)
    hub.box(cyan, i * 0.091, 0.011, 0.023, 0.021, 0.006, 0.004)
    hub.box(light, i * 0.091, -0.006, 0.023, 0.021, 0.006, 0.004)
    hub.box(tire, i * 0.157, 0.029, 0.017, 0.061, 0.095, 0.069, 0.029)
    hub.box(chrome, i * 0.156, 0.029, 0.051, 0.04, 0.029, 0.007, 0.003)
    hub.box(cyan, i * 0.156, 0.025, 0.056, 0.021, 0.004, 0.003)
    hub.box(tire, i * 0.132, 0.044, 0.025, 0.029, 0.047, 0.036, 0.013, 0, 0, -0.53 * i)
  }
  hub.finish()
  // Helmet, reflective visor, suit, boots, two shoulder belts.
  const torso = group(body, 0.399, 0.536, 0.263),
    suit = batch(torso)
  const head = group(torso, 0, height - 0.536, -0.046),
    helmet = batch(head)
  helmet.bar(tire, [0, 0.885 - height, 0.05], [0, 0, 0], 0.078, 10)
  helmet.add(paint, new T.SphereGeometry(0.125, 20, 12).scale(0.94, 1.08, 1.04))
  helmet.add(black, new T.SphereGeometry(0.125, 20, 12).scale(0.912, 0.64, 0.855), 0, 0.004, -0.046)
  helmet.box(cyan, 0, 0.046, -0.142, 0.105, 0.006, 0.007, 0.002)
  helmet.finish()
  suit.box(black, 0, 0.185, 0, 0.36, 0.41, 0.216, 0.086, 0.147)
  for (const i of sides) {
    suit.box(chrome, 0.104 * i, 0.176, -0.104, 0.046, 0.345, 0.019, 0.009, 0.16)
    suit.bar(black, [0.091 * i, 0, 0], [0.108 * i, 0.018, -0.341], 0.072, 9)
    suit.bar(tire, [0.108 * i, 0.018, -0.341], [0.108 * i, -0.072, -0.52], 0.054, 9)
  }
  suit.finish()
  // Two-link IK in chassis space. Each elbow stays on its arm's bend plane
  // as the corresponding glove rotates with the steering wheel.
  const up = new V(0, 1, 0),
    direction = new V(),
    axis = new V(),
    shoulder = new V(),
    target = new V(),
    elbow = new V()
  function bone(r) {
    const sleeve = new T.Mesh(new T.CylinderGeometry(r * 0.78, r, 1, 9), black)
    body.add(sleeve)
    return sleeve
  }
  function connect(mesh, a, b) {
    mesh.position.copy(a).lerp(b, 0.5)
    mesh.scale.y = direction.subVectors(b, a).length() + 0.032
    mesh.quaternion.setFromUnitVectors(up, direction.normalize())
  }
  const arms = sides.map((i) => ({ i, upper: bone(0.062), lower: bone(0.048) }))
  return (s, cockpit) => {
    head.visible = !cockpit
    head.rotation.y = -(s.steer || 0) * 0.74
    torso.rotation.z = (s.roll || 0) * 1.2
    torso.rotation.x = (s.pitch || 0) * 0.88
    wheel.rotation.z = -Math.atan((s.steer || 0) * 4.7)
    display(s, cockpit)
    for (const { i, upper, lower } of arms) {
      shoulder
        .set(0.175 * i, 0.327, 0.009)
        .applyQuaternion(torso.quaternion)
        .add(torso.position)
      target
        .set(0.157 * i, 0.029, 0.017)
        .applyQuaternion(wheel.quaternion)
        .applyQuaternion(column.quaternion)
        .add(column.position)
      const d = axis.subVectors(target, shoulder).length()
      axis.normalize()
      direction.set(0.26 * i, -1, 0.25)
      direction.addScaledVector(axis, -axis.dot(direction)).normalize()
      elbow
        .copy(shoulder)
        .lerp(target, 0.5)
        .addScaledVector(direction, Math.sqrt(Math.max(0, 0.293 ** 2 - d * d * 0.25)))
      connect(upper, shoulder, elbow)
      connect(lower, elbow, target)
    }
  }
}
