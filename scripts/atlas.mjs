// Render the world atlas to a PNG so the painted tiles can be inspected.
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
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
  const page = await b.newPage({ viewport: { width: 900, height: 700 }, offline: true })
  page.on('pageerror', (e) => console.log('ERR', e.message))
  await page.goto(pathToFileURL('dist/PAGLA-DRIVER.html').href + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 60000 })
  mkdirSync('artifacts/shots', { recursive: true })
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2048
    canvas.height = 3072
    const ctx = canvas.getContext('2d')
    // The atlas is built once and kept on the city material.
    const city = window.paglaDriver.city?.()
    const mat = city?.lit
    const map = mat?.map
    if (!map?.image) return null
    ctx.drawImage(map.image, 0, 0)
    return canvas.toDataURL('image/png')
  })
  if (!data) {
    console.log('atlas image not reachable')
  } else {
    writeFileSync('artifacts/shots/atlas.png', Buffer.from(data.split(',')[1], 'base64'))
    console.log('wrote artifacts/shots/atlas.png')
  }
} finally {
  await b.close()
}
