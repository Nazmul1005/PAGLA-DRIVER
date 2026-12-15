import * as T from 'three'

const tau = Math.PI * 2
const graphite = 0x1c2027
const silver = 0xd7dce3

// Spoke stations run outwards. Each specifies radius and face depth in mm,
// then the sweep angle and half-width in degrees. All wheels roll at 346 mm.
const designs = [
  {
    // Padma S1 • bifurcated forged Y
    lip: 262,
    count: 5,
    face: 0xcbd0d6,
    trunk: [
      [60, 112, 0, 19],
      [88, 127, 0, 13],
      [123, 138, 0, 9],
    ],
    fork: [
      [113, 136, 4.9, 4.9],
      [139, 141, 6.8, 4],
      [190, 143, 11, 3.1],
      [255, 135, 16, 3.3],
    ],
  },
  {
    // Meghna GT • deep polished lip and five swept graphite spokes
    lip: 250,
    count: 5,
    face: 0x464c55,
    trunk: [
      [57, 114, 0, 23],
      [99, 131, 1, 14],
      [153, 139, 6, 7.8],
      [205, 132, 14, 6.2],
      [242, 128, 20, 7.5],
    ],
  },
  {
    // Surma R • sculpted star with a scalloped trailing edge
    lip: 270,
    count: 5,
    face: 0xe7e3d8,
    trunk: [
      [56, 112, 0, 23],
      [88, 129, 0, 16],
      [131, 139, -3, 9],
      [188, 143, -4, 5],
      [234, 139, -1, 4],
      [263, 134, 2, 7.4],
    ],
  },
  {
    // Jamuna V8 • wide shoulders, machined ridges and a recessed centre
    lip: 246,
    count: 5,
    face: 0x737a81,
    trunk: [
      [58, 115, 0, 23],
      [103, 132, 0, 16],
      [144, 142, 0, 10],
      [196, 142, 0, 9],
      [237, 136, 0, 12],
    ],
  },
  {
    // Teesta X • directional blades with a bright leading edge
    lip: 274,
    count: 9,
    face: 0x363e4b,
    trunk: [
      [55, 115, 0, 14],
      [101, 131, 2, 9],
      [168, 143, 8, 5.5],
      [216, 142, 16, 5.4],
      [265, 135, 25, 9.5],
    ],
  },
]

