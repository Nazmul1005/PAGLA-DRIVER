import * as T from 'three/webgpu'
import { metropolis } from './Bangladesh.js'
import { inCore } from './CityPlan.js'
import { height } from './Layout.js'

export function expandRoads(owner, scene, solid, concrete, grass) {
  const plan = metropolis(), chunks = new Map(), rail = [], lamps = []
  const chunk = (x, z) => {
    const key = Math.floor(x / 640) + ',' + Math.floor(z / 640)
    if (!chunks.has(key)) chunks.set(key, { p: [], uv: [], strip: [], index: [] })
    return chunks.get(key)
  }
  const sidewalk = [], land = { p: [], index: [] }
  function ribbon(e) {
    const b = chunk((e.a.x + e.b.x) / 2, (e.a.z + e.b.z) / 2)
    const start = b.p.length / 3
    for (let i = 0; i < e.points.length; i++) {
      const p = plan.at(e, e.distances[i]), half = e.width / 2
      for (const side of [-1, 1]) {
        const x = p.x - p.dz * half * side, z = p.z + p.dx * half * side
        b.p.push(x, height(x, z), z)
        b.uv.push(side < 0 ? 0 : 0.5, e.distances[i] / 32)
        b.strip.push(half * side, e.distances[i] % 160, 8.6)
      }
      if (i) { const k = start + i * 2; b.index.push(k - 2, k - 1, k, k, k - 1, k + 1) }
    }
    for (let d = 38; d < e.length - 28; d += 58) {
      const p = plan.at(e, d), side = Math.floor(d / 58) % 2 ? -1 : 1, offset = e.width * 0.42
      const x = p.x - p.dz * offset * side, z = p.z + p.dx * offset * side
      if (inCore(x, z, 20)) continue
      const base = height(x, z)
      rail.push([x, base + 3.7, z, 0.15, 7.4, 0.15, 0, 0x545957])
      rail.push([x, base + 0.65, z, 0.25, 0.16, 0.25, 0, 0xe9b43e])
      const arm = offset - 2.8
      rail.push([p.x - p.dz * arm * side, base + 7.4, p.z + p.dx * arm * side, 3.3, 0.14, 0.14, p.yaw, 0x686a66])
      lamps.push([p.x - p.dz * (offset - 4.1) * side, base + 7.3, p.z + p.dx * (offset - 4.1) * side, 0.95, 0.08, 0.45, p.yaw, 0xffd69e])
      solid(x, z, 0.18, 0.18, base + 7.4)
    }
  }
  for (const e of plan.additions) ribbon(e)
  for (const n of plan.nodes) {
    if (n.core || !n.links.length) continue
    const radius = Math.max(...n.links.map(e => e.width)) / 2 + 0.06, b = chunk(n.x, n.z), start = b.p.length / 3
    b.p.push(n.x, height(n.x, n.z) + 0.003, n.z); b.uv.push(0.75, 0.5); b.strip.push(0, 0, 0)
    for (let i = 0; i <= 20; i++) {
      const a = i / 20 * Math.PI * 2, x = Math.sin(a) * radius, z = Math.cos(a) * radius
      b.p.push(n.x + x, height(n.x + x, n.z + z) + 0.003, n.z + z); b.uv.push(0.75 + x / (radius * 4), 0.5 + z / (radius * 2)); b.strip.push(0, 0, 0)
      if (i) b.index.push(start, start + i, start + i + 1)
    }
  }
  for (const b of chunks.values()) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2))
    g.setAttribute('roadStrip', new T.Float32BufferAttribute(b.strip, 3))
    g.setIndex(b.index); g.computeVertexNormals(); g.computeBoundingSphere()
    const mesh = new T.Mesh(g, owner.dry)
    mesh.name = 'Curved metropolitan streets'; mesh.receiveShadow = true
    scene.add(mesh); owner.segments.push(mesh)
  }
  // An organic land envelope and meandering river replace a square outer map.
  // Cut the original core out of these triangles so its ground and garage
  // remain exactly as published; no overlapping road or courtyard surfaces.
  const step = 64
  for (let x = -5120; x < 5120; x += step) for (let z = -5120; z < 5120; z += step) {
    if (inCore(x + step / 2, z + step / 2, 0)) continue
    const polygon = [[x, z], [x, z + step], [x + step, z + step], [x + step, z]]
    if (!polygon.every(p => plan.inside(...p, -50))) continue
    const top = plan.bank(x + 32), bottom = top + plan.riverWidth(x + 32)
    for (const [lo, hi] of [[-5200, top], [bottom, 5200]]) {
      const a = Math.max(z, lo), b = Math.min(z + step, hi)
      if (b - a < 0.1) continue
      const k = land.p.length / 3
      land.p.push(x, -0.04, a, x, -0.04, b, x + step, -0.04, b, x + step, -0.04, a)
      land.index.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
  }
  const ground = new T.BufferGeometry()
  ground.setAttribute('position', new T.Float32BufferAttribute(land.p, 3)); ground.setIndex(land.index); ground.computeVertexNormals()
  const field = new T.Mesh(ground, grass)
  field.material = grass.clone(); field.material.color.setHex(0x687550); field.receiveShadow = true
  field.name = 'Extended city land and riverbanks'; scene.add(field)
  function barrier(a, b, color = 0x8c887d) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz)
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, yaw = Math.atan2(-dz, dx)
    rail.push([x, 0.53, z, length + 0.12, 1.06, 0.65, yaw, color])
    solid(x, z, length + 0.12, 0.65, 1.06, yaw)
  }
  for (let i = 1; i < plan.outline.length; i++) barrier(plan.outline[i - 1], plan.outline[i], 0x706e5f)
  for (let x = -4544; x < 4544; x += 32) for (const side of [0, 1]) {
    const z = plan.bank(x) + side * plan.riverWidth(x), nextZ = plan.bank(x + 32) + side * plan.riverWidth(x + 32)
    if (!plan.inside(x, z, 40) || inCore(x, z, 32)) continue
    const road = plan.nearest(x + 16, (z + nextZ) / 2, 40, true)
    if (road && road.distance < road.edge.width / 2 + 3) continue
    barrier([x, z], [x + 32, nextZ])
  }
  function instances(list, material, name) {
    const groups = new Map()
    for (const item of list) {
      const key = Math.floor(item[0] / 400) + ',' + Math.floor(item[2] / 400)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(item)
    }
    const matrix = new T.Matrix4(), rotation = new T.Quaternion(), scale = new T.Vector3(), position = new T.Vector3(), up = new T.Vector3(0, 1, 0), tint = new T.Color()
    for (const values of groups.values()) {
      const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, values.length)
      values.forEach(([x, y, z, w, h, d, yaw, color], i) => {
        mesh.setMatrixAt(i, matrix.compose(position.set(x, y, z), rotation.setFromAxisAngle(up, yaw), scale.set(w, h, d)))
        mesh.setColorAt(i, tint.setHex(color))
      })
      mesh.name = name; mesh.receiveShadow = true; mesh.computeBoundingSphere()
      scene.add(mesh); owner.parts.push(mesh)
    }
  }
  instances(rail, new T.MeshStandardMaterial({ roughness: 0.55 }), 'City street furniture and river barriers')
  instances(lamps, owner.lamps, 'Metropolitan streetlights')
}
