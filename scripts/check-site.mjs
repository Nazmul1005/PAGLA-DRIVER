import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative, resolve } from 'node:path'
import { chromium } from 'playwright'
import { divisions } from '../src/world/Bangladesh.js'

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
  const selected = new Set()
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.endsWith('.mp4') && !selected.has(pathname)) errors.push('Unrequested video ' + pathname)
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const mediaPath = (file) => new URL('media/' + file, url).pathname
  async function checkClip(link, city) {
    const file = city ? 'drive-' + city.id + '.mp4' : 'highlights.mp4'
    const poster = city ? 'landmark-' + city.id + '.webp' : 'highlights.jpg'
    const title = city ? city.name + ' · ' + city.landmark : 'Gameplay highlights'
    const path = mediaPath(file)
    assert.equal(new URL(await link.getAttribute('href'), url).pathname, path)
    selected.add(path)
    await link.click()
    const player = page.locator('dialog[open] video')
    await player.waitFor({ state: 'visible' })
    assert.equal(await page.locator('#mediaTitle').textContent(), title)
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return video.error || (!video.paused && video.currentTime > 0.25)
    })
    const clip = await player.evaluate((v) => ({
      src: v.currentSrc,
      poster: v.poster,
      duration: v.duration,
      size: [v.videoWidth, v.videoHeight],
      error: v.error?.message,
    }))
    assert.ok(!clip.error, file + ' ' + clip.error)
    assert.equal(new URL(clip.src).pathname, path)
    assert.equal(new URL(clip.poster).pathname, mediaPath(poster))
    assert.deepEqual(clip.size, [1280, 720], file)
    assert.ok(Math.abs(clip.duration - (city ? 6 : 24)) < 0.05, file + ' duration ' + clip.duration)
    await page.locator('.close').click()
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      // Chromium may retain the last URL in currentSrc after releasing the resource.
      return (
        video.paused &&
        video.networkState === video.NETWORK_EMPTY &&
        video.readyState === video.HAVE_NOTHING &&
        !video.hasAttribute('src') &&
        !video.hasAttribute('poster')
      )
    })
    assert.ok(await page.locator('dialog').isHidden())
  }
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    selected.clear()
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
      ['.places', divisions.length],
      ['.cars', 5],
      ['.keys', 3],
    ]) {
      const picker = page.locator(selector)
      const buttons = picker.locator('.choices button')
      assert.equal(await buttons.count(), count)
      for (let i = 0; i < count; i++) {
        await buttons.nth(i).click()
        const panels = picker.locator('[aria-live] > *')
        assert.equal(await picker.locator('[aria-live] > :visible').count(), 1)
        assert.ok(await panels.nth(i).isVisible())
        if (selector === '.places') {
          const city = divisions[i]
          const link = panels.nth(i).locator('a[data-drive]')
          assert.equal(await link.getAttribute('data-drive'), city.id)
          // Exercise both layouts while downloading each division clip only once.
          if (i % 2 === (viewport.width < 700 ? 0 : 1)) await checkClip(link, city)
        }
        const photo = panels.nth(i).locator('img')
        if (selector === '.cars') {
          const name = await panels.nth(i).locator('h3').textContent()
          for (const angle of ['front', 'side', 'rear']) {
            const button = page.locator('[data-angle="' + angle + '"]')
            // Selecting another car retains the previous camera position.
            if (i && angle === 'front') assert.equal(await photo.getAttribute('alt'), name + ', rear view')
            await button.click()
            assert.equal(await button.getAttribute('aria-pressed'), 'true')
            const suffix = angle === 'front' ? '' : '-' + angle
            const src = new URL(await photo.getAttribute('src'), url)
            assert.equal(src.pathname, mediaPath('car-' + i + suffix + '.webp'))
            assert.match(src.searchParams.get('v'), /^[a-f0-9]{12}$/)
            assert.equal(await photo.getAttribute('alt'), name + ', ' + angle + ' view')
            assert.equal(
              await photo.evaluate(async (img) => {
                await img.decode()
                return img.naturalWidth
              }),
              1100,
            )
          }
        }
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
    assert.ok((await page.locator('.keys dl:visible').innerText()).includes('Hold Accelerate'))
    assert.equal(await page.locator('.hero .action.mobile').getAttribute('href'), game + '?touch=1')
    assert.equal(await page.locator('video').getAttribute('src'), null)
    await page.locator('[data-shot]').first().click()
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.locator('#mediaTitle').textContent(), 'Ring Road Loop')
    await page.locator('#pager button').last().click()
    assert.equal(await page.locator('#mediaTitle').textContent(), 'Cockpit view')
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('dialog').isHidden())
    console.log('Gallery, city and car selectors, controls and race calendar OK')
    await checkClip(page.locator(viewport.width < 700 ? '.movie' : '.watch'))
  }
  console.log('Gameplay reel and all eight division clips played on demand and stopped on close')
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
  const gameURL = new URL(game, url)
  await page.waitForURL(location => location.origin === gameURL.origin &&
    [gameURL.pathname, gameURL.pathname.replace(/\.html$/, '')].includes(location.pathname))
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

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  })
  mobile.on('pageerror', e => errors.push(e.message))
  await mobile.goto(url)
  assert.equal(await mobile.locator('[data-controls=touch]').getAttribute('aria-pressed'), 'true')
  await mobile.screenshot({ path: 'artifacts/mobile/showcase.jpg', quality: 85 })
  await mobile.locator('.hero .action.mobile').tap()
  await mobile.waitForSelector('body[data-mode=home]', { timeout: 60000 })
  await mobile.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 })
  assert.equal(new URL(mobile.url()).searchParams.get('touch'), '1')
  await mobile.getByRole('button', { name: 'Free Roam', exact: true }).tap()
  await mobile.locator('#touch').waitFor({ state: 'visible' })
  const gas = await mobile.locator('[data-touch=gas]').boundingBox()
  const cdp = await mobile.context().newCDPSession(mobile)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2 }],
  })
  await mobile.waitForFunction(() => Number(document.getElementById('speed').textContent) > 5)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  assert.deepEqual(errors, [])
  console.log('Play on mobile opened the touch layout and the on-screen accelerator moved the car')
} finally {
  server?.close()
  await browser.close()
}
