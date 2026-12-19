import * as T from 'three'
import { clamp, height, parking, tunnel } from './Layout.js'

const { sin, cos, PI, abs, exp } = Math
const wetness = [0, 0, 0.62, 0.95, 1, 0.25],
  // A clear day over the countryside carries a long view. The haze only
  // thickens with the weather, and the fog mode closes in completely.
  haze = [0.00075, 0.00165, 0.0036, 0.0052, 0.0064, 0.014]
const overcast = [0.15, 0.78, 0.76, 0.93, 1, 0.75],
  rainfall = [0, 0, 0.35, 0.8, 1, 0]
const mod = (v, size) => v - Math.floor(v / size) * size
const unit = (v) => clamp(v, 0, 1)
const damp = (x, y, s) => x + (y - x) * (1 - exp(-s))
const color = new T.Color(),
  mix = new T.Color(),
  dusk = new T.Color(),
  top = new T.Color()
const scale = new T.Vector3(),
  mat = new T.Matrix4()

function canvasTexture(n, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  draw(canvas.getContext('2d'), n)
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
// Periodic value noise bakes cloud detail once, so both renderers can scroll it cheaply.
function cloudNoise(c, n) {
  const buf = new Float32Array(n * n)
  for (let k = 4; k <= 256; k *= 2) {
    const tile = Float32Array.from({ length: k * k }, () => Math.random())
    const weight = Math.pow(4 / k, 0.74)
    for (let y = 0; y < n; y++) {
      const j = Math.floor((y * k) / n),
        next = (j + 1) % k
      let ty = (y * k) / n - j
      ty = ty * ty * (3 - 2 * ty)
      for (let x = 0; x < n; x++) {
        const i = Math.floor((x * k) / n),
          right = (i + 1) % k
        let tx = (x * k) / n - i
        tx = tx * tx * (3 - 2 * tx)
        const a = tile[j * k + i] * (1 - tx) + tile[j * k + right] * tx
        const b = tile[next * k + i] * (1 - tx) + tile[next * k + right] * tx
        buf[y * n + x] += (a * (1 - ty) + b * ty - 0.5) * weight
      }
    }
  }
  const img = c.createImageData(n, n)
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i],
      a = unit(0.39 + b * 1.84),
      edge = buf[(i + n * 7) % buf.length] - b
    const l = unit(0.86 - b * 0.48 - edge * 1.56) * 255
    img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = l
    img.data[4 * i + 3] = 255 * a * a * (3 - 2 * a)
  }
  c.putImageData(img, 0, 0)
}
function glow(c, n) {
  const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
  g.addColorStop(0, 'white')
  g.addColorStop(0.25, '#ffffffb0')
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.fillRect(0, 0, n, n)
}
function pool(scene, geo, material, count) {
  const m = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...material }),
    count,
  )
  m.frustumCulled = false
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(m)
  return m
}
function flush(mesh, n) {
  mesh.visible = n > 0
  mesh.count = n
  if (n) {
    mesh.instanceMatrix.clearUpdateRanges()
    mesh.instanceMatrix.addUpdateRange(0, n * 16)
    mesh.instanceMatrix.needsUpdate = true
  }
}
function dome(scene, radius, mat, order) {
  const d = new T.Mesh(
    new T.SphereGeometry(radius, 48, 32),
    new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, ...mat }),
  )
  d.renderOrder = order
  d.frustumCulled = false
  scene.add(d)
  return d
}

