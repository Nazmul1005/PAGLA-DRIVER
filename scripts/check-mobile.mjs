import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const installed = chromium.executablePath()
const cached = installed.replace(/chromium-[0-9]+/, 'chromium-1248')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync(installed) ? installed : cached),
  args:
    process.platform === 'darwin'
      ? ['--enable-unsafe-webgpu', '--use-angle=metal']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const output = 'artifacts/mobile'
mkdirSync(output, { recursive: true })
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    offline: true,
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const file = pathToFileURL('dist/PAGLA-DRIVER.html').href
  await page.goto(file + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 3, null, {
    timeout: 60000,
  })
  assert.equal(await page.evaluate(() => paglaDriver.touch), true)
  assert.deepEqual(
    await page.evaluate(() => {
      const { opt } = paglaDriver
      return [opt.quality, opt.shadows, opt.reflections]
    }),
    [0, false, false],
  )
  assert.ok(
    await page.evaluate(() => {
      const canvas = paglaDriver.renderer.domElement
      return (
        canvas.width <= 975 &&
        canvas.height <= 2110 &&
        canvas.width >= 390 &&
        canvas.height >= 844 &&
        paglaDriver.renderer.samples === 4
      )
    }),
  )
  await page.screenshot({ path: output + '/portrait-menu.jpg', quality: 85 })
  await page.getByRole('button', { name: 'Free Roam', exact: true }).tap()
  await page.locator('#touch').waitFor({ state: 'visible' })
  const cdp = await context.newCDPSession(page)
  const point = async (action, id) => {
    const box = await page.locator('[data-touch=' + action + ']').boundingBox()
    assert.ok(box, action + ' is visible')
    return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const touch = (type, touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const tap = (action) => page.locator('[data-touch=' + action + ']').tap()
  async function idle() {
    await page.waitForFunction(() => {
      const { input, ui } = paglaDriver
      return (
        input.gas === 0 &&
        input.stop === 0 &&
        input.turn === 0 &&
        !input.hand &&
        ui.touch.pointers.size === 0
      )
    })
  }
  async function layout(name) {
    const result = await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      overflow: document.documentElement.scrollWidth,
      buttons: [...document.querySelectorAll('#touch button')]
        .filter((b) => !b.hidden)
        .map((b) => {
          const { x, y, width, height } = b.getBoundingClientRect()
          return { name: b.dataset.touch, x, y, width, height }
        }),
    }))
    assert.ok(
      result.overflow <= result.width,
      name + ' has no horizontal overflow',
    )
    for (const b of result.buttons) {
      assert.ok(
        b.width >= 44 && b.height >= 44,
        name + ' ' + b.name + ' touch target',
      )
      assert.ok(
        b.x >= 0 &&
          b.y >= 0 &&
          b.x + b.width <= result.width + 1 &&
          b.y + b.height <= result.height + 1,
        name + ' ' + b.name + ' is inside the viewport',
      )
    }
    await page.screenshot({ path: output + '/' + name + '.jpg', quality: 85 })
  }
  await layout('portrait-drive')
  let gas = await point('gas', 1),
    right = await point('right', 2)
  await touch('touchStart', [gas, right])
  await page.waitForFunction(
    () =>
      paglaDriver.input.gas === 1 &&
      paglaDriver.input.turn === 1 &&
      paglaDriver.s.speed > 1,
  )
  const look = { id: 3, x: 180, y: 350 }
  await touch('touchStart', [gas, right, look])
  const before = await page.evaluate(() => paglaDriver.rig.look)
  look.x += 55
  await touch('touchMove', [gas, right, look])
  await page.waitForFunction(
    (previous) => Math.abs(paglaDriver.rig.look - previous) > 0.1,
    before,
  )
  await touch('touchEnd', [right])
  await page.waitForFunction(
    () =>
      paglaDriver.input.turn === 0 &&
      paglaDriver.input.gas === 1 &&
      paglaDriver.rig.drag,
  )
  await touch('touchEnd', [])
  await idle()
  console.log(
    'Portrait: real multi-touch steering, acceleration and camera drag work together',
  )

  // Hold a real touch while Chrome runs with a slow CPU and a simulated
  // long frame. Every input poll must keep the pedal held, and the next
  // rendered frame must not attempt an unbounded physics catch-up.
  await page.evaluate(() => {
    const g = paglaDriver
    g.s.reset(-4, 80, 0)
    const poll = g.input.poll, advance = g.advance
    window.drivingCheck = { released: 0, polls: 0, maxTicks: 0 }
    g.input.poll = function () {
      poll.call(this)
      drivingCheck.polls++
      if (this.gas !== 1) drivingCheck.released++
    }
    g.advance = function (dt) {
      const before = this.time
      advance.call(this, dt)
      drivingCheck.maxTicks = Math.max(drivingCheck.maxTicks, Math.round((this.time - before) * 120))
    }
    window.restoreDrivingCheck = () => { g.input.poll = poll; g.advance = advance }
  })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await touch('touchStart', [await point('gas', 1)])
  await page.waitForFunction(() => paglaDriver.input.gas === 1)
  await page.evaluate(() => {
    drivingCheck.released = drivingCheck.polls = 0
    // Advancing the clock directly avoids making this regression check
    // depend on the host machine's scheduling of an artificial busy loop.
    paglaDriver.advance(0.25)
  })
  await page.waitForTimeout(2200)
  const continuous = await page.evaluate(() => {
    restoreDrivingCheck()
    return { ...drivingCheck, distance: paglaDriver.s.travel }
  })
  await touch('touchEnd', [])
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await idle()
  assert.equal(continuous.released, 0, 'held acceleration never drops between frames')
  assert.ok(continuous.polls >= 10 && continuous.distance > 5)
  assert.ok(continuous.maxTicks <= 8, 'a mobile frame advances at most eight physics steps')
  await page.evaluate(() => paglaDriver.s.reset(-4, 80, 0))
  console.log('Throttled driving keeps acceleration held and bounds long-frame catch-up')

  gas = await point('gas', 1)
  const brake = await point('stop', 2)
  await touch('touchStart', [gas, brake])
  await page.waitForFunction(
    () => paglaDriver.input.gas === 1 && paglaDriver.input.stop === 1,
  )
  await touch('touchCancel', [])
  await idle()
  await touch('touchStart', [gas])
  await page.waitForFunction(() => paglaDriver.input.gas === 1)
  gas.x += 1
  await touch('touchMove', [gas])
  await page.evaluate(() => {
    for (const [id, button] of paglaDriver.ui.touch.pointers)
      button.releasePointerCapture(id)
  })
  gas.x += 2
  await touch('touchMove', [gas])
  await idle()
  await touch('touchEnd', [])
  await touch('touchStart', [gas])
  await page.waitForFunction(() => paglaDriver.input.gas === 1)
  await page.locator('[data-touch=pause]').evaluate((b) => b.click())
  await page.waitForFunction(() => paglaDriver.mode === 'pause')
  await idle()
  assert.ok(await page.locator('#touch').isHidden())
  await touch('touchEnd', [])
  await page.getByRole('button', { name: 'Resume', exact: true }).tap()
  await idle()
  console.log(
    'Cancelled touches, lost capture and pause release every held control',
  )

  await tap('map')
  await page.locator('#world').tap({ position: { x: 100, y: 120 } })
  assert.ok(await page.evaluate(() => paglaDriver.waypoint))
  await page.getByRole('button', { name: 'Back', exact: false }).tap()
  await tap('camera')
  assert.equal(await page.evaluate(() => paglaDriver.opt.cam), 1)
  await tap('recover')
  await tap('vehicle')
  await page.waitForFunction(() => paglaDriver.walker?.phase === 'foot')
  await page.getByRole('button', { name: 'Run', exact: true }).waitFor()
  const walker = await page.evaluate(() => [
    paglaDriver.walker.x,
    paglaDriver.walker.z,
  ])
  await touch('touchStart', [await point('gas', 1), await point('hand', 2)])
  await page.waitForFunction(
    ([x, z]) =>
      paglaDriver.input.hand &&
      paglaDriver.input.forward === 1 &&
      Math.hypot(paglaDriver.walker.x - x, paglaDriver.walker.z - z) > 0.3,
    walker,
  )
  await touch('touchEnd', [])
  await idle()
  await tap('recover')
  console.log('Touch map waypoints, cameras, recovery and walking/running work')

  gas = await point('gas', 1)
  await touch('touchStart', [gas])
  await page.waitForFunction(() => paglaDriver.input.gas === 1)
  await page.setViewportSize({ width: 844, height: 390 })
  await idle()
  await touch('touchEnd', [])
  await layout('landscape-drive')
  await tap('pause')
  await page.getByRole('button', { name: 'Settings', exact: true }).tap()
  const graphics = page.getByRole('combobox', { name: 'Graphics', exact: true })
  const clarity = page.getByRole('combobox', { name: 'Image clarity', exact: true })
  await clarity.selectOption('1')
  assert.equal(await page.evaluate(() => paglaDriver.opt.clarity), 1)
  await clarity.selectOption('0')
  await graphics.selectOption('1')
  assert.equal(await page.evaluate(() => paglaDriver.opt.quality), 1)
  await page.getByRole('button', { name: 'Back', exact: false }).tap()
  await page.getByRole('button', { name: 'Garage', exact: true }).tap()
  await page.getByRole('button', { name: 'Next', exact: true }).tap()
  assert.equal(await page.evaluate(() => paglaDriver.preview), 1)
  await page.getByRole('button', { name: 'Back', exact: false }).tap()
  await page.getByRole('button', { name: 'Race Events', exact: true }).tap()
  await page.locator('[data-act=race]').first().tap()
  await page.waitForFunction(
    () => paglaDriver.mode === 'drive' && !!paglaDriver.race,
  )
  assert.ok(await page.locator('[data-touch=vehicle]').isHidden())
  assert.ok(await page.locator('[data-touch=interact]').isHidden())
  await layout('landscape-race')
  await touch('touchStart', [await point('gas', 1)])
  await page.waitForFunction(
    () => paglaDriver.race.time > 0 && paglaDriver.s.speed > 1,
    null,
    { timeout: 15000 },
  )
  await touch('touchEnd', [])
  await idle()
  await tap('pause')
  await page.getByRole('button', { name: 'Leave Race', exact: true }).tap()
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await page.waitForFunction(() => paglaDriver.mode === 'pause')
  await idle()
  await page.reload()
  await page.waitForFunction(() => window.paglaDriver?.frames >= 3, null, {
    timeout: 60000,
  })
  assert.equal(await page.evaluate(() => paglaDriver.opt.quality), 1)
  assert.equal(await page.evaluate(() => paglaDriver.player.started), true)
  await page.screenshot({ path: output + '/landscape-menu.jpg', quality: 85 })
  console.log(
    'Landscape: orientation reset, scrollable menus, race driving and saved settings pass',
  )
  await page.getByRole('button', { name: 'Free Roam', exact: true }).tap()
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 768, height: 1024 },
  ]) {
    await page.setViewportSize(viewport)
    await idle()
    await layout(viewport.width + 'x' + viewport.height)
  }
  console.log('Small phones and tablet layouts keep every touch control inside the screen')

  const desktop = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    offline: true,
  })
  desktop.on('pageerror', (e) => errors.push(e.message))
  await desktop.goto(file + '?debug=1&touch=1')
  await desktop.waitForFunction(() => window.paglaDriver?.frames >= 3, null, {
    timeout: 60000,
  })
  assert.equal(await desktop.evaluate(() => paglaDriver.touch), true)
  await desktop.getByRole('button', { name: 'Free Roam', exact: true }).click()
  assert.ok(await desktop.locator('#touch').isVisible())
  await desktop.keyboard.down('w')
  await desktop.waitForFunction(() => paglaDriver.s.speed > 1)
  await desktop.keyboard.up('w')
  console.log(
    'Explicit mobile play works with keyboard input and the default graphics backend',
  )
  assert.deepEqual(errors, [])
  console.log('Mobile browser checks passed; screenshots in ' + output)
} finally {
  await browser.close()
}
