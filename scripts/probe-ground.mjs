// Report the rendered colour of the ground at a point in the live game.
// Usage: node scripts/probe-ground.mjs [x] [z]
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const x = Number(process.argv[2] ?? -1480)
const z = Number(process.argv[3] ?? -600)

const cached = chromium.executablePath().replace(/chromium-\d+\//, 'chromium-1248/')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(cached) ? cached : undefined)

const b = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await b.newPage({ viewport: { width: 640, height: 400 }, offline: true })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('PAGE ERROR:', m.text())
  })
  await page.goto(pathToFileURL('dist/PAGLA-DRIVER.html').href + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 90000 })
  const out = await page.evaluate(
    ({ x, z }) => {
      const d = window.paglaDriver
      // Drop the camera above the probe looking straight down, and let the
      // renderer draw one frame.
      const cam = d.camera
      cam.position.set(x, 60, z + 0.01)
      cam.lookAt(x, 0, z)
      cam.updateMatrixWorld(true)
      d.renderer.render(d.scene, cam)
      const gl = d.renderer.getContext()
      const px = new Uint8Array(4)
      const read = (dx, dy) => {
        gl.readPixels(320 + dx, 200 - dy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
        return [px[0], px[1], px[2]]
      }
      return {
        center: read(0, 0),
        left: read(-60, 0),
        right: read(60, 0),
        near: read(0, 60),
        far: read(0, -60),
      }
    },
    { x, z },
  )
  console.log(x, z, JSON.stringify(out))
} finally {
  await b.close()
}
