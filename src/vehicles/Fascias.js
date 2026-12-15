import * as T from 'three'

const { lerp } = T.MathUtils
const series = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))
// Round the corners of a closed outline while retaining the straight edges.
function round(path, f = 0.14) {
  const n = path.length
  return path.flatMap((p, i) => {
    const a = mix(p, path[(i + n - 1) % n], f),
      b = mix(p, path[(i + 1) % n], f)
    return [a, mix(mix(a, p, 0.5), mix(b, p, 0.5), 0.5), b]
  })
}

export function buildFascias(b, i, m, sides, setback, style) {
  const { black, shade, tire, carbon, light, lens, chrome, paint, red, plate, glow, beam, jet, flame } = m
  const { track, tail, nose } = style
  const sports = i === 2,
    hyper = i === 4,
    low = sports || hyper,
    muscle = i === 3
  const endWidth = track + 0.088
  const plateHeight = low ? 0.475 : 0.508
  for (const back of [false, true]) {
    const dir = back ? 1 : -1,
      z = back ? 2.246 : -2.272
    const point = (x, y, d = 0) => [x, y, z + dir * (d - setback(x, back))]
    // Fold the top edge into the lower apron. The last section is the
    // actual fender boundary so adjacent panels always meet at the corners.
    for (const [j, s] of [-1, 1].entries()) {
      const row = sides[j][back ? 'back' : 'front']
      const edge = [...row.edge, ...row.flank.slice(1)]
      const face = edge.slice(0, 10).map(([x, y, k]) => {
        const f = Math.abs(x) / endWidth
        const drop = back ? 0.045 : low ? 0.024 : 0.051
        const recess = back ? 0.024 : 0.043
        const dy = 0.016 * f * f
        const line = [
          [x, y, k],
          point(x, y - 0.012, 0.007),
          point(x, y - drop, 0.009),
          point(x, y - drop - 0.028, 0.001),
          point(x, y - 0.118, -0.009),
          point(x, y - 0.19, -0.018),
          point(x, y - 0.211, -0.009),
          point(x, lerp(y - 0.21, 0.161, 0.38), 0.003),
          point(x, 0.215 + dy, 0.002),
          point(x, 0.15 + dy, -recess),
          point(x, 0.143 + dy, -0.131),
        ]
        return line
      })
      const side = [edge[9], edge[10], edge[11], edge[12], ...row.flank.slice(1)]
      for (const f of [0.36, 0.71]) {
        const row = face[9].map((p, k) => {
          const q = mix(p, side[k], f)
          q[2] += dir * 0.022 * Math.sin(Math.PI * f)
          return q
        })
        face.push(row)
      }
      face.push(side)
      b.strip(hyper && back ? shade : paint, face)
      const lip = series(24, (t) => {
        const x = t * s * (endWidth + 0.014),
          h = 0.128 + 0.023 * t ** 3
        return [
          point(x, h + 0.055, -0.18),
          point(x, h + 0.024, 0.031),
          point(x, h + 0.007, 0.044),
          point(x, h - 0.014, 0.023),
          point(x, h - 0.01, -0.24),
        ]
      })
      b.strip(carbon, lip)
      const P = ([x, y], d) => point(s * x, y, d)
      const line = (mat, coords, d, r = 0.006) => {
        const path = coords.map((p) => P(p, d))
        for (let n = 1; n < path.length; n++) b.bar(mat, path[n - 1], path[n], r, 6)
      }
      function recess(coords, mat = black, rim = shade, d = 0.019, f = 0.15, thickness = 0.012) {
        const path = round(coords, f),
          center = coords.reduce(([x, y], [a, b]) => [x + a / coords.length, y + b / coords.length], [0, 0])
        path.push(path[0])
        // Build the surround on the same curvature as the bumper. Short spans
        // prevent the middle of an opening disappearing into the nose.
        const border = path.slice(1).flatMap((pt, j) => {
          const count = 1 + Math.floor(Math.abs(pt[0] - path[j][0]) / 0.068)
          return Array.from({ length: count }, (_, k) => mix(path[j], pt, k / count))
        })
        border.push(border[0])
        b.strip(
          mat,
          border.map((a) => [P(a, d), P(mix(a, center, 0.5), d), P(center, d)]),
        )
        if (rim) {
          const rimRows = border.map((a) => {
            const u = mix(
              a,
              center,
              thickness / Math.max(0.04, Math.hypot(a[0] - center[0], a[1] - center[1])),
            )
            return [P(a, d - 0.032), P(a, d + 0.004), P(u, d + 0.011), P(u, d)]
          })
          b.strip(rim, rimRows)
        }
      }
      function stripe(mat, x0, x1, fn, thickness, d = 0.044, n = 12) {
        b.strip(
          mat,
          series(n, (t) => {
            const x = lerp(x0, x1, t),
              y = fn(t)
            return [P([x, y], d), P([x, y + thickness], d)]
          }),
        )
      }
      if (back) {
        const y = tail - 0.157
        if (i === 0) {
          recess(
            [
              [0.232, y + 0.035],
              [0.711, y + 0.071],
              [0.872, y + 0.04],
              [0.817, y - 0.072],
              [0.596, y - 0.087],
              [0.297, y - 0.038],
            ],
            lens,
            black,
            0.021,
          )
          stripe(red, 0.271, 0.824, (t) => y - 0.008 + 0.047 * t - 0.062 * t ** 8, 0.019)
          stripe(red, 0.331, 0.811, (t) => y - 0.033 + 0.018 * t - 0.044 * t ** 6, 0.013)
          line(
            red,
            [
              [0.818, y + 0.02],
              [0.794, y - 0.047],
              [0.687, y - 0.054],
            ],
            0.042,
            0.013,
          )
          stripe(light, 0.39, 0.53, (t) => y + 0.009 + 0.006 * t, 0.009)
        } else if (i === 1 || sports) {
          const r = sports ? 0.081 : 0.082
          if (i === 1)
            recess(
              [
                [0, y + 0.1],
                [0.772, y + 0.099],
                [0.848, y + 0.04],
                [0.808, y - 0.106],
                [0.13, y - 0.102],
                [0, y - 0.082],
              ],
              shade,
              black,
              0.012,
            )
          else
            recess(
              [
                [0.137, y + 0.062],
                [0.65, y + 0.108],
                [0.838, y + 0.093],
                [0.832, y - 0.093],
                [0.53, y - 0.096],
                [0.29, y - 0.048],
              ],
              black,
              shade,
              0.015,
            )
          for (let j = 0; j < 2; j++) {
            const x = (sports ? 0.485 : 0.493) + j * 0.199,
              h = y + (sports ? 0.024 * j : 0)
            const radius = r * (j === 0 ? 0.86 : 1)
            const ring = series(32, (t) => [Math.cos(Math.PI * 2 * t), Math.sin(Math.PI * 2 * t)])
            const path = (mat, profile) =>
              b.strip(
                mat,
                ring.map(([a, c]) => profile.map(([v, d]) => P([x + radius * a * v, h + radius * c * v], d))),
              )
            path(shade, [
              [1.21, 0.024],
              [1.14, 0.047],
              [1, 0.052],
              [0.96, 0.035],
            ])
            path(lens, [
              [1, 0.041],
              [0.82, 0.049],
              [0.63, 0.044],
              [0.51, 0.031],
              [0.21, 0.042],
              [0, 0.042],
            ])
            path(red, [
              [0.92, 0.047],
              [0.872, 0.054],
              [0.715, 0.052],
              [0.68, 0.044],
            ])
            if (j)
              path(chrome, [
                [0.29, 0.043],
                [0.26, 0.047],
                [0.16, 0.044],
              ])
          }
        } else if (muscle) {
          recess(
            [
              [0, y + 0.086],
              [0.803, y + 0.095],
              [0.858, y - 0.076],
              [0.107, y - 0.102],
              [0, y - 0.085],
            ],
            shade,
            black,
          )
          for (let j = 0; j < 3; j++) {
            const x = 0.365 + j * 0.153
            recess(
              [
                [x + 0.037, y + 0.078],
                [x + 0.139, y + 0.077],
                [x + 0.098, y - 0.074],
                [x - 0.009, y - 0.073],
              ],
              lens,
              black,
              0.035,
            )
            line(
              red,
              [
                [x + 0.066, y + 0.054],
                [x + 0.037, y - 0.05],
                [x + 0.071, y - 0.05],
                [x + 0.098, y + 0.054],
              ],
              0.053,
              0.011,
            )
          }
        } else {
          recess(
            [
              [0, y + 0.055],
              [0.813, y + 0.095],
              [0.907, y + 0.041],
              [0.815, y - 0.064],
              [0.62, y - 0.09],
              [0, y - 0.076],
            ],
            shade,
            black,
            0.018,
          )
          stripe(red, 0, 0.868, (t) => y + 0.004 + 0.037 * t ** 3, 0.023, 0.039, 24)
          stripe(red, 0.5, 0.86, (t) => y - 0.06 + 0.088 * t ** 4, 0.011)
          for (let j = 0; j < 11; j++) {
            const x = 0.503 + j * 0.027
            line(
              lens,
              [
                [x, y - 0.042],
                [x + 0.016, y + 0.004],
              ],
              0.036,
              0.006,
            )
          }
        }
        // License recess, rear reflectors and an open diffuser with vertical vanes.
        const top = low ? 0.565 : 0.617
        const bottom = low ? 0.366 : 0.381
        recess(
          [
            [0.283, top],
            [0.774, top + 0.018],
            [0.847, top - 0.028],
            [0.799, bottom],
            [0.636, bottom - 0.039],
            [0.37, bottom + 0.038],
          ],
          low ? shade : tire,
          low ? black : paint,
          0.016,
          0.23,
          0.018,
        )
        for (let k = 0; k < 4; k++)
          stripe(black, 0.391, 0.783, (t) => top - 0.052 - 0.033 * k + 0.008 * t, 0.012, 0.034)
        stripe(lens, 0.53, 0.783, (t) => bottom + 0.016 + 0.009 * t, 0.018, 0.04)
        recess(
          [
            [0, 0.363],
            [0.736, 0.354],
            [0.859, 0.266],
            [0.801, 0.152],
            [0, 0.134],
          ],
          black,
          carbon,
          0.017,
          0.16,
          0.023,
        )
        for (const x of [0.107, 0.295, 0.459]) {
          if (low && x < 0.3) continue
          b.box(carbon, s * x, 0.188, 2.135, 0.022, 0.136, 0.327, 0.005, -0.167, s * 0.081)
        }
        const ports = sports ? [0.322] : hyper ? [0.079, 0.222] : [0.579, 0.728]
        for (const p of ports) {
          const x = s * p,
            h = sports ? 0.309 : 0.262,
            edge = point(x, h, 0.08)[2],
            r = sports ? 0.078 : 0.064
          const ring = series(24, (t) => [Math.cos(t * 2 * Math.PI), Math.sin(t * 2 * Math.PI)])
          const pipe = (mat, profile) =>
            b.strip(
              mat,
              ring.map(([u, v]) =>
                profile.map(([k, offset]) => [x + r * k * u, h + r * k * v, edge + offset]),
              ),
            )
          pipe(chrome, [
            [1, -0.131],
            [1, -0.012],
            [0.97, 0],
            [0.84, 0],
            [0.83, -0.012],
          ])
          pipe(tire, [
            [0.83, -0.012],
            [0.805, -0.072],
            [0, -0.073],
          ])
          jet.add(flame, new T.ConeGeometry(r * 0.74, 0.269, 12), x, h, edge + 0.134, Math.PI / 2)
        }
        b.add(glow, new T.PlaneGeometry(0.81, 0.37), s * 0.58, y, 2.321)
      } else {
        const y = nose - 0.123
        // Headlight pockets and the grille surround follow each hood line.
        if (i === 0) {
          recess(
            [
              [0.018, 0.648],
              [0.343, 0.646],
              [0.414, 0.567],
              [0.353, 0.433],
              [0.062, 0.41],
              [0.011, 0.453],
            ],
            tire,
            chrome,
            0.016,
            0.2,
            0.016,
          )
          for (let k = 0; k < 8; k++)
            line(
              black,
              [
                [0.063 + k * 0.037, 0.444],
                [0.041 + k * 0.04, 0.626],
              ],
              0.029,
              0.011,
            )
        } else if (hyper) {
          if (s > 0)
            recess(
              [
                [-0.141, 0.556],
                [0, 0.584],
                [0.141, 0.556],
                [0.226, 0.465],
                [0.198, 0.248],
                [0.135, 0.19],
                [-0.135, 0.19],
                [-0.198, 0.248],
                [-0.226, 0.465],
              ],
              tire,
              chrome,
              0.016,
              0.4,
              0.019,
            )
          for (let k = 0; k < 5; k++)
            line(
              black,
              [
                [0.019 + k * 0.039, 0.248],
                [0.015 + k * 0.037, 0.513],
              ],
              0.028,
              0.008,
            )
          if (s > 0) {
            b.add(chrome, new T.SphereGeometry(1, 12, 8).scale(0.063, 0.034, 0.009), 0, 0.51, -2.309)
            b.add(shade, new T.SphereGeometry(1, 12, 8).scale(0.055, 0.028, 0.009), 0, 0.51, -2.312)
            for (const a of [-1, 1])
              b.box(chrome, a * 0.011, 0.51, -2.322, 0.011, 0.032, 0.004, 0.001, 0, 0, 0.44)
          }
        } else if (muscle) {
          recess(
            [
              [0, 0.731],
              [0.746, 0.718],
              [0.85, 0.652],
              [0.783, 0.524],
              [0, 0.488],
            ],
            black,
            shade,
            0.019,
          )
          for (let k = 0; k < 4; k++)
            stripe(tire, 0, 0.433, (t) => 0.536 + k * 0.046 + 0.009 * t, 0.013, 0.034)
        }
        const ox = i === 0 ? 0.389 : hyper ? 0.29 : sports ? 0.343 : muscle ? 0.445 : 0.372,
          ex = endWidth - 0.077
        const h = (t) => y + (sports ? 0.047 : i === 1 ? 0.047 : 0.027) * t
        recess(
          [
            [ox, h(0) + 0.059],
            [ex - 0.124, h(0.77) + 0.062],
            [ex, h(1) + 0.033],
            [ex - 0.064, h(1) - 0.057],
            [ox + 0.077, h(0) - 0.062],
            [ox - 0.008, h(0) + 0.003],
          ],
          shade,
          black,
          0.026,
          0.14,
          0.012,
        )
        if (i === 0) {
          for (const x of [0.465, 0.631]) {
            const u = h((x - ox) / (ex - ox))
            line(
              light,
              [
                [x - 0.032, u - 0.01],
                [x, u - 0.04],
                [x + 0.077, u - 0.038],
                [x + 0.103, u + 0.013],
              ],
              0.051,
              0.01,
            )
            stripe(chrome, x, x + 0.066, () => u, 0.03, 0.042, 4)
          }
        } else if (hyper) {
          for (let j = 0; j < 4; j++) {
            const x = 0.371 + 0.106 * j,
              u = h(j / 4)
            recess(
              [
                [x, u + 0.032],
                [x + 0.083, u + 0.032],
                [x + 0.074, u - 0.028],
                [x, u - 0.028],
              ],
              chrome,
              black,
              0.039,
              0.17,
              0.009,
            )
            stripe(light, x + 0.012, x + 0.069, () => u - 0.013, 0.032, 0.056, 3)
          }
        } else {
          stripe(light, ox + 0.039, ex - 0.036, (t) => h(t) + 0.031 - 0.027 * (1 - t) ** 6, 0.015, 0.052)
          for (let k = 0; k < (sports ? 5 : 3); k++) {
            const x = ox + 0.111 + k * (sports ? 0.054 : 0.078),
              u = h((x - ox) / (ex - ox))
            line(
              light,
              [
                [x, u - 0.025],
                [x + 0.023, u + 0.009],
              ],
              0.049,
              0.01,
            )
          }
        }
        if (!hyper) {
          const top = i === 0 ? 0.374 : muscle ? 0.44 : sports ? 0.341 : 0.397
          if (s > 0)
            recess(
              [
                [-0.427, top - 0.004],
                [0, top],
                [0.427, top - 0.004],
                [0.526, 0.195],
                [0.399, 0.174],
                [-0.399, 0.174],
                [-0.526, 0.195],
              ],
              tire,
              shade,
              0.017,
              0.145,
              0.021,
            )
          for (let k = 0; k < 4; k++)
            stripe(black, 0, 0.412, (t) => 0.192 + ((top - 0.228) * k) / 3 + 0.003 * t, 0.009, 0.028)
        }
        const ventTop = muscle ? 0.462 : low ? 0.343 : i === 1 ? 0.444 : 0.487
        const ventStart = hyper ? 0.302 : 0.512
        recess(
          [
            [ventStart, ventTop - 0.036],
            [endWidth - 0.098, ventTop],
            [endWidth - 0.049, 0.233],
            [endWidth - 0.14, 0.182],
            [ventStart + 0.078, 0.212],
          ],
          tire,
          black,
          0.016,
          0.155,
          0.018,
        )
        for (let j = 1; j <= 3; j++)
          stripe(
            shade,
            ventStart + 0.068,
            endWidth - 0.121,
            (t) => 0.224 + ((ventTop - 0.253) * j) / 4 + 0.012 * t,
            0.012,
            0.034,
          )
        b.add(beam, new T.PlaneGeometry(0.783, 0.293), s * 0.592, y, -2.312, 0, Math.PI)
      }
    }
  }
  // A small twin-fin insignia, with separate registration frames on both ends.
  for (const s of [-1, 1])
    b.box(chrome, s * 0.021, tail - 0.164, 2.282, 0.025, 0.067, 0.01, 0.004, 0, 0, -0.44)
  b.box(black, 0, plateHeight, 2.264, 0.472, 0.192, 0.04, 0.014)
  b.add(plate, new T.PlaneGeometry(0.446, 0.173), 0, plateHeight, 2.287)
  if (!low) {
    b.box(black, 0, 0.287, -2.298, 0.406, 0.146, 0.024, 0.011)
    b.add(plate, new T.PlaneGeometry(0.389, 0.13), 0, 0.287, -2.312, 0, Math.PI)
  }
  if (!hyper) {
    const rise = sports ? 0.472 : muscle ? 0.332 : i === 1 ? 0.309 : 0.19
    b.add(
      chrome,
      new T.SphereGeometry(1, 12, 8).scale(0.038, 0.009, 0.046),
      0,
      nose + 0.013 + rise * 0.063,
      -2.221,
      -rise,
    )
    b.add(
      shade,
      new T.SphereGeometry(1, 12, 8).scale(0.031, 0.008, 0.038),
      0,
      nose + 0.018 + rise * 0.063,
      -2.221,
      -rise,
    )
  }
  // Street lip, drift wing, integrated sports ducktail or active-style aerofoil.
  const wing = i === 1 || hyper
  const depth = wing ? 0.226 : 0.123
  const height = wing ? (i === 1 ? 1.089 : 1.021) : tail + 0.043
  const span = wing ? 0.92 : muscle ? 0.865 : 0.79
  if (wing)
    for (const s of [-1, 1]) {
      b.bar(black, [s * 0.461, tail, 1.94], [s * 0.521, height, 2.107], 0.025)
      if (i === 1) b.box(carbon, s * 0.919, height, 2.085, 0.021, 0.166, 0.287, 0.009, -0.196)
    }
  b.strip(
    wing || i === 0 ? carbon : paint,
    series(30, (t) => {
      const f = t * 2 - 1,
        x = f * span,
        y = height - (wing ? 0.002 : 0.049) * f * f,
        z = (wing ? 2.091 : 2.184) - (wing ? 0.071 : 0.145) * f * f
      return [
        [x, y - 0.052, z - depth * 0.62],
        [x, y - 0.007, z - depth * 0.28],
        [x, y + 0.018, z + depth * 0.47],
        [x, y - 0.006, z + depth * 0.45],
        [x, y - 0.052, z - depth * 0.62],
      ]
    }),
  )
}
