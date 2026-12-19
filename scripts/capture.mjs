// Capture the set of views that the website and the review both need.
// Usage: node scripts/capture.mjs [outdir]
import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const out = process.argv[2] || 'artifacts/shots'
const cached = chromium.executablePath().replace(/chromium-\d+\//, 'chromium-1248/')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(cached) ? cached : undefined)

const b = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})

// name, x, z, yaw, hour, weather, camera
const VIEWS = [
  ['city-day', 0, 80, 0, 10, 0, 0],
  ['city-dusk', 0, 80, 0, 18, 0, 0],
  ['city-night', 0, 80, 0, 22, 0, 0],
  ['city-rain', 0, 80, 0, 14, 3, 0],
  ['city-cockpit', 0, 80, 0, 11, 0, 3],
  ['city-aerial', 0, 80, 0, 10, 0, 9],
  ['city-street', 0, 400, 0, 10, 0, 0],
  ['city-flyover', 0, 560, 0, 11, 0, 0],
  ['village-day', -560, -560, 0, 9, 0, 0],
  ['village-dusk', -560, -560, 0, 18, 0, 0],
  ['village-aerial', -720, -1040, 0, 10, 0, 9],
  ['countryside', -900, -400, 0, 8, 0, 0],
  ['countryside-aerial', -900, -400, 0, 10, 0, 9],
  ['farmland', -1480, -600, 0, 8, 0, 0],
  ['farmland-aerial', -1480, -600, 0, 10, 0, 9],
  ['forest', -1320, -200, 0, 8, 0, 0],
  ['forest-aerial', -1320, -200, 0, 10, 0, 9],
  ['coast', -200, 1000, 0, 16, 0, 0],
  ['ring-road', 0, 640, 0, 11, 0, 0],
]

try {
  const page = await b.newPage({ viewport: { width: 1600, height: 900 }, offline: true })
  const errors = []
  page.on('pageerror', (e) => errors.push((e.stack || e.message).slice(0, 400)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 400))
  })
  await page.goto(pathToFileURL('dist/PAGLA-DRIVER.html').href + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 90000 })
  mkdirSync(out, { recursive: true })

  for (const [name, x, z, yaw, hour, weather, cam] of VIEWS) {
    await page.evaluate(
      ({ x, z, yaw, hour, weather, cam }) => {
        const g = window.paglaDriver
        g.opt.hour = hour
        g.opt.weather = weather
        g.opt.quality = 2
        g.opt.cam = cam
        g.show('drive')
        g.rig.update = g.rigFollow || g.rig.update
        g.s.reset(x, z, yaw)
        g.s.speed = 0
        g.s.yaw = yaw
      },
      { x, z, yaw, hour, weather, cam },
    )
    const from = await page.evaluate(() => paglaDriver.frames)
    await page.waitForFunction((f) => paglaDriver.frames >= f, from + 90, { timeout: 180000 })
    await page.screenshot({ path: out + '/' + name + '.jpg', quality: 92 })
    console.log('captured', name)
  }

  const stats = await page.evaluate(() => {
    const g = window.paglaDriver
    return {
      backend: g.backend,
      frames: g.frames,
      draws: g.draws,
      night: +g.sky.night.toFixed(3),
      sunIntensity: +g.fx.sun.intensity.toFixed(3),
      environmentIntensity: +g.scene.environmentIntensity.toFixed(3),
      geometries: g.renderer.info.memory.geometries,
      textures: g.renderer.info.memory.textures,
      programs: g.renderer.info.programs?.length ?? 0,
      calls: g.renderer.info.render.calls,
      triangles: g.renderer.info.render.triangles,
    }
  })
  console.log('stats', JSON.stringify(stats, null, 2))
  if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 6).join('\n'))
} finally {
  await b.close()
}
