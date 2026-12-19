// Find village clusters and capture them.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'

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
  page.on('pageerror', (e) => errors.push((e.stack || e.message).slice(0, 600)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 600))
  })
  await page.goto(pathToFileURL('dist/PAGLA-DRIVER.html').href + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 60000 })

  // Ask the running world where its settlements landed, so the shots always
  // land on real geometry instead of guessed coordinates.
  const spots = await page.evaluate(() => window.paglaDriver.villages?.() ?? [])
  console.log('probe', JSON.stringify(spots))

  mkdirSync('artifacts/shots', { recursive: true })
  for (const [name, x, z] of spots) {
    await page.evaluate(
      ({ x, z }) => {
        const g = window.paglaDriver
        g.opt.hour = 10
        g.opt.weather = 0
        g.opt.cam = 0
        g.opt.quality = 2
        g.show('drive')
        // The aerial pass overrides the camera rig, so it is restored for
        // every ground level shot.
        g.rig.update = g.rigFollow || g.rig.update
        g.s.reset(x, z)
        g.s.speed = 0
        g.s.yaw = 0
      },
      { x, z },
    )
    const from = await page.evaluate(() => paglaDriver.frames)
    // The sky, the fog and the wetness all settle over a few seconds, so the
    // shot is taken once the weather has actually arrived.
    await page.waitForFunction((f) => paglaDriver.frames >= f, from + 120, { timeout: 180000 })
    await page.screenshot({ path: 'artifacts/shots/' + name + '.jpg', quality: 92 })
    // A high pass over the same spot shows the whole layout of the village.
    await page.evaluate(
      ({ x, z }) => {
        const g = window.paglaDriver
        g.camera.position.set(x + 150, 130, z + 150)
        g.camera.lookAt(x, 0, z)
        g.rig.update = () => {}
      },
      { x, z },
    )
    const aerial = await page.evaluate(() => paglaDriver.frames)
    await page.waitForFunction((f) => paglaDriver.frames >= f, aerial + 4, { timeout: 60000 })
    await page.screenshot({ path: 'artifacts/shots/' + name + '-aerial.jpg', quality: 92 })
  }
  console.log('captured', spots.map((s) => s[0]).join(' '))
  if (errors.length) console.log('ERRORS:\n' + errors.slice(0, 4).join('\n'))
} finally {
  await b.close()
}
