import test from 'node:test'
import assert from 'node:assert/strict'
import { load, profile, save, settings } from '../src/gameplay/Save.js'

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
