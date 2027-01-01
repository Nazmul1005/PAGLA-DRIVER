import test from 'node:test'
import assert from 'node:assert/strict'
import { load, profile, save, settings, travel } from '../src/gameplay/Save.js'
import { MAP_RADIUS } from '../src/world/CityPlan.js'

const current = 'pagla-driver.1'
const legacy = 'shuto-eden.1'

function storage(t, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
}

test('Touch devices start with lighter graphics while retaining saved preferences and progress', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia')
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'matchMedia', original)
    else delete globalThis.matchMedia
  })
  assert.equal(settings().quality, 0)
  assert.equal(settings().shadows, false)
  assert.equal(settings().reflections, false)
  const player = { ...profile(), started: true, credits: 7500 }
  storage(t, { getItem: () => JSON.stringify({ player, opt: { quality: 2, shadows: true, reflections: true } }) })
  const restored = load()
  assert.deepEqual(restored.player, player)
  assert.equal(restored.opt.quality, 2)
  assert.equal(restored.opt.shadows, true)
  assert.equal(restored.opt.reflections, true)
})

test('Existing progress and preferences move to PAGLA DRIVER on the next save', (t) => {
  const player = {
    ...profile(),
    started: true,
    division: 'sylhet',
    place: [640, 1360, 0],
    visits: { dhaka: { place: [-4, 80, 0], found: [0] } },
    index: 1,
    owned: [0, 1],
    wins: [0],
    credits: 4100,
  }
  player.level[1] = 2
  const opt = { volume: 0, weather: 3, shadows: false, keys: { gas: 'KeyI' } }
  const original = JSON.stringify({ player, opt })
  const slots = new Map([[legacy, original]])
  storage(t, { getItem: (key) => slots.get(key) ?? null, setItem: (key, data) => slots.set(key, data) })
  const game = load()
  assert.deepEqual(game.player, player)
  assert.deepEqual(game.opt, { ...settings(), ...opt, keys: { ...settings().keys, ...opt.keys } })
  assert.equal(slots.has(current), false)
  game.player.credits += 650
  assert.equal(save(game), true)
  assert.deepEqual(JSON.parse(slots.get(current)), game)
  assert.equal(slots.get(legacy), original)
  assert.deepEqual(load(), game)
})

test('Menu music has an independent saved level and defaults on for old profiles', (t) => {
  let value = JSON.stringify({ opt: { volume: 0.4 } })
  storage(t, { getItem: () => value, setItem: (_, data) => { value = data } })
  const game = load()
  assert.ok(game.opt.music > 0)
  for (const level of [0, 0.35, 1]) {
    game.opt.music = level
    assert.ok(save(game))
    assert.equal(load().opt.music, level)
    assert.equal(load().opt.volume, 0.4)
  }
})

test('Mobile clarity preferences persist and old saves receive automatic device tuning', (t) => {
  let value = JSON.stringify({ player: { credits: 7000 }, opt: { quality: 0, scale: 1 } })
  storage(t, { getItem: () => value, setItem: (_, data) => { value = data } })
  const game = load()
  assert.equal(game.opt.clarity, 0)
  assert.equal(game.player.credits, 7000)
  for (const clarity of [1, 2, 0]) {
    game.opt.clarity = clarity
    assert.ok(save(game))
    assert.equal(load().opt.clarity, clarity)
  }
  value = JSON.stringify({ opt: { clarity: 99 } })
  assert.equal(load().opt.clarity, 0)
})

test('An existing PAGLA DRIVER slot takes precedence even when unreadable', (t) => {
  const reads = []
  let value = JSON.stringify({ player: { credits: 3250 }, opt: { cam: 2 } })
  storage(t, {
    getItem(key) {
      reads.push(key)
      return key === current ? value : JSON.stringify({ player: { credits: 9000 } })
    },
  })
  const game = load()
  assert.equal(game.player.credits, 3250)
  assert.equal(game.opt.cam, 2)
  value = ''
  assert.deepEqual(load(), { player: profile(), opt: settings() })
  assert.deepEqual(reads, [current, current])
})

test('Blocked browser storage leaves the game playable with default settings', (t) => {
  function blocked() {
    throw new Error('Storage blocked')
  }
  storage(t, { getItem: blocked, setItem: blocked })
  const game = load()
  assert.deepEqual(game, { player: profile(), opt: settings() })
  assert.equal(save(game), false)
})

test('Out-of-range settings and conflicting bindings leave the rest of a save intact', (t) => {
  const player = { ...profile(), started: true, credits: 12345, index: 1, owned: [0, 1], found: [4] }
  player.level[1] = 3
  const opt = {
    quality: 7, resolution: -1, scale: 30, shadows: null, reflections: false, hour: 43, weather: 99,
    volume: 0, music: 1.1, previousVolume: 0.6, mouse: '1', cam: -1, fov: 0, keys: { gas: 'KeyS' },
  }
  storage(t, { getItem: () => JSON.stringify({ player, opt }) })
  assert.deepEqual(load(), { player, opt: { ...settings(), reflections: false, volume: 0, previousVolume: 0.6 } })
})

test('Only valid records, cars and in-bounds city stops are restored', (t) => {
  const record = {
    division: 'dhaka', place: [0, -MAP_RADIUS, 1], found: [1, 1, 99, null, '0', 6],
    visits: { sylhet: { place: [99999, 0, 0], found: [1, -1, 5] }, unknown: {} },
    index: 4, owned: [1, 1, -2, 30], level: [5, 2], colors: [4, '#fed001'],
    wins: [1, 0, 1, 8], best: { 0: 31, 1: 'bad', 8: -1 },
  }
  storage(t, { getItem: () => JSON.stringify({ player: record }) })
  const { player } = load()
  assert.deepEqual(player.place, profile().place)
  assert.deepEqual(player.found, [1, 6])
  assert.deepEqual(player.owned, [0, 1])
  assert.equal(player.index, 0)
  assert.deepEqual(player.level, [0, 2, 0, 0, 0])
  assert.equal(player.colors[1], '#fed001')
  assert.deepEqual(player.wins, [1, 0])
  assert.deepEqual(player.best, { 0: 31 })
  assert.deepEqual(Object.keys(player.visits), ['sylhet'])
  travel(player, 'sylhet')
  assert.deepEqual(player.place, profile().place)
  assert.deepEqual(player.found, [1, 5])
  record.place = [-3120, -2080, 1]
  assert.deepEqual(load().player.place, record.place)
})
