// Probe what the built world actually contains at a point.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const cached = chromium.executablePath().replace(/chromium-\d+\//, 'chromium-1248/')
const executablePath =
  process.env.CHROMIUM_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(cached) ? cached : undefined)

const POINTS = process.argv.slice(2).map((s) => s.split(',').map(Number))

const b = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await b.newPage({ viewport: { width: 800, height: 600 }, offline: true })
  page.on('pageerror', (e) => console.log('ERR', e.message))
  await page.goto(pathToFileURL('dist/PAGLA-DRIVER.html').href + '?debug=1&gl=1')
  await page.waitForFunction(() => window.paglaDriver?.frames >= 2, null, { timeout: 90000 })
  const out = await page.evaluate((pts) => {
    const g = window.paglaDriver
    const c = g.city?.()
    return {
      villages: g.villages?.() ?? [],
      blocks: (c?.blocks ?? []).length,
      sample: pts.map(([x, z]) => {
        const near = (c?.blocks ?? []).filter((bl) => Math.abs(bl.x - x) < 200 && Math.abs(bl.z - z) < 200)
        return {
          x,
          z,
          nearbyBlocks: near.map((bl) => [bl.x, bl.z]),
          farVerts: near.reduce((s, bl) => s + (bl.far?.count ?? 0), 0),
          nearVerts: near.reduce((s, bl) => s + (bl.near?.count ?? 0), 0),
          treeVerts: near.reduce((s, bl) => s + (bl.trees?.count ?? 0), 0),
        }
      }),
    }
  }, POINTS)
  console.log(JSON.stringify(out, null, 2))
} finally {
  await b.close()
}
