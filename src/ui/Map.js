import { events } from '../gameplay/Race.js'
import { landmarks } from '../gameplay/Save.js'
import { district, districts, sceneryZone, grid, gap, clamp, parkingLot } from '../world/Layout.js'

const cyan = '#28e5ff',
  pink = '#ff3f95',
  ink = '#050c1c',
  ring = Math.PI * 2
// The five city districts, then the three rural belts of the western side.
const blocks = ['#16253c', '#292c3b', '#103036', '#113349', '#1e2747', '#1d3226', '#16301f']
const labelPositions = [
  [0, -245],
  [1120, -560],
  [-1130, -405],
  [0, 1220],
  [0, -1380],
]

function roads(c, x, z, r, full) {
  const near = full ? -1600 : Math.max(grid(x - r) - 160, -1600),
    far = full ? 1600 : Math.min(grid(x + r) + 160, 1600)
  const top = full ? -1600 : Math.max(grid(z - r) - 160, -1600),
    bottom = full ? 1600 : Math.min(grid(z + r) + 160, 1600)
  c.fillStyle = '#0a1b31'
  c.fillRect(-1760, -1760, 3520, 3520)
  c.fillStyle = '#0e2142'
  c.fillRect(-1760, 1120, 3520, 640)
  c.lineWidth = 1.2
  c.strokeStyle = '#5594b323'
  c.beginPath()
  for (let k = -1760; k <= 1760; k += 80) {
    c.moveTo(k, -1760)
    c.lineTo(k, 1760)
    c.moveTo(-1760, k)
    c.lineTo(1760, k)
  }
  c.stroke()
  for (let a = near; a < far; a += 160)
    for (let b = top; b < bottom && b < 1120; b += 160) {
      const k = sceneryZone(a + 80, b + 80),
        lake = a === 320 && (b === 160 || b === 320)
      c.fillStyle = lake ? '#104973' : blocks[k]
      c.fillRect(a + 13, b + 13, 134, 134)
      if (lake || (a === 0 && b === -160)) continue
      if (a === -160 && b === 160) {
        // Covered parking to the west, open ramp from the main avenue to the east.
        c.fillStyle = '#415873'
        c.fillRect(-144, 176, 83, 128)
        c.fillStyle = '#63849a'
        c.fillRect(-61, 176, 45, 128)
        c.fillRect(-118, 236, 118, 8)
        continue
      }
      if (a === -160 && b === -160) {
        c.fillStyle = '#478873'
        c.fillRect(-54, -93, 30, 54)
        continue
      }
      c.fillStyle = k === 2 ? '#29796740' : '#8bb3ee17'
      const w = 38 + ((Math.abs(a * 3 + b * 7) / 160) % 4) * 14,
        d = 33 + ((Math.abs(a * 7 + b * 2) / 160) % 5) * 12
      c.fillRect(a + 23, b + 23, w, d)
      c.fillRect(a + 29 + w, b + 23, 108 - w, 114)
      c.fillRect(a + 23, b + 29 + d, w, 108 - d)
    }
  for (const express of [false, true]) {
    c.beginPath()
    for (let a = near; a <= far; a += 160)
      if ((Math.abs(a) === 640) === express) {
        c.moveTo(a, -1600)
        c.lineTo(a, 1600)
      }
    for (let b = top; b <= bottom; b += 160)
      if ((Math.abs(b) === 640) === express) {
        c.moveTo(-1600, b)
        c.lineTo(1600, b)
      }
    c.strokeStyle = express ? '#829cbd' : full ? '#425675' : '#526684'
    c.lineWidth = full ? (express ? 26 : 13) : 22
    c.stroke()
    if (!full || express) {
      c.strokeStyle = '#162541'
      c.lineWidth = full ? 8 : 2
      c.stroke()
    }
  }
}

