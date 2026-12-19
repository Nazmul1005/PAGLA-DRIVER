import { village as tiles } from './Village.js'
import { ground as groundTiles } from './Ground.js'

// The village builder fills the rural blocks of the map. It reuses the city's
// batch classes so the whole world still merges into a handful of meshes.
//
// A village block holds a cluster of houses around a dirt track, a paddy
// field, a pond and the tropical planting that grows around them. The
// buildings are cut from the same atlas as the city, so they cost no extra
// texture memory.

const { PI, sin, cos, abs, min, max, hypot } = Math

// Pick a wall and a roof for a house. Brick and tin are the common rural
// materials; concrete appears on the newer houses near the road.
const walls = [tiles.brick, tiles.brick, tiles.mud, tiles.concrete]
const roofs = [tiles.tin, tiles.tin, tiles.brick]

export function villageBlock({ far, near, trees, lit, solid, rng, rand, pick, x, z }) {
  const tint = 0xffffff

  // A house is a walled box with a pitched tin roof, a door and windows.
  // `face` points the doorway toward the track: 1 faces +Z, -1 faces -Z.
  function house(u, v, w, d, h, face, wall, roof, veranda) {
    // Plots are aligned to the street grid, so the house stays axis aligned.
    const point = (a, b) => [u + a, v + b]
    const box = (a, b, y, bw, bh, bd, tile, tintColor = tint, level = 1) => {
      const [X, Z] = point(a, b)
      far.box(X, y, Z, bw, bh, bd, 0xffffff, level, tile)
    }
    // The four walls carry the wall texture.
    box(0, face * d / 2, h / 2, w, h, 0.22, wall)
    box(0, -face * d / 2, h / 2, w, h, 0.22, wall)
    box(w / 2, 0, h / 2, 0.22, h, d, wall)
    box(-w / 2, 0, h / 2, 0.22, h, d, wall)
    // A low plinth keeps the walls from meeting the ground directly.
    box(0, 0, 0.16, w + 0.3, 0.32, d + 0.3, tiles.concrete, 0xd8d2c4)
    // A pitched roof, built from two sloping sheets and two gable ends.
    const ridge = h + min(w, d) * 0.34
    const rise = ridge - h,
      run = min(w, d) / 2
    const halfW = w / 2,
      halfD = d / 2
    // The ridge runs along the longer axis of the house.
    const alongZ = d >= w
    // Two sloping sheets, each a quad from the eave up to the ridge.
    for (const side of [-1, 1]) {
      const eave = alongZ
        ? [u + side * halfW, h, v - halfD]
        : [u - halfW, h, v + side * halfD]
      const ridgeA = alongZ ? [u, ridge, v - halfD] : [u - halfW, ridge, v]
      const ridgeB = alongZ ? [u, ridge, v + halfD] : [u + halfW, ridge, v]
      far.face(
        eave[0],
        eave[1],
        eave[2],
        ridgeA[0],
        ridgeA[1],
        ridgeA[2],
        ridgeB[0] - eave[0],
        ridgeB[1] - eave[1],
        ridgeB[2] - eave[2],
        roof,
        0xffffff,
        side > 0 ? 1.06 : 0.82,
      )
    }
    // The gable end under the ridge, closing the triangle at each side.
    for (const side of [-1, 1]) {
      const x0 = alongZ ? u + side * halfW : u,
        z0 = alongZ ? v : v + side * halfD
      const x1 = alongZ ? u + side * halfW : u + (alongZ ? 0 : w),
        z1 = alongZ ? v + d : v + side * halfD
      const mid = alongZ
        ? [(x0 + x1) / 2, h, (z0 + z1) / 2]
        : [(x0 + x1) / 2, h, (z0 + z1) / 2]
      far.face(
        x0,
        h,
        z0,
        mid[0],
        ridge,
        mid[2],
        x1 - x0,
        0,
        z1 - z0,
        wall,
        0xffffff,
        0.9,
      )
    }
    // A capping ridge beam along the top.
    far.box(u, ridge + 0.06, v, alongZ ? 0.26 : w + 0.3, 0.14, alongZ ? d + 0.3 : 0.26, 0xffffff, 0.78, roof)
    // A doorway and two barred windows on the front wall.
    const [DX, DZ] = point(0, face * (d / 2 + 0.14))
    far.box(DX, 1.02, DZ, 1.02, 2.04, 0.1, 0x4a3524, 0.5)
    for (const side of [-1, 1]) {
      const [WX, WZ] = point(side * w * 0.28, face * (d / 2 + 0.13))
      far.box(WX, 1.52, WZ, 0.86, 0.94, 0.09, 0x2b3a44, 0.6)
      // A shutter catches the light beside each opening.
      far.box(WX + side * 0.62, 1.5, WZ, 0.16, 0.98, 0.07, 0xffffff, 0.86, tiles.tin)
    }
    if (veranda) {
      // A covered porch with bamboo posts.
      const [PX, PZ] = point(0, face * (d / 2 + 1.35))
      far.box(PX, 2.6, PZ, w * 0.82, 0.14, 2.6, 0xffffff, 0.9, tiles.tin)
      for (const side of [-1, 1]) {
        const [BX, BZ] = point(side * w * 0.34, face * (d / 2 + 2.4))
        far.box(BX, 1.3, BZ, 0.16, 2.6, 0.16, 0x9c8a63, 0.8)
      }
    }
    solid(u, v, w, d, h)
    return { u, v, w, d, face }
  }

  // A boundary wall around the plot, with a gap for the gate.
  // `along` says which way the track runs, `face` which side the gate is on.
  function boundary(u, v, w, d, along, face) {
    const h = 1.55 + rand(-0.25, 0.45)
    const halfW = w / 2,
      halfD = d / 2
    // The walls that run parallel to the track.
    for (const side of [-1, 1]) {
      const Z = v + side * halfD
      if (!along && side === face) continue
      far.box(u, h / 2, Z, w, h, 0.24, 0xffffff, rand(0.82, 1.06), tiles.brick)
      far.box(u, h + 0.07, Z, w, 0.14, 0.34, 0xffffff, 1.02, tiles.concrete)
    }
    // The walls that close the ends of the plot.
    for (const side of [-1, 1]) {
      const X = u + side * halfW
      if (along && side === face) continue
      far.box(X, h / 2, v, 0.24, h, d, 0xffffff, rand(0.82, 1.06), tiles.brick)
      far.box(X, h + 0.07, v, 0.34, 0.14, d, 0xffffff, 1.02, tiles.concrete)
    }
    // A gate post beside the opening.
    if (!along || along) {
      const gx = along ? u : u + face * halfW
      const gz = along ? v + face * halfD : v
      far.box(gx, 1.1, gz, 0.22, 2.2, 0.22, 0xffffff, 0.92, tiles.concrete)
    }
  }

  // The dirt track that threads through the village.
  function track(u, v, w, d) {
    near.ground(u, v - d, w, d, 0.035, tiles.path, 0xffffff, 1, 9, 1)
  }

  // The bare earth of a homestead. The ground around a house is swept and
  // trampled, so it shows the earth rather than the meadow behind it.
  function yard(u, v, w, d) {
    near.ground(u - w / 2, v - d / 2, w, d, 0.028, groundTiles.earth, 0xffffff, 1, 9, 1.2)
  }

  // A paddy plot. The crop rows run with the plot.
  function paddy(u, v, w, d) {
    near.ground(u, v - d, w, d, 0.02, tiles.paddy, 0xffffff, 1, 10, 1)
    // Bunds divide the plot into beds.
    for (let i = 1; i < 4; i++) {
      const t = i / 4
      near.face(u + w * t, 0.06, v, u + w * t + 0.5, 0.06, v, 0, 0, -d, tiles.mud, 0xb8ad96, 0.92)
    }
  }

  // A pond with a muddy bank and reeds around the rim.
  function pond(u, v, r) {
    near.ground(u - r, v - r, r * 2, r * 2, 0.03, tiles.pond, 0xffffff, 1, 11, 1)
    // The bank is a ring of wet ground.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 2 * PI
      near.face(u + cos(a) * (r + 1.4), 0.045, v + sin(a) * (r + 1.4), u + cos(a + 0.39) * (r + 1.4), 0.045, v + sin(a + 0.39) * (r + 1.4), 0, 0, -0.9, tiles.mud, 0x9d9078, 0.9)
    }
    // Reeds stand in the shallows.
    for (let i = 0; i < 9; i++) {
      const a = rng() * 2 * PI
      trees.plant(u + cos(a) * r * 0.92, v + sin(a) * r * 0.92, rand(1.1, 1.9), 4, rng())
    }
  }

  // Farm animals. A cow or a goat stands in the shade near a house.
  function livestock(u, v) {
    const body = pick(3)
    const tintColor = [0xd8cdb8, 0x9c8163, 0xe4dcc8][body]
    const scale = body === 0 ? 1 : 0.62
    near.box(u, 0.62 * scale, v, 0.74 * scale, 0.78 * scale, 1.32 * scale, tintColor, rand(0.86, 1.04))
    // A head carried low, with ears.
    near.box(u, 0.86 * scale, v + 0.74 * scale, 0.42 * scale, 0.44 * scale, 0.56 * scale, tintColor, 0.92)
    near.box(u - 0.2 * scale, 0.98 * scale, v + 0.8 * scale, 0.16 * scale, 0.14 * scale, 0.2 * scale, tintColor, 0.8)
    near.box(u + 0.2 * scale, 0.98 * scale, v + 0.8 * scale, 0.16 * scale, 0.14 * scale, 0.2 * scale, tintColor, 0.8)
    // Legs.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        near.box(u + sx * 0.26 * scale, 0.22 * scale, v + sz * 0.48 * scale, 0.11 * scale, 0.44 * scale, 0.11 * scale, 0x4a3f31, 0.8)
    // A tail.
    near.box(u, 0.82 * scale, v - 0.68 * scale, 0.06 * scale, 0.5 * scale, 0.06 * scale, 0x4a3f31, 0.78)
  }

  // A market stall. The frame is bamboo, the roof is a sheet of tarpaulin
  // or cloth, and the goods sit on a plank table in front of it.
  function stall(u, v, face) {
    const w = 2.6,
      d = 1.9,
      h = 2.3
    // The bamboo frame: four legs and a ridge pole.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        near.box(u + sx * w * 0.5, h / 2, v + sz * d * 0.5, 0.09, h, 0.09, 0x9a8156, rand(0.82, 1.04))
    // The canopy, sagging between the poles.
    const cloth = [0xd8563c, 0x2f6f9e, 0xe0b23c, 0x3f8a5c][pick(4)]
    near.box(u, h + 0.06, v, w + 0.7, 0.12, d + 0.6, cloth, rand(0.9, 1.05))
    near.box(u, h - 0.04, v, w + 0.3, 0.1, d + 0.2, cloth, 0.88)
    // The table, with the day's goods stacked on it.
    near.box(u, 0.82, v + face * d * 0.5, w * 0.86, 0.09, d * 0.42, 0x8a6f4c, rand(0.88, 1.02))
    for (let i = 0; i < 4; i++)
      near.box(
        u + rand(-w * 0.3, w * 0.3),
        0.94 + rand(0, 0.14),
        v + face * d * 0.5 + rand(-0.2, 0.2),
        rand(0.2, 0.4),
        rand(0.12, 0.26),
        rand(0.2, 0.4),
        [0xc4622c, 0x7fa33a, 0xd8b03a, 0xb04a3c][pick(4)],
        rand(0.88, 1.05),
      )
  }

  // A cycle rickshaw parked at the side of the track. It has a covered
  // passenger seat at the back and the driver's seat in front.
  function rickshaw(u, v, face) {
    const tintColor = [0x2f6f9e, 0xc4622c, 0x3f8a5c, 0xb03a3a, 0xe0b23c][pick(5)]
    // The chassis.
    near.box(u, 0.52, v, 1.5, 0.16, 2.1, 0x3a3630, 0.9)
    // The three wheels.
    for (const [wx, wz] of [[0, -0.86], [-0.6, 0.66], [0.6, 0.66]])
      near.box(u + wx, 0.28, v + wz, 0.1, 0.56, 0.56, 0x24211d, 0.86)
    // The driver's seat and the handlebar.
    near.box(u, 0.78, v - face * 0.62, 0.62, 0.12, 0.42, 0x2a2723, 0.92)
    near.box(u, 0.94, v - face * 0.82, 0.7, 0.06, 0.07, 0x8d9299, 0.95)
    // The passenger cabin, with a canopy over it.
    near.box(u, 1.02, v + face * 0.5, 1.28, 0.62, 1.24, tintColor, rand(0.88, 1.05))
    near.box(u, 1.4, v + face * 0.5, 1.16, 0.14, 1.1, tintColor, 0.82)
    // The bench inside.
    near.box(u, 0.78, v + face * 0.5, 1.0, 0.12, 0.5, 0x4a4238, 0.9)
  }

  // A bicycle leaning against a wall.
  function bicycle(u, v, face) {
    for (const wz of [-0.52, 0.52])
      near.box(u, 0.32, v + wz, 0.06, 0.62, 0.62, 0x2b2825, 0.88)
    // The frame and the handlebar.
    near.box(u, 0.55, v, 0.06, 0.06, 1.04, 0x8a4a2c, 0.95)
    near.box(u, 0.68, v - face * 0.46, 0.06, 0.5, 0.06, 0x8a4a2c, 0.95)
    near.box(u, 0.92, v - face * 0.48, 0.5, 0.05, 0.05, 0x8d9299, 0.98)
    // The saddle.
    near.box(u, 0.86, v + face * 0.2, 0.2, 0.07, 0.3, 0x2b2825, 0.9)
  }

  // The layout: a track runs through the middle, houses line both sides, and
  // the fields and pond sit behind them.
  const along = rng() < 0.5
  const houses = []
  // A real settlement is a dense row of homesteads along the track, not a
  // handful of scattered sheds. The houses sit close enough together to
  // share a boundary wall and a courtyard.
  const count = 7 + pick(5)
  // The row has to fit inside the block, between the lanes that bound it.
  const reach = 62,
    stride = Math.min(rand(13, 19), (reach * 2) / Math.max(1, count - 1))
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * stride
    const side = i % 2 ? 1 : -1
    // The track runs along one axis; the houses sit either side of it and
    // turn their doors toward it.
    const u = x + (along ? offset : side * rand(17, 26)),
      v = z + (along ? side * rand(17, 26) : offset)
    const w = rand(7.5, 11.5),
      d = rand(6.5, 10),
      h = rand(3.1, 4.6)
    // The door faces back down the track.
    const face = along ? -side : -side
    const made = house(u, v, w, d, h, face, walls[pick(walls.length)], roofs[pick(roofs.length)], rng() < 0.42)
    houses.push(made)
    // The swept courtyard in front of the house. The ground is trodden bare
    // where the family walks, so it shows earth rather than the meadow.
    yard(u + (along ? 0 : side * 2.4), v + (along ? side * 2.4 : 0), w + 5.5, d + 5.5)
    // A boundary wall around the plot, with a gap facing the track.
    boundary(u, v, w + rand(3, 6), d + rand(3, 6), along, face)
    // A vegetable plot beside the house.
    if (rng() < 0.6)
      paddy(u + rand(-9, 9) + side * 7, v + rand(-9, 9), rand(5, 9), rand(4, 8))
  }
  // The track through the village.
  track(x - (along ? 34 : 0), z - (along ? 0 : 34), along ? 68 : 5.5, along ? 5.5 : 68)

  // A pond and a paddy field take up the rest of the block.
  if (rng() < 0.72) pond(x + rand(-34, 34), z + rand(-34, 34), rand(6, 11))
  if (rng() < 0.8) paddy(x + rand(-40, 40), z + rand(-40, 40), rand(16, 30), rand(14, 26))

  // Tropical planting: bananas by the houses, palms in the open, and bamboo
  // in dense clumps along the wet ground. Each clump holds a handful of
  // plants so the grove reads as scattered stands rather than a hedge.
  const clumps = 4 + pick(3)
  for (let c = 0; c < clumps; c++) {
    const cu = x + rand(-46, 46),
      cv = z + rand(-46, 46)
    // Keep the planting clear of the houses, the track and the open fields.
    let blocked = false
    for (const h of houses)
      if (abs(cu - h.u) < h.w / 2 + 7 && abs(cv - h.v) < h.d / 2 + 7) blocked = true
    if (abs(cu - x) < 9 || abs(cv - z) < 9) blocked = true
    if (blocked) continue
    // Each clump grows a single species. Bamboo is the rarest because it
    // needs the wettest ground.
    const kind = pick(10) < 4 ? 5 : pick(10) < 6 ? 6 : pick(10) < 8 ? 7 : 4
    const count = kind === 7 ? 1 + pick(2) : 1 + pick(2)
    for (let i = 0; i < count; i++) {
      const u = cu + rand(-3.5, 3.5),
        v = cv + rand(-3.5, 3.5)
      trees.plant(
        u,
        v,
        kind === 5 ? rand(3.2, 4.8) : kind === 6 ? rand(8, 13) : kind === 7 ? rand(5, 8) : rand(1.3, 2.8),
        kind,
        rng(),
      )
    }
  }

  // Livestock wander near the houses.
  for (const h of houses)
    if (rng() < 0.45) livestock(h.u + rand(-7, 7), h.v + rand(-7, 7))

  // The village market. A row of stalls stands beside the track, with the
  // rickshaws that brought the traders parked along the verge behind them.
  if (rng() < 0.62) {
    const along = rng() < 0.5
    const side = rng() < 0.5 ? 1 : -1
    const count = 2 + pick(4)
    for (let i = 0; i < count; i++) {
      const t = (i - (count - 1) / 2) * 4.2
      const su = along ? x + t : x + side * 5.4
      const sv = along ? z + side * 5.4 : z + t
      stall(su, sv, side)
      // A rickshaw or a bicycle drawn up behind the stall.
      if (rng() < 0.6) {
        const pu = along ? x + t + rand(-1, 1) : x + side * 8.6
        const pv = along ? z + side * 8.6 : z + t + rand(-1, 1)
        if (rng() < 0.55) rickshaw(pu, pv, side)
        else bicycle(pu, pv, side)
      }
    }
  } else {
    // Even a village without a market keeps a few two-wheelers at the side
    // of the track, so the lane is not bare.
    for (let i = 0; i < 3; i++) {
      const t = rand(-28, 28)
      const along = rng() < 0.5
      const pu = along ? x + t : x + (rng() < 0.5 ? 4.2 : -4.2)
      const pv = along ? z + (rng() < 0.5 ? 4.2 : -4.2) : z + t
      if (rng() < 0.5) rickshaw(pu, pv, 1)
      else bicycle(pu, pv, 1)
    }
  }
}
