// Render the world atlas and report the average colour of each tile, so a
// ground surface can be checked without launching the game.
// Usage: node scripts/probe-atlas.mjs
import { createCanvas } from 'canvas'
import { cityAtlas } from '../src/world/Atlas.js'
import { ground, village } from '../src/world/Village.js'

const canvas = createCanvas(2048, 3072)
const c = canvas.getContext('2d')
cityAtlas(() => 0.5)

function sample(name, [x, y, w, h]) {
  const d = c.getImageData(x + 16, y + 16, w - 32, h - 32).data
  let r = 0,
    g = 0,
    b = 0,
    n = 0
  for (let i = 0; i < d.length; i += 4) {
    r += d[i]
    g += d[i + 1]
    b += d[i + 2]
    n++
  }
  console.log(
    name.padEnd(16),
    'rgb(' + Math.round(r / n) + ',' + Math.round(g / n) + ',' + Math.round(b / n) + ')',
  )
}

for (const [name, tile] of Object.entries(ground)) sample('ground.' + name, tile)
for (const [name, tile] of Object.entries(village)) sample('village.' + name, tile)