// Connect two positions along the grid, using a shared street if possible.
// This keeps the plotted waypoint route out of blocks and over the bridges.
function followStreets(via, x, z, tx, tz) {
  const vertical = gap(x) <= gap(z),
    endV = gap(tx) <= gap(tz)
  const a = vertical ? grid(x) : x,
    b = vertical ? z : grid(z)
  const ex = endV ? grid(tx) : tx,
    ez = endV ? tz : grid(tz)
  via(a, b)
  if (vertical !== endV) via(vertical ? a : ex, vertical ? ez : b)
  else if (vertical && a !== ex) {
    const cross = grid((b + ez) / 2)
    via(a, cross)
    via(ex, cross)
  } else if (!vertical && b !== ez) {
    const cross = grid((a + ex) / 2)
    via(cross, b)
    via(cross, ez)
  }
  via(ex, ez)
  via(tx, tz)
}

// Draw and navigate the same route, even where the garage blocks a direct approach.
export function directions({ x, z }, [tx, tz]) {
  const route = []
  let distance = 0, next, px = x, pz = z
  function via(u, v) {
    if (px === u && pz === v) return
    const point = [u, v]
    route.push(point)
    distance += Math.hypot(u - px, v - pz)
    if (!next && Math.hypot(u - x, v - z) > 14) next = point
    px = u
    pz = v
  }
  const fromLot = parkingLot(x, z), toLot = parkingLot(tx, tz)
  if (fromLot) {
    // Between rows of pillars, head east to the ramp. A car in the destination
    // aisle can go directly to its parking spot.
    const aisle = z < 185 ? 180 : Math.min(293, 197 + 24 * Math.floor((z - 185) / 24))
    if (!toLot || (x < -64 && Math.abs(aisle - tz) > 10)) {
      via(x, aisle)
      via(toLot ? -45 : 0, aisle)
    }
  }
  if (toLot) {
    if (fromLot || (x <= 0 && x >= -16 && Math.abs(z - tz) <= 14)) via(px, tz)
    else followStreets(via, px, pz, 0, tz)
    via(tx, tz)
  } else followStreets(via, px, pz, tx, tz)
  return { route, distance, next: next ?? [tx, tz] }
}

// Event icons near the player shift aside so both markers remain readable.
// Use that same offset when mapping a pointer back into street coordinates.
function shifted(s, x, z) {
  return Math.hypot(s.x - x, s.z - z) < 168
}
export function mapTarget(canvas, g, clientX, clientY) {
  const rect = canvas.getBoundingClientRect()
  const x = clamp(((clientX - rect.left) / rect.width - 0.5) * 3520, -1600, 1600)
  const z = clamp(((clientY - rect.top) / rect.height - 0.5) * 3520, -1600, 1600)
  for (let i = 0; i < events.length && i <= g.player.wins.length + 1; i++) {
    const [u, v] = events[i].points[0],
      offset = shifted(g.focus ?? g.s, u, v)
    if (Math.hypot(u - x + (offset ? 144 : 0), v - z + (offset ? 64 : 0)) <= 72) return [u, v]
  }
  for (const i of g.player.found) {
    const pt = landmarks[i]
    if (pt && Math.hypot(pt[0] - x, pt[1] - z) < 64) return pt.slice(0, 2)
  }
  return gap(x) < gap(z) ? [grid(x), z] : [x, grid(z)]
}
function circle(c, x, y, r, fill, stroke = ink, w = 3) {
  c.beginPath()
  c.arc(x, y, r, 0, ring)
  c.fillStyle = fill
  c.fill()
  c.lineWidth = w
  c.strokeStyle = stroke
  c.stroke()
}
function marker(c, x, y, size, yaw, color) {
  c.save()
  c.translate(x, y)
  c.rotate(yaw)
  c.beginPath()
  c.moveTo(0, -size)
  c.lineTo(0.77 * size, 0.8 * size)
  c.lineTo(0, 0.45 * size)
  c.lineTo(-0.77 * size, 0.8 * size)
  c.closePath()
  c.strokeStyle = ink
  c.lineWidth = 5
  c.stroke()
  c.fillStyle = color
  c.fill()
  c.restore()
}
function text(c, label, x, y, size, color = '#eafaff') {
  c.font = '800 ' + size + 'px Body, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.strokeStyle = ink
  c.lineWidth = 6
  c.strokeText(label, x, y)
  c.fillStyle = color
  c.fillText(label, x, y)
}
function star(c, x, y) {
  c.beginPath()
  for (let j = 0; j < 10; j++) {
    const a = (j * ring) / 10,
      r = j % 2 ? 7 : 16
    c.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r)
  }
  c.closePath()
  c.lineWidth = 5
  c.strokeStyle = ink
  c.stroke()
  c.fillStyle = '#ffcf66'
  c.fill()
}

