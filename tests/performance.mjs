import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Group, PerspectiveCamera, Vector3, Mesh, PlaneGeometry, MeshBasicMaterial, Texture, WebGLRenderTarget } from 'three'
import { FixedClock, FrameBudget, renderSize } from '../src/core/Performance.js'
import { studio } from '../src/core/Studio.js'
import { touchDevice, mobileProfile } from '../src/core/Device.js'
import { textureDetail, freezeTransforms, prepareScene } from '../src/core/Renderer.js'

test('Fixed physics steps keep the same pace at common display refresh rates', () => {
  for (const fps of [20, 30, 60, 90, 120, 144]) {
    const clock = new FixedClock(1 / 120)
    let ticks = 0
    for (let frame = 0; frame < fps * 3; frame++) ticks += clock.advance(1 / fps)
    assert.equal(ticks, 360, fps + ' FPS must advance three seconds of physics')
    assert(clock.bank < 1 / 120)
  }
})

test('A stalled frame has bounded catch-up work and leaves no backlog', () => {
  const clock = new FixedClock(1 / 120)
  assert.equal(clock.advance(2), 8)
  assert.equal(clock.advance(1 / 60), 2, 'the next frame resumes normal work')
  assert.equal(clock.advance(1 / 240), 0)
  clock.reset()
  assert.equal(clock.advance(1 / 240), 0, 'pausing discards the partial step')
  for (const invalid of [NaN, Infinity, -1, 0]) assert.equal(clock.advance(invalid), 0)
  assert.equal(clock.advance(1 / 240), 1)
})

test('Static city transforms keep their world placement across rendered frames', () => {
  const scene = new Scene(), block = new Group(), mesh = new Mesh(new PlaneGeometry())
  scene.add(block); block.add(mesh)
  block.position.set(12, 3, -8)
  block.rotation.y = 0.6
  mesh.position.set(-4, 2, 5)
  scene.updateMatrixWorld(true)
  const before = mesh.matrixWorld.clone()
  freezeTransforms(block)
  let updates = 0
  mesh.updateMatrix = () => updates++
  for (let i = 0; i < 10; i++) scene.updateMatrixWorld()
  assert.deepEqual(mesh.matrixWorld, before)
  assert.equal(updates, 0, 'fixed scenery does not recompose matrices every frame')
  mesh.geometry.dispose(); mesh.material.dispose()
})

test('Graphics preparation covers nearby offscreen streets and restores culling after success or failure', async () => {
  const scene = new Scene(), camera = new PerspectiveCamera()
  const geometry = new PlaneGeometry(), material = new MeshBasicMaterial()
  const nearby = new Mesh(geometry, material), distant = new Mesh(geometry, material)
  nearby.position.z = 300
  nearby.visible = false
  distant.position.x = 3000
  scene.add(nearby, distant)
  const check = () => {
    assert.equal(nearby.visible, true, 'streets behind the camera are prepared too')
    assert.equal(nearby.frustumCulled, false)
    assert.equal(distant.visible, false, 'distant geometry is not uploaded at startup')
  }
  for (const fail of [false, true]) {
    const renderer = { async compileAsync(root, lens) {
      assert.equal(root, scene); assert.equal(lens, camera)
      check()
      if (fail) throw new Error('Device unavailable')
    } }
    const ready = prepareScene(renderer, scene, camera, { x: 0, z: 0 })
    if (fail) await assert.rejects(ready, /Device unavailable/)
    else await ready
    assert.equal(nearby.visible, false)
    assert.equal(distant.visible, true)
    assert.equal(nearby.frustumCulled, true)
    assert.equal(distant.frustumCulled, true)
  }
  geometry.dispose(); material.dispose()
})

test('Touch detection supports phones and explicit mobile play without changing desktop defaults', () => {
  assert.equal(touchDevice({}), false)
  assert.equal(touchDevice({ matchMedia: () => ({ matches: true }) }), true)
  assert.equal(touchDevice({ location: { search: '?touch=1' } }), true)
  assert.equal(touchDevice({ location: { search: '?touch=0' } }), false)
})

test('Phone capabilities select a sharp starting resolution without requiring optional browser hints', () => {
  assert.equal(mobileProfile({}).tier, 'standard')
  assert.equal(mobileProfile({ navigator: { hardwareConcurrency: 6 } }).tier, 'standard')
  assert.equal(mobileProfile({ navigator: { hardwareConcurrency: 2 } }).tier, 'light')
  assert.equal(mobileProfile({ navigator: { hardwareConcurrency: 8, deviceMemory: 2 } }).tier, 'light')
  assert.equal(mobileProfile({ navigator: { hardwareConcurrency: 8, deviceMemory: 4 } }).tier, 'standard')
  assert.equal(mobileProfile({ navigator: { hardwareConcurrency: 8, deviceMemory: 8 } }).tier, 'high')
  assert.equal(mobileProfile({ navigator: { hardwareConcurrency: 8 } }).tier, 'high')
})

