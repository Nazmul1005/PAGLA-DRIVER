import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const gpu = process.argv.includes('gpu'),
  hardware = gpu || process.argv.includes('metal')
const cached = chromium.executablePath().replace(/chromium-\d+\//, 'chromium-1248/')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(cached)
    ? cached
    : hardware
      ? chromium.executablePath()
      : undefined)
const b = await chromium.launch({
  executablePath,
  args: hardware
    ? ['--enable-unsafe-webgpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
  const errors = new Set()
  function report(message) {
    const s = message.slice(0, 350)
    if (errors.size < 5 && !errors.has(s)) console.error(s)
    errors.add(s)
  }
  page.on('pageerror', (e) => report(e.stack || e.message))
  page.on('console', (m) => {
    if (
      m.type() === 'error' ||
      /INVALID_|post-processing unavailable|validation error|invalid pipeline/i.test(m.text())
    )
      report(m.text())
  })
  const ready = () => page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 60000 })
  const render = async (n = 3) =>
    page.waitForFunction((f) => paglaDriver.frames >= f, (await page.evaluate(() => paglaDriver.frames)) + n)
  const snap = async (name) => page.screenshot({ path: 'artifacts/pagla-driver/' + backend + '/' + name + '.jpg', quality: 91 })
  const key = (k) => page.keyboard.press(k),
    click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
  const mode = async (m) => assert.equal(await page.evaluate(() => paglaDriver.mode), m)
  // Measure the rendered signal after each gain, including the master mute.
  const checkSound = async (expected) => {
    await page.waitForFunction((expected) => {
      const { sound } = paglaDriver
      if (sound.ctx?.state !== 'running') return false
      const meters = (window.audioMeters ??= ['music', 'drive', 'main'].map((bus) => {
        const meter = sound.ctx.createAnalyser()
        sound[bus].connect(meter)
        const samples = new Float32Array(meter.fftSize)
        return () => {
          meter.getFloatTimeDomainData(samples)
          return samples.reduce((peak, n) => Math.max(peak, Math.abs(n)), 0)
        }
      }))
      const [music, drive, main] = meters.map((read) => read())
      if (expected === 'silent') return main < 0.0001 && sound.main.gain.value < 0.001
      if (expected === 'effects') return music < 0.0001 && sound.main.gain.value > 0.1 && sound.music.gain.value < 0.001
      return main > 0.001 && (expected === 'drive'
        ? drive > 0.001 && music < 0.0001
        : music > 0.001 && drive < 0.0001)
    }, expected, { timeout: 10000 })
  }
  const noGPU = process.argv.includes('nogpu')
  if (noGPU) await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
  await page.goto(
    pathToFileURL(process.argv.includes('launcher') ? 'index.html' : 'dist/PAGLA-DRIVER.html').href +
      '?debug=1' +
      (gpu || noGPU ? '' : '&gl=1'),
  )
  await ready()
  const backend = await page.evaluate(() => paglaDriver.backend)
  assert.equal(await page.title(), 'PAGLA DRIVER · Bangladesh')
  assert.deepEqual(await page.locator('.brand b').allTextContents(), ['PAGLA', 'DRIVER'])
  assert.equal(await page.locator('.brand [lang=bn]').textContent(), 'পাগলা ড্রাইভার')
  assert.match(await page.locator('.balance').textContent(), /^৳1,800$/)
  console.log(backend, 'menu')
  assert.equal(backend, gpu && !noGPU ? 'WebGPU' : 'WebGL2')
  await snap('menu')
  if (process.argv.includes('suite')) {
    if (await page.locator('[data-act=listen]').isVisible()) await click('listen')
    await checkSound('music')
    await click('mute')
    await checkSound('silent')
    await click('mute')
    await checkSound('music')
  }
  assert(
    await page.evaluate(
      () =>
        paglaDriver.fx.sun.shadow.map?.width === 1024 &&
        paglaDriver.roads.segments.some((m) => m.material === paglaDriver.roads.wet),
    ),
  )
  await page.keyboard.down('w')
  await page.waitForTimeout(1200)
  await page.keyboard.up('w')
  await render()
  await mode('drive')
  assert(await page.evaluate(() => paglaDriver.s.speed > 0 && document.getElementById('radar').clientWidth > 100))
  console.log(
    'Driving',
    await page.evaluate(() => [paglaDriver.s.speed, paglaDriver.s.z, paglaDriver.frames, paglaDriver.draws, paglaDriver.sound.ctx?.state]),
  )
  await snap('drive')
  if (process.argv.includes('pedestrians')) {
    await checkSound('drive')
    const decoded = await page.evaluate(async () => {
      const { sound } = paglaDriver
      const clips = await Promise.all(Object.values(sound.voices))
      return clips.filter(clip => clip?.duration > 1 && clip.duration < 3.08 &&
        clip.getChannelData(0).some(v => Math.abs(v) > 0.1)).length
    })
    assert.equal(decoded, 12)
    const hit = await page.evaluate(() => {
      const g = paglaDriver, { sound, s } = g
      const meter = sound.ctx.createAnalyser()
      sound.dialogue.connect(meter)
      const samples = new Float32Array(meter.fftSize)
      window.heardSpeech = () => {
        meter.getFloatTimeDomainData(samples)
        return samples.some(v => Math.abs(v) > 0.01)
      }
      // Start just short of a real Dhaka walker and advance through contact.
      g.time = 0
      g.life.walkers.clear()
      g.rig.fresh = true
      g.nextLine = [0, 0]
      s.reset(-12.6, 69.1)
      s.speed = 24
      for (let i = 0; i < 6 && !s.pedestrianHit; i++) g.tick()
      return { speed: s.speed, separation: s.z - s.pedestrianHit?.person.z, caption: g.reaction?.text }
    })
    assert(hit.speed <= 0 && hit.separation >= 2.68, JSON.stringify(hit))
    assert.match(hit.caption, /চানাচুর/)
    await page.waitForFunction(() => window.heardSpeech(), null, { timeout: 7000 })
    assert.equal(await page.locator('#dialogue').textContent(), hit.caption)
    await snap('pedestrian')
    await key('Escape')
    assert(await page.evaluate(() => !paglaDriver.reaction && !paglaDriver.sound.reaction))
    await checkSound('music')
    console.log('Offline pedestrian contact, Bengali captions, decoded voices, audible dialogue and pause checked')
  }
  if (process.argv.includes('travel')) {
    // Check the same view after every trip so renderer counts are comparable.
    const { divisions, selectCity } = await import('../src/world/Bangladesh.js')
    const { landmarks, refreshLandmarks } = await import('../src/gameplay/Save.js')
    // Keep the reflection pass active consistently, even on slower adapters.
    await page.evaluate(() => {
      paglaDriver.opt.scale = 0.5
      paglaDriver.resize()
    })
    const samples = []
    const start = await page.evaluate(() => paglaDriver.player.credits)
    const stops = new Map()
    for (let i = 0; i <= divisions.length * 2; i++) {
      const { id } = divisions[i % divisions.length]
      if (i > 0) {
        await key('b')
        await mode('divisions')
        await page.locator('[data-act=travel][data-val="' + id + '"]').click()
        await page.waitForFunction((id) => paglaDriver.city.id === id && paglaDriver.mode === 'drive', id)
      }
      selectCity(id)
      refreshLandmarks()
      const points = landmarks.map(([x, z]) => [x, z])
      const returning = stops.has(id)
      const result = await page.evaluate((points) => {
        const g = paglaDriver
        const arrival = [g.s.x, g.s.z]
        const initial = g.player.credits
        for (const [x, z] of points) {
          g.s.reset(x, z)
          g.tick()
          g.tick()
        }
        g.rig.fresh = true
        return { arrival, found: g.player.found.length, paid: g.player.credits - initial }
      }, points)
      if (returning) assert.deepEqual(result.arrival, stops.get(id), id + ' saved position')
      assert.equal(result.found, points.length, id + ' discoveries')
      assert.equal(result.paid, returning ? 0 : 650 * points.length, id + ' discovery rewards')
      stops.set(id, points.at(-1))
      await render(6)
      const sample = await page.evaluate(() => {
        const g = paglaDriver
        if (!g.camera.matrixWorld.elements.every(Number.isFinite)) throw Error('Invalid camera after travel')
        const { textures, geometries } = g.renderer.info.memory
        return { textures, geometries }
      })
      samples.push(sample)
    }
    console.log('Travel renderer counts', samples.filter((_, i) => i % divisions.length === 0))
    for (const name of ['textures', 'geometries']) {
      const baseline = samples[divisions.length][name]
      assert(Number.isFinite(baseline) && baseline > 0)
      // Adaptive scaling may disable reflections for one visit (three textures).
      const tolerance = name === 'textures' ? 3 : 1
      assert(samples.at(-1)[name] <= baseline + tolerance, name + ' grew on repeat visits')
    }
    const earned = await page.evaluate(() => paglaDriver.player.credits) - start
    assert.equal(earned, divisions.length * landmarks.length * 650)
    console.log(divisions.length * 2, 'division switches, all discoveries, one-time payout ৳' + earned)
  }
  if (process.argv.includes('lap')) {
    await key('Escape')
    await click('events')
    await click('race')
    await mode('drive')
    const result = await page.evaluate(async () => {
      const start = performance.now(),
        frames = paglaDriver.frames,
        held = new Set()
      let impact = 0
      const press = (code, on) => {
        if (held.has(code) === on) return
        if (on) held.add(code)
        else held.delete(code)
        document.body.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
      }
      while (paglaDriver.mode === 'drive' && performance.now() - start < 78000) {
        const { s, race } = paglaDriver,
          p = race.path[race.next - 1],
          [x, z] = race.point
        const d = Math.hypot(s.x - x, s.z - z),
          offset = Math.max(0, d - Math.max(9, s.speed * 0.45))
        const err = Math.atan2(x - s.x - p.dx * offset, s.z - z + p.dz * offset) - s.yaw
        const angle = Math.atan2(Math.sin(err), Math.cos(err))
        const turn = angle - 0.14 * s.omega
        const limit = Math.min(
          p.corner ? Math.sqrt(100 + 14 * Math.max(0, d - 17)) : 37,
          Math.abs(angle) > 0.33 ? 10 : Math.abs(angle) > 0.14 ? 17 : 37,
        )
        press('KeyW', s.speed < limit)
        press('KeyS', s.speed > limit + 1)
        press('KeyD', turn > 0.045)
        press('KeyA', turn < -0.045)
        impact = Math.max(impact, s.impact)
        await new Promise((resolve) => setTimeout(resolve, 65))
      }
      for (const key of held) press(key, false)
      return {
        seconds: paglaDriver.race.time,
        gate: paglaDriver.race.next,
        won: paglaDriver.race.won,
        impact,
        position: paglaDriver.race.position,
        avgFps: Math.round(((paglaDriver.frames - frames) * 1000) / (performance.now() - start)),
        width: paglaDriver.renderer.domElement.width,
      }
    })
    console.log('Real-time keyboard race', result)
    await snap('finish')
    assert(result.won)
  }
  if (process.argv.includes('scenes')) {
    for (const [name, x, z, yaw, hour] of [
      ['uttara', 0, -800, 0, 18],
      ['sadarghat', 320, 1280, 0, 12],
      ['ramna', -960, 330, 0, 6],
      ['buriganga', -960, 1370, 0, 12],
      ['tejgaon', 1280, 200, 0, 21],
      ['tunnel', 0, 1000, Math.PI, 21],
      ['parking', -104, 294, 0, 12],
      ['highway', 0, 640, Math.PI / 2, 18],
    ]) {
      await page.evaluate(
        ([x, z, a, h]) => {
          paglaDriver.opt.hour = h
          paglaDriver.s.reset(x, z, a)
          paglaDriver.rig.fresh = true
        },
        [x, z, yaw, hour],
      )
      await render(5)
      await snap(name)
    }
    await page.evaluate(() => {
      paglaDriver.opt.cam = 2
      paglaDriver.s.reset(4, 80)
      paglaDriver.rig.fresh = true
      paglaDriver.opt.hour = 21
    })
    await render()
    await snap('cab')
  }
  if (process.argv.includes('suite')) {
    await checkSound('drive')
    for (let i = 1; i <= 5; i++) {
      await key('c')
      await render()
      assert.equal(await page.evaluate(() => paglaDriver.opt.cam), i % 5)
      if (i === 2) await snap('cockpit')
    }
    await key('j')
    await mode('tour')
    await checkSound('music')
    await render()
    await snap('tour')
    await key('j')
    await mode('drive')
    await key('m')
    await mode('map')
    await checkSound('music')
    await page.locator('#world').click({ position: { x: 80, y: 150 } })
    assert(await page.evaluate(() => !!paglaDriver.waypoint))
    await snap('map')
    await key('Escape')
    await key('g')
    await mode('garage')
    await checkSound('music')
    await page.locator('.swatch').nth(1).click()
    await click('upgrade')
    await snap('garage')
    for (let i = 1; i <= 5; i++) {
      await page.locator('[data-act=preview]').last().click()
      await render()
      assert.equal(await page.evaluate(() => paglaDriver.preview), i % 5)
      await checkSound('music')
    }
    await key('g')
    await mode('drive')
    await key('h')
    await mode('guide')
    await page.locator('[data-val=camera]').click()
    await key('v')
    await key('Escape')
    await key('v')
    assert.equal(await page.evaluate(() => paglaDriver.opt.cam), 1)
    await key('Escape')
    await mode('pause')
    await checkSound('music')
    await click('settings')
    await mode('settings')
    await snap('settings')
    const music = page.getByRole('slider', { name: 'Menu music' })
    await music.fill('0')
    await checkSound('effects')
    await music.fill('0.52')
    await checkSound('music')
    console.log('Menu music, driving audio, mute and independent volume checked')
    const set = (id, val) => page.locator('select[name=' + id + ']').selectOption(String(val))
    await set('quality', 0)
    await set('resolution', 720)
    await page.locator('[name=shadows]').uncheck()
    await page.locator('[name=reflections]').uncheck()
    await render()
    assert(
      await page.evaluate(
        () =>
          !paglaDriver.fx.sun.castShadow &&
          // Reflections off means no asphalt carries the mirror pass. The
          // dirt country lanes keep their own surface either way.
          paglaDriver.roads.segments.every(
            (m) => m.material === paglaDriver.roads.dry || m.material === paglaDriver.roads.track,
          ),
      ),
    )
    await page.locator('[name=shadows]').check()
    await page.locator('[name=reflections]').check()
    await set('quality', 2)
    await render()
    assert.deepEqual(await page.evaluate(() => ({
      quality: paglaDriver.opt.quality,
      post: !!paglaDriver.fx.post,
      failed: !!paglaDriver.fx.failed,
      shadows: paglaDriver.fx.sun.castShadow,
    })), { quality: 2, post: true, failed: false, shadows: true })
    for (const w of [1, 2, 3, 4, 5, 0]) {
      await set('weather', w)
      await render()
      assert.equal(await page.evaluate(() => paglaDriver.weather), w)
    }
    await set('weather', 3)
    await set('hour', 6)
    await key('Escape')
    await key('Escape')
    await mode('drive')
    await render(15)
    await snap('cinematic')
    console.log('Cameras, tour, map, garage, bindings, graphics and weather checked')
    await page.evaluate(() => {
      const pad = {
        axes: [0.55],
        buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 7 ? 0.6 : 0, pressed: i === 3 })),
      }
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true })
      paglaDriver.input.poll()
      if (paglaDriver.opt.cam !== 2 || paglaDriver.input.turn !== 0.55 || paglaDriver.input.gas !== 0.6)
        throw Error('Gamepad integration failed')
      delete navigator.getGamepads
    })
    await page.evaluate(() => {
      const g = paglaDriver
      g.input.poll()
      if (g.input.held.length) throw Error('Gamepad remained latched after disconnect')
      g.rig.drag = true
      window.dispatchEvent(new PointerEvent('pointercancel'))
      if (g.rig.drag) throw Error('Camera remained in drag mode after cancellation')
    })
    await key('Escape')
    await click('settings')
    await set('quality', 1)
    await set('weather', 0)
    await set('hour', 21)
    await set('cam', 0)
    await key('Escape')
    await click('events')
    await snap('events')
    await click('race')
    await mode('drive')
    await checkSound('drive')
    await render()
    await snap('race')
    await page.waitForFunction(() => paglaDriver.race?.time > 0)
    await render()
    // Exercise the results and save path. tests/race.mjs separately drives all courses at 120 Hz.
    await page.evaluate(() => {
      paglaDriver.s.reset(...paglaDriver.race.point)
      paglaDriver.tick()
      paglaDriver.s.reset(0, -410)
      paglaDriver.s.speed = 42
    })
    await page.waitForFunction(() =>
      document.querySelector('#compass')?.textContent.includes('BRAKE · RIGHT'),
    )
    await snap('corner')
    await page.evaluate(() => {
      for (let i = 0; i < 5 && paglaDriver.mode === 'drive'; i++) {
        paglaDriver.s.reset(...paglaDriver.race.point)
        paglaDriver.tick()
      }
    })
    await mode('results')
    await checkSound('music')
    await snap('results')
    assert(await page.evaluate(() => paglaDriver.race.won && paglaDriver.player.credits === 2450))
    await click('race')
    await key('Escape')
    await click('free')
    await key('r')
    await mode('drive')
    await page.reload()
    await ready()
    await mode('home')
    await snap('continued')
    assert(
      await page.evaluate(
        () =>
          paglaDriver.player.colors[0] === '#29c8fa' &&
          paglaDriver.player.wins[0] === 0 &&
          paglaDriver.player.level[0] === 1 &&
          paglaDriver.opt.music === 0.52 &&
          paglaDriver.opt.keys.camera === 'KeyV',
      ),
    )
    await click('drive')
    await render()
    await key('e')
    await mode('drive')
    assert(await page.evaluate(() => paglaDriver.race?.index === 0))
    await page.evaluate(() => {
      paglaDriver.race.time = 0
      for (let i = 0; i < 5 && paglaDriver.mode === 'drive'; i++) {
        paglaDriver.s.reset(...paglaDriver.race.point)
        paglaDriver.tick()
      }
    })
    await click('free')
    await key('g')
    await page.locator('[data-act=preview]').last().click()
    await click('select')
    await key('g')
    await render()
    assert(
      await page.evaluate(
        () => paglaDriver.player.index === 1 && paglaDriver.player.credits === 750 && paglaDriver.s.spec.name === 'Meghna GT',
      ),
    )
    await page.keyboard.down('s')
    await page.waitForFunction(() => paglaDriver.s.speed < -2)
    await page.keyboard.up('s')
    await key('r')
    await page.keyboard.down('ArrowUp')
    await page.waitForFunction(() => paglaDriver.s.speed > 10)
    await page.keyboard.down('d')
    await page.keyboard.down('Space')
    await page.waitForFunction(() => paglaDriver.s.slip > 0.3 && paglaDriver.s.steer > 0)
    await page.keyboard.up('Space')
    await page.keyboard.up('d')
    await page.keyboard.up('ArrowUp')
    await key('r')
    await page.keyboard.down('ArrowLeft')
    await page.waitForFunction(() => paglaDriver.s.steer < 0)
    await page.keyboard.up('ArrowLeft')
    console.log(
      'Gamepad mock, corner cue, race, results, retry, second car, driving inputs and reload checked',
    )
    if (gpu) {
      await page.evaluate(() => paglaDriver.renderer.onDeviceLost())
      await page.waitForFunction(() => paglaDriver.backend === 'WebGL2')
      await render()
      await mode('pause')
      await key('Escape')
      await render()
      await snap('fallback')
      console.log('Switched to WebGL2 after simulated device loss')
    }
  }
  assert.equal(errors.size, 0, 'Browser errors')
  console.log('Browser checks passed')
} finally {
  await b.close()
}
