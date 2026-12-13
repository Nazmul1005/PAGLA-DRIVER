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
  const ready = () => page.waitForFunction(() => window.eden?.frames >= 2, null, { timeout: 60000 })
  const render = async (n = 3) =>
    page.waitForFunction((f) => eden.frames >= f, (await page.evaluate(() => eden.frames)) + n)
  const snap = async (name) => page.screenshot({ path: 'artifacts/' + name + '.jpg', quality: 91 })
  const key = (k) => page.keyboard.press(k),
    click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
  const mode = async (m) => assert.equal(await page.evaluate(() => eden.mode), m)
  const noGPU = process.argv.includes('nogpu')
  if (noGPU) await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
  await page.goto(
    pathToFileURL(process.argv.includes('launcher') ? 'index.html' : 'dist/SHUTO-EDEN.html').href +
      '?debug=1' +
      (gpu || noGPU ? '' : '&gl=1'),
  )
  await ready()
  const backend = await page.evaluate(() => eden.backend)
  console.log(backend, 'menu')
  assert.equal(backend, gpu && !noGPU ? 'WebGPU' : 'WebGL2')
  await snap('menu')
  assert(
    await page.evaluate(
      () =>
        eden.fx.sun.shadow.map?.width === 1024 &&
        eden.roads.segments.some((m) => m.material === eden.roads.wet),
    ),
  )
  await page.keyboard.down('w')
  await page.waitForTimeout(1200)
  await page.keyboard.up('w')
  await render()
  await mode('drive')
  assert(await page.evaluate(() => eden.s.speed > 0 && document.getElementById('radar').clientWidth > 100))
  console.log(
    'Driving',
    await page.evaluate(() => [eden.s.speed, eden.s.z, eden.frames, eden.draws, eden.sound.ctx?.state]),
  )
  await snap('drive')
  if (process.argv.includes('lap')) {
    await key('Escape')
    await click('events')
    await click('race')
    await mode('drive')
    const result = await page.evaluate(async () => {
      const start = performance.now(),
        frames = eden.frames,
        held = new Set()
      let impact = 0
      const press = (code, on) => {
        if (held.has(code) === on) return
        if (on) held.add(code)
        else held.delete(code)
        document.body.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
      }
      while (eden.mode === 'drive' && performance.now() - start < 78000) {
        const { s, race } = eden,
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
        seconds: eden.race.time,
        gate: eden.race.next,
        won: eden.race.won,
        impact,
        position: eden.race.position,
        avgFps: Math.round(((eden.frames - frames) * 1000) / (performance.now() - start)),
        width: eden.renderer.domElement.width,
      }
    })
    console.log('Real-time keyboard race', result)
    await snap('finish')
    assert(result.won)
  }
  if (process.argv.includes('scenes')) {
    for (const [name, x, z, yaw, hour] of [
      ['tech', 0, -800, 0, 18],
      ['coast', 320, 1280, 0, 12],
      ['forest', -960, 330, 0, 6],
      ['falls', -880, 129, 0, 12],
      ['industrial', 1280, 200, 0, 21],
      ['tunnel', 0, 1000, Math.PI, 21],
      ['parking', -104, 294, 0, 12],
      ['highway', 0, 640, Math.PI / 2, 18],
    ]) {
      await page.evaluate(
        ([x, z, a, h]) => {
          eden.opt.hour = h
          eden.s.reset(x, z, a)
          eden.rig.fresh = true
        },
        [x, z, yaw, hour],
      )
      await render(5)
      await snap(name)
    }
    await page.evaluate(() => {
      eden.opt.cam = 2
      eden.s.reset(4, 80)
      eden.rig.fresh = true
      eden.opt.hour = 21
    })
    await render()
    await snap('cab')
  }
  if (process.argv.includes('suite')) {
    for (let i = 1; i <= 5; i++) {
      await key('c')
      await render()
      assert.equal(await page.evaluate(() => eden.opt.cam), i % 5)
      if (i === 2) await snap('cockpit')
    }
    await key('j')
    await mode('tour')
    await render()
    await snap('tour')
    await key('j')
    await mode('drive')
    await key('m')
    await mode('map')
    await page.locator('#world').click({ position: { x: 80, y: 150 } })
    assert(await page.evaluate(() => !!eden.waypoint))
    await snap('map')
    await key('Escape')
    await key('g')
    await mode('garage')
    await page.locator('.swatch').nth(1).click()
    await click('upgrade')
    await snap('garage')
    for (let i = 1; i <= 5; i++) {
      await page.locator('[data-act=preview]').last().click()
      await render()
      assert.equal(await page.evaluate(() => eden.preview), i % 5)
    }
    await key('g')
    await mode('drive')
    await key('h')
    await mode('guide')
    await page.locator('[data-val=camera]').click()
    await key('v')
    await key('Escape')
    await key('v')
    assert.equal(await page.evaluate(() => eden.opt.cam), 1)
    await key('Escape')
    await mode('pause')
    await click('settings')
    await mode('settings')
    await snap('settings')
    const set = (id, val) => page.locator('select[name=' + id + ']').selectOption(String(val))
    await set('quality', 0)
    await set('resolution', 720)
    await page.locator('[name=shadows]').uncheck()
    await page.locator('[name=reflections]').uncheck()
    await render()
    assert(
      await page.evaluate(
        () => !eden.fx.sun.castShadow && eden.roads.segments.every((m) => m.material === eden.roads.dry),
      ),
    )
    await page.locator('[name=shadows]').check()
    await page.locator('[name=reflections]').check()
    await set('quality', 2)
    await render()
    assert(await page.evaluate(() => !!eden.fx.post && !eden.fx.failed && eden.fx.sun.castShadow))
    for (const w of [1, 2, 3, 4, 5, 0]) {
      await set('weather', w)
      await render()
      assert.equal(await page.evaluate(() => eden.weather), w)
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
      eden.input.poll()
      if (eden.opt.cam !== 2 || eden.input.turn !== 0.55 || eden.input.gas !== 0.6)
        throw Error('Gamepad integration failed')
      delete navigator.getGamepads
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
    await render()
    await snap('race')
    await page.waitForFunction(() => eden.race?.time > 0)
    await render()
    // Exercise the results and save path. tests/race.mjs separately drives all courses at 120 Hz.
    await page.evaluate(() => {
      eden.s.reset(...eden.race.point)
      eden.tick()
      eden.s.reset(0, -410)
      eden.s.speed = 42
    })
    await page.waitForFunction(() =>
      document.querySelector('#compass')?.textContent.includes('BRAKE · RIGHT'),
    )
    await snap('corner')
    await page.evaluate(() => {
      for (let i = 0; i < 5 && eden.mode === 'drive'; i++) {
        eden.s.reset(...eden.race.point)
        eden.tick()
      }
    })
    await mode('results')
    await snap('results')
    assert(await page.evaluate(() => eden.race.won && eden.player.credits === 2450))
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
          eden.player.colors[0] === '#29c8fa' &&
          eden.player.wins[0] === 0 &&
          eden.player.level[0] === 1 &&
          eden.opt.keys.camera === 'KeyV',
      ),
    )
    await click('drive')
    await render()
    await key('e')
    await mode('drive')
    assert(await page.evaluate(() => eden.race?.index === 0))
    await page.evaluate(() => {
      eden.race.time = 0
      for (let i = 0; i < 5 && eden.mode === 'drive'; i++) {
        eden.s.reset(...eden.race.point)
        eden.tick()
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
        () => eden.player.index === 1 && eden.player.credits === 750 && eden.s.spec.name === 'Raika GT',
      ),
    )
    await page.keyboard.down('s')
    await page.waitForFunction(() => eden.s.speed < -2)
    await page.keyboard.up('s')
    await key('r')
    await page.keyboard.down('ArrowUp')
    await page.waitForFunction(() => eden.s.speed > 10)
    await page.keyboard.down('d')
    await page.keyboard.down('Space')
    await page.waitForFunction(() => eden.s.slip > 0.3 && eden.s.steer > 0)
    await page.keyboard.up('Space')
    await page.keyboard.up('d')
    await page.keyboard.up('ArrowUp')
    await key('r')
    await page.keyboard.down('ArrowLeft')
    await page.waitForFunction(() => eden.s.steer < 0)
    await page.keyboard.up('ArrowLeft')
    console.log(
      'Gamepad mock, corner cue, race, results, retry, second car, driving inputs and reload checked',
    )
    if (gpu) {
      await page.evaluate(() => eden.renderer.onDeviceLost())
      await page.waitForFunction(() => eden.backend === 'WebGL2')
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
