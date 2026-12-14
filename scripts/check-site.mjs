import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative, resolve } from 'node:path'
import { chromium } from 'playwright'

// Mirror the Pages subdirectory so absolute asset paths fail locally too.
const game = 'PAGLA-DRIVER.html'
const root = resolve('artifacts/pages')
let server
async function preview() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.svg': 'image/svg+xml',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.zip': 'application/zip',
  }
  const files = new Map()
  for (const item of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue
    const path = join(item.parentPath, item.name)
    files.set('/PAGLA-DRIVER/' + relative(root, path).replaceAll('\\', '/'), path)
  }
  server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    const file = files.get(path.endsWith('/') ? path + 'index.html' : path)
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port + '/PAGLA-DRIVER/'
}

const installed = chromium.executablePath()
const cached = installed.replace(/chromium-[0-9]+/, 'chromium-1248')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    (existsSync(installed) ? installed : existsSync(cached) ? cached : undefined),
  args:
    process.platform === 'darwin'
      ? ['--enable-unsafe-webgpu', '--use-angle=metal']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const url = process.argv[2] || (await preview())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    assert.equal((await page.goto(url)).status(), 200)
    const result = await page.evaluate(async () => {
      await document.fonts.ready
      const missing = [...document.querySelectorAll('a[href^="#"]')]
        .filter((a) => a.hash && !document.getElementById(decodeURIComponent(a.hash.slice(1))))
        .map((a) => a.hash)
      const images = [...document.images].filter((img) => img.currentSrc || img.getAttribute('src'))
      await Promise.all(
        images.map(async (img) => {
          img.loading = 'eager'
          await img.decode().catch(() => missing.push(img.src))
        }),
      )
      return { missing, width: document.documentElement.scrollWidth, images: images.length }
    })
    assert.deepEqual(result.missing, [])
    assert.ok(result.width <= viewport.width, 'Overflow at ' + viewport.width + 'px')
    console.log(viewport.width + 'px layout and links OK,', result.images, 'images decoded')
    if (viewport.width < 700) {
      await page.locator('#toggle').click()
      await page.locator('nav a[href="#garage"]').click()
      assert.equal(new URL(page.url()).hash, '#garage')
      assert.ok(await page.locator('nav').isHidden())
    }
    for (const [selector, count] of [
      ['.places', 8],
      ['.cars', 5],
      ['.keys', 2],
    ]) {
      const picker = page.locator(selector)
      const buttons = picker.locator('.choices button')
      assert.equal(await buttons.count(), count)
      for (let i = 0; i < count; i++) {
        await buttons.nth(i).click()
        const panels = picker.locator('[aria-live] > *')
        assert.equal(await picker.locator('[aria-live] > :visible').count(), 1)
        assert.ok(await panels.nth(i).isVisible())
        const photo = panels.nth(i).locator('img')
        if (await photo.count()) {
          const frame = await panels.nth(i).boundingBox()
          const shot = await photo.boundingBox()
          assert.ok(
            shot.y >= frame.y - 1 && shot.y + shot.height <= frame.y + frame.height + 1,
            'Photo clipped in ' + selector,
          )
        }
      }
    }
    assert.equal(await page.locator('.routes li').count(), 6)
    assert.ok((await page.locator('.keys dl:visible').innerText()).includes('Right trigger'))
    assert.equal(await page.locator('video').getAttribute('src'), null)
    await page.locator('[data-shot]').first().click()
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.locator('#mediaTitle').textContent(), 'Ring Road Loop')
    await page.locator('#pager button').last().click()
    assert.equal(await page.locator('#mediaTitle').textContent(), 'Cockpit view')
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('dialog').isHidden())
    console.log('Gallery, city and car selectors, controls and race calendar OK')
  }
  await page.locator('.watch').click()
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.25)
  await page.locator('.close').click()
  await page.waitForFunction(() => !document.querySelector('video').hasAttribute('src'))
  console.log('Gameplay clip played on demand and stopped when closed')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.hero a[download]').click(),
  ])
  assert.equal(download.suggestedFilename(), game)
  assert.ok(
    readFileSync(await download.path()).equals(readFileSync('dist/' + game)),
    'Download differs from the build',
  )
  console.log('Offline game matches the build')

  await page.locator('.hero a[href="PAGLA-DRIVER.html"]:not([download])').click()
  await page.waitForURL(new URL(game, url).href)
  await page.waitForSelector('body[data-mode="home"] #view canvas', { timeout: 60000 })
  await page.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 })
  await page.bringToFront()
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  await page.keyboard.down('w')
  await page.waitForFunction(
    () => document.body.dataset.mode === 'drive' && Number(document.querySelector('#speed')?.textContent) > 5,
  )
  await page.keyboard.up('w')
  assert.ok(await page.locator('#radar').isVisible())
  assert.deepEqual(errors, [])
  console.log('Play opened the game, W accelerated and the radar appeared')
} finally {
  server?.close()
  await browser.close()
}