// Rotating parts share the axle's local X axis. The fixed brake caliper on
// the knuckle ends at 111 mm, behind the inner surface of every spoke.
export function buildWheel(rim, side, index, { tire, chrome, black }, batch) {
  const { lip, count, face, trunk, fork } = designs[index]
  const wheel = batch(rim)
  const axis = (side * Math.PI) / 2
  const xyz = (x, radius, a) => [
    (side * x) / 1000,
    (radius * Math.cos(a)) / 1000,
    (radius * Math.sin(a)) / 1000,
  ]
  const section = (profile) => profile.map(([r, x]) => new T.Vector2(r / 1000, x / 1000))

  // Two metal finishes and rubber keep a wheel to three draw calls. Vertex
  // colors let polished cuts and darker cast surfaces occupy the same mesh.
  function finish(base, roughness, metalness) {
    const m = base.clone()
    m.vertexColors = true
    m.color.setHex(0xffffff)
    m.roughness = roughness
    m.metalness = metalness
    return (color, geometry, ...transform) => {
      const tint = new T.Color(color)
      const rgb = new Float32Array(3 * geometry.attributes.position.count)
      for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
      geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
      wheel.add(m, geometry, ...transform)
    }
  }
  const polished = finish(chrome, 0.23, 0.78)
  const satin = finish(black, 0.48, 0.59)
  const turn = (coat, color, profile, segments = 44) =>
    coat(color, new T.LatheGeometry(section(profile), segments), 0, 0, 0, 0, 0, -axis)
  const disc = (coat, color, radius, x, sides = 24, r = 0, a = 0) =>
    coat(color, new T.CircleGeometry(radius / 1000, sides), ...xyz(x, r, a), 0, axis)

  // Rounded sidewall, bead protector and water channels cut into the tread.
  const channel = [39, 49, 32, 54, 28][index]
  const tread = section([
    [lip - 9, -116],
    [304, -127],
    [336, -116],
    [346, -96],
    [346, -channel - 6],
    [337, -channel],
    [346, -channel + 6],
    [346, channel - 6],
    [337, channel],
    [346, channel + 6],
    [346, 96],
    [340, 112],
    [328, 124],
    [307, 131],
    [lip + 8, 129],
    [lip + 4, 132],
    [lip - 3, 125],
  ])
  const rubber = tire.clone()
  rubber.vertexColors = true
  const carcass = new T.LatheGeometry(tread, 56)
  const { position } = carcass.attributes
  const shade = new Float32Array(3 * position.count)
  for (let i = 0; i < position.count; i++) {
    const row = i % tread.length
    const slot = Math.floor(i / tread.length) % 2 === 0
    const groove = row === 5 || row === 8
    const shoulder = row === 3 || row === 10 || row === 11
    if (slot && shoulder) {
      position.setX(i, position.getX(i) * 0.992)
      position.setZ(i, position.getZ(i) * 0.992)
    }
    const brightness = groove ? 0.06 : shoulder && slot ? 0.48 : row === 14 ? 0.56 : 1
    shade.fill(brightness, 3 * i, 3 * i + 3)
  }
  carcass.setAttribute('color', new T.BufferAttribute(shade, 3))
  wheel.add(rubber, carcass, 0, 0, 0, 0, 0, -axis)
  const deep = index === 1
  turn(polished, silver, [
    [lip - 2, 123],
    [lip + 2, 136],
    [lip - 1, 141],
    [lip - 6, 141],
    [lip - 10, deep ? 124 : 135],
  ])
  turn(satin, graphite, [
    [lip - 10, deep ? 124 : 135],
    [lip - 14, 117],
    [lip - 18, -116],
    [lip, -117],
  ])
  disc(satin, 0x0c0c0f, lip - 10, -113, 44)

  // Cross-drilled friction ring with concentric wear marks and a raised hat.
  turn(
    satin,
    0x5d5b5c,
    [
      [201, 52],
      [201, 71],
      [198, 73],
      [99, 73],
      [92, 77],
    ],
    36,
  )
  turn(
    polished,
    0x777778,
    [
      [198, 73.4],
      [195, 73.4],
    ],
    36,
  )
  turn(
    satin,
    0x404246,
    [
      [113, 73.4],
      [107, 73.4],
    ],
    36,
  )
  turn(
    satin,
    0x545252,
    [
      [169, 73.4],
      [167, 73.4],
    ],
    36,
  )
  disc(satin, 0x35393e, 96, 77, 32)
  for (let i = 0; i < 15; i++) {
    const angle = (i * tau) / 15
    for (let j = 0; j < 3; j++) disc(satin, 0x151518, 5, 74, 6, 132 + 24 * j, angle + j * 0.087)
  }

  // A loft lets each blade curve both around and away from the hub.
  // Separate strips preserve the normal breaks at the machined bevels.
  function spoke(angle, stations, direction = 1) {
    const rows = stations.map(([radius, x, sweep, half]) => {
      const point = (depth, offset) =>
        xyz(x - depth, radius, angle + ((sweep * direction + offset * half) * tau) / 360)
      const thickness = Math.min(17, x - 115 + Math.max(0, 127 - radius) * 0.32)
      return [
        point(thickness, -1),
        point(5, -1),
        point(1, -0.74),
        point(index === 3 ? 4 : 0, 0),
        point(1, 0.74),
        point(5, 1),
        point(thickness, 1),
      ]
    })
    function surface(coat, color, start, end) {
      const geometry = new T.BufferGeometry(),
        indices = [],
        n = end - start + 1
      const vertices = rows.flatMap((row) => row.slice(start, end + 1).flat())
      for (let i = 1; i < rows.length; i++) {
        for (let j = 1; j < n; j++) {
          const k = i * n + j
          indices.push(k - n - 1, k - 1, k, k, k - n, k - n - 1)
        }
      }
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geometry.setIndex(side === 1 ? indices : indices.reverse())
      geometry.computeVertexNormals()
      coat(color, geometry)
    }
    surface(satin, graphite, 0, 1)
    surface(polished, index === 1 ? 0x747a82 : silver, 1, 2)
    surface(polished, face, 2, 4)
    surface(polished, index === 4 ? graphite : silver, 4, 5)
    surface(satin, graphite, 5, 6)
  }
  for (let i = 0; i < count; i++) {
    const angle = (i * tau) / count
    spoke(angle, trunk)
    if (fork) {
      spoke(angle, fork)
      spoke(angle, fork, -1)
    }
  }
  turn(
    satin,
    graphite,
    [
      [71, 75],
      [70, 107],
      [60, 115],
      [28, 115],
    ],
    28,
  )
  turn(
    polished,
    silver,
    [
      [32, 114],
      [31, 120],
      [26, 121],
    ],
    24,
  )
  if (index === 4) {
    disc(polished, 0xb9a57b, 29, 122, 6)
    disc(satin, graphite, 16, 123, 16)
  } else {
    disc(satin, graphite, 27, 121)
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) * tau) / 5
      disc(satin, 0x08090c, 12, 116, 10, 46, a)
      polished(silver, new T.CylinderGeometry(0.008, 0.008, 0.008, 6), ...xyz(119, 46, a), 0, 0, axis)
    }
  }
  wheel.finish()
}
