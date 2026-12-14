import * as T from 'three/webgpu'
import { texture, reflector, screenUV, uniform, uv as texCoord, vec2 } from 'three/tsl'
import { height, district } from './Layout.js'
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
  const rect = (x, y, a, b, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, a, b)
  }
  rect(0, 0, w, h, '#383b47')
  for (const s of [1, -1]) {
    rect(512 + s * 6, 0, 4, h, '#ffb463')
    rect(512 + s * 338, 0, 5, h, '#e3dbbe')
    rect(512 + s * 352, 0, s * 160, h, '#575970')
    rect(512 + s * 352, 0, s * 10, h, '#aaacc1')
    for (let i = 0; i < h; i += 256) rect(512 + s * 171, i, 5, 116, '#ebe9d4')
    for (let i = 0; i < h; i += 64) rect(512 + s * 362, i, s * 150, 2, '#242c40')
    for (let j = 0; j < 4; j++) rect(512 + s * (362 + j * 48), 0, 2, h, '#20283e')
    for (let j = 0; j < 2; j++)
      for (let t of [-1, 1]) {
        const x = 512 + s * (84 + j * 171 + t * 29),
          g = ctx.createLinearGradient(x - 16, 0, x + 16, 0)
        g.addColorStop(0, '#05071a00')
        g.addColorStop(0.5, '#01031160')
        g.addColorStop(1, '#05071a00')
        rect(x - 16, 0, 32, h, g)
      }
    for (let y = 0; y < h; y += 256) {
      rect(512 + s * 352, y, 8 * s, 75, '#b9ffff')
      rect(512 + s * 319, y, 24 * s, 44, '#171e2e')
      for (let j = 2; j < 44; j += 6) rect(512 + s * 319, y + j, 24 * s, 2, '#656073')
    }
  }
  // Right-hand tile carries tire wear and corner paving without through lane markings.
  ctx.save()
  ctx.translate(1536, 512)
  ctx.beginPath()
  ctx.rect(-512, -512, 1024, 1024)
  ctx.clip()
  for (let corner = 0; corner < 4; corner++) {
    for (const lane of [84, 255])
      for (const side of [-1, 1]) {
        const x = lane + side * 29,
          g = ctx.createLinearGradient(x - 16, 0, x + 16, 0)
        g.addColorStop(0, '#05071a00')
        g.addColorStop(0.5, '#01031145')
        g.addColorStop(1, '#05071a00')
        rect(x - 16, -512, 32, 1024, g)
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
    ctx.fillStyle = '#575970'
    ctx.fill()
    ctx.strokeStyle = '#aaacc1'
    ctx.lineWidth = 9
    ctx.stroke()
    for (let j = 0; j < 2; j++) {
      rect(416 + j * 48, 363, 2, 149, '#242c40')
      rect(363, 416 + j * 48, 149, 2, '#242c40')
    }
    ctx.rotate(Math.PI / 2)
  }
  ctx.restore()
  const img = ctx.getImageData(0, 0, w, h),
    data = img.data
  for (let i = 0; i < data.length; i += 4) {
    const f = 0.57 + 0.75 * Math.random()
    for (let j = i; j < i + 3; j++) data[j] *= f
  }
  ctx.putImageData(img, 0, 0)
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
const asphaltMat = (map) => new T.MeshStandardNodeMaterial({ map, roughness: 0.54, metalness: 0.17 })
export class Roads {
  constructor(scene, solid) {
    const road = canvasMap(2048, 1024, asphalt),
      grit = canvasMap(512, 512, ripples)
    grit.colorSpace = T.NoColorSpace
    this.dry = asphaltMat(road)
    this.wet = asphaltMat(road)
    this.amount = uniform(0.3)
    const mirror = reflector({ resolutionScale: 0.46, bounces: false })
    this.mirror = mirror
    this.grit = grit
    this.plane = mirror.target
    this.plane.rotation.x = -Math.PI / 2
    scene.add(this.plane)
    const splat = texture(grit, texCoord().mul(vec2(2, 1)))
    mirror.uvNode = screenUV.flipX().add(splat.g.sub(0.5).mul(vec2(0.01, 0.105)))
    this.wet.emissiveNode = mirror.rgb.mul(this.amount).mul(splat.r.mul(0.85).add(0.45))
    this.segments = []
    const concrete = new T.MeshStandardMaterial({ color: 0x363947, roughness: 0.53 })
    const water = canvasMap(512, 512, ripples)
    water.colorSpace = T.NoColorSpace
    water.repeat.set(60, 60)
    this.water = new T.MeshStandardMaterial({
      color: 0x085686,
      metalness: 0.42,
      roughness: 0.28,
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
      mark = [],
      terrain = []
    function box(list, x, y, z, w, h, d, color) {
      list.push([x, y, z, w, h, d, color])
    }
    function wall(x, z, w, d, h = 1.1, base = 0) {
      solid(x, z, w, d, h + base)
      box(steel, x, base + h / 2, z, w, h, d, 0x374261)
      box(glow, x, base + h - 0.12, z, w + 0.03, 0.075, d + 0.03, 0x32d5fe)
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
        a = new T.Matrix4(),
        c = new T.Color()
      list.forEach(([x, y, z, w, h, d, t], i) => {
        m.setMatrixAt(i, a.makeScale(w, h, d).setPosition(x, y, z))
        m.setColorAt(i, c.setHex(t))
      })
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
          idx = []
        for (let x = a; x < a + 640 && x <= 1600; x += 160)
          for (let z = b; z < b + 640 && z <= 1600; z += 160) {
            const corner = p.length / 3,
              y = height(x, z)
            p.push(x - 16, y, z - 16, x - 16, y, z + 16, x + 16, y, z + 16, x + 16, y, z - 16)
            uv.push(0.5, 0, 0.5, 1, 1, 1, 1, 0)
            idx.push(corner, corner + 1, corner + 2, corner, corner + 2, corner + 3)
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
                box(terrain, -103, -5.2, 240, 84, 0.4, 128, 0x343c55)
                for (let i = -132; i < -72; i += 22)
                  for (let j = 185; j < 300; j += 24) {
                    for (let q = -2; q <= 2; q++) box(mark, i, -4.985, j + q * 3.5, 10, 0.02, 0.12, 0x8dadc6)
                    for (let a of [-5, 5]) box(mark, i + a, -4.985, j, 0.12, 0.02, 14, 0x8dadc6)
                  }
                box(steel, -104, 0.6, 240, 80, 1, 128, 0x283054)
                for (let i = -132; i < -72; i += 22)
                  for (let j = 185; j < 300; j += 24) {
                    wall(i, j, 2, 2, 5, -5)
                    box(glow, i, 0, j, 17, 0.12, 0.42, 0x55dfff)
                  }
                const ramp = new T.Mesh(new T.PlaneGeometry(Math.hypot(45, 5), 128), concrete)
                ramp.rotation.order = 'ZXY'
                ramp.rotation.set(-Math.PI / 2, 0, Math.atan(5 / 45))
                ramp.position.set(-38.5, -2.5, 240)
                scene.add(ramp)
              } else
                box(
                  terrain,
                  x + 80,
                  -0.27,
                  z + 80,
                  128,
                  0.5,
                  128,
                  [0x3e435c, 0x514751, 0x204a37, 0x897566, 0x475876][k],
                )
            }
            for (const alongX of [0, 1]) {
              if (!streetOpen(x, z, alongX)) continue
              const X = (u, v) => x + (alongX ? u : v),
                Z = (u, v) => z + (alongX ? v : u)
              const n =
                height(X(80, 0), Z(80, 0)) !== height(x, z) || height(x, z) !== height(X(160, 0), Z(160, 0))
                  ? 16
                  : 1
              for (let j = 0; j <= n; j++) {
                const u = 16 + (j * 128) / n,
                  k = p.length / 3
                for (const v of [-16, 16]) {
                  const xx = X(u, v),
                    zz = Z(u, v)
                  p.push(xx, height(xx, zz), zz)
                  uv.push(v / 64 + 0.25, u / 32)
                }
                if (j)
                  idx.push(
                    ...(alongX ? [k - 2, k - 1, k, k, k - 1, k + 1] : [k - 2, k, k - 1, k, k + 1, k - 1]),
                  )
              }
              const put = (l, u, v, y, w, h, d, c) =>
                box(l, X(u, v), height(X(u, v), Z(u, v)) + y, Z(u, v), alongX ? d : w, h, alongX ? w : d, c)
              const line = alongX ? z : x,
                high = Math.abs(line) === 640,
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
              if (Math.abs(x) < 801 && Math.abs(z) < 801 && !high) {
                for (const u of [13, 147])
                  for (let v = -9; v <= 9; v += 1.5) put(mark, u, v, 0.009, 0.7, 0.016, 3.6, 0xc4ccd9)
              }
              // The tunnel has its own ceiling lights. Keep the garage approach clear.
              if (!alongX && x === 0 && z === 960) continue
              for (let j = 0; j < 3; j++) {
                const u = 33 + j * 47,
                  v = j === 1 && (alongX || x !== 0 || z !== 160) ? -12 : 12
                solid(X(u, v), Z(u, v), 0.17, 0.17, height(X(u, v), Z(u, v)) + 7.5)
                put(steel, u, v, 3.75, 0.15, 7.5, 0.15, 0x334256)
                put(steel, u, v * 0.85, 7.55, 4, 0.2, 0.2, 0x516587)
                put(glow, u, v * 0.82, 7.43, 3.7, 0.08, 0.22, j === 1 ? 0xfc98dc : 0x8ffaff)
                put(glow, u, v, 3.5, 0.17, 3, 0.17, 0x37bafa)
              }
            }
          }
        if (!p.length) continue
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
        g.setIndex(idx)
        g.computeVertexNormals()
        g.computeBoundingSphere()
        const m = new T.Mesh(g, this.dry)
        group.add(m)
        m.receiveShadow = true
        this.segments.push(m)
      }
    for (const s of [-1, 1]) wall(s * 11.7, 1040, 1, 120, 7)
    box(steel, 0, 7, 1040, 25, 1, 120, 0x111625)
    for (let z = 982; z < 1100; z += 6)
      box(glow, 0, 6.4, z, 21, 0.18, 0.24, z % 12 === 10 ? 0xff5a43 : 0x36eaff)
    for (const x of [city.bridge, 320, 960])
      for (const z of [1170, 1350, 1540]) {
        const deck = height(x, z)
        for (const s of [-1, 1]) {
          solid(x + 14 * s, z, 2, 3, deck + 41)
          box(steel, x + 14 * s, deck + 20, z, 2, 42, 3, 0x637b9b)
          box(glow, x + 14 * s, deck + 20, z + 1.55, 1, 42, 0.1, 0x55efff)
        }
        box(steel, x, deck + 36, z, 30, 3, 2, 0x939daf)
      }
    batch(terrain, new T.MeshStandardMaterial({ roughness: 0.84 }))
    batch(steel, new T.MeshStandardMaterial({ roughness: 0.55 }))
    batch(mark, new T.MeshBasicMaterial())
    batch(glow, new T.MeshBasicMaterial({ color: new T.Color(2, 2, 2) }))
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
  update(x, z, time, wet, reflect) {
    this.plane.position.y = height(x, z) - 0.025
    this.amount.value = 0.17 + 0.6 * wet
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
      m.material = reflect && d < 655 ? this.wet : this.dry
    }
  }
}