export class Sky {
  direction = new T.Vector3()
  night = 1
  rain = 0
  flash = 0
  wet = 0.05
  cover = 0.15
  strike = 0
  sound = 0
  // Strength of the gusting wind, in metres of travel at the crown.
  wind = 0.3
  constructor(scene, thunderCallback) {
    this.thunder = thunderCallback
    this.fog = scene.fog = new T.FogExp2(0x444882, haze[0])
    scene.background = this.fog.color
    this.sky = dome(scene, 1, { vertexColors: true }, -100)
    const g = this.sky.geometry
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3))
    const noise = canvasTexture(512, cloudNoise)
    noise.repeat.set(3, 1.6)
    this.clouds = dome(scene, 0.94, { map: noise, transparent: true }, -98)
    this.clouds.scale.y = 0.35
    const halo = canvasTexture(128, glow)
    const orb = canvasTexture(256, (c, n) => {
      glow(c, n)
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.arc(128, 128, 31, 0, PI * 2)
      c.fill()
    })
    this.sun = new T.Sprite(
      new T.SpriteMaterial({ map: orb, blending: T.AdditiveBlending, fog: false, depthWrite: false }),
    )
    this.sun.renderOrder = -99
    scene.add(this.sun)
    this.drops = pool(scene, new T.BoxGeometry(), { color: 0xc5d9e8, opacity: 0.28 }, 2600)
    this.spray = pool(scene, new T.PlaneGeometry(), { map: halo, color: 0xcedffa, opacity: 0.22 }, 96)
    this.rings = pool(scene, new T.RingGeometry(0.83, 1, 12), { color: 0x90d8ff, opacity: 0.32 }, 180)
    this.mist = pool(scene, new T.PlaneGeometry(), { map: halo, color: 0xc2d2ef, opacity: 0.12 }, 24)
    this.seed = Float32Array.from({ length: 2600 * 3 }, () => Math.random())
  }
  update(dt, t, s, camera, weatherIndex, hour, quality = 1) {
    const mode = rainfall[weatherIndex] === undefined ? 0 : weatherIndex
    this.rain = damp(this.rain, rainfall[mode], dt * 1.25)
    this.cover = damp(this.cover, overcast[mode], dt * 0.65)
    this.wet = damp(this.wet, wetness[mode], dt * (this.rain > 0.05 ? 0.28 : 0.043))
    this.fog.density = damp(this.fog.density, haze[mode], dt * 0.84)
    // The wind rises with the weather and gusts in short bursts. It drives
    // the sway of the foliage and the drift of the rain.
    const breeze = 0.24 + this.cover * 0.5 + this.rain * 1.1
    const gust = 0.72 + 0.28 * sin(t * 0.83) * sin(t * 0.31 + 1.7)
    this.wind = damp(this.wind, breeze * gust, dt * 0.9)
    if (mode === 4) {
      if (!this.strike) this.strike = t + 1.65
      if (t >= this.strike) {
        this.flash = 1
        this.strike = t + 5 + Math.random() * 7
        this.sound = t + 0.4 + Math.random() * 1.4
      }
    } else this.strike = 0
    if (this.sound && t >= this.sound) {
      this.sound = 0
      this.thunder?.()
    }
    this.flash *= exp(-dt * 5.7)
    const angle = ((hour - 6) * PI) / 12,
      alt = sin(angle)
    this.night = 1 - unit(0.47 + alt * 2.29)
    const twilight = exp(-alt * alt * 37),
      shade = this.cover
    const pos = camera.position,
      d = Math.min(800, camera.far * 0.86)
    this.sky.position.copy(pos)
    this.clouds.position.copy(pos)
    this.sky.scale.setScalar(d)
    this.clouds.scale.set(d, d * 0.35, d)
    top.setHex(0x3775ac).lerp(mix.setHex(0x050c1b), this.night)
    top.lerp(mix.setHex(0x556779).multiplyScalar(1 - 0.95 * this.night), shade * 0.95)
    dusk.setHex(0xe7e2d6).lerp(mix.setHex(0x363b4a), this.night)
    dusk.lerp(mix.setHex(0xffa765), twilight * 0.79)
    dusk.lerp(mix.setHex(0x99a6ae).multiplyScalar(1 - 0.91 * this.night), shade * 0.94)
    dusk.addScalar(this.flash * 0.57)
    top.addScalar(this.flash * 0.36)
    this.fog.color.copy(dusk)
    const flip = alt < -0.08 ? -1 : 1
    this.direction.set(cos(angle) * 0.9, alt, 0.46).normalize().multiplyScalar(flip)
    const { position, color: rgb } = this.sky.geometry.attributes
    // The horizon is identical to the extinction color where the world fades out.
    for (let j = 0; j <= 32; j++) {
      const h = position.getY(j * 49),
        k = unit(h * 1.38)
      color.copy(dusk).lerp(top, 1 - (1 - k) ** 4)
      for (let i = 0; i < 49; i++) {
        const v = j * 49 + i
        const angle = scale.fromBufferAttribute(position, v).dot(this.direction)
        const glow = Math.max(0, angle) ** 10 * (1 - shade) * (1 - this.night) * unit(h * 9)
        rgb.setXYZ(v, color.r + glow * 0.92, color.g + glow * 0.64, color.b + glow * 0.39)
      }
    }
    rgb.needsUpdate = true
    const cloud = this.clouds.material
    cloud.map.offset.set(t * 0.0022, t * 0.00037)
    cloud.color
      .setHex(0xfffcf3)
      .lerp(mix.setHex(0x283249), this.night)
      .lerp(mix.setHex(0xf7b283), twilight * 0.57 * (1 - shade))
    cloud.color.multiplyScalar(1.1 - shade * 0.87).addScalar(this.flash * 0.66)
    cloud.opacity = 0.52 + shade * 0.47
    this.sun.position
      .copy(this.direction)
      .multiplyScalar(d * 0.7)
      .add(pos)
    this.sun.scale.setScalar(d * (flip < 0 ? 0.042 : 0.071))
    this.sun.material.color.setHex(flip < 0 ? 0xc5dbff : 0xffe2ab).multiplyScalar(2.3)
    this.sun.material.opacity = (1 - shade) * unit(abs(alt + 0.08) * 12)
    this.particles(t, s, camera, quality)
  }
  particles(t, s, camera, quality) {
    const pos = camera.position,
      sheltered = tunnel(pos.x, pos.z) || parking(pos.x, pos.z)
    const rain = sheltered ? 0 : this.rain,
      wind = 3 + 2 * sin(t * 0.5) + rain * 6
    const n = Math.floor((900 + quality * 850) * rain),
      p = this.seed
    const size = 0.007 + rain * 0.002
    mat.makeRotationZ(Math.atan(wind / 28)).scale(scale.set(size, 0.26 + rain * 0.32, size))
    let splashes = 0
    for (let i = 0; i < n; i++) {
      const x = pos.x + mod(p[3 * i] * 38 + t * 4 - pos.x, 38) - 19,
        z = pos.z + mod(p[3 * i + 1] * 38 - pos.z, 38) - 19
      const y = pos.y + mod(p[3 * i + 2] * 14 - 28 * t - pos.y, 14) - 7
      this.drops.setMatrixAt(i, mat.setPosition(x, y, z))
      if (i % 15 === 0) {
        const a = mod(t * 4 + p[3 * i + 1], 1),
          r = 0.025 + 0.16 * a
        this.rings.setMatrixAt(
          splashes++,
          mat4
            .makeRotationX(-PI / 2)
            .scale(scale.set(r, r, r))
            .setPosition(x, height(x, z) + 0.025, z),
        )
      }
    }
    flush(this.drops, n)
    flush(this.rings, splashes)
    const speed = Math.abs(s.speed),
      trail = sheltered ? 0 : Math.floor(unit((speed - 6) / 22) * this.wet * (48 + quality * 24))
    const sx = sin(s.yaw),
      cz = cos(s.yaw),
      dir = Math.sign(s.speed)
    mat.makeRotationFromQuaternion(camera.quaternion)
    this.spray.material.opacity = 0.085 + 0.15 * rain
    for (let i = 0; i < trail; i++) {
      const a = mod(t * 2.14 + p[i], 1),
        back = dir * (1.44 + a * speed * 0.21),
        side = (i % 2 ? 1 : -1) * (0.81 + a * p[i + 37] * 0.97)
      const x = s.x - back * sx + side * cz,
        z = s.z + back * cz + side * sx
      const r = 0.21 + a * 0.91
      this.spray.setMatrixAt(
        i,
        mat4
          .copy(mat)
          .scale(scale.set(r, r, r))
          .setPosition(x, height(x, z) + 0.14 + a * p[i + 17] * 0.8, z),
      )
    }
    flush(this.spray, trail)
    const mist = this.fog.density > 0.004 && !sheltered ? 24 : 0
    this.mist.material.color.copy(this.fog.color)
    this.mist.material.opacity = unit((this.fog.density - 0.004) * 32)
    for (let i = 0; i < mist; i++) {
      const x = pos.x + mod(p[i] * 240 + t * 1.52 - pos.x, 240) - 120,
        z = pos.z + mod(p[i + 24] * 240 - pos.z, 240) - 120
      this.mist.setMatrixAt(
        i,
        mat4
          .copy(mat)
          .scale(scale.set(98, 17, 1))
          .setPosition(x, 3 + p[i + 83] * 9, z),
      )
    }
    flush(this.mist, mist)
  }
}
const mat4 = new T.Matrix4()
