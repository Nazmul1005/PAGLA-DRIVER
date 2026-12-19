// The ground surfaces of the rural belts. The city atlas carries the paved
// street and the paved verge; these tiles carry everything the player drives
// on once the city thins out.
//
// Every tile is painted at 256 pixels and is addressed the same way as the
// city tiles, so a ground quad costs the same as any other surface and the
// whole world still travels in one texture.
//
//   0,2560     meadow turf
//   256,2560   ploughed crop field
//   512,2560   forest floor
//   768,2560   dry stubble field
//   1024,2560  dry earth shoulder
//   1280,2560  paddy bund
const { PI } = Math

export const ground = {
  turf: [0, 2560, 256, 256],
  crop: [256, 2560, 256, 256],
  litter: [512, 2560, 256, 256],
  stubble: [768, 2560, 256, 256],
  earth: [1024, 2560, 256, 256],
  bund: [1280, 2560, 256, 256],
}

// Paint the ground band of the atlas. Each surface is built from many small
// marks rather than a flat fill, so the ground still reads as a surface when
// the sun rakes across it and when the camera drops to bumper height.
//
// The surfaces repeat across the world, so every mark has to wrap around the
// edges of its cell. A mark that runs off one side is painted again on the
// opposite side, which makes the cell tile without a visible seam.
export function paintGround(c, random, cell, rect, dot, shade) {
  const SIZE = 256
  // The marks that cross an edge are repeated on the far side of the cell.
  // The margin is the widest reach any mark has, so nothing is cut off.
  const MARGIN = 40

  // Paint a mark and repeat it across every edge it is close enough to
  // cross, so the cell tiles seamlessly.
  function wrapped(x, y, radius, paint) {
    const xs = [x]
    const ys = [y]
    if (x < MARGIN) xs.push(x + SIZE)
    if (x > SIZE - MARGIN) xs.push(x - SIZE)
    if (y < MARGIN) ys.push(y + SIZE)
    if (y > SIZE - MARGIN) ys.push(y - SIZE)
    for (const px of xs)
      for (const py of ys) {
        if (px < -MARGIN || px > SIZE + MARGIN || py < -MARGIN || py > SIZE + MARGIN) continue
        c.save()
        c.translate(px - x, py - y)
        paint()
        c.restore()
      }
  }

  // A blade of grass, drawn as a short tapered stroke.
  function blade(x, y, h, tilt, tint) {
    c.strokeStyle = tint
    c.lineWidth = 1 + random() * 0.8
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + tilt * h * 0.4, y - h * 0.6, x + tilt * h, y - h)
    c.stroke()
  }

  // Meadow turf. Blades of several greens stand over a darker soil, and the
  // tufts clump the way grass grows around the wetter hollows.
  function turf() {
    rect(shade(0, 0, 0, 256, '#3f5527', '#4e6a2c', '#3a4d22'), 0, 0, 256, 256)
    // Broad patches of drier and wetter growth.
    for (let i = 0; i < 46; i++) {
      const x = random() * 256,
        y = random() * 256,
        r = 16 + random() * 44,
        tint = random() > 0.5 ? '#6b8a35' : '#2f4420'
      wrapped(x, y, r, () => rect(tint, x - r, y - r * 0.6, r * 2, r * 1.2))
    }
    // A thousand blades, clumped around the bare patches.
    const greens = ['#6f8f36', '#5c7a2c', '#83a444', '#4c6a26', '#8fae52', '#3c5620']
    for (let i = 0; i < 2600; i++) {
      const x = random() * 256,
        y = random() * 256,
        h = 2 + random() * 5.5,
        tilt = (random() - 0.5) * 1.3,
        tint = greens[Math.floor(random() * greens.length)]
      wrapped(x, y, h + 6, () => blade(x, y, h, tilt, tint))
    }
    // Seed heads catch the light.
    for (let i = 0; i < 160; i++) {
      const x = random() * 256,
        y = random() * 256,
        r = 0.7 + random() * 0.9,
        tint = random() > 0.5 ? '#c3c87a' : '#a8b463'
      wrapped(x, y, r + 5, () => dot(tint, x, y - 4, r))
    }
    // Bare soil where the ground wears through.
    for (let i = 0; i < 26; i++) {
      const x = random() * 256,
        y = random() * 256,
        w = 6 + random() * 22,
        h = 4 + random() * 12
      wrapped(x, y, w + 12, () => rect('#6b5c3f2e', x, y, w, h))
    }
  }

  // A ploughed crop field. Parallel furrows run across the plot, each with a
  // crown of turned earth and a crop row standing in the furrow.
  function crop() {
    rect(shade(0, 0, 0, 256, '#4a3a26', '#5c4830', '#3e3020'), 0, 0, 256, 256)
    // The furrows. Each one is a raised ridge with a shadowed trough beside
    // it, so the sun rakes across the plot and picks the rows out.
    for (let row = 0; row < 8; row++) {
      const y = row * 32
      rect(shade(0, y, 0, y + 26, '#00000000', '#1e150c66', '#00000000'), 0, y, 256, 26)
      rect('#6b5439', 0, y + 8, 256, 12)
      rect('#7a6041', 0, y + 8, 256, 3)
      rect('#332617', 0, y + 20, 256, 4)
      // Clods of turned earth scattered along the crown.
      for (let i = 0; i < 44; i++) {
        const x = random() * 256,
          cy = y + 8 + random() * 12,
          r = 1.4 + random() * 3.2,
          tint = random() > 0.5 ? '#7d6344' : '#3c2e1d'
        wrapped(x, cy, r + 4, () => dot(tint, x, cy, r))
      }
    }
    // The crop itself, standing in rows.
    const cropGreens = ['#7d9b3a', '#6b8a30', '#8faa46', '#5c7a28']
    for (let row = 0; row < 8; row++) {
      const y = row * 32 + 14
      for (let x = 0; x < 256; x += 2 + random() * 2.6) {
        const h = 4 + random() * 6,
          bend = (random() - 0.5) * 3,
          tilt = (random() - 0.5) * 5,
          tint = cropGreens[Math.floor(random() * cropGreens.length)]
        wrapped(x, y, h + 6, () => {
          c.strokeStyle = tint
          c.lineWidth = 0.8 + random() * 0.9
          c.beginPath()
          c.moveTo(x, y + 3)
          c.quadraticCurveTo(x + bend, y - h * 0.5, x + tilt, y - h)
          c.stroke()
        })
      }
    }
  }

  // Forest floor. Dry leaf litter lies over dark humus, and the leaves are
  // each a different brown so the ground does not read as one flat colour.
  function litter() {
    rect(shade(0, 0, 0, 256, '#2d2418', '#3a2f1f', '#241d13'), 0, 0, 256, 256)
    // Damp hollows where the canopy keeps the rain off the ground.
    for (let i = 0; i < 30; i++) {
      const x = random() * 256,
        y = random() * 256,
        r = 18 + random() * 46,
        tint = random() > 0.5 ? '#1e1a122e' : '#4c3d2530'
      wrapped(x, y, r, () => rect(tint, x - r, y - r * 0.5, r * 2, r))
    }
    // Thousands of fallen leaves, each with its own colour and curl. The
    // leaves are small, because a leaf that reads as a boulder at ground
    // level breaks the scale of everything around it.
    const leaves = ['#7a5c31', '#8d6c3a', '#6a4f2a', '#9b7842', '#5e4626', '#a5834a', '#4a3720']
    for (let i = 0; i < 6000; i++) {
      const x = random() * 256,
        y = random() * 256,
        s = 1.1 + random() * 2.2,
        squash = 0.35 + random() * 0.45,
        spin = random() * PI,
        tint = leaves[Math.floor(random() * leaves.length)]
      wrapped(x, y, s + 4, () => {
        c.fillStyle = tint
        c.beginPath()
        c.ellipse(x, y, s, s * squash, spin, 0, 2 * PI)
        c.fill()
      })
    }
    // Twigs and the dark gaps between the leaves.
    for (let i = 0; i < 260; i++) {
      const x = random() * 256,
        y = random() * 256,
        len = 3 + random() * 9,
        dx = (random() - 0.5) * len,
        dy = (random() - 0.5) * len * 0.5,
        tint = random() > 0.5 ? '#4a3a24' : '#5c4a2e'
      wrapped(x, y, len + 4, () => {
        c.strokeStyle = tint
        c.lineWidth = 0.6 + random() * 0.7
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + dx, y + dy)
        c.stroke()
      })
    }
    // Low green growth in the clearings.
    for (let i = 0; i < 520; i++) {
      const x = random() * 256,
        y = random() * 256,
        h = 2 + random() * 4,
        tilt = (random() - 0.5) * 1.2
      wrapped(x, y, h + 6, () => blade(x, y, h, tilt, '#3f5a2a'))
    }
  }

  // A field of cut stubble. The stalks stand in rows over pale dry ground,
  // and the trodden tracks run across the plot.
  function stubble() {
    rect(shade(0, 0, 0, 256, '#a8935f', '#bda76f', '#97854f'), 0, 0, 256, 256)
    // The stubble rows.
    for (let i = 0; i < 3400; i++) {
      const x = random() * 256,
        y = random() * 256,
        len = 1.6 + random() * 3.4,
        dx = (random() - 0.5) * 1.6,
        tint = random() > 0.5 ? '#cbb87e' : '#8c7a4c'
      wrapped(x, y, len + 4, () => {
        c.strokeStyle = tint
        c.lineWidth = 0.7 + random() * 0.6
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + dx, y - len)
        c.stroke()
      })
    }
    // The straw lies flat where the harvest has been gathered.
    for (let i = 0; i < 420; i++) {
      const x = random() * 256,
        y = random() * 256,
        len = 3 + random() * 9,
        dy = (random() - 0.5) * 2,
        tint = '#c9b477'
      wrapped(x, y, len + 4, () => {
        c.strokeStyle = tint
        c.lineWidth = 0.6
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + len, y + dy)
        c.stroke()
      })
    }
    // Bare earth showing through.
    for (let i = 0; i < 34; i++) {
      const x = random() * 256,
        y = random() * 256,
        w = 8 + random() * 26,
        h = 5 + random() * 16
      wrapped(x, y, w + 12, () => rect('#7a67402e', x, y, w, h))
    }
    // Weeds at the edge of the plot.
    for (let i = 0; i < 320; i++) {
      const x = random() * 256,
        y = random() * 256,
        h = 2 + random() * 3.6,
        tilt = (random() - 0.5) * 1.2
      wrapped(x, y, h + 6, () => blade(x, y, h, tilt, '#5c6f30'))
    }
  }

  // Dry earth of the roadside shoulder. Dusty, rutted and stony.
  function earth() {
    rect(shade(0, 0, 0, 256, '#8d7a5c', '#a08c6b', '#7b6a4f'), 0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      const x = random() * 256,
        y = random() * 256,
        r = 0.5 + random() * 2.4,
        tint = random() > 0.5 ? '#b3a082' : '#6b5c45'
      wrapped(x, y, r + 3, () => dot(tint, x, y, r))
    }
    // Gravel and small stones.
    for (let i = 0; i < 260; i++) {
      const x = random() * 256,
        y = random() * 256,
        r = 1.2 + random() * 2.6,
        tint = random() > 0.5 ? '#9a9384' : '#57503f'
      wrapped(x, y, r + 3, () => dot(tint, x, y, r))
    }
    // Wheel ruts worn into the dust.
    for (const x of [70, 186])
      rect(shade(x - 13, 0, x + 13, 0, '#00000000', '#6a5c4555', '#00000000'), x - 13, 0, 26, 256)
  }

  // The earthen bund that separates two paddy plots. Grass grows along the
  // crown and the side walls are bare where the water has washed them.
  function bund() {
    rect(shade(0, 0, 0, 256, '#6a6144', '#7d7452', '#57503a'), 0, 0, 256, 256)
    // The crown of the bund, brighter where it catches the sun.
    rect(shade(0, 60, 0, 196, '#00000000', '#948a61', '#00000000'), 0, 60, 256, 136)
    // The sides fall away into shadow.
    rect(shade(0, 0, 0, 60, '#3a3423', '#00000000'), 0, 0, 256, 60)
    rect(shade(0, 196, 0, 256, '#00000000', '#332e1f'), 0, 196, 256, 60)
    // Grass along the crown.
    const greens = ['#6d8a38', '#58742c', '#7d9a44']
    for (let i = 0; i < 700; i++) {
      const x = random() * 256,
        y = 60 + random() * 136,
        h = 3 + random() * 9,
        tilt = (random() - 0.5) * 1.2,
        tint = greens[Math.floor(random() * greens.length)]
      wrapped(x, y, h + 6, () => blade(x, y, h, tilt, tint))
    }
    // Small stones in the bare side.
    for (let i = 0; i < 160; i++) {
      const x = random() * 256
      const y = random() > 0.5 ? random() * 60 : 196 + random() * 60
      const r = 1 + random() * 2
      wrapped(x, y, r + 3, () => dot('#8d8677', x, y, r))
    }
  }

  cell(ground.turf[0], ground.turf[1], 256, 256, turf)
  cell(ground.crop[0], ground.crop[1], 256, 256, crop)
  cell(ground.litter[0], ground.litter[1], 256, 256, litter)
  cell(ground.stubble[0], ground.stubble[1], 256, 256, stubble)
  cell(ground.earth[0], ground.earth[1], 256, 256, earth)
  cell(ground.bund[0], ground.bund[1], 256, 256, bund)
}
