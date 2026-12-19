import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { divisions, selectCity, city } from '../src/world/Bangladesh.js'
import { tune, cars } from '../src/vehicles/Cars.js'
import { events, Race } from '../src/gameplay/Race.js'
import { Physics, step } from '../src/vehicles/Physics.js'
import { Obstacles, clamp, gap, surface } from '../src/world/Layout.js'

// Run the production generators once with the game's Three.js alias. Only the
// canvas used for painting textures is stubbed. No browser or GPU is required.
async function generateWorld(id = city.id) {
  const {
    outputFiles: [bundle],
  } = await build({
    stdin: {
      resolveDir: fileURLToPath(new URL('../src/world/', import.meta.url)),
      contents:
        "export {selectCity} from './Bangladesh.js'; export {Scene} from 'three'; export {Roads} from './Roads.js'; export {City} from './City.js'",
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'Generators',
    plugins: [
      {
        name: 'three',
        setup(b) {
          b.onResolve({ filter: /^three$/ }, () => ({
            path: fileURLToPath(import.meta.resolve('three/webgpu')),
          }))
        },
      },
    ],
  })
  const ctx = new Proxy({ data: [] }, { get: (target, key) => target[key] ?? (() => ctx) })
  const document = { createElement: () => ({ getContext: () => ctx }) }
  const { Scene, City, Roads, selectCity } = Function('document', bundle.text + ';return Generators')(document)
  selectCity(id)
  const scene = new Scene(),
    world = new Obstacles()
  for (const Generator of [City, Roads]) {
    let boxes = 0
    new Generator(scene, (...args) => {
      boxes++
      world.add(...args)
    })
    assert(boxes > 0, Generator.name + ' registered no obstacles')
  }
  return world
}
const world = await generateWorld()

// A lookahead controller aims along the current road and slows at bends.
function controls(s, race, digital) {
  const { event, index: idx } = race
  const [x, z] = race.point,
    segment = race.path[race.next - 1]
  const distance = Math.hypot(x - s.x, z - s.z)
  const offset = Math.max(0, distance - clamp(s.speed * 0.4, 8, 20))
  const tx = x - segment.dx * offset,
    tz = z - segment.dz * offset
  const diff = Math.atan2(tx - s.x, s.z - tz) - s.yaw
  const error = Math.atan2(Math.sin(diff), Math.cos(diff)),
    angle = Math.abs(error)
  const turn = clamp((error - 0.13 * s.omega) * 2.1, -1, 1)
  const corner = segment.corner
    ? Math.sqrt((event.target ? 190 : 100) + 15 * Math.max(0, distance - 15))
    : 100
  const max = idx === 0 ? 33 : 62
  const speed = Math.min(max, corner, angle > 0.38 ? 10 : angle > 0.16 ? 17 : max)
  const gas = clamp((speed - s.speed) * 0.7, -1, 1)
  const hand = event.target > 0 && angle > 0.27 && angle < 0.99 && Math.abs(s.side) < 3.05
  if (digital)
    return {
      gas: Number(gas > 0.15),
      stop: Number(gas < -0.4),
      turn: Math.abs(turn) > 0.08 ? Math.sign(turn) : 0,
      hand,
    }
  return { gas: Math.max(0, gas), stop: Math.max(-gas, 0), turn, hand }
}

for (const [idx, event] of events.entries())
  for (const wet of [0, 1])
    for (const digital of [false, true]) {
      const conditions =
        (wet ? 'saturated' : 'dry') + ' roads, ' + (digital ? 'digital' : 'analog') + ' inputs'
      test(event.name + ' can be won in the starter car on ' + conditions, () => {
        const s = new Physics(),
          race = new Race(idx, s)
        let input
        for (let i = 0; i < 120 * 550 && !race.finished; i++) {
          if (race.time >= 0) {
            // Hold each keyboard state for ten physics ticks (83 ms).
            if (!digital || !input || i % 10 === 0) input = controls(s, race, digital)
          }
          race.tick(s, step, input, world, wet)
          if (input) {
            assert.equal(s.impact, 0, 'collision approaching gate ' + race.next)
            // The car must stay on the carriageway. The paved width follows
            // the street, so the country lanes are held to their own width.
            assert(surface(s.x, s.z) === 1, 'car left road')
          }
        }
        assert(race.finished && race.won)
        assert.equal(race.reward, event.reward)
        assert.equal(race.lap, event.laps)
        assert.equal(race.next, event.points.length - 1)
        assert(race.score >= event.target)
        assert(race.time > 0)
      })
    }

test('Countdown, skipped checkpoints, recovery and timeout', () => {
  const s = new Physics(),
    race = new Race(2, s)
  ;[s.x, s.z] = race.point
  for (let i = 0; i < 359; i++) race.tick(s, step)
  assert.equal(race.next, 1)
  race.tick(s, step)
  assert.equal(race.next, 2)
  ;[s.x, s.z] = race.event.points.at(-1)
  race.tick(s, step)
  assert.equal(race.next, 2)
  race.recover(s)
  assert.deepEqual([s.x, s.z], race.event.points[1])
  for (let i = 0; i < 120 * (race.event.limit + 1); i++) race.tick(s, step)
  assert(race.finished && !race.won)
  assert.equal(race.reward, 0)
})

test('AI can win, and finished races freeze', () => {
  const s = new Physics(),
    race = new Race(0, s)
  for (let i = 0; i < 120 * 120; i++) race.tick(s, step)
  assert.equal(race.position, 4)
  for (const [x, z] of race.event.points.slice(1)) {
    s.reset(x, z)
    race.tick(s, step)
  }
  assert(race.finished && !race.won)
  const finalTime = race.time
  race.tick(s, step)
  assert.equal(race.time, finalTime)
})

test('Handbrake without sideways motion does not earn drift points', () => {
  const s = new Physics(),
    race = new Race(3, s)
  s.speed = 35
  s.slip = 1
  for (let i = 0; i < 120 * 10; i++) race.tick(s, step)
  assert.equal(race.score, 0)
})

// Opt in to the longer sweep across all presets, using the same controls as the starter tests.
if (process.env.PAGLA_RACE_SWEEP === '1')
  test('Every division, event, car and upgrade combination has a winning run', async (t) => {
    const original = city.id
    t.after(() => selectCity(original))
    let starts = 0, wins = 0, recoveries = 0
    for (const division of divisions) {
      selectCity(division.id)
      const world = await generateWorld()
      for (const [idx, event] of events.entries())
        for (const [car, model] of cars.entries())
          for (let level = 0; level <= 3; level++) {
            const previous = wins
            const label = [division.name, event.name, model.name, level].join(' / ')
            for (const digital of [true, false])
              for (const wet of [0, 1]) {
                const s = new Physics(tune(car, level)), race = new Race(idx, s)
                let input, stuck = 0, repairs = 0, clearUntil = 0
                starts++
                for (let i = 0; i < 120 * 550 && !race.finished; i++) {
                  if (race.time >= 0) {
                    if (!digital || !input || i % 10 === 0) input = controls(s, race, digital)
                  }
                  race.tick(s, step, input, world, wet)
                  if (input) {
                    if (i < clearUntil) assert.equal(s.impact, 0, label + ' impact on recovery')
                    // Use the player's recovery action after two seconds stuck against an obstacle.
                    stuck = s.damage > 0 && Math.abs(s.speed) < 1 && input.gas > 0.3 ? stuck + 1 : 0
                    if (stuck >= 240 && repairs < 8 && race.recover(s, world)) {
                      repairs++
                      recoveries++
                      clearUntil = i + 20
                      input = null
                      stuck = 0
                    }
                  }
                }
                assert(race.finished && Number.isFinite(s.speed + s.x + s.z + s.yaw), label)
                if (race.won) wins++
              }
            assert(wins > previous, label)
          }
    }
    t.diagnostic([starts + ' starts', wins + ' wins', recoveries + ' recoveries'].join(', '))
  })
