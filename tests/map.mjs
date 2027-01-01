import test from 'node:test'
import assert from 'node:assert/strict'
import { directions, drawMap, mapTarget } from '../src/ui/Map.js'
import { district } from '../src/world/Layout.js'
import { city, divisions, selectCity, streetOpen, metropolis } from '../src/world/Bangladesh.js'
import { MAP_RADIUS } from '../src/world/CityPlan.js'

test('Map icons resolve to actual destinations and arbitrary clicks resolve to roads', () => {
  const g = { player: { wins: [], found: [1] }, s: { x: 4, z: 80 }, mapView: { x: 0, z: 0, r: 1760 } }
  const canvas = { getBoundingClientRect: () => ({ left: 40, top: 20, width: 440, height: 440 }) }
  assert.deepEqual(mapTarget(canvas, g, 278, 258), [0, 80])
  assert.deepEqual(mapTarget(canvas, g, 245, 270), [-118, 240])
  g.player.found = []
  for (const view of [undefined, { x: 2700, z: -2200, r: 1100 }]) {
    g.mapView = view
    for (let i = 0; i < 160; i++) {
      const [x, z] = mapTarget(canvas, g, 40 + i * 2.75, 20 + ((i * 13) % 440))
      assert(Math.max(Math.abs(x), Math.abs(z)) <= MAP_RADIUS)
      assert(metropolis().nearest(x, z).distance < 1e-6)
    }
  }
})

test('World map labels match each district after switching divisions', (t) => {
  const original = city.id
  t.after(() => selectCity(original))
  const labels = []
  const context = new Proxy(
    { fillText: (name, x, y) => labels.push({ name, x, y }) },
    { get: (target, key) => target[key] ?? (() => {}) },
  )
  const canvas = { width: 880, height: 880, getContext: () => context }
  const game = { player: { wins: [], found: [] }, s: { x: -4, z: 80, yaw: 0 } }
  for (const division of divisions) {
    selectCity(division.id)
    labels.length = 0
    drawMap(canvas, game, true)
    const names = labels.filter(({ name }) => typeof name === 'string' && name !== 'N')
    assert.deepEqual(names.map(({ name }) => name).sort(), [...division.districts].sort(), division.name)
    for (const { name, x, y } of names) {
      const worldScale = MAP_RADIUS * 2 / canvas.width
      assert.equal(name, division.districts[district(x * worldScale, y * worldScale)])
    }
  }
})

test('All 840 streets in each city are connected, including every river deck', (t) => {
  const original = city.id
  t.after(() => selectCity(original))
  for (const division of divisions) {
    selectCity(division.id)
    let links = 0
    for (let x = -1760; x <= 1760; x += 160)
      for (let z = -1760; z <= 1760; z += 160)
        for (const alongX of [true, false]) {
          const open = streetOpen(x, z, alongX)
          assert.equal(open, Math.max(Math.abs(x), Math.abs(z)) <= 1600 && (alongX ? x : z) < 1600)
          if (open) links++
        }
    assert.equal(links, 840, division.name)
  }
})

test('World map and minimap route garage visits through the open ramp in both directions', () => {
  const context = new Proxy({
    beginPath() { this.path = [] },
    moveTo(x, z) { this.path.push([x, z]) },
    lineTo(x, z) { this.path.push([x, z]) },
    stroke() { if (this.strokeStyle === '#003656') this.route = this.path },
  }, { get: (target, key) => target[key] ?? (() => {}) })
  const canvas = { width: 880, height: 880, getContext: () => context }
  for (const full of [true, false]) {
    for (const [start, waypoint] of [[[-160, 240], [-118, 240]], [[-118, 240], [-160, 240]]]) {
      const [x, z] = start
      drawMap(canvas, { player: { wins: [], found: [1] }, s: { x, z, yaw: 0 }, waypoint }, full)
      assert.deepEqual(context.route.at(-1), waypoint)
      assert(context.route.some(([u, v]) => u === 0 && Math.abs(v - 240) <= 5))
      for (let i = 1; i < context.route.length; i++) {
        const [a, b] = context.route[i - 1], [u, v] = context.route[i]
        assert(a === u || b === v)
        if (b > 176 && b < 304) assert((a < -144) === (u < -144), 'crossed west wall')
        if (a > -144 && a < -16) assert(b > 176 && b < 304 && v > 176 && v < 304)
      }
    }
  }
})

test('Compass and remaining distance use the detour around the parking walls', () => {
  const target = [-118, 240]
  const outside = directions({ x: -160, z: 240 }, target)
  assert.deepEqual(outside.next, [-160, 320])
  assert.equal(outside.distance, 80 + 160 + 80 + 118)
  for (const x of [-12, -30, -60, -100]) {
    const inside = directions({ x, z: 240 }, target)
    assert.deepEqual(inside.next, target)
    assert.equal(inside.distance, x + 118)
  }
  const exit = directions({ x: -118, z: 240 }, [-160, 240])
  assert.equal(exit.next[0], 0)
  assert(exit.distance > 400)
})
