// Capture a close view of a named spot for detailed inspection.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'

const name = process.argv[2] || 'close'
const x = Number(process.argv[3] ?? -1040)
const z = Number(process.argv[4] ?? -160)
const yaw = Number(process.argv[5] ?? 0)
const hour = Number(process.argv[6] ?? 10)
const cam = Number(process.argv[7] ?? 0)
const cached = chromium.executablePath().replace(/chromium-\d+\//, 'chromium-1248/')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(cached) ? cached : undefined)

const b = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
  const errors = []
  page.on('pageerror', (e) => errors.push((e.stack || e.message).slice(0, 400)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 400))
  })
  await page.goto(pathToFileURL('dist/PAGLA-DRIVER.html').href + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 60000 })
  await page.evaluate(
    ({ x, z, yaw, hour, cam }) => {
      const g = window.paglaDriver
      g.opt.hour = hour
      g.opt.weather = 0
      g.opt.cam = cam
      g.opt.quality = 2
      g.show('drive')
      g.s.reset(x, z)
      g.s.speed = 0
      g.s.yaw = yaw
    },
    { x, z, yaw, hour, cam },
  )
  const from = await page.evaluate(() => paglaDriver.frames)
  await page.waitForFunction((f) => paglaDriver.frames >= f, from + 50, { timeout: 60000 })
  mkdirSync('artifacts/shots', { recursive: true })
  await page.screenshot({ path: 'artifacts/shots/' + name + '.jpg', quality: 94 })
  console.log(name, 'ok', JSON.stringify(await page.evaluate(() => ({ frames: paglaDriver.frames, draws: paglaDriver.draws }))))
  if (errors.length) console.log('ERRORS:\n' + errors.slice(0, 4).join('\n'))
} finally {
  await b.close()
}
