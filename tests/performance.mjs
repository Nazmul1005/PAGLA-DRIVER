import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { FrameBudget, renderSize } from '../src/core/Performance.js'
import { studio } from '../src/core/Studio.js'
import { touchDevice } from '../src/core/Device.js'

test('Touch detection supports phones and explicit mobile play without changing desktop defaults', () => {
  assert.equal(touchDevice({}), false)
  assert.equal(touchDevice({ matchMedia: () => ({ matches: true }) }), true)
  assert.equal(touchDevice({ location: { search: '?touch=1' } }), true)
  assert.equal(touchDevice({ location: { search: '?touch=0' } }), false)
})

test('Mobile automatic resolution avoids high DPI supersampling and stays within its pixel budget', () => {
  const opt = { quality: 0, resolution: 0, scale: 1 }
  for (const [w, h] of [[390, 844], [844, 390], [1024, 1366], [2560, 1600]]) {
    const size = renderSize(w, h, 3, opt, 1, true)
    assert(size.width <= w && size.height <= h)
    assert(size.width * size.height <= 960 * 540 + 1200)
    const reduced = renderSize(w, h, 3, opt, 0.5, true)
    assert(reduced.width <= size.width * 0.5 + 1)
    assert(reduced.height <= size.height * 0.5 + 1)
  }
  assert.deepEqual(renderSize(390, 844, 3, opt, 1, true), { width: 390, height: 844 })
  assert.deepEqual(renderSize(844, 390, 3, { ...opt, resolution: 720 }, 1, true),
    { width: 1558, height: 720 }, 'explicit player resolution remains available')
})

test('Automatic resolution bounds high DPI displays while preserving explicit player settings', () => {
  const opt = { quality: 1, resolution: 0, scale: 1 }
  for (const [w, h, dpr] of [[1920, 1080, 1.5], [3840, 2160, 2], [2560, 1600, 2]]) {
    const size = renderSize(w, h, dpr, opt)
    assert(size.width * size.height <= 1920 * 1080 + 2500)
    assert(Math.abs(size.width / size.height - w / h) < 0.002)
  }
  assert.deepEqual(renderSize(1920, 1080, 2, { ...opt, quality: 0 }), { width: 1280, height: 720 })
  assert.deepEqual(renderSize(1920, 1080, 2, { ...opt, resolution: 1440 }), { width: 2560, height: 1440 })
  assert.deepEqual(renderSize(1920, 1080, 1, { ...opt, scale: 1.5 }), { width: 2880, height: 1620 })
  assert.deepEqual(renderSize(0, 0, 2, opt), { width: 2, height: 2 })
  const large = renderSize(8000, 6000, 3, { ...opt, resolution: 1440, scale: 20 })
  assert(large.width <= 4096 && large.height <= 3072)
})

test('Sustained slow frames lower resolution and recovery waits for stable headroom', () => {
  const budget = new FrameBudget()
  for (let i = 0; i < 120; i++) budget.sample(1 / 30)
  assert(budget.scale >= 0.5 && budget.scale < 0.6)
  const reduced = budget.scale
  for (let i = 0; i < 180; i++) budget.sample(1 / 60)
  assert.equal(budget.scale, reduced)
  for (let i = 0; i < 240; i++) budget.sample(1 / 60)
  assert(budget.scale > reduced && budget.scale <= reduced + 0.041)
  const recovered = budget.scale
  for (let i = 0; i < 150; i++) budget.sample(0.02)
  assert.equal(budget.scale, recovered)
  budget.resetWindow()
  assert.equal(budget.scale, recovered)
  assert.equal(budget.reset(), 1)
  for (let i = 0; i < 90; i++) budget.sample(i === 10 ? 0.5 : 1 / 60)
  assert.equal(budget.scale, 1, 'one shader compilation should not lower steady resolution')
})

test('A fixed sky reuses its reflection texture while day and weather changes refresh it', () => {
  const probe = studio(new Scene())
  const sky = { direction: new Vector3(0.6, 0.8, 0), night: 0, cover: 0.2, flash: 0 }
  probe.update(sky, 0)
  const initial = probe.map.version
  assert(initial > 1)
  for (let i = 1; i <= 1200; i++) {
    sky.flash = i % 2
    probe.update(sky, i / 60)
  }
  assert.equal(probe.map.version, initial, 'steady weather and lightning need no environment upload')
  sky.cover = 0.8
  probe.update(sky, 21)
  assert.equal(probe.map.version, initial + 1)
  sky.direction.set(0, 1, 0)
  probe.update(sky, 24)
  assert.equal(probe.map.version, initial + 2)
  sky.night = 1
  probe.update(sky, 27)
  assert.equal(probe.map.version, initial + 3)
  assert(probe.map.image.data.every(Number.isFinite))
  probe.update(sky, 0)
  assert.equal(probe.map.version, initial + 4, 'a restarted clock can refresh the probe')
  probe.map.dispose()
})
