// Capture a single named view, so one shot can be re-taken while working.
// Usage: node scripts/shot.mjs <name> <x> <z> <hour> <weather> <cam> [outdir]
import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const [name, x, z, hour, weather, cam] = process.argv.slice(2)
const out = process.argv[8] || 'artifacts/shots'
const cached = chromium.executablePath().replace(/chromium-\d+\//, 'chromium-1248/')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(cached) ? cached : undefined)

const b = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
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
  await page.evaluate(
    ({ x, z, hour, weather, cam }) => {
      const g = window.paglaDriver
      g.opt.hour = +hour
      g.opt.weather = +weather
      g.opt.quality = 2
      g.opt.cam = +cam
      g.show('drive')
      g.rig.update = g.rigFollow || g.rig.update
      g.s.reset(+x, +z, 0)
      g.s.speed = 0
      g.s.yaw = 0
    },
    { x, z, hour, weather, cam },
  )
  const from = await page.evaluate(() => paglaDriver.frames)
  await page.waitForFunction((f) => paglaDriver.frames >= f, from + 90, { timeout: 180000 })
  await page.screenshot({ path: `${out}/${name}.jpg`, quality: 92 })
  console.log('captured', name)
  if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 6).join('\n'))
} finally {
  await b.close()
}
