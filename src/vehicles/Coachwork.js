import * as T from 'three'
import { buildFascias } from './Fascias.js'

// Shared by the chassis and the driver's hand targets, in vehicle coordinates.
export const doorHinge = new T.Vector3(0.93, 0, -0.705)
export const doorAngle = 1.03
const frontZ = doorHinge.z,
  doorZ = 0.55

// Each silhouette is drawn in metres relative to the axle midpoint. The first
// four stations along Z are the cowl, windshield header, roof end and deck.
export const coachwork = [
  // cowl, header, rear, deck, roof, nose, tail, half track, half wheelbase, cabin radius
  [-0.93, -0.195, 0.57, 1.63, 1.374, 0.749, 0.944, 0.815, 1.403, 0.84],
  [-0.8, -0.095, 0.455, 1.67, 1.306, 0.655, 0.925, 0.834, 1.32, 0.825],
  [-1.245, -0.281, 0.302, 1.29, 1.238, 0.532, 0.878, 0.884, 1.322, 0.805],
  [-0.788, -0.135, 0.617, 1.766, 1.356, 0.792, 0.964, 0.853, 1.369, 0.845],
  [-1.226, -0.306, 0.339, 1.515, 1.268, 0.607, 0.915, 0.889, 1.362, 0.807],
].map(([wind, front, rear, end, roof, nose, tail, track, base, cabin]) => ({
  wind,
  front,
  rear,
  end,
  roof,
  nose,
  tail,
  track,
  base,
  cabin,
}))
const { lerp, smoothstep, clamp } = T.MathUtils
const both = [-1, 1],
  sq = (x) => x * x,
  bell = (x) => Math.exp(-x * x)
const sequence = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
const blend = (a, b, t) => a.map((x, i) => lerp(x, b[i], t))
const curve = (a, b, c, d, t) =>
  a * (1 - t) ** 3 + 3 * b * t * sq(1 - t) + 3 * c * sq(t) * (1 - t) + d * t ** 3

// Interpolate through the panel stations to seat seams, inlets and trim on
// the paint. Points on adjacent panels share positions, including at the lip.
function sample(row, axis, v) {
  for (let i = 1; i < row.length; i++) {
    const a = row[i - 1],
      b = row[i]
    if (v <= b[axis]) return blend(a, b, clamp((v - a[axis]) / (b[axis] - a[axis] || 1), 0, 1))
  }
  return row.at(-1).slice()
}

