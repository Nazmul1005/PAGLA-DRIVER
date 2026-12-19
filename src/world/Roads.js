import * as T from 'three/webgpu'
import { attribute, bumpMap, float, normalView, positionViewDirection, positionWorld, reflector, screenUV, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
import { height, district, rural, roadHalf, streetElevated, countryLane } from './Layout.js'
import { city, streetOpen } from './Bangladesh.js'
export function canvasMap(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
  return t
}
function asphalt(ctx, w, h) {
  let seed = 1937
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const rect = (x, y, a, b, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, a, b)
  }
  const strip = (x, half, color) => {
    const g = ctx.createLinearGradient(x - half, 0, x + half, 0)
    g.addColorStop(0, color + '00')
    g.addColorStop(0.5, color + 'ff')
    g.addColorStop(1, color + '00')
    return g
  }
  rect(0, 0, w, h, '#464749')
  // Bitumen repairs and branching cracks, laid below the lane paint.
  for (let i = 0; i < 38; i++) {
    const x = 210 + rand() * 600 + (i % 2) * 1024, y = 130 + rand() * 760
    if (i < 9) {
      const a = 22 + rand() * 72, b = 32 + rand() * 107
      rect(x - 1, y - 1, a + 2, b + 2, '#27282387')
      rect(x, y, a, b, i % 3 ? '#3c3e40' : '#51504d')
    }
    for (let branch = 0; branch < 3; branch++) {
      let u = x, v = y
      const angle = rand() * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(u, v)
      for (let k = 0; k < 13; k++) {
        u += 5 * Math.cos(angle) + 10 * (rand() - 0.5)
        v += 5 * Math.sin(angle) + 10 * (rand() - 0.5)
        ctx.lineTo(u, v)
      }
      ctx.lineWidth = 0.6 + rand() * 1.6
      ctx.strokeStyle = '#100e0b82'
      ctx.stroke()
    }
  }
  for (const s of [1, -1]) {
    const side = (x, y, a, b, c) => rect(512 + s * x, y, s * a, b, c)
    side(4, 0, 4, h, '#dca349')
    side(333, 0, 5, h, '#c8c4b2')
    for (let i = 0; i < h; i += 256) side(168, i, 5, 104, '#d7d4c8')
    // Broad wheel paths with narrower rubber streaks between them.
    for (const lane of [92, 255])
      for (const t of [-1, 1]) {
        const x = 512 + s * (lane + t * 27)
        ctx.globalAlpha = 0.27
        rect(x - 25, 0, 50, h, strip(x, 25, '#0b0a09'))
        for (let i = 0; i < 32; i++) {
          const a = x + 22 * rand() - 11
          ctx.globalAlpha = 0.025 + rand() * 0.075
          rect(a, rand() * h, 1 + rand() * 6, 20 + 210 * rand(), '#10100e')
        }
        ctx.globalAlpha = 1
      }
    // Drainage channel, precast curb stones and staggered paving courses.
    const curb = 512 + s * 352
    ctx.globalAlpha = 0.68
    side(318, 0, 34, h, strip(curb, 34, '#13130f'))
    ctx.globalAlpha = 1
    side(351, 0, 161, h, '#393732')
    for (let y = 0; y < h; y += 32) {
      side(352, y, 8, 31, y % 128 < 64 ? '#aea79a' : '#4c4b45')
      side(352, y, 1.25, 31, '#d8d6c9')
      for (let j = 0; j < 8; j++) {
        const a = 361 + j * 19, b = y - (j % 2) * 16
        const shade = Math.floor(108 + rand() * 26)
        const fill = 'rgb(' + (shade + 5) + ',' + shade + ',' + (shade - 7) + ')'
        side(a, b, 18.2, 31, fill)
        side(a, b, 18.2, 1.2, '#d9d3c17a')
        if (b < 0) side(a, b + h, 18.2, 16, fill)
      }
    }
    ctx.globalAlpha = 0.56
    side(364, 0, 148, h, strip(512 + s * 512, 148, '#191816'))
    ctx.globalAlpha = 1
    for (let y = 60; y < h; y += 512) {
      side(332, y, 19, 31, '#1c1e1c')
      side(334, y + 1, 17, 29, '#48453d')
      for (let j = 3; j < 29; j += 4) side(336, y + j, 13, 2.3, '#121411')
    }
  }
  for (const [x, y] of [[676, 731], [279, 237], [1591, 489]]) {
    ctx.beginPath()
    ctx.arc(x, y, 12, 0, Math.PI * 2)
    ctx.fillStyle = '#4f4b42'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#1b1d1c'
    ctx.stroke()
    for (let i = -6; i <= 6; i += 3) rect(x - 7, y + i, 14, 1.4, '#222522')
  }
  // Right-hand tile carries tire wear and corner paving without through lane markings.
  ctx.save()
  ctx.translate(1536, 512)
  ctx.beginPath()
  ctx.rect(-512, -512, 1024, 1024)
  ctx.clip()
  for (let corner = 0; corner < 4; corner++) {
    for (const lane of [92, 255])
      for (const side of [-1, 1]) {
        const x = lane + side * 27
        ctx.globalAlpha = 0.22
        rect(x - 25, -512, 50, 1024, strip(x, 25, '#0b0a09'))
        ctx.globalAlpha = 1
        ctx.beginPath()
        ctx.arc(512, 512, 512 - x, Math.PI, Math.PI * 1.5)
        ctx.lineWidth = 14
        ctx.strokeStyle = '#03071b1b'
        ctx.stroke()
      }
    ctx.beginPath()
    ctx.moveTo(352, 512)
    ctx.lineTo(352, 439)
    ctx.quadraticCurveTo(352, 352, 439, 352)
    ctx.lineTo(512, 352)
    ctx.lineTo(512, 512)
    ctx.closePath()
    ctx.fillStyle = '#777367'
    ctx.fill()
    ctx.strokeStyle = '#aaa395'
    ctx.lineWidth = 9
    ctx.stroke()
    for (let j = 0; j < 5; j++) {
      rect(385 + j * 32, 363, 1, 149, '#393732')
      rect(363, 385 + j * 32, 149, 1, '#393732')
    }
    ctx.rotate(Math.PI / 2)
  }
  ctx.restore()
  const img = ctx.getImageData(0, 0, w, h),
    data = img.data
  for (let i = 0; i < data.length; i += 4) {
    // Pale paint loses small chips down to the aggregate beneath it.
    const f = (data[i] > 175 && rand() < 0.16 ? 0.4 : 1) * (0.835 + 0.33 * rand())
    for (let j = i; j < i + 3; j++) data[j] *= f
  }
  ctx.putImageData(img, 0, 0)
}
// The rural lane. Dry earth worn to dust in the middle, with damp ruts at
// the verges, loose gravel and the odd stone showing through.
function dirtTrack(ctx, w, h) {
  let seed = 8841
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const rect = (x, y, a, b, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, a, b)
  }
  // The base earth, lighter where the sun has dried it.
  rect(0, 0, w, h, '#9c8663')
  for (let i = 0; i < 900; i++) {
    const x = rand() * w,
      y = rand() * h,
      r = 20 + rand() * 130
    ctx.globalAlpha = 0.06 + rand() * 0.1
    ctx.fillStyle = rand() > 0.5 ? '#c2ab84' : '#7b684a'
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * (0.5 + rand()), rand() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  // Two darker ruts where the cart wheels run, worn into the surface.
  for (const lane of [w * 0.32, w * 0.68]) {
    const g = ctx.createLinearGradient(lane - 40, 0, lane + 40, 0)
    g.addColorStop(0, '#5f4f3500')
    g.addColorStop(0.5, '#5f4f3560')
    g.addColorStop(1, '#5f4f3500')
    ctx.fillStyle = g
    ctx.fillRect(lane - 40, 0, 80, h)
  }
  // Loose stones and gravel scattered over the track.
  for (let i = 0; i < 5200; i++) {
    const x = rand() * w,
      y = rand() * h,
      s = 0.6 + rand() * 2.6
    ctx.globalAlpha = 0.3 + rand() * 0.5
    ctx.fillStyle = rand() > 0.62 ? '#cbb894' : rand() > 0.3 ? '#7d6a4c' : '#5b4d38'
    ctx.fillRect(x, y, s, s)
  }
  ctx.globalAlpha = 1
  // Puddle scars left by the last rain, darker in the hollows.
  for (let i = 0; i < 26; i++) {
    const x = rand() * w,
      y = rand() * h
    ctx.globalAlpha = 0.16 + rand() * 0.16
    ctx.fillStyle = '#4d4130'
    ctx.beginPath()
    ctx.ellipse(x, y, 18 + rand() * 60, 8 + rand() * 24, rand() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  // Dry straw and husks blown along the verge.
  for (let i = 0; i < 340; i++) {
    const x = rand() * w,
      y = rand() * h
    ctx.globalAlpha = 0.2 + rand() * 0.3
    ctx.fillStyle = '#cbb07a'
    ctx.fillRect(x, y, 3 + rand() * 12, 1)
  }
  ctx.globalAlpha = 1
}
function ripples(c, w, h) {
  c.fillStyle = '#888'
  c.fillRect(0, 0, w, h)
  for (let j = 0; j < 3; j++) {
    c.filter = 'none'
    for (let i = 0; i < [300, 6500, 52000][j]; i++) {
      c.fillStyle =
        'rgba(' +
        [0, 255, 0][j] +
        ', ' +
        Math.floor(Math.random() * 256) +
        ', 110,' +
        [0.64, 0.36, 0.15][j] +
        ')'
      c.fillRect(Math.random() * w, Math.random() * h, 70 / (j + 1), [48, 6, 1][j])
    }
  }
}
// Multiscale noise in red, fine aggregate in green and blue, paving in alpha.
// World coordinates keep puddles continuous over junctions and graded sections.
function surfaceNoise(ctx, n) {
  const img = ctx.createImageData(n, n), data = img.data
  const noise = new Float32Array(data.length / 4)
  for (let cells = 6; cells <= 192; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, () => Math.random() - 0.5)
    const strength = (6 / cells) ** 0.62
    for (let i = 0; i < noise.length; i++) {
      const x = (i % n) * cells / n, y = Math.floor(i / n) * cells / n
      const u = Math.floor(x), v = Math.floor(y), right = (u + 1) % cells
      const a = v * cells, b = ((v + 1) % cells) * cells
      const tx = x - u, ty = y - v
      const top = grid[a + u] * (1 - tx) + grid[a + right] * tx
      const bottom = grid[b + u] * (1 - tx) + grid[b + right] * tx
      noise[i] += (top * (1 - ty) + bottom * ty) * strength
    }
  }
  for (let i = 0; i < noise.length; i++) {
    data[i * 4] = 128 + 185 * noise[i]
    data[i * 4 + 1] = Math.random() * 255
    data[i * 4 + 2] = Math.random() * 255
    const x = i % n, y = Math.floor(i / n)
    const joint = x % 32 === 0 || (y + (Math.floor(x / 32) % 2) * 32) % 64 === 0
    data[i * 4 + 3] = joint ? 117 : 217 + noise[i] * 48 + Math.random() * 34
  }
  ctx.putImageData(img, 0, 0)
}

// The strip's lateral and longitudinal coordinates let us shade the spill
// from its three streetlights without thousands of real-time point lights.
function streetLight(strip, night, tunnel) {
  const distance = (x, y) => strip.x.sub(x).mul(0.13).pow2().add(y.mul(0.094).pow2())
  const along = strip.y.sub(80).abs()
  const outer = distance(8.6, along.sub(47)), center = distance(strip.z, along)
  const street = outer.min(center).add(1).reciprocal().pow2().mul(strip.z.abs().div(8.6))
  // The tunnel's paired fixtures light the deck every ten meters, even in daylight.
  const lamps = strip.y.sub(20).div(10).fract().sub(0.5).pow2().mul(-1.7).add(0.86)
  return vec3(1.55, 1.06, 0.61).mul(street).mul(night).add(vec3(1, 0.91, 0.72).mul(lamps).mul(tunnel))
}

export class Roads {
  constructor(scene, solid) {
    const road = canvasMap(2048, 1024, asphalt),
      track = canvasMap(1024, 1024, dirtTrack),
      grit = canvasMap(512, 512, surfaceNoise)
    grit.colorSpace = T.NoColorSpace
    this.dry = new T.MeshStandardNodeMaterial({ map: road })
    this.wet = new T.MeshStandardNodeMaterial({ map: road })
    // The rural lanes are dirt, not asphalt. They share the noise and the
    // wet response of the city streets but carry their own worn surface.
    this.track = new T.MeshStandardNodeMaterial({ map: track })
    this.amount = uniform(0)
    this.night = uniform(0)
    const mirror = reflector({ resolutionScale: 0.46, bounces: false })
    this.mirror = mirror
    this.grit = grit
    this.plane = mirror.target
    this.plane.rotation.x = -Math.PI / 2
    scene.add(this.plane)
    const coarse = texture(grit, positionWorld.xz.div(29))
    const fine = texture(grit, positionWorld.zx.div(9))
    const strip = attribute('roadStrip', 'vec3')
    // Junctions have zero length. Only the covered street lacks lamp offsets.
    const covered = strip.z.abs().saturate().oneMinus().mul(strip.y.saturate())
    const basin = coarse.r.mul(0.7).add(fine.r.mul(0.3))
    const pools = smoothstep(0.74, 0.91, basin.add(this.amount.mul(0.55)))
    const film = this.amount.mul(pools.mul(0.78).add(0.22)).mul(covered.mul(-0.9).add(1))
    const pavement = texture(road).rgb.mul(coarse.r.mul(0.38).add(0.81)).mul(film.mul(-0.46).add(1))
    const spill = pavement.mul(streetLight(strip, this.night, covered))
    // Asphalt is not flat. The multiscale noise in the grit texture doubles
    // as a height field, so the sun picks out the aggregate, the patches and
    // the worn hollows instead of sliding over a mirror-flat surface.
    const relief = coarse.r.mul(0.62).add(fine.r.mul(0.38))
    for (const material of [this.dry, this.wet]) {
      material.colorNode = pavement
      material.roughnessNode = fine.b.mul(0.16).add(0.76).sub(film.mul(0.48))
      material.emissiveNode = spill
      material.normalNode = bumpMap(relief, float(0.42))
    }
    // The dirt lane takes the same wet response and the same relief, but it
    // wears the earth rather than the bitumen.
    const earth = texture(track, positionWorld.xz.div(12)).rgb
    this.track.colorNode = earth.mul(coarse.r.mul(0.34).add(0.83)).mul(film.mul(-0.4).add(1))
    this.track.roughnessNode = fine.b.mul(0.14).add(0.84).sub(film.mul(0.46))
    this.track.emissiveNode = vec3(0, 0, 0)
    this.track.normalNode = bumpMap(relief, float(0.66))
    // Reflections build up toward grazing angles and break up in rough patches.
    const grazing = normalView.dot(positionViewDirection).saturate().oneMinus().pow2()
    const strength = film.mul(grazing.mul(0.48).add(0.11))
    const distortion = coarse.gb.sub(0.5).mul(vec2(0.009, 0.047)).mul(pools.mul(-0.65).add(1))
    mirror.uvNode = screenUV.flipX().add(distortion)
    this.wet.emissiveNode = spill.add(mirror.rgb.mul(strength))
    this.segments = []
    // Carry the sidewalk's warm aggregate and staggered joints to the shopfronts.
    const concrete = new T.MeshStandardNodeMaterial({ roughness: 0.91 })
    const paving = coarse.r.mul(0.56).add(0.72).mul(fine.a.pow2())
    concrete.colorNode = vec3(paving)
    const garage = smoothstep(3.9, 4.9, positionWorld.y.negate())
    const overhead = positionWorld.z.sub(173).div(24).fract().sub(0.5).pow2().mul(-3).add(1)
    concrete.emissiveNode = vec3(0.032, 0.03, 0.024).mul(garage).mul(overhead).mul(paving)
    const grass = new T.MeshStandardNodeMaterial({ roughness: 1 })
    grass.colorNode = vec3(coarse.r.mul(1.1).add(0.45).mul(fine.r.mul(0.88).add(0.56)))
    const water = canvasMap(512, 512, ripples)
    water.colorSpace = T.NoColorSpace
    water.repeat.set(60, 60)
    this.water = new T.MeshStandardMaterial({
      color: 0x25565a,
      metalness: 0.12,
      roughness: 0.23,
      bumpMap: water,
      bumpScale: 1.8,
    })
    const lakeSurface = new T.PlaneGeometry(128, 128)
    // Keep the wave spacing consistent with the ocean while sharing its animated material.
    const lakeUV = lakeSurface.attributes.uv
    for (let i = 0; i < lakeUV.count; i++)
      lakeUV.setXY(i, (lakeUV.getX(i) * 128) / 12000, (lakeUV.getY(i) * 128) / 12000)
    const steel = [],
      glow = [],
      fixtures = [],
      mark = [],
      turf = [],
      terrain = []
    function box(list, x, y, z, w, h, d, color) {
      list.push([x, y, z, w, h, d, color])
    }
    function wall(x, z, w, d, h = 1.1, base = 0) {
      solid(x, z, w, d, h + base)
      box(steel, x, base + h / 2, z, w, h, d, 0x77746c)
      box(steel, x, base + h - 0.12, z, w + 0.03, 0.075, d + 0.03, 0xbbb8a7)
    }
    function batch(list, mat) {
      if (list.length > 600) {
        const bins = new Map()
        for (const v of list) {
          const k = Math.floor(v[0] / 400) * 100 + Math.floor(v[2] / 400)
          if (!bins.has(k)) bins.set(k, [])
          bins.get(k).push(v)
        }
        if (bins.size > 1) {
          for (const data of bins.values()) batch(data, mat)
          return
        }
      }
      const m = new T.InstancedMesh(new T.BoxGeometry(), mat, list.length),
        a = new T.Matrix4(), scale = new T.Vector3(),
        c = new T.Color()
      list.forEach(([x, y, z, w, h, d, t, pitch], i) => {
        if (pitch) a.makeRotationX(pitch).scale(scale.set(w, h, d))
        else a.makeScale(w, h, d)
        m.setMatrixAt(i, a.setPosition(x, y, z))
        m.setColorAt(i, c.setHex(t))
      })
      m.receiveShadow = mat === concrete || mat === grass
      m.computeBoundingSphere()
      scene.add(m)
      thisParts.push(m)
      return m
    }
    const thisParts = (this.parts = [])
    const group = new T.Group()
    scene.add(group)
    // Bake adjacent ribbons with UVs following the center line; intersections share exactly one surface.
    for (let a = -1600; a <= 1600; a += 640)
      for (let b = -1600; b <= 1600; b += 640) {
        const p = [],
          uv = [],
          strip = [],
          idx = []
        // The rural ribbons are baked into their own buffer so the dirt lane
        // can carry its own surface.
        const tp = [],
          tuv = [],
          tstrip = [],
          tidx = []
        for (let x = a; x < a + 640 && x <= 1600; x += 160)
          for (let z = b; z < b + 640 && z <= 1600; z += 160) {
            // The crossing is as wide as the lanes that meet there, so a
            // country crossroads is no bigger than the tracks that feed it.
            const junction = roadHalf(x + 80, z + 80),
              country = rural(x + 80, z + 80)
            const P = country ? tp : p,
              U = country ? tuv : uv,
              S = country ? tstrip : strip,
              I = country ? tidx : idx
            // A crossing in the country only exists where the lanes that
            // feed it were laid.
            const crossing = !(country && !countryLane(x, z + 80) && !countryLane(z, x + 80))
            const corner = P.length / 3,
              y = height(x, z)
            // The crossing follows the ground. On a graded approach the flat
            // square would leave a step, so the corners and the centre are
            // sampled from the height field and the square is fanned between
            // them.
            const h0 = height(x - junction, z - junction),
              h1 = height(x - junction, z + junction),
              h2 = height(x + junction, z + junction),
              h3 = height(x + junction, z - junction)
            P.push(
              x - junction,
              h0,
              z - junction,
              x - junction,
              h1,
              z + junction,
              x + junction,
              h2,
              z + junction,
              x + junction,
              h3,
              z - junction,
              x,
              y,
              z,
            )
            U.push(0.5, 0, 0.5, 1, 1, 1, 1, 0, 0.5, 0.5)
            S.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
            I.push(
              corner,
              corner + 1,
              corner + 2,
              corner,
              corner + 2,
              corner + 3,
              corner,
              corner + 4,
              corner + 1,
              corner,
              corner + 3,
              corner + 4,
              corner + 2,
              corner + 4,
              corner + 1,
            )
            if (y > 0 || z >= 1120) box(terrain, x, (y - 1.55) / 2, z, 32, y + 1.5, 32, 0x19273e)
            // Cap outer intersections at deck level. The adjacent ribbons fill the gaps.
            if (Math.abs(x) === 1600) wall(Math.sign(x) * 1615, z, 2, 32, 1.1, y)
            if (Math.abs(z) === 1600) wall(x, Math.sign(z) * 1615, 32, 2, 1.1, y)
            if (x < 1600 && z < 1120) {
              const k = district(x + 80, z + 80),
                lake = x === 320 && (z === 160 || z === 320)
              if (lake) {
                const pool = new T.Mesh(lakeSurface, this.water)
                pool.rotation.x = -Math.PI / 2
                pool.position.set(x + 80, -0.27, z + 80)
                scene.add(pool)
                for (const t of [-1, 1]) {
                  wall(x + 80 + t * 64, z + 80, 1, 128)
                  wall(x + 80, z + 80 + t * 64, 128, 1)
                }
              } else if (x === -160 && z === 160) {
                wall(-144, 240, 1, 128, 6, -5)
                wall(-80, 176, 128, 1, 6, -5)
                wall(-80, 304, 128, 1, 6, -5)
                box(terrain, -103, -5.2, 240, 84, 0.4, 128, 0x64635f)
                for (let i = -132; i < -72; i += 22)
                  for (let j = 185; j < 300; j += 24) {
                    for (let q = -2; q <= 2; q++) box(mark, i, -4.985, j + q * 3.5, 10, 0.02, 0.12, 0x8dadc6)
                    for (let a of [-5, 5]) box(mark, i + a, -4.985, j, 0.12, 0.02, 14, 0x8dadc6)
                  }
                box(steel, -104, 0.6, 240, 80, 1, 128, 0x686762)
                for (let i = -132; i < -72; i += 22)
                  for (let j = 185; j < 300; j += 24) {
                    wall(i, j, 2, 2, 5, -5)
                    box(steel, i, -4.12, j, 2.04, 1.76, 2.04, 0x343530)
                    box(steel, i, -3.62, j, 2.06, 0.62, 2.06, 0xf7ae2d)
                    box(steel, i, -0.19, j, 22, 0.56, 1, 0x94928a)
                    for (const s of [-1, 1]) box(fixtures, i + s * 6, -0.54, j, 3.8, 0.15, 0.39, 0xffefcf)
                  }
                const ramp = new T.Mesh(new T.PlaneGeometry(Math.hypot(45, 5), 128),
                  new T.MeshStandardMaterial({ color: 0x5e5d58, roughness: 0.82 }))
                ramp.rotation.order = 'ZXY'
                ramp.rotation.set(-Math.PI / 2, 0, Math.atan(5 / 45))
                ramp.position.set(-38.5, -2.5, 240)
                scene.add(ramp)
              } else
                box(
                  k === 2 ? turf : terrain,
                  x + 80,
                  -0.27,
                  z + 80,
                  128,
                  0.5,
                  128,
                  [0x645f56, 0x625e56, 0x4b5c2c, 0x8e785e, 0x706956][k],
                )
              // The country lane is far narrower than the city street, so the
              // verges beside it need ground of their own. The block fills
              // the whole square, leaving no gap for the sea to show through.
              if (rural(x + 80, z + 80))
                box(turf, x + 80, -0.4, z + 80, 160, 0.5, 160, 0x4b5c2c)
            }
            for (const alongX of [0, 1]) {
              if (!streetOpen(x, z, alongX)) continue
              const X = (u, v) => x + (alongX ? u : v),
                Z = (u, v) => z + (alongX ? v : u)
              // The countryside is not a city grid. A country lane is only
              // laid where it serves a settlement or carries a through
              // route, so the fields between are left unbroken.
              // The coast is the exception. The sea is the whole southern
              // half of the map, so the streets that cross it still carry
              // their barrier even where the lane itself is not laid. That
              // barrier is what keeps the car on the land.
              const coastal = (alongX ? z : x) >= 1120
              const laid = !rural(x + (alongX ? 80 : 0), z + (alongX ? 0 : 80)) ||
                countryLane(alongX ? x : z, alongX ? z + 80 : x + 80)
              const tunnel = !alongX && x === 0 && z === 960
              const centerSide = !alongX && x === 0 && z === 160 ? 1 : -1
              // The street furniture belongs to the city. A street that runs
              // out into the countryside loses its crossings and its lamps.
              const urban = !rural(X(80, 0), Z(80, 0))
              // The road grades across a block, so the span is cut into short
              // pieces. The whole span is sampled, because the grade can
              // change in the middle of a block without changing at its ends.
              let n = 1
              for (let s = 0; s <= 8; s++) {
                const u = (s * 160) / 8
                if (height(X(u, 0), Z(u, 0)) !== height(x, z)) {
                  n = 32
                  break
                }
              }
              // A street that stands above the ground carries a barrier and
              // a rail, so its lamps stand outside them.
              let raised = false
              for (let s = 0; s <= 8; s++) {
                const u = (s * 160) / 8
                if (height(X(u, 0), Z(u, 0)) > 0.5) {
                  raised = true
                  break
                }
              }
              for (let j = 0; j <= n && laid; j++) {
                const u = 16 + (j * 128) / n,
                  k = p.length / 3
                // The ribbon narrows to a country lane once it leaves the
                // built-up area, so the rural belts read as cart tracks.
                const half = roadHalf(x + (alongX ? u : 0), z + (alongX ? 0 : u))
                const country = rural(x + (alongX ? u : 0), z + (alongX ? 0 : u))
                const P = country ? tp : p,
                  U = country ? tuv : uv,
                  S = country ? tstrip : strip,
                  I = country ? tidx : idx,
                  base = P.length / 3
                for (const v of [-half, half]) {
                  const xx = X(u, v),
                    zz = Z(u, v)
                  P.push(xx, height(xx, zz), zz)
                  // The city lane samples the whole carriageway across the
                  // texture. The country lane takes only the worn centre.
                  U.push(v / (country ? 11 : 64) + 0.25, u / 32)
                  S.push(v, u, tunnel ? 0 : centerSide * 8.6)
                }
                if (j)
                  I.push(
                    ...(alongX
                      ? [base - 2, base - 1, base, base, base - 1, base + 1]
                      : [base - 2, base, base - 1, base, base + 1, base - 1]),
                  )
              }
              const put = (l, u, v, y, w, h, d, c) =>
                box(l, X(u, v), height(X(u, v), Z(u, v)) + y, Z(u, v), alongX ? d : w, h, alongX ? w : d, c)
              const line = alongX ? z : x,
                // The ring road carries a viaduct and a guardrail where it
                // runs through the built-up area. Once it reaches the
                // countryside it is a plain lane again.
                high = streetElevated(line, alongX),
                sea = Z(80, 0) >= 1120
              if (high || sea || n > 1 || Math.abs(line) === 1600) {
                // Every graded approach gets retaining walls and continuous guardrails.
                // The last two meters join the perpendicular rail at elevated junctions.
                for (let i = 0; i < n; i++) {
                  const length = 128 / n,
                    start = 16 + i * length,
                    end = start + length
                  const y0 = height(X(start, 0), Z(start, 0)),
                    y1 = height(X(end, 0), Z(end, 0))
                  const base = Math.min(y0, y1)
                  const mid = X(start + length / 2, 0),
                    midZ = Z(start + length / 2, 0)
                  // The viaduct belongs to the city. Where the ring road
                  // reaches the countryside the lane runs on the ground with
                  // nothing over it.
                  const overCountry = high && rural(mid, midZ)
                  if (!overCountry)
                    box(
                      steel,
                      X(start + length / 2, 0),
                      (base - 1.55) / 2,
                      Z(start + length / 2, 0),
                      alongX ? length : 32,
                      base + 1.5,
                      alongX ? 32 : length,
                      0x19273e,
                    )
                  const a = (sea || y0 > 0) && i === 0 ? 14 : start,
                    b = (sea || y1 > 0) && i === n - 1 ? 146 : end
                  for (const s of [-1, 1]) {
                    if (line === s * 1600) {
                      const u = start + length / 2
                      wall(X(u, 15 * s), Z(u, 15 * s), alongX ? length : 2, alongX ? 2 : length,
                        1.1 + Math.abs(y1 - y0), base)
                      continue
                    }
                    if (!high && !sea && n === 1) continue
                    if (alongX && z === 1120 && s < 0 && n === 1) continue
                    // A lane that runs on the ground has nothing to guard
                    // against, so it carries no rail either.
                    if (!sea && y0 < 0.5 && y1 < 0.5) continue
                    // The raised deck extends beyond its rail. Stop cars coming from the lot
                    // before their one-meter grade probes reach the vertical face.
                    if (y0 > 0 || y1 > 0) {
                      const u = start + length / 2
                      solid(X(u, 15.1 * s), Z(u, 15.1 * s), alongX ? length : 1.9,
                        alongX ? 1.9 : length, Math.max(y0, y1))
                    }
                    wall(
                      X((a + b) / 2, 14 * s),
                      Z((a + b) / 2, 14 * s),
                      alongX ? b - a : 0.6,
                      alongX ? 0.6 : b - a,
                      1.05 + Math.abs(y1 - y0),
                      base,
                    )
                  }
                }
              }
              // Crosswalks belong to the city. The rural lanes have none.
              if (Math.abs(x) < 801 && Math.abs(z) < 801 && !high && urban) {
                for (const u of [13, 147])
                  for (let v = -9; v <= 9; v += 1.5) put(mark, u, v, 0.009, 0.7, 0.016, 3.6, 0xc4ccd9)
              }
              // The tunnel has its own ceiling lights. Keep the garage approach clear.
              if (tunnel) continue
              // Street lighting stops at the edge of the built-up area. The
              // rural lanes are lit by the village lamps instead.
              if (!rural(X(80, 0), Z(80, 0))) continue
              for (let j = 0; j < 3; j++) {
                const u = 33 + j * 47,
                  side = j === 1 ? centerSide : 1,
                  // On a raised deck the pavement runs between the traffic
                  // and the barrier, so the lamp column stands outside the
                  // rail and reaches back over it. On a street at ground
                  // level it stands on the kerb.
                  v = side * (raised ? 15.4 : 12),
                  arm = v - side * 4.9
                solid(X(u, v), Z(u, v), 0.17, 0.17, height(X(u, v), Z(u, v)) + 7.5)
                put(steel, u, v, 3.75, 0.15, 7.5, 0.15, 0x545957)
                put(steel, u, v, 0.42, 0.24, 0.84, 0.24, 0x343637)
                put(steel, u, v, 0.72, 0.25, 0.17, 0.25, 0xe9b43e)
                put(steel, u, arm, 7.47, 3.18, 0.13, 0.13, 0x686a66)
                put(steel, u, arm - side * 1.88, 7.43, 1.16, 0.2, 0.48, 0x424341)
                put(glow, u, arm - side * 1.88, 7.31, 1.04, 0.08, 0.43, 0xffd69e)
              }
            }
          }
        if (!p.length) continue
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
        g.setAttribute('roadStrip', new T.Float32BufferAttribute(strip, 3))
        g.setIndex(idx)
        g.computeVertexNormals()
        g.computeBoundingSphere()
        const m = new T.Mesh(g, this.dry)
        group.add(m)
        m.receiveShadow = true
        this.segments.push(m)
        if (tp.length) {
          const tg = new T.BufferGeometry()
          tg.setAttribute('position', new T.Float32BufferAttribute(tp, 3))
          tg.setAttribute('uv', new T.Float32BufferAttribute(tuv, 2))
          tg.setAttribute('roadStrip', new T.Float32BufferAttribute(tstrip, 3))
          tg.setIndex(tidx)
          tg.computeVertexNormals()
          tg.computeBoundingSphere()
          const tm = new T.Mesh(tg, this.track)
          group.add(tm)
          tm.receiveShadow = true
          this.segments.push(tm)
        }
      }
    box(steel, 0, 7, 1040, 25, 1, 120, 0x615f5b)
    for (const s of [-1, 1]) {
      wall(s * 11.7, 1040, 1, 120, 7)
      box(steel, s * 11.18, 0.56, 1040, 0.08, 1.12, 120, 0x333431)
      box(steel, s * 11.18, 1.29, 1040, 0.08, 0.3, 120, 0xe0a439)
      box(steel, s * 10.8, 5.75, 1040, 0.86, 0.25, 120, 0x373835)
      for (let z = 985; z < 1100; z += 10) {
        box(steel, s * 11.13, 3.8, z, 0.15, 5.32, 0.27, 0x484945)
        box(steel, s * 5.6, 6.33, z, 11.2, 0.38, 0.78, 0x82817b)
        box(fixtures, s * 5.6, 6.04, z, 3.86, 0.2, 0.54, 0xffedcc)
        box(fixtures, s * 11.05, 0.78, z, 0.17, 0.14, 0.36, 0xffad45)
      }
    }
    for (const x of [city.bridge, 320, 960])
      for (const z of [1170, 1350, 1540]) {
        const deck = height(x, z)
        for (const s of [-1, 1]) {
          const pier = x + 14 * s
          solid(pier, z, 2, 3, deck + 41)
          box(steel, pier, deck + 20, z, 2, 42, 3, 0xbab5a7)
          box(steel, pier, deck + 1.5, z, 2.09, 3, 3.12, 0x756f62)
          box(steel, pier, deck + 40.6, z, 2.25, 0.8, 3.22, 0x514e49)
          box(glow, pier, deck + 41.18, z, 0.42, 0.36, 0.42, 0xff321e)
          // Fan stays into the existing rail, stopping before each cross street.
          for (const side of [-1, 1]) {
            const distance = (side < 0 ? z % 160 : 160 - z % 160) - 17
            const count = Math.floor(distance / 10)
            for (let i = 1; i <= count; i++) {
              const dz = side * i * distance / count, rise = 23 + 14 * i / count
              steel.push([pier, deck + 1 + rise / 2, z + dz / 2, 0.18, Math.hypot(dz, rise), 0.18,
                0x91897b, -Math.atan2(dz, rise)])
              box(steel, pier, deck + 1.17, z + dz, 0.58, 0.54, 0.81, 0x524f48)
            }
          }
        }
        box(steel, x, deck + 36, z, 30, 2.6, 2, 0xbab5a7)
        box(steel, x, deck + 34.72, z, 26, 0.2, 2.08, 0x716c64)
      }
    batch(terrain, concrete)
    batch(turf, grass)
    batch(fixtures, new T.MeshBasicMaterial({ color: new T.Color(1.67, 1.67, 1.67) }))
    batch(steel, new T.MeshStandardMaterial({ roughness: 0.55 }))
    batch(mark, new T.MeshStandardMaterial({ roughness: 0.92, color: 0xc9c4b9 }))
    this.lamps = new T.MeshBasicMaterial()
    batch(glow, this.lamps)
    // The garage is below sea level. Cut out the entire lot, including the ramp.
    // Local plane Y maps to world -Z. Preserve the original wave scale.
    const coast = new T.Shape()
    coast.moveTo(-6000, -6000).lineTo(-6000, 6000).lineTo(6000, 6000).lineTo(6000, -6000)
    const opening = new T.Path()
    opening.moveTo(-144, -304).lineTo(-16, -304).lineTo(-16, -176).lineTo(-144, -176)
    coast.holes.push(opening)
    const ocean = new T.Mesh(new T.ShapeGeometry(coast), this.water)
    const uv = ocean.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + uv.getX(i) / 12000, 0.5 + uv.getY(i) / 12000)
    ocean.position.y = -1.5
    ocean.rotation.x = -Math.PI / 2
    scene.add(ocean)
  }
  update(x, z, time, wet, reflect, night = 0) {
    this.plane.position.y = height(x, z) - 0.025
    this.amount.value = wet
    this.night.value = night
    this.lamps.color.setScalar(0.46 + night * 4.5)
    this.water.bumpMap.offset.set(time * 0.014, time * 0.019)
    for (const m of this.parts) {
      // A low instance count can still cover the entire map (the terrain batch).
      const { center, radius } = m.boundingSphere
      m.visible = Math.hypot(x - center.x, z - center.z) < Math.max(670, radius + 200)
    }
    for (const m of this.segments) {
      let c = m.geometry.boundingSphere.center,
        d = Math.hypot(x - c.x, z - c.z)
      m.visible = d < 1140
      // The country lane keeps its own surface through the wet response.
      if (m.material === this.track) continue
      m.material = reflect && d < 655 ? this.wet : this.dry
    }
  }
}
