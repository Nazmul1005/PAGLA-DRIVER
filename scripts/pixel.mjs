// Sample pixels out of the live render so the colour of a surface can be
// checked against the colour it was painted.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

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
  page.on('pageerror', (e) => console.log('ERR', e.message))
  await page.goto(pathToFileURL('dist/PAGLA-DRIVER.html').href + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 60000 })
  const out = await page.evaluate(() => {
    const g = window.paglaDriver
    g.opt.hour = 10
    g.opt.weather = 0
    g.show('drive')
    g.s.reset(-1040, -240)
    return { canvas: !!document.querySelector('canvas') }
  })
  const from = await page.evaluate(() => paglaDriver.frames)
  await page.waitForFunction((f) => paglaDriver.frames >= f, from + 120, { timeout: 180000 })
  // Read the pixels straight out of the WebGPU canvas through a 2D copy.
  const px = await page.evaluate(() => {
    const src = document.querySelector('canvas')
    const c = document.createElement('canvas')
    c.width = src.width
    c.height = src.height
    const ctx = c.getContext('2d')
    ctx.drawImage(src, 0, 0)
    // Sample a grid and report the most saturated blues.
    const hits = []
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    for (let y = 0; y < c.height; y += 2)
      for (let x = 0; x < c.width; x += 2) {
        const i = (y * c.width + x) * 4
        const r = d[i], gg = d[i + 1], bl = d[i + 2]
        if (bl > 120 && bl > r + 45 && bl > gg + 25) hits.push([x, y, r, gg, bl])
      }
    return { total: hits.length, sample: hits.slice(0, 12), size: [c.width, c.height] }
  })
  console.log(JSON.stringify(px, null, 1))
} finally {
  await b.close()
}