export function buildShell(b, index, materials) {
  const { paint, black, chrome, tire, glass, carbon, shade } = materials
  const { wind, front, rear, end, roof, nose, tail, track, base, cabin } = coachwork[index]
  const sports = index === 2,
    hyper = index === 4,
    low = sports || hyper,
    muscle = index === 3
  const start = -2.272,
    stop = 2.246,
    sill = 0.15
  const belt = (z) => lerp(0.838, tail, smoothstep(z, wind - 0.12, end + 0.14))
  const archRadius = 0.39
  const flare = (z) => bell((Math.abs(z) - base) / (low ? 0.515 : 0.565))

  // Rounded corners in plan. This is also used to wrap lamps and grilles
  // over the nose, instead of aligning them to a flat plane.
  const setback = (x, back) => {
    const u = Math.abs(x) / (track + 0.098)
    return (back ? 0.067 : low ? 0.172 : 0.108) * u * u + (back ? 0.104 : 0.14) * u ** 8
  }
  const skin = (m, rows, s, target = b) => target.strip(m, s > 0 ? rows.slice().reverse() : rows)
  const sides = []
  for (const s of both) {
    const door = s === 1 ? materials.door : b
    const line = (m, points, r = 0.004, n = 5, target = b) => {
      const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
      target.add(m, new T.TubeGeometry(path, Math.min(42, points.length - 1), r, n, false))
    }
    const rowAt = (z) => {
      const d = Math.abs(z) - base,
        rounded = Math.abs(d) < archRadius + 0.00001
      const arch = rounded ? 0.345 + Math.sqrt(Math.max(0, sq(archRadius) - d * d)) : sill
      const u = clamp((z - start) / (wind - start), 0, 1),
        t = clamp((z - end) / (stop - end), 0, 1)
      const center =
        z < wind
          ? lerp(nose, 0.838, 1 - (1 - u) ** (low ? 1.68 : 2.55))
          : z > end
            ? tail + 0.016 * Math.sin(t * Math.PI)
            : belt(z)
      const back = z > 0,
        h = flare(z),
        corner = smoothstep(Math.abs(z), 1.78, back ? stop : -start)
      const broad = track + 0.155 - (1 - h) * (low ? 0.103 : 0.048)
      const x = lerp(broad, track + 0.088, corner)
      const w = lerp(cabin, x * 0.784, corner)
      const crown = 0.021 - 0.013 * corner
      const recess = (low ? 0.038 : 0.018) * Math.sin(Math.PI * u)
      const power = muscle ? 0.072 * Math.sin(Math.PI * u) : 0
      const wing = Math.max(center - (low ? 0.044 : 0.018) + (low ? 0.135 : 0.064) * h, arch + 0.071)
      const top = lerp(wing, center - 0.033, corner)
      const shoulder = lerp(center, top, 0.5) + 0.008
      const point = (a, y) => [s * a, y, z + (back ? -1 : 1) * corner * setback(a, back)]
      const hood = [
        point(0, center + crown + power),
        point(w * 0.27, center + crown * 0.9 + power),
        point(w * 0.437, center + 0.01 + power * 0.79),
        point(w * 0.49, center + 0.006 + power * 0.16),
        point(w * 0.596, center - 0.006 - recess),
        point(w * 0.704, center + 0.006 - recess * 0.33),
        point(w * 0.81, center + 0.012),
        point(w * 0.894, lerp(center, shoulder, 0.67)),
        point(w, shoulder),
      ]
      const haunch = low ? 0.021 : 0.013
      const edge = [
        ...hood,
        point(lerp(w, x, 0.44), top + 0.009),
        point(lerp(w, x, 0.788), top - 0.008),
        point(x - 0.008, top - 0.041),
        point(x, top - 0.067),
      ]
      const lineY = top - 0.067
      const height = Math.max(0.007, lineY - arch)
      const space = (1 - smoothstep(h, 0.085, 0.59)) * (1 - corner)
      const flank = [
        edge.at(-1),
        point(x - 0.002, arch + height * 0.93),
        point(x - 0.005 - space * 0.009, arch + height * 0.87),
        point(x - 0.005 - space * (0.015 + haunch), arch + height * 0.67),
        point(x - 0.009 - space * (low ? 0.083 : 0.034), arch + height * 0.34),
        point(x - 0.01 - space * 0.038, arch + height * 0.205),
        point(x - 0.011 - space * 0.009, arch + height * 0.125),
        point(x - 0.012, arch),
      ]
      return {
        z,
        hood,
        edge,
        flank,
        arch,
        point,
        base: hood.at(-1),
        bottom: flank.at(-1),
        well: point(0.635, arch),
      }
    }
    const twoToneJoin = 0.904
    const stations = new Set([start, stop, wind, end, frontZ, doorZ])
    if (hyper) stations.add(twoToneJoin)
    for (let i = 1; i < 68; i++) {
      const z = lerp(start, stop, i / 68)
      if (Math.abs(Math.abs(z) - base) > 0.424) stations.add(z)
    }
    for (const sign of both) {
      for (let k = 0; k <= 28; k++)
        stations.add(sign * base + archRadius * Math.sin(Math.PI * (k / 28 - 0.5)))
      for (const direction of both) stations.add(sign * base + direction * (archRadius + 0.015))
    }
    const rows = [...stations].sort((a, b) => a - b).map(rowAt)
    const deck = rows.filter((r) => r.z >= end),
      hood = rows.filter((r) => r.z <= wind)
    skin(
      paint,
      hood.map((r) => r.hood),
      s,
    )
    skin(
      hyper ? shade : paint,
      deck.map((r) => r.hood),
      s,
    )
    const sidePanel = (r) => [...r.edge.slice(8), ...r.flank.slice(1)]
    // Cut the door from the actual flank. The sill shares its top vertices
    // with the bottom of the door, so the closed panels meet even after damage.
    const panels = rows.filter((r) => r.z >= frontZ && r.z <= doorZ).map(sidePanel)
    const outer = panels.map((row) => row.slice(0, -2))
    skin(paint, rows.filter((r) => r.z <= frontZ).map(sidePanel), s)
    skin(paint, outer, s, door)
    skin(
      paint,
      panels.map((row) => row.slice(-3)),
      s,
    )
    skin(paint, rows.filter((r) => r.z >= doorZ && (!hyper || r.z <= twoToneJoin)).map(sidePanel), s)
    if (hyper) skin(shade, rows.filter((r) => r.z >= twoToneJoin).map(sidePanel), s)
    const bottom = outer.map((row) => row.at(-1))
    line(black, bottom, 0.004)
    for (const row of [outer[0], outer.at(-1)]) line(black, row, 0.004)
    if (door !== b) {
      // Return the skin into the door card. Offset the opposing jamb surfaces
      // slightly to keep their depth distinct when latched.
      const jamb = (row, inset) =>
        row.map(([x, y, z]) => [
          [x, y, z],
          [0.794, y, z + inset],
        ])
      for (const edge of [outer[0], outer.at(-1)]) {
        const dz = edge === outer[0] ? 0.012 : -0.012
        b.strip(paint, jamb(edge, -dz))
        door.strip(paint, jamb(edge, dz))
      }
      b.strip(
        paint,
        bottom.map(([x, y, z]) => [
          [x, y, z],
          [0.67, 0.267, z],
        ]),
      )
      door.strip(
        paint,
        bottom.map(([x, y, z]) => [
          [x, y, z],
          [0.79, 0.311, z],
        ]),
      )
      door.strip(
        tire,
        outer.map((row) => [row[0], [0.79, 0.791, row[0][2]]]),
      )
      for (const y of [0.39, 0.69]) {
        b.box(black, 0.838, y, frontZ, 0.066, 0.045, 0.045, 0.008)
        b.bar(chrome, [0.865, y - 0.032, frontZ], [0.865, y + 0.032, frontZ], 0.014)
        door.box(black, 0.859, y, frontZ + 0.014, 0.06, 0.021, 0.04, 0.005)
      }
      b.box(chrome, 0.848, 0.636, doorZ, 0.032, 0.04, 0.032, 0.008)
      door.box(black, 0.85, 0.636, doorZ - 0.005, 0.051, 0.058, 0.014, 0.004)
      door.box(chrome, 0.85, 0.636, doorZ + 0.002, 0.028, 0.014, 0.003)
    }
    skin(
      tire,
      rows.map((r) => [r.bottom, r.well]),
      s,
    )
    sides.push({ front: rows[0], back: rows.at(-1) })
    for (const sign of both) {
      const rim = rows.filter((r) => Math.abs(r.z - sign * base) < archRadius + 0.001)
      skin(
        tire,
        rim.map((r) => [[s * 0.635, 0.148, r.z], r.well]),
        s,
      )
      // Raised rolled edge above each wheel, with the return facing inward.
      const roll = rim.map((r) => {
        const [x, y, z] = r.bottom
        const dy = (y - 0.345) / archRadius,
          dz = (r.z - sign * base) / archRadius
        return [
          [x - s * 0.024, y, z],
          [x + s * 0.009, y, z],
          [x + s * 0.012, y + 0.012 * dy, z + 0.012 * dz],
          [x + s * 0.005, y + 0.023 * dy, z + 0.023 * dz],
        ]
      })
      skin(hyper && sign > 0 ? shade : paint, roll, s)
    }
    function flank(y, z, offset = 0) {
      const [x, h, k] = sample(rowAt(z).flank.reverse(), 1, y)
      return [x + s * offset, h, k]
    }
    const topPoint = (z, t, dy = 0.003) => {
      const [x, y, k] = sample(
        rowAt(z).hood.map(([x, y, k]) => [x * s, y, k]),
        0,
        rowAt(z).base[0] * s * t,
      )
      return [s * x, y + dy, k]
    }
    const bonnet = hood.filter((r) => r.z >= start + 0.025)
    line(
      black,
      bonnet.map((r) => topPoint(r.z, 0.68 + (0.135 * (r.z - start)) / (wind - start), 0.0008)),
      0.0034,
    )
    if (muscle) {
      skin(
        black,
        hood.map((r) => [0.054, 0.27, 0.36].map((t) => topPoint(r.z, t, 0.004))),
        s,
      )
    }
    if (sports || index === 1 || muscle) {
      const t = muscle ? 0.612 : sports ? 0.476 : 0.53
      const z = wind - (sports ? 0.315 : 0.36)
      skin(
        black,
        sequence(7, (k) => [
          topPoint(z - 0.27 + 0.37 * k, t - 0.103 + 0.04 * k),
          topPoint(z - 0.27 + 0.37 * k, t + 0.085),
        ]),
        s,
      )
      for (let j = 0; j < 5; j++) {
        const k = z - 0.21 + 0.056 * j
        line(carbon, [topPoint(k, t - 0.071, 0.009), topPoint(k, t + 0.077, 0.009)], 0.009)
      }
    }
    // Continuous crown on front and rear glass, tapering to the painted roof rails.
    function canopy(z) {
      const windshield = z <= front,
        hatch = z >= rear
      const f = clamp((z - wind) / (front - wind), 0, 1),
        r = clamp((z - rear) / (end - rear), 0, 1),
        m = clamp((z - front) / (rear - front), 0, 1)
      const foot = rowAt(z).base
      const cap = roof - (low ? 0.031 : 0.055)
      const height = windshield
        ? curve(rowAt(wind).base[1], roof - 0.276, cap - 0.061, cap, f)
        : hatch
          ? curve(cap, cap - 0.082, tail + (low ? 0.015 : 0.077), rowAt(end).base[1], r)
          : cap + (low ? 0.016 : 0.034) * 4 * m * (1 - m)
      const width = windshield
        ? lerp(cabin, 0.642, 1 - (1 - f) ** 1.38)
        : hatch
          ? lerp(0.638, cabin, r ** 1.18)
          : lerp(0.642, 0.638, m) - 0.013 * Math.sin(m * Math.PI)
      const above = windshield ? f : hatch ? 1 - r : 1
      const bulge = 0.02 + 0.022 * above
      const pt = (t) => [s * width * t, height + bulge * (1 - t * t), z]
      const variation = windshield ? wind : hatch ? end : null
      const across = [0, 0.27, 0.437, 0.49, 0.596, 0.704, 0.81, 0.894, 1].map((t, i) =>
        variation !== null ? blend(rowAt(variation).hood[i], pt(t), 1 - (1 - above) ** 5) : pt(t),
      )
      const rail = across.at(-1)
      const pane = (u, depth = 0) => {
        const p = blend(foot, rail, u)
        p[0] += s * (0.033 * Math.sin(u * Math.PI) * above + depth)
        return p
      }
      return { across, rail, pane, foot }
    }
    const cowl = sequence(12, (t) => canopy(lerp(wind, front, t)))
    const center = sequence(14, (t) => canopy(lerp(front, rear, t)))
    const hatch = sequence(15, (t) => canopy(lerp(rear, end, t)))
    const frame = hyper ? shade : paint
    skin(
      glass,
      cowl.map((k) => k.across),
      s,
    )
    skin(
      muscle ? paint : shade,
      center.map((k) => k.across),
      s,
    )
    skin(
      tire,
      center.map((k) => k.across.map(([x, y, z]) => [x, y - 0.019, z])),
      s,
    )
    skin(
      glass,
      hatch.map((k) => k.across),
      s,
    )
    if (muscle) {
      skin(
        black,
        center.map((k) =>
          [blend(k.across[0], k.across[1], 0.21), k.across[1], k.across[2]].map(([x, y, z]) => [
            x,
            y + 0.003,
            z,
          ]),
        ),
        s,
      )
      skin(
        black,
        deck.map((r) => [0.054, 0.27, 0.36].map((t) => topPoint(r.z, t, 0.004))),
        s,
      )
    }
    if (low) {
      for (let i = 2; i < 13; i += 2) {
        const glassAt = hatch[i].across
        skin(
          carbon,
          glassAt.slice(0, 7).map(([x, y, z]) => [
            [x, y + 0.005, z],
            [x, y + 0.009, z + 0.045],
          ]),
          s,
        )
      }
    }
    line(black, cowl[0].across, 0.011)
    line(black, cowl.at(-1).across, 0.018)
    line(black, hatch.at(-1).across, 0.014)
    line(black, hatch[0].across, 0.019)
    const outline = [...cowl, ...center.slice(1), ...hatch.slice(1), canopy(frontZ), canopy(doorZ)].sort(
      (a, b) => a.foot[2] - b.foot[2],
    )
    // The rear window ends in a rolled quarter panel. The side seam curls
    // back at the belt line to avoid a triangular slab behind the driver.
    const inset = ({ foot }) => smoothstep(foot[2], doorZ, end - 0.025)
    const windowEdge = (k) => k.pane(inset(k))
    const quarter = outline.filter((k) => k.foot[2] >= doorZ)
    const pane = (points, target) => {
      skin(
        glass,
        points.map((k) => [windowEdge(k), k.pane(lerp(inset(k), 1, 0.52)), k.rail]),
        s,
        target,
      )
      line(black, points.map(windowEdge), 0.016, 5, target)
      if (index === 0)
        line(
          chrome,
          points.map((k) => windowEdge(k).map((v, i) => (i === 0 ? v + s * 0.012 : v))),
          0.006,
          5,
          target,
        )
    }
    pane(
      outline.filter((k) => k.foot[2] <= frontZ),
      b,
    )
    pane(
      outline.filter((k) => k.foot[2] >= frontZ && k.foot[2] <= doorZ),
      door,
    )
    pane(quarter, b)
    skin(
      frame,
      quarter.map((k) => sequence(5, (t) => k.pane(inset(k) * t))),
      s,
    )
    line(
      black,
      outline.map((k) => k.rail),
      0.029,
      7,
    )
    if (!hyper)
      line(
        paint,
        outline.map((k) => [k.rail[0], k.rail[1] + 0.014, k.rail[2]]),
        0.022,
        8,
      )
    line(
      tire,
      cowl.map((k) => [k.rail[0] - s * 0.015, k.rail[1] - 0.012, k.rail[2] + 0.019]),
      0.028,
      8,
    )
    for (const z of [frontZ, doorZ]) {
      const pillar = canopy(z)
      line(black, [pillar.foot, pillar.pane(0.52), pillar.rail], z === frontZ ? 0.011 : low ? 0.016 : 0.028)
    }
    // Mirrors have a dark lower shell, body-color cap and recessed glass.
    const mount = low ? wind + 0.212 : frontZ + 0.048
    const housing = low ? b : door
    const mirror = [1.028 * s, 0.971, mount + 0.096]
    housing.bar(black, canopy(mount).pane(0.135), [0.978 * s, 0.94, mount + 0.087], 0.026, 8)
    housing.add(black, new T.SphereGeometry(1, 16, 10).scale(0.131, 0.056, 0.081), ...mirror, 0, -0.24 * s)
    housing.add(
      low ? shade : paint,
      new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, 1.43).scale(0.133, 0.059, 0.084),
      ...mirror,
      0,
      -0.24 * s,
    )
    housing.add(black, new T.SphereGeometry(1, 20, 10).scale(0.118, 0.051, 0.018), 1.007 * s, 0.969, mount + 0.171, 0, -0.26 * s)
    housing.add(
      chrome,
      new T.SphereGeometry(1, 20, 10).scale(0.107, 0.043, 0.011),
      1.004 * s,
      0.969,
      mount + 0.182,
      0,
      -0.26 * s,
    )
    const latch = doorZ - 0.2
    line(
      black,
      sequence(4, (t) => flank(0.724 + 0.014 * t, latch + 0.154 * t, 0.009)),
      0.016,
      8,
      door,
    )
    line(
      low ? shade : chrome,
      sequence(4, (t) => flank(0.731 + 0.014 * t, latch + 0.146 * t, 0.019)),
      0.008,
      6,
      door,
    )
    skin(
      carbon,
      sequence(26, (t) => {
        const z = lerp(-base + 0.399, base - 0.399, t),
          x = flank(0.191, z)[0]
        return [
          [x - s * 0.12, 0.116, z],
          [x + s * 0.036, 0.116, z],
          [x + s * 0.046, 0.144, z],
          [x, 0.202 + 0.065 * t ** 5, z],
        ]
      }),
      s,
    )
    if (hyper) {
      // C-shaped side intake, spanning the sill, door and rear quarter window.
      const scoop = sequence(40, (t) => {
        const y = 0.235 + 0.591 * t ** 2,
          z = curve(-0.661, 0.995, 1.087, 0.634, t ** 0.8)
        return sequence(5, (u) =>
          flank(y, lerp(z, twoToneJoin + 0.026, u), 0.013 + 0.013 * Math.sin(u * Math.PI)),
        )
      })
      skin(shade, scoop, s)
      const sweep = sequence(16, (t) => {
        const [x, y, z] = canopy(0.635 - t * 0.36).rail
        const from = flank(0.826, 0.634, 0.024)
        return blend(from, [x + s * 0.012, y, z], t).map((v, i) =>
          i === 0 ? v + s * 0.045 * Math.sin(Math.PI * t) : v,
        )
      })
      line(chrome, [...scoop.map((k) => k[0]), ...sweep.slice(1)], 0.021, 8)
      skin(
        shade,
        sweep.map((p) => [p, [p[0] + s * 0.008, p[1] - 0.012, p[2] + 0.19], canopy(0.944).pane(0.02)]),
        s,
      )
      skin(
        shade,
        sequence(12, (t) => {
          const z = lerp(0.634, twoToneJoin + 0.01, t),
            row = rowAt(z)
          return [
            flank(0.778, z, 0.011),
            ...row.edge
              .slice(8)
              .reverse()
              .map(([x, y, z]) => [x + s * 0.009, y + 0.006, z]),
          ]
        }),
        s,
      )
      for (let j = 1; j <= 3; j++)
        line(
          black,
          sequence(12, (t) =>
            flank(0.276 + t * 0.463, 0.944 - j * 0.022 + 0.012 * Math.sin(t * Math.PI), 0.034),
          ),
          0.012,
        )
    } else if (sports) {
      // A swept blade rolls into a deep, louvered duct ahead of the rear wheel.
      for (const [from, to, target] of [
        [-0.071, doorZ, door],
        [doorZ, 0.893, b],
      ]) {
        const scoop = sequence(14, (v) => {
          const z = lerp(from, to, v),
            t = (z + 0.071) / 0.964
          const upper = 0.435 + 0.285 * Math.sin(1.75 * t) ** 1.7
          const lower = 0.432 - 0.102 * t + 0.027 * Math.sin(Math.PI * t)
          return sequence(6, (u) => flank(lerp(lower, upper, u), z, 0.013 + 0.016 * Math.sin(Math.PI * u)))
        })
        skin(black, scoop, s, target)
        line(
          paint,
          scoop.map((k) => k.at(-1)),
          0.018,
          8,
          target,
        )
        line(
          shade,
          scoop.map((k) => k[0]),
          0.014,
          5,
          target,
        )
        skin(
          paint,
          scoop.map(([p]) => {
            const [, y, z] = p,
              q = (z + 0.071) / 0.964
            return [
              p,
              flank(y - 0.037 * q, z, 0.013 + 0.039 * q),
              flank(y - 0.083 * q, z, 0.013 + 0.025 * q),
              flank(y - 0.121 * q, z, 0.013),
            ]
          }),
          s,
          target,
        )
      }
      for (let j = 0; j < 3; j++)
        line(
          shade,
          sequence(12, (t) => flank(0.373 + t * (0.284 - j * 0.012), 0.851 - 0.056 * j - 0.041 * t, 0.037)),
          0.013,
        )
      line(
        carbon,
        sequence(20, (t) => flank(0.185 + 0.034 * t ** 4, lerp(-0.78, 0.891, t), 0.024)),
        0.021,
      )
    } else {
      // Sculpted fender exit, gradual transition to the door's character line.
      if (muscle) {
        for (let j = 0; j < 3; j++) {
          const z = 0.69 + j * 0.071
          line(
            black,
            sequence(5, (t) => flank(0.523 + 0.141 * t, z - 0.079 * t, 0.006)),
            0.014,
          )
        }
      } else {
        const vent = sequence(7, (t) => {
          const z = lerp(-base + 0.438, Math.min(-base + 0.637, frontZ - 0.023), t),
            h = index === 0 ? 0.565 : 0.428
          return [flank(h + (0.643 - h) * t, z, 0.009), flank(0.676 - 0.033 * t, z, 0.012)]
        })
        skin(black, vent, s)
        line(
          index === 0 ? chrome : shade,
          vent.map((k) => k[1]),
          0.009,
        )
        line(
          shade,
          vent.map((k) => blend(k[0], k[1], 0.66).map((v, i) => (i === 0 ? v + s * 0.005 : v))),
          0.009,
        )
      }
    }
  }
  // Drop the cabin floor below the driver's heels, keeping the lower frame
  // continuous under the seats and closing the footwell behind the pedals.
  b.box(tire, 0, 0.161, 0, 1.325, 0.044, 4.08, 0.012)
  b.box(tire, 0, 0.362, -0.782, 1.37, 0.394, 0.098, 0.014)
  b.box(tire, 0, 0.3, 0.382, 1.325, 0.237, 0.814, 0.021)
  buildFascias(b, index, materials, sides, setback, coachwork[index])
}