export function drawMap(canvas, g, full = false, guidance) {
  const c = canvas.getContext('2d'),
    mid = canvas.width / 2,
    { player, race, waypoint } = g,
    s = g.focus ?? g.s
  const x = full ? 0 : s.x,
    z = full ? 0 : s.z,
    angle = full ? 0 : -(s.view ?? s.yaw),
    r = full ? 1760 : 185,
    scale = mid / r
  const target = race ? race.point : waypoint
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.fillStyle = ink
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.translate(mid, mid)
  c.rotate(angle)
  c.scale(scale, scale)
  c.translate(-x, -z)
  roads(c, x, z, r * 1.42, full)
  if (target) {
    c.beginPath()
    c.moveTo(s.x, s.z)
    if (race) {
      const points = race.event.points
      for (let i = race.next; i < points.length; i++) c.lineTo(...points[i])
      if (race.lap < race.event.laps) for (let i = 1; i < race.next; i++) c.lineTo(...points[i])
    } else {
      const { route } = guidance ?? directions(s, target)
      for (const pt of route) c.lineTo(...pt)
    }
    c.strokeStyle = '#003656'
    c.lineWidth = full ? 40 : 12
    c.stroke()
    c.strokeStyle = cyan
    c.lineWidth = full ? 22 : 7
    c.stroke()
  }
  const pos = (u, v) => [
    (u - x) * scale * Math.cos(angle) - (v - z) * scale * Math.sin(angle),
    (v - z) * scale * Math.cos(angle) + (u - x) * scale * Math.sin(angle),
  ]
  c.setTransform(1, 0, 0, 1, mid, mid)
  if (full) {
    for (const [u, v] of labelPositions) text(c, districts[district(u, v)], ...pos(u, v), 21, '#cee7fa')
    text(c, 'N', 0, 28 - mid, 18)
    marker(c, 0, 11 - mid, 7, 0, cyan)
  } else {
    const north = mid - 23
    text(c, 'N', Math.sin(angle) * north, -Math.cos(angle) * north, 25)
  }
  for (const i of player.found) {
    const pt = landmarks[i]
    if (pt) star(c, ...pos(pt[0], pt[1]))
  }
  const [px, py] = pos(s.x, s.z)
  if (!race)
    for (let i = 0; i < events.length && i <= player.wins.length + 1; i++) {
      let [u, v] = pos(...events[i].points[0])
      const done = player.wins.includes(i)
      if (full ? shifted(s, ...events[i].points[0]) : Math.hypot(px - u, py - v) < 42) {
        if (!full) continue
        c.beginPath()
        c.moveTo(u, v)
        c.lineTo(u + 36, v + 16)
        c.strokeStyle = pink
        c.lineWidth = 2
        c.stroke()
        u += 36
        v += 16
      }
      circle(c, u, v, full ? 16 : 13, pink, done ? '#ffcf66' : ink, done ? 4 : 3)
      c.font = '800 20px Body, sans-serif'
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      c.fillStyle = '#fff'
      c.fillText(i + 1, u, v)
    }
  if (race)
    for (const rival of race.rivals)
      marker(c, ...pos(rival.x, rival.z), full ? 8 : 13, rival.yaw + angle, pink)
  if (target) {
    const [u, v] = pos(...target)
    circle(c, u, v, 13, ink, cyan, 4)
    circle(c, u, v, 5, '#fff')
  }
  if (g.walker) {
    const [cx, cy] = pos(g.s.x, g.s.z)
    const d = Math.hypot(cx - px, cy - py)
    if (d > 1) {
      const k = Math.max(full ? 36 : 43, Math.min(d, mid - 20)) / d
      const u = px + (cx - px) * k, v = py + (cy - py) * k
      circle(c, u, v, 15, '#79f3c7')
      text(c, 'P', u, v, 20)
    }
  }
  circle(c, px, py, full ? 17 : 24, '#13c5ff4a', cyan, 2)
  marker(c, px, py, full ? 16 : 23, s.yaw + angle, '#fff')
  c.restore()
}
