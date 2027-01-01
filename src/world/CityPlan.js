// Deterministic, fictional metropolitan extensions. One street graph is used
// by the renderer, navigation, surface queries, traffic and map picking.
// The published downtown is kept intact inside its original street boundary.
export const CORE = 1600
export const MAP_RADIUS = 5200
const STEP = 360, TAU = Math.PI * 2
const cache = new Map()
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
export const inCore = (x, z, margin = 16) => Math.abs(x) <= CORE + margin && Math.abs(z) <= CORE + margin
const key = (x, z, cell = 160) => Math.floor(x / cell) + ',' + Math.floor(z / cell)
const hash = (x, z, seed) => { const n = Math.sin(x * 127.1 + z * 311.7 + seed * 0.917) * 43758.5453; return n - Math.floor(n) }
export function projectSegment(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length2 = dx * dx + dz * dz
  const t = length2 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / length2, 0, 1) : 0
  const u = a[0] + dx * t, v = a[1] + dz * t
  return { x: u, z: v, t, distance: Math.hypot(x - u, z - v), yaw: Math.atan2(dx, -dz) }
}
function intersectsCore(a, b) {
  for (let i = 1; i < 24; i++) {
    const t = i / 24
    if (inCore(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, -1)) return true
  }
  return false
}

export function cityPlan(city) {
  if (cache.has(city.id)) return cache.get(city.id)
  const seed = city.seed, id = city.id
  const shapes = { dhaka: [1.04, 1], chattogram: [0.91, 1.06], rajshahi: [1.08, 0.91], khulna: [0.95, 1.04], sylhet: [0.94, 1], barishal: [0.98, 0.94], rangpur: [1.02, 1.03], mymensingh: [1.05, 0.98] }
  const [sx, sz] = shapes[id]
  const nodes = [], edges = [], bins = new Map(), outlets = new Set(), byCoord = new Map()
  const bank = x => {
    const blend = clamp((Math.abs(x) - 1600) / 480, 0, 1)
    return 1120 + blend * (190 + Math.sin(x / 690 + seed) * 185 + Math.sin(x / 1490) * 95)
  }
  const riverWidth = x => 590 + Math.sin(x / 880 + seed) * 90
  const water = (x, z) => z > bank(x) && z < bank(x) + riverWidth(x)
  const boundary = angle => 4150 * (1 + 0.065 * Math.sin(angle * 3 + seed) + 0.04 * Math.cos(angle * 5 - seed))
  const inside = (x, z, inset = 0) => {
    const u = x / sx, v = (z + 120) / sz
    return Math.hypot(u, v) < boundary(Math.atan2(v, u)) - inset
  }
  const outline = Array.from({ length: 129 }, (_, i) => {
    const a = i / 128 * TAU, r = boundary(a)
    return [Math.cos(a) * r * sx, Math.sin(a) * r * sz - 120]
  })
  function node(x, z, core = false) {
    const k = x + ',' + z
    if (byCoord.has(k)) return byCoord.get(k)
    const n = { id: nodes.length, x, z, core, links: [] }
    nodes.push(n); byCoord.set(k, n)
    return n
  }
  const pairs = new Set()
  function road(a, b, width = 24, original = false, straight = false) {
    const k = [Math.min(a.id, b.id), Math.max(a.id, b.id)].join(':')
    if (a === b || pairs.has(k)) return
    pairs.add(k)
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz)
    const samples = Math.max(1, Math.ceil(length / 8))
    const bend = original || straight ? 0 : (hash(a.id, b.id, seed) - 0.5) * Math.min(36, length * 0.11)
    const points = Array.from({ length: samples + 1 }, (_, i) => {
      const t = i / samples, sway = Math.sin(t * Math.PI) ** 2 * bend
      return [a.x + dx * t - dz / length * sway, a.z + dz * t + dx / length * sway]
    })
    const distances = [0]
    for (let i = 1; i < points.length; i++) distances.push(distances.at(-1) + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
    for (const [x, z] of points) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, z); bottom = Math.max(bottom, z) }
    const e = { id: edges.length, a, b, width, original, points, distances, length: distances.at(-1), arterial: width >= 30, bounds: { left, right, top, bottom } }
    edges.push(e); a.links.push(e); b.links.push(e)
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1], q = points[i], margin = width / 2 + 24
      const segment = { edge: e, i, a: p, b: q, start: distances[i - 1], length: distances[i] - distances[i - 1] }
      for (let x = Math.floor((Math.min(p[0], q[0]) - margin) / 160); x <= Math.floor((Math.max(p[0], q[0]) + margin) / 160); x++)
        for (let z = Math.floor((Math.min(p[1], q[1]) - margin) / 160); z <= Math.floor((Math.max(p[1], q[1]) + margin) / 160); z++) {
          const cell = x + ',' + z
          if (!bins.has(cell)) bins.set(cell, [])
          bins.get(cell).push(segment)
        }
    }
    return e
  }
  // Keep every race, landmark, tunnel, flyover and garage approach in place.
  for (let x = -CORE; x <= CORE; x += 160) for (let z = -CORE; z <= CORE; z += 160) node(x, z, true)
  for (const n of [...nodes]) {
    if (n.x < CORE) road(n, byCoord.get((n.x + 160) + ',' + n.z), 32, true)
    if (n.z < CORE) road(n, byCoord.get(n.x + ',' + (n.z + 160)), 32, true)
  }
  const mesh = new Map()
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
    const x = i * STEP + (hash(i, j, seed) - 0.5) * 170
    const z = j * STEP + (hash(i, j, seed + 8) - 0.5) * 170
    if (!inside(x, z, 100) || inCore(x, z, 220) || water(x, z)) continue
    mesh.set(i + ',' + j, node(x, z))
  }
  function permitted(a, b) {
    if (!a || !b || intersectsCore([a.x, a.z], [b.x, b.z])) return false
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t
      if (!inside(x, z, 35) || water(x, z)) return false
    }
    return true
  }
  for (const [cell, a] of mesh) {
    const [i, j] = cell.split(',').map(Number)
    const east = mesh.get((i + 1) + ',' + j), south = mesh.get(i + ',' + (j + 1)), diagonal = mesh.get((i + 1) + ',' + (j + 1))
    if (permitted(a, east)) road(a, east, j % 4 === 0 ? 32 : 22)
    if (permitted(a, south) && hash(i, j, seed + 4) > 0.13) road(a, south, i % 5 === 0 ? 32 : 22)
    if (permitted(a, diagonal) && hash(i, j, seed + 13) > 0.61) road(a, diagonal, 18)
  }
  // Existing perimeter junctions become the actual connections to the new city.
  const exits = [-1280, -640, 0, 640, 1280]
  for (const axis of [0, 1]) for (const side of [-1, 1]) for (const along of exits) {
    const x = axis ? along : side * CORE, z = axis ? side * CORE : along
    const a = byCoord.get(x + ',' + z)
    const candidates = [...mesh.values()].filter(b => {
      const outward = axis ? (b.z - z) * side > 60 : (b.x - x) * side > 60
      return outward && Math.hypot(b.x - x, b.z - z) < 1100 && !intersectsCore([x, z], [b.x, b.z])
    }).sort((b, c) => Math.hypot(b.x - x, b.z - z) - Math.hypot(c.x - x, c.z - z))
    const b = candidates.find(b => {
      if (z === CORE) return b.z > bank(b.x) + riverWidth(b.x) + 20
      return permitted(a, b)
    })
    if (b) {
      const stub = node(x + (axis ? 0 : side * 160), z + (axis ? side * 160 : 0))
      road(a, stub, 32, false, true); road(stub, b, 32); outlets.add(x + ',' + z)
    }
  }
  // Remove the rare disconnected fringe rather than drawing unreachable streets.
  const reached = new Set([0]), queue = [nodes[0]]
  for (let i = 0; i < queue.length; i++) for (const e of queue[i].links) {
    const n = e.a === queue[i] ? e.b : e.a
    if (!reached.has(n.id)) { reached.add(n.id); queue.push(n) }
  }
  const roads = edges.filter(e => reached.has(e.a.id) && reached.has(e.b.id))
  const active = new Set(roads)
  for (const n of nodes) n.links = n.links.filter(e => active.has(e))
  for (const [k, list] of bins) bins.set(k, list.filter(s => active.has(s.edge)))
  function nearest(x, z, max = Infinity, extraOnly = false) {
    let best, distance = max
    const radius = max === Infinity ? 32 : Math.min(32, Math.ceil(max / 160) + 1)
    const cx = Math.floor(x / 160), cz = Math.floor(z / 160), visited = new Set()
    for (let r = 0; r <= radius; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue
        for (const s of bins.get((cx + i) + ',' + (cz + j)) || []) {
          if (extraOnly && s.edge.original || visited.has(s)) continue
          visited.add(s)
          const p = projectSegment(x, z, s.a, s.b)
          if (p.distance < distance) { distance = p.distance; best = { ...p, segment: s, edge: s.edge, along: s.start + p.t * s.length } }
        }
      }
      if (best && r * 160 > distance + 240) break
    }
    return best
  }
  function at(e, distance, lane = 0) {
    const d = clamp(distance, 0, e.length)
    let i = 1
    while (i < e.distances.length - 1 && e.distances[i] < d) i++
    const a = e.points[i - 1], b = e.points[i], length = e.distances[i] - e.distances[i - 1]
    const t = length ? (d - e.distances[i - 1]) / length : 0, dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length
    return { x: a[0] + (b[0] - a[0]) * t - dz * lane, z: a[1] + (b[1] - a[1]) * t + dx * lane, yaw: Math.atan2(dx, -dz), dx, dz }
  }
  function route(from, to) {
    const a = nearest(...from), b = nearest(...to)
    if (!a || !b) return []
    if (a.edge === b.edge) return section(a.edge, a.along, b.along)
    const scores = new Map(), previous = new Map(), open = new Set()
    for (const [n, d] of [[a.edge.a, a.along], [a.edge.b, a.edge.length - a.along]]) { scores.set(n.id, d); open.add(n) }
    let target, best = Infinity
    while (open.size) {
      let current
      for (const n of open) if (!current || scores.get(n.id) < scores.get(current.id)) current = n
      open.delete(current)
      const score = scores.get(current.id)
      if (score >= best) continue
      if (current === b.edge.a || current === b.edge.b) {
        const total = score + (current === b.edge.a ? b.along : b.edge.length - b.along)
        if (total < best) { best = total; target = current }
      }
      for (const e of current.links) {
        const n = e.a === current ? e.b : e.a, next = score + e.length
        if (next < (scores.get(n.id) ?? Infinity)) { scores.set(n.id, next); previous.set(n.id, { node: current, edge: e }); open.add(n) }
      }
    }
    if (!target) return []
    const steps = [], end = target
    while (previous.has(target.id)) {
      const p = previous.get(target.id); steps.unshift({ edge: p.edge, from: p.node, to: target }); target = p.node
    }
    const points = section(a.edge, a.along, target === a.edge.a ? 0 : a.edge.length)
    for (const s of steps) points.push(...(s.from === s.edge.a ? s.edge.points.slice(1) : s.edge.points.slice(0, -1).reverse()))
    points.push(...section(b.edge, end === b.edge.a ? 0 : b.edge.length, b.along).slice(1))
    return points
  }
  function section(e, start, end) {
    const a = at(e, start), b = at(e, end), forward = end >= start
    const points = e.points.filter((_, i) => e.distances[i] > Math.min(start, end) && e.distances[i] < Math.max(start, end))
    return [[a.x, a.z], ...(forward ? points : points.reverse()), [b.x, b.z]]
  }
  const plan = { id, seed, nodes: nodes.filter(n => n.links.length), roads, additions: roads.filter(e => !e.original), outlets, outline, radius: MAP_RADIUS, bank, riverWidth, water, inside, nearest, at, route, hash: (x, z, salt = 0) => hash(x, z, seed + salt) }
  plan.roadKm = roads.reduce((n, e) => n + e.length, 0) / 1000
  cache.set(city.id, plan)
  return plan
}
