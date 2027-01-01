import assert from 'node:assert/strict'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { mobileProfile } from '../src/core/Device.js'
import { renderSize } from '../src/core/Performance.js'

const installed = chromium.executablePath()
const cached = installed.replace(/chromium-[0-9]+/, 'chromium-1248')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || (existsSync(installed) ? installed : cached),
  args:
    process.platform === 'darwin'
      ? ['--enable-unsafe-webgpu', '--use-angle=metal']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const output = 'artifacts/clarity'
mkdirSync(output, { recursive: true })
const errors = [],
  report = []
const file = pathToFileURL('dist/PAGLA-DRIVER.html').href
try {
  for (const [name, hints] of [
    ['light', { hardwareConcurrency: 2, deviceMemory: 2 }],
    ['standard', { hardwareConcurrency: 6, deviceMemory: 4 }],
    ['high', { hardwareConcurrency: 8, deviceMemory: 8 }],
    ['missing-hints', {}],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      offline: true,
    })
    await context.addInitScript((hints) => {
      for (const key of ['hardwareConcurrency', 'deviceMemory'])
        Object.defineProperty(navigator, key, { configurable: true, value: hints[key] })
    }, hints)
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (message) => {
      if (
        message.type() === 'error' ||
        /validation error|post-processing unavailable/i.test(message.text())
      )
        errors.push(message.text())
    })
    await page.goto(file + '?debug=1&benchmark=1&gl=1')
    await page.waitForFunction(() => window.paglaDriver?.frames >= 3, null, { timeout: 60000 })
    const profile = mobileProfile({ navigator: hints })
    assert.equal(await page.evaluate(() => paglaDriver.display.tier), profile.tier)
    assert.equal(await page.evaluate(() => paglaDriver.renderer.samples), 4)
    assert.ok(
      await page.evaluate(
        () =>
          paglaDriver.roads.dry.map.anisotropy ===
          Math.min(paglaDriver.display.anisotropy, paglaDriver.renderer.getMaxAnisotropy()),
      ),
    )
    await page.getByRole('button', { name: 'Free Roam', exact: true }).tap()
    await page.waitForFunction(() => paglaDriver.mode === 'drive')
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport)
      const expected = renderSize(
        viewport.width,
        viewport.height,
        3,
        { quality: 0, resolution: 0, scale: 1, clarity: 0 },
        1,
        profile,
      )
      await page.waitForFunction((size) => {
        const canvas = paglaDriver.renderer.domElement
        return canvas.width === size.width && canvas.height === size.height
      }, expected)
      assert.equal(await page.evaluate(() => paglaDriver.opt.clarity), 0)
      report.push({ device: name, viewport, render: expected, samples: 4 })
      await page.screenshot({ path: output + '/' + name + '-' + viewport.width + '.png' })
    }
    if (name === 'standard') {
      // Check the real settings flow and both saved and live rendering effects.
      await page.locator('[data-touch=pause]').tap()
      await page.getByRole('button', { name: 'Settings', exact: true }).tap()
      await page.getByRole('combobox', { name: 'Image clarity', exact: true }).selectOption('1')
      const maximum = renderSize(
        844,
        390,
        3,
        { quality: 0, resolution: 0, scale: 1, clarity: 1 },
        0.5,
        profile,
      )
      await page.waitForFunction(
        (size) =>
          paglaDriver.renderer.domElement.width === size.width &&
          paglaDriver.renderer.domElement.height === size.height,
        maximum,
      )
      assert.equal(await page.evaluate(() => {
        const g = paglaDriver, original = g.renderer.setSize
        let allocations = 0
        g.renderer.setSize = function (...args) {
          allocations++
          return original.apply(this, args)
        }
        try { g.resize(); g.resize() }
        finally { g.renderer.setSize = original }
        return allocations
      }), 0, 'unchanged resolution does not reallocate the drawing buffer')
      // Cinematic mobile play must not reintroduce depth or speed blur.
      await page.getByRole('combobox', { name: 'Graphics', exact: true }).selectOption('2')
      await page.waitForFunction(() => !!paglaDriver.fx.post)
      assert.deepEqual(
        await page.evaluate(() => [paglaDriver.fx.focus.value, paglaDriver.fx.streak.value]),
        [0, 0],
      )
      await page.getByRole('button', { name: 'Back', exact: false }).tap()
      await page.getByRole('button', { name: 'Resume', exact: true }).tap()
      await page.evaluate(() => {
        paglaDriver.s.speed = 50
      })
      await page.waitForFunction(() => paglaDriver.fx.streak.value === 0)
      await page.locator('[data-touch=pause]').tap()
      await page.getByRole('button', { name: 'Settings', exact: true }).tap()
      await page.getByRole('combobox', { name: 'Graphics', exact: true }).selectOption('0')
      await page.getByRole('combobox', { name: 'Image clarity', exact: true }).selectOption('2')
      assert.equal(await page.evaluate(() => paglaDriver.renderer.domElement.width), 844)
      await page.getByRole('combobox', { name: 'Image clarity', exact: true }).selectOption('0')
      await page.getByRole('combobox', { name: 'Resolution', exact: true }).selectOption('720')
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForFunction(
        () =>
          paglaDriver.renderer.domElement.width === 720 &&
          paglaDriver.renderer.domElement.height === 1558,
      )
      await page.getByRole('combobox', { name: 'Resolution', exact: true }).selectOption('0')
      await page.getByRole('combobox', { name: 'Image clarity', exact: true }).selectOption('1')
      await page.reload()
      await page.waitForFunction(() => window.paglaDriver?.frames >= 3, null, { timeout: 60000 })
      assert.equal(await page.evaluate(() => paglaDriver.opt.clarity), 1)
      assert.equal(await page.evaluate(() => paglaDriver.player.started), true)
    }
    console.log(name + ': density-aware portrait and landscape rendering passed')
    await context.close()
  }
  assert.deepEqual(errors, [])
  writeFileSync(output + '/report.json', JSON.stringify(report, null, 2) + '\n')
  console.log(
    'Mobile clarity profiles, anti-aliasing, texture filtering, settings, rotation and saves passed',
  )
} finally {
  await browser.close()
}
