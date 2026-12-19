import { buildWheel } from './Wheels.js'
import { buildShell, coachwork, doorHinge, doorAngle } from './Coachwork.js'
import { createDriver } from './Driver.js'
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
  return new T.MeshStandardMaterial({ map, metalness: 0.54, roughness: 0.38, side: T.DoubleSide })
}

// Metallic paint is a base coat with a suspension of aluminium flake under a
// clear coat. Each flake is a tiny mirror that catches the sun on its own
// axis, so the panel sparkles and the highlight breaks up as the car turns.
// The map encodes one flat micro-facet per texel.
function flakeNormal() {
  const size = 512,
    pixels = new Uint8Array(size * size * 4)
  let seed = 0x9e3779b9
  const random = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2545f491) + 0x9e3779b9) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < size * size; i++) {
    // A facet tilted slightly off the surface normal, which is what gives
    // the flake its glint. Keep the tilt small or the panel looks noisy.
    const tilt = 0.34
    const nx = (random() - 0.5) * tilt
    const ny = (random() - 0.5) * tilt
    const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny))
    const o = 4 * i
    pixels[o] = Math.round((nx * 0.5 + 0.5) * 255)
    pixels[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
    pixels[o + 2] = Math.round((nz * 0.5 + 0.5) * 255)
    pixels[o + 3] = 255
  }
  const map = new T.DataTexture(pixels, size, size, T.RGBAFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.colorSpace = T.LinearSRGBColorSpace
  map.needsUpdate = true
  return map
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
    if (m.map) {
      // Project woven trim in local metres, including the underside of the splitters.
      const uv = rows.flat().flatMap(([x, y, z]) => [x + z * 0.38, (y + z * 0.62) * 4])
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    } else if (m.normalMap) {
      // The flake layer needs a continuous coordinate across the panel. A
      // planar projection in metres is enough for a high frequency noise
      // field, and the seams fall where the body already changes shape.
      const uv = rows.flat().flatMap(([x, y, z]) => [x + z * 0.29, y * 0.62 - z * 0.41])
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    }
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

// Work from the original vertices on each impact so damage is reversible and
// independent of frame rate. A shared displacement field keeps adjoining
// panels, lights, trim and glass in contact as the hood or trunk buckles.
function damageModel(body, doorShell) {
  let parts, previous
  const unit = (v) => Math.min(1, Math.max(0, v))
  return (s) => {
    if (previous === s.collision || (!previous && !s.collision)) return
    previous = s.collision
    parts ??= [...body.children, ...doorShell.children]
      .filter((mesh) => mesh.isMesh)
      .map(({ geometry }) => ({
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
          const x = rest[i],
            y = rest[i + 1],
            z = rest[i + 2]
          const side = x < 0 ? p.left : p.right
          const end = z < 0 ? p.front : p.rear
          const edge = unit((Math.abs(z) - 1.14) / 1.08)
          const crush = end * edge * (1 + 0.27 * side * Math.abs(x))
          const dent = side * unit((Math.abs(x) - 0.61) / 0.36) * unit(1.26 - Math.abs(z) * 0.45)
          const fold = Math.sin(z * 18 + x * 3) * Math.sin(y * 8 + z)
          position.array[i] = x * (1 - dent * (0.18 + fold * 0.055))
          const buckled = y + crush * (0.062 * fold + (y - 0.38) * (1 - edge) * 1.45) + dent * fold * 0.051
          // Animated cabin pieces use local coordinates centered on their joints.
          position.array[i + 1] = Math.max(Math.min(y, 0.055), buckled)
          position.array[i + 2] = z - Math.sign(z) * crush * (0.35 + 0.051 * fold)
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
  const count = 26,
    point = new V(),
    direction = new V()
  const start = new V(),
    scale = new V(),
    target = new V(),
    transform = new T.Matrix4(),
    m = new T.Matrix4()
  let object, previous
  return (s) => {
    const hit = s.collision
    if (!hit || hit.age > 0.45 || hit.change < 5) {
      if (object) object.visible = false
      return
    }
    if (!object) {
      object = new T.InstancedMesh(
        new T.BoxGeometry(),
        new T.MeshBasicMaterial({
          color: new T.Color(5, 2.6, 0.43),
          toneMapped: false,
        }),
        count,
      )
      object.frustumCulled = false
      root.add(object)
    }
    if (hit !== previous) {
      start.set(hit.right, 0.42, hit.rear).applyQuaternion(root.quaternion).add(root.position)
      previous = hit
    }
    object.visible = true
    object.count = 0
    const t = hit.age,
      size = Math.min(1, hit.change / 23)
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
  const { roof, wind, track, base } = coachwork[index]
  const root = new T.Group(),
    body = group(root)
  const b = batch(body)
  // Build the door in chassis coordinates so it shares the dent field and
  // paint with the other panels. Only its parent rotates around the hinge.
  const hinge = group(body),
    doorShell = group(hinge),
    door = batch(doorShell)
  hinge.name = 'Driver door'
  hinge.position.copy(doorHinge)
  doorShell.position.copy(doorHinge).negate()
  const pbr = (color, metalness, roughness) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const led = (color) => new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide })
  // The flake layer sits under the clear coat, so it drives the base normal.
  // A second, much coarser copy gives the clear coat its faint orange peel.
  const flake = flakeNormal()
  const flakeFine = flake.clone()
  flakeFine.repeat.set(90, 90)
  flakeFine.needsUpdate = true
  const peel = flake.clone()
  peel.repeat.set(7, 7)
  peel.needsUpdate = true
  const paint = new T.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.55,
    roughness: 0.257,
    clearcoat: 0.95,
    clearcoatRoughness: 0.078,
    normalMap: flakeFine,
    normalScale: new T.Vector2(0.11, 0.11),
    clearcoatNormalMap: peel,
    clearcoatNormalScale: new T.Vector2(0.06, 0.06),
    side: T.DoubleSide,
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
  const wheels = []
  for (const s of sides) {
    let wheelTemplate
    for (const f of sides) {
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
      buildWheel(rim, s, index, { tire, chrome, black }, batch)
    }
  }
  const jet = batch(group(body)),
    flame = led(0x79e8ff)
  flame.transparent = true
  flame.depthWrite = false
  flame.blending = T.AdditiveBlending
  const shade = pbr(0x10141c, 0.69, 0.19)
  buildShell(b, index, {
    door,
    paint,
    black,
    shade,
    chrome,
    tire,
    carbon,
    glass,
    lens,
    red,
    light,
    glow,
    beam,
    plate: registration(index),
    jet,
    flame,
  })
  jet.finish()
  for (const s of sides) {
    bounce.add(glow, new T.PlaneGeometry(1.7, 2.2), s * 0.579, 0.036, 2.084, -PI / 2)
    bounce.add(beam, new T.PlaneGeometry(2.28, 4.3), s * 0.67, 0.04, -3.102, -PI / 2)
  }
  const cabin = buildCabin(body, b, door, roof, wind, { black, paint, cyan, chrome, tire, light })
  bounce.finish()
  door.finish()
  b.finish()
  const deform = damageModel(body, doorShell),
    particles = sparks(root)
  const eye = new V()
  const hood = new V()
  let wetness = 0
  function update(s, dt, cockpit = false, night = 0, occupant = null, wet = 0) {
    hinge.rotation.y = (occupant?.door ?? 0) * doorAngle
    deform(s)
    particles(s)
    // A water film smooths the paint and darkens it. Wet bodywork mirrors
    // the sky far more sharply than dry clearcoat ever does.
    if (wet !== wetness) {
      wetness = wet
      paint.roughness = 0.257 * (1 - wet * 0.74)
      paint.clearcoat = 0.95 + wet * 0.05
      paint.clearcoatRoughness = 0.078 * (1 - wet * 0.55)
      paint.color.set(paintHex).multiplyScalar(1 - wet * 0.34)
      paint.envMapIntensity = 1 + wet * 1.15
      glass.roughness = 0.085 * (1 - wet * 0.6)
      glass.envMapIntensity = 1 + wet * 0.7
      chrome.roughness = 0.23 * (1 - wet * 0.35)
      black.roughness = 0.36 * (1 - wet * 0.42)
      tire.roughness = 0.84 * (1 - wet * 0.46)
      carbon.roughness = 0.38 * (1 - wet * 0.4)
      shade.roughness = 0.19 * (1 - wet * 0.4)
      lens.roughness = 0.13 * (1 - wet * 0.5)
    }
    // Limit suspension travel at the lowest corner, keeping the wheels planted.
    body.position.y = Math.max(-0.05, s.heave || 0)
    const pitch = s.pitch || 0,
      roll = s.roll || 0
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
    glass.opacity = cockpit ? 0.018 : 0.42
    cabin(s, cockpit, occupant)
    hood.set(0, index === 3 ? 1.152 : roof < 1.29 ? 0.99 : 1.062, wind - 0.035)
      .applyQuaternion(body.quaternion).add(body.position)
    eye
      .set(0.399, Math.min(1.094, roof - 0.17), 0.284)
      .applyQuaternion(body.quaternion)
      .add(body.position)
  }
  update({}, 0)
  return {
    root,
    eye,
    hood,
    update,
    setPaint(hex) {
      paint.color.set(hex).multiplyScalar(1 - wetness * 0.34)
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
  const screen = new T.Mesh(
    new T.PlaneGeometry(0.332, 0.083),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  )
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
      ctx.fillStyle = i >= 41 ? (lit ? '#ff3b13' : '#70281b') : lit ? '#80f8d1' : '#263a47'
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

function buildCabin(body, b, door, roof, wind, { black, paint, cyan, chrome, tire, light }) {
  const { box, bar } = b
  // Door cards, sills, bucket seats, rear shelf, center tunnel and dash.
  for (const side of sides) {
    const x = side * 0.399
    const card = side > 0 ? door : b
    card.box(black, 0.794 * side, 0.545, -0.078, 0.085, 0.507, 1.235, 0.035)
    card.box(tire, 0.754 * side, 0.579, -0.078, 0.017, 0.29, 1.067, 0.008)
    card.box(cyan, 0.75 * side, 0.763, -0.078, 0.008, 0.006, 1.16)
    card.box(chrome, 0.74 * side, 0.701, -0.273, 0.032, 0.029, 0.171, 0.012)
    card.box(black, 0.733 * side, 0.577, 0.06, 0.083, 0.07, 0.59, 0.024)
    card.bar(chrome, [0.734 * side, 0.61, 0.066], [0.734 * side, 0.726, -0.062], 0.015)
    card.bar(black, [0.739 * side, 0.461, -0.469], [0.751 * side, 0.461, -0.469], 0.083, 18)
    box(tire, 0.717 * side, 0.23, -0.078, 0.212, 0.139, 1.29, 0.019)
    box(chrome, 0.745 * side, 0.3, -0.078, 0.053, 0.005, 0.745)
    box(black, 0.744 * side, 0.52, 0.767, 0.127, 0.589, 0.424, 0.016)
    box(black, 0.744 * side, 0.52, -0.809, 0.127, 0.571, 0.204, 0.016)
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
  box(tire, 0, 0.657, (wind - 0.411) / 2, 1.566, 0.317, -wind - 0.382, 0.062)
  box(black, 0, 0.707, -0.391, 1.529, 0.168, 0.087, 0.024)
  box(chrome, 0, 0.726, -0.345, 1.512, 0.008, 0.015)
  box(cyan, 0, 0.731, -0.336, 1.491, 0.004, 0.007)
  // Recessed vents and a stitched seam following the top of the dash.
  for (const x of [-0.43, 0, 0.669]) {
    const width = x === 0 ? 0.287 : 0.148
    box(black, x, 0.76, -0.34, width, 0.056, 0.026, 0.011)
    for (let i = -1; i <= 1; i++)
      box(tire, x, 0.76 + i * 0.014, -0.325, width - 0.019, 0.007, 0.017, 0, -0.28)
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
  hub.bar(chrome, [0, 0, 0.026], [0, 0, 0.032], 0.029, 24)
  hub.bar(tire, [0, 0, 0.032], [0, 0, 0.033], 0.025, 24)
  for (const x of [-0.01, 0, 0.01]) hub.bar(cyan, [x - 0.004, -0.009, 0.034], [x + 0.004, 0.009, 0.034], 0.0025)
  hub.box(cyan, 0, 0.16, 0.001, 0.015, 0.038, 0.038, 0.007)
  hub.bar(black, [0, 0, 0], [0, -0.151, 0], 0.016)
  for (const i of sides) {
    hub.bar(black, [0, 0, 0], [i * 0.16, 0, 0], 0.022)
    hub.box(cyan, i * 0.091, 0.011, 0.023, 0.021, 0.006, 0.004)
    hub.box(light, i * 0.091, -0.006, 0.023, 0.021, 0.006, 0.004)
  }
  hub.finish()
  const driver = createDriver(body, roof)
  return (s, cockpit, occupant) => {
    wheel.rotation.z = -Math.atan((s.steer || 0) * 4.7)
    display(s, cockpit)
    driver.update(s, cockpit, occupant, wheel.rotation.z)
  }
}