test('Automatic phone resolution uses display density, bounds GPU work and preserves detail under load', () => {
  const opt = { quality: 0, resolution: 0, scale: 1 }
  const profiles = [{}, { navigator: { hardwareConcurrency: 2 } },
    { navigator: { hardwareConcurrency: 8, deviceMemory: 8 } }].map(mobileProfile)
  for (const device of profiles) {
    for (const [w, h] of [[390, 844], [844, 390], [1024, 1366], [2560, 1600]]) {
      const size = renderSize(w, h, 3, opt, 1, device)
      assert(size.width <= w * device.dpr + 1 && size.height <= h * device.dpr + 1)
      assert(size.width * size.height <= device.pixels + 3000)
      assert(Math.abs(size.width / size.height - w / h) < 0.003)
      const reduced = renderSize(w, h, 3, opt, 0.5, device)
      assert(reduced.width >= Math.min(w, size.width) && reduced.height >= Math.min(h, size.height))
      assert(reduced.width <= size.width && reduced.height <= size.height)
    }
  }
  assert.deepEqual(renderSize(390, 844, 3, opt, 1, profiles[0]), { width: 780, height: 1688 })
  assert.deepEqual(renderSize(390, 844, 3, opt, 1, profiles[1]), { width: 585, height: 1266 })
  assert.deepEqual(renderSize(390, 844, 3, opt, 1, profiles[2]), { width: 975, height: 2110 })
  assert.deepEqual(renderSize(390, 844, 1, opt, 1, profiles[2]), { width: 390, height: 844 })
  assert.deepEqual(renderSize(390, 844, 3, { ...opt, resolution: 720 }, 1, true),
    { width: 720, height: 1558 }, 'fixed mobile resolutions use the short edge in portrait')
  assert.deepEqual(renderSize(844, 390, 3, { ...opt, resolution: 720 }, 1, true),
    { width: 1558, height: 720 }, 'explicit player resolution remains available')
  assert.deepEqual(renderSize(390, 844, 3, { ...opt, scale: 0.5 }, 1, profiles[0]),
    { width: 390, height: 844 }, 'explicit render scale remains available')
})

test('Maximum clarity holds its resolution while battery saver opts into lower density', () => {
  const opt = { quality: 0, resolution: 0, scale: 1, clarity: 1 }
  const device = mobileProfile({})
  const maximum = renderSize(390, 844, 3, opt, 1, device)
  assert.deepEqual(maximum, { width: 1170, height: 2532 })
  assert.deepEqual(renderSize(390, 844, 3, opt, 0.5, device), maximum)
  assert.deepEqual(renderSize(390, 844, 3, { ...opt, clarity: 2 }, 1, device),
    { width: 390, height: 844 })
  const tablet = renderSize(2048, 2732, 3, opt, 1, device)
  assert(tablet.width * tablet.height < 2560 * 1440 + 3000)
})

test('Mobile adaptation accepts stable 30 FPS, ignores startup and restores resolution with headroom', () => {
  const budget = new FrameBudget(true)
  for (let i = 0; i < 120; i++) budget.sample(1 / 30)
  assert.equal(budget.scale, 1, 'steady 30 FPS must not make the image blurry')
  for (let i = 0; i < 300; i++) budget.sample(1 / 20)
  assert.equal(budget.scale, 0.4, 'sustained overload can reach native CSS-pixel detail')
  for (let i = 0; i < 180; i++) budget.sample(1 / 30)
  assert.equal(budget.scale, 0.4, 'stable 30 FPS does not keep reducing resolution')
  for (let i = 0; i < 480; i++) budget.sample(1 / 60)
  assert(budget.scale > 0.4)
  budget.reset()
  for (let i = 0; i < 20; i++) budget.sample(0.1)
  assert.equal(budget.scale, 1, 'startup compilation receives a warmup period')
})

test('Texture filtering sharpens shared mipmapped surfaces and preserves render targets', () => {
  const scene = new Scene(), texture = new Texture(), flat = new Texture()
  flat.generateMipmaps = false
  const target = new WebGLRenderTarget(8, 8)
  const material = new MeshBasicMaterial({ map: texture, alphaMap: flat })
  const second = new MeshBasicMaterial({ map: target.texture })
  const geometry = new PlaneGeometry()
  scene.add(new Mesh(geometry, [material, second]), new Mesh(geometry, material))
  const version = texture.version
  textureDetail(scene, 8)
  assert.equal(texture.anisotropy, 8)
  assert.equal(texture.version, version + 1, 'shared textures are updated only once')
  assert.equal(flat.anisotropy, 1)
  assert.equal(target.texture.anisotropy, 1)
  textureDetail(scene, 8)
  assert.equal(texture.version, version + 1, 'unchanged filtering needs no new upload')
  textureDetail(scene, 2)
  assert.equal(texture.anisotropy, 2, 'filtering follows a lower backend limit on restart')
  geometry.dispose(); material.dispose(); second.dispose(); texture.dispose(); flat.dispose(); target.dispose()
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
