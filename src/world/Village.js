const { PI } = Math

// The village paints into a band of its own below the city atlas, so the
// whole world still travels in one texture and no city tile is overwritten.
// Each region is 256 pixels and is addressed the same way as the city tiles.
//
// Layout inside the atlas:
//   0,2048     brick house wall
//   256,2048   tin roof wall
//   512,2048   concrete house wall
//   768,2048   mud and plaster wall
//   1024,2048  rice paddy
//   1280,2048  dirt path
//   1536,2048  pond water
//   0,2304     banana plant
//   256,2304   palm tree
//   512,2304   bamboo stand
export const village = {
  brick: [0, 2048, 256, 256],
  tin: [256, 2048, 256, 256],
  concrete: [512, 2048, 256, 256],
  mud: [768, 2048, 256, 256],
  paddy: [1024, 2048, 256, 256],
  path: [1280, 2048, 256, 256],
  pond: [1536, 2048, 256, 256],
  // Tropical foliage painted into the row below the village walls.
  banana: [0, 2304, 256, 256],
  palm: [256, 2304, 256, 256],
  bamboo: [512, 2304, 256, 256],
}

// Paint a villager's house wall. Brick courses, corrugated sheets, rendered
// concrete and mud plaster each need their own surface.
export function paintVillage(c, random, cell, rect, dot, shade) {
  function wall(tint, mortar, course) {
    rect(tint, 0, 0, 256, 256)
    const rows = 256 / course
    for (let r = 0; r < rows; r++) {
      const y = r * course
      // Every course sits in its own band of mortar.
      rect(mortar, 0, y, 256, 1.6)
      // A running bond, offset by half a brick on the alternate courses.
      const offset = r % 2 ? course * 1.5 : 0
      for (let x = -course * 2; x < 256 + course * 2; x += course * 3) {
        rect(mortar, x + offset, y, 1.6, course)
        // Each brick carries its own fired colour.
        rect(random() > 0.5 ? '#ffffff0d' : '#0000000f', x + offset + 1.6, y + 1.6, course * 3 - 3, course - 3)
      }
    }
  }
  function tinSheets(tint, rib) {
    rect(tint, 0, 0, 256, 256)
    // Corrugated iron runs in vertical ribs with a bright top edge.
    for (let x = 0; x < 256; x += 16) {
      rect(shade(x, 0, x + 16, 0, '#00000038', '#ffffff2e', '#00000030'), x, 0, 16, 256)
      rect(rib, x + 14, 0, 2, 256)
    }
    // Galvanised sheet dulls unevenly. Streaks of rain wash the zinc away
    // and leave the sheet a shade warmer where it runs.
    for (let i = 0; i < 70; i++) {
      const x = random() * 256,
        y = random() * 256
      rect(random() > 0.5 ? '#c8bda621' : '#6f6a5f1c', x, y, 1.5 + random() * 3, 24 + random() * 120)
    }
    // Rust blooms where the sheet has weathered, and they gather along the
    // seams and the low edge.
    for (let i = 0; i < 190; i++) {
      const x = random() * 256,
        y = random() * 256
      dot(random() > 0.5 ? '#8f4d1c4a' : '#5c301c38', x, y, 2 + random() * 8)
    }
    // The lowest edge of the sheet corrodes fastest.
    for (let x = 0; x < 256; x += 3)
      if (random() > 0.45) dot('#7a3f1857', x, 246 + random() * 10, 2 + random() * 5)
    // Bolts and the washers that hold the sheets down.
    for (let x = 8; x < 256; x += 16)
      for (const y of [12, 128, 244]) {
        dot('#5a554b', x, y, 2.4)
        dot('#8f8a7d', x - 0.6, y - 0.6, 1.3)
      }
    // Old paint, flaking off in patches.
    for (let i = 0; i < 14; i++) {
      const x = random() * 256,
        y = random() * 256
      rect(random() > 0.5 ? '#2f5a5c30' : '#6b3a2a28', x, y, 8 + random() * 30, 6 + random() * 22)
    }
  }
  function rendered(tint, stain) {
    rect(tint, 0, 0, 256, 256)
    // Plaster is flat but mottled, with damp staining rising from the base.
    for (let i = 0; i < 900; i++)
      rect(random() > 0.5 ? '#ffffff0a' : '#0000000a', random() * 256, random() * 256, 3 + random() * 9, 2 + random() * 6)
    rect(shade(0, 150, 0, 256, '#00000000', stain), 0, 150, 256, 106)
    // Hairline cracks run down from the top edge.
    for (let i = 0; i < 7; i++) {
      let x = random() * 256,
        y = 0
      c.strokeStyle = '#00000024'
      c.lineWidth = 0.7 + random()
      c.beginPath()
      c.moveTo(x, y)
      while (y < 256) {
        x += (random() - 0.5) * 7
        y += 8 + random() * 14
        c.lineTo(x, y)
      }
      c.stroke()
    }
  }
  function paddy() {
    // Standing water with rows of young rice.
    rect(shade(0, 0, 0, 256, '#5d6b3c', '#93a05c', '#4c5c36'), 0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      const x = random() * 256,
        y = random() * 256
      dot(random() > 0.6 ? '#c3cc86' : '#7e8f4e', x, y, 1 + random() * 2.4)
    }
    // The bunds between the plots show as darker wet lines.
    for (let y = 0; y < 256; y += 64) rect('#3f4c2c66', 0, y, 256, 3)
    for (let x = 0; x < 256; x += 86) rect('#3f4c2c55', x, 0, 2.5, 256)
    // Sky reflected in the standing water.
    for (let i = 0; i < 26; i++) rect('#cfe0e02b', random() * 256, random() * 256, 14 + random() * 30, 1.4)
  }
  function path() {
    // A dry dirt track with wheel ruts and loose stones.
    rect(shade(0, 0, 0, 256, '#9c8562', '#b39a75', '#8a7454'), 0, 0, 256, 256)
    for (let i = 0; i < 2200; i++) {
      const x = random() * 256,
        y = random() * 256
      dot(random() > 0.5 ? '#cbb691' : '#6d5c42', x, y, 0.6 + random() * 2.6)
    }
    // Two darker ruts where the carts run.
    for (const x of [78, 172]) {
      rect(shade(x - 16, 0, x + 16, 0, '#00000000', '#5d4c3480', '#00000000'), x - 16, 0, 32, 256)
    }
    // Dry straw and small stones along the verge.
    for (let i = 0; i < 140; i++)
      rect('#c9b4895c', random() * 256, random() * 256, 1 + random() * 7, 1)
  }
  function pond() {
    // Pond water reads dark and still, with weed at the margins.
    rect(shade(0, 0, 0, 256, '#26332f', '#31423a', '#1d2825'), 0, 0, 256, 256)
    for (let i = 0; i < 420; i++) {
      const x = random() * 256,
        y = random() * 256
      dot('#6f8a6a35', x, y, 1.5 + random() * 4)
    }
    // A band of floating weed around the edge.
    for (let i = 0; i < 220; i++) {
      const edge = random()
      const x = edge < 0.5 ? random() * 30 : 226 + random() * 30
      const y = random() * 256
      dot('#4e6b3a8a', x, y, 2 + random() * 5)
    }
    for (let i = 0; i < 40; i++) rect('#9fc0c42b', random() * 256, random() * 256, 8 + random() * 26, 1.2)
  }

  cell(village.brick[0], village.brick[1], 256, 256, () => wall('#a1614a', '#c9b3a4', 21))
  cell(village.tin[0], village.tin[1], 256, 256, () => tinSheets('#9a9689', '#c6c1b2'))
  cell(village.concrete[0], village.concrete[1], 256, 256, () => rendered('#c2bcae', '#7d766a'))
  cell(village.mud[0], village.mud[1], 256, 256, () => {
    rendered('#c9a97c', '#8a6f4c')
    // A band of exposed brick where the plaster has fallen away.
    for (let i = 0; i < 8; i++)
      rect('#a1614a', random() * 210, 150 + random() * 80, 20 + random() * 46, 10 + random() * 26)
  })
  cell(village.paddy[0], village.paddy[1], 256, 256, paddy)
  cell(village.path[0], village.path[1], 256, 256, path)
  cell(village.pond[0], village.pond[1], 256, 256, pond)

  // Tropical foliage, painted into the tree row that the city leaves free.
  function bananaPlant() {
    // A short trunk with broad torn leaves fanning out.
    rect(shade(128, 0, 128, 256, '#6f7a3c', '#8b9455', '#5d6833'), 112, 120, 32, 136)
    for (let j = 0; j < 9; j++) {
      const a = -PI / 2 + (j - 4) * 0.34 + (random() - 0.5) * 0.12
      const len = 74 + random() * 54
      c.strokeStyle = j % 2 ? '#4e7a35' : '#3f6b2c'
      c.lineWidth = 9 - Math.abs(j - 4) * 0.9
      c.beginPath()
      c.moveTo(128, 126)
      c.quadraticCurveTo(128 + Math.cos(a) * len * 0.6, 126 + Math.sin(a) * len * 0.6, 128 + Math.cos(a) * len, 126 + Math.sin(a) * len + 26)
      c.stroke()
      // The leaf blade is split by the wind along its length.
      c.strokeStyle = '#a8c47a'
      c.lineWidth = 1.4
      for (let k = 3; k < len; k += 7) {
        const t = k / len
        const x = 128 + Math.cos(a) * len * t,
          y = 126 + Math.sin(a) * len * t + 26 * t * t
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + Math.sin(a) * 7, y - 5)
        c.stroke()
      }
    }
    // A bunch of green bananas.
    c.fillStyle = '#7d9433'
    for (let j = 0; j < 5; j++) {
      c.beginPath()
      c.ellipse(120 + j * 5, 148 + j * 4, 4, 10, 0.4, 0, 2 * PI)
      c.fill()
    }
  }
  function palmTree() {
    // A slender curved trunk under a crown of fronds.
    c.strokeStyle = '#8a7355'
    c.lineWidth = 11
    c.beginPath()
    c.moveTo(128, 256)
    c.quadraticCurveTo(138, 176, 124, 116)
    c.stroke()
    // A shadowed edge down one side of the trunk gives it roundness.
    c.strokeStyle = '#6b573e'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(133, 256)
    c.quadraticCurveTo(143, 176, 129, 116)
    c.stroke()
    // The scars left by the fallen fronds.
    c.strokeStyle = '#5b4a35'
    c.lineWidth = 1.6
    for (let i = 0; i < 22; i++) {
      const t = i / 22
      const x = 128 + 10 * Math.sin(t * 2.1),
        y = 256 - t * 140
      c.beginPath()
      c.moveTo(x - 6, y)
      c.lineTo(x + 6, y - 2)
      c.stroke()
    }
    // A full crown of fronds, each carrying its own leaflets.
    for (let j = 0; j < 15; j++) {
      const a = (j / 15) * 2 * PI + random() * 0.24
      const len = 92 + random() * 40
      const droop = 0.55 + random() * 0.3
      // The crown is olive rather than emerald, and each frond is a little
      // drier than the last.
      c.strokeStyle = ['#3c5f31', '#496b34', '#58763a', '#678043'][j % 4]
      c.lineWidth = 7
      c.beginPath()
      c.moveTo(124, 116)
      c.quadraticCurveTo(
        124 + Math.cos(a) * len * 0.55,
        116 + Math.sin(a) * len * 0.4,
        124 + Math.cos(a) * len,
        116 + Math.sin(a) * len * droop + len * 0.3,
      )
      c.stroke()
      // Pinnate leaflets hang off both sides of each frond.
      c.strokeStyle = ['#43652f', '#517038', '#5f7b41', '#6d8749'][j % 4]
      c.lineWidth = 1.8
      for (let k = 6; k < len; k += 7) {
        const t = k / len
        const x = 124 + Math.cos(a) * len * t,
          y = 116 + Math.sin(a) * len * t * 0.7 + len * 0.3 * t * t
        const spread = Math.sin(t * PI) * 13
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + Math.sin(a) * spread, y + spread * 0.72)
        c.moveTo(x, y)
        c.lineTo(x - Math.sin(a) * spread, y + spread * 0.72)
        c.stroke()
      }
    }
    // A cluster of coconuts under the crown.
    for (const [dx, dy] of [[-11, 124], [8, 128], [0, 137]])
      dot('#6d5334', 124 + dx, dy, 8)
  }
  function bambooStand() {
    // Slender culms with narrow leaves, crowded together.
    for (let j = 0; j < 11; j++) {
      const x = 30 + j * 19 + random() * 8,
        top = 30 + random() * 70
      c.strokeStyle = ['#6f8f3c', '#84a349', '#5e7d33'][j % 3]
      c.lineWidth = 5 + random() * 2
      c.beginPath()
      c.moveTo(x, 256)
      c.quadraticCurveTo(x + (random() - 0.5) * 12, 140, x + (random() - 0.5) * 18, top)
      c.stroke()
      // The nodes where each segment meets.
      c.strokeStyle = '#455c26'
      c.lineWidth = 1.6
      for (let k = top; k < 256; k += 34) {
        const t = (256 - k) / (256 - top)
        c.beginPath()
        c.moveTo(x - 4, k)
        c.lineTo(x + 4, k)
        c.stroke()
      }
      // A spray of narrow leaves near the top.
      c.strokeStyle = '#4e7a2f'
      c.lineWidth = 2
      for (let k = 0; k < 12; k++) {
        const a = -PI / 2 + (random() - 0.5) * 2.1
        const len = 16 + random() * 20
        const yy = top + random() * 46
        c.beginPath()
        c.moveTo(x, yy)
        c.quadraticCurveTo(x + Math.cos(a) * len * 0.6, yy + Math.sin(a) * len * 0.6, x + Math.cos(a) * len, yy + Math.sin(a) * len)
        c.stroke()
      }
    }
  }
  cell(village.banana[0], village.banana[1], 256, 256, bananaPlant)
  cell(village.palm[0], village.palm[1], 256, 256, palmTree)
  cell(village.bamboo[0], village.bamboo[1], 256, 256, bambooStand)
}
