import { chromium } from 'playwright'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { divisions } from '../src/world/Bangladesh.js'
import { cars } from '../src/vehicles/Cars.js'

const out = process.argv.includes('--preview')
  ? 'artifacts/showcase-preview/'
  : 'artifacts/showcase-frames/'
const game = 'dist/PAGLA-DRIVER.html'
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const build = hash(game)
const viewport = { width: 1280, height: 720 }
const frame = (name, i) => out + name + '-' + String(i).padStart(3, '0') + '.jpg'
const preview = process.argv.includes('--preview')
const media = 'site/media/',
  docs = 'docs/showcase/'
mkdirSync(out, { recursive: true })

async function record() {
  if (!preview) writeFileSync(out + 'build.txt', '')
  const path = chromium.executablePath()
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync(path) ? path : path.replace(/chromium-[0-9]+/, 'chromium-1248')),
    args: ['--enable-unsafe-webgpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
  })
  try {
    const page = await browser.newPage({ viewport, offline: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    // Drive the built game at 120 physics ticks and 24 rendered frames per second.
    // Leave UI callbacks, including the two frames used for travel, on the browser clock.
    await page.addInitScript(() => {
      const next = requestAnimationFrame.bind(window),
        interval = setInterval.bind(window)
      window.requestAnimationFrame = (fn) => {
        if (window.paglaDriver?.frames > 3 && fn.toString().includes('document.hidden')) {
          window.draw = fn
          return 0
        }
        return next(fn)
      }
      window.setInterval = (fn, ms, ...args) => (ms === 6 ? 0 : interval(fn, ms, ...args))
    })
    await page.goto(pathToFileURL(game).href + '?debug=1')
    await page.waitForFunction(() => !!window.draw, null, { polling: 80, timeout: 60000 })
    console.log('Recording', build, await page.evaluate(() => paglaDriver.backend))
    await page.evaluate(async () => {
      await document.fonts.ready
      const g = (window.g = window.paglaDriver)
      const logo = document.querySelector('.brand').cloneNode(true)
      const camera = g.rig.update.bind(g.rig)
      let now = performance.now()
      window.advance = () => {
        g.ui.last = 0
        if (g.frames % 61 === 0) g.resize()
        const prev = g.frames
        window.draw((now += 1000 / 24))
        if (g.frames !== prev + 1 || g.fx.failed) throw Error('Scene failed to render')
      }
      window.point = (from, at, fov) => {
        g.rig.update = (cam) => {
          cam.position.set(...from)
          cam.lookAt(...at)
          cam.fov = fov
          cam.updateProjectionMatrix()
        }
      }
      window.scene = (hour, wet, cam = 0, clean = false) => {
        Object.assign(g.opt, { quality: 2, scale: 1.3, volume: 0, hour, weather: 0, cam })
        g.sky.wet = wet
        g.rig.fresh = true
        g.rig.update = camera
        g.resize()
        for (const id of ['shade', 'hud', 'ui', 'toast']) {
          const style = document.getElementById(id).style
          if (clean || id === 'toast') style.setProperty('display', 'none', 'important')
          else style.removeProperty('display')
        }
      }
      window.run = (ticks = 5, gas = 1) => {
        g.input.gas = gas
        for (let t = 0; t < ticks; t++) g.tick()
      }
      window.brand = () => {
        const cover = document.createElement('div')
        cover.id = 'cover'
        cover.style.cssText =
          'position:absolute;inset:0;background:linear-gradient(90deg,#031024f5 0%,#040e22ce 26%,transparent 59%);display:flex;align-items:center;padding-left:6.5%'
        logo.style.cssText = 'font-size:27px;width:610px;margin:0'
        cover.append(logo)
        document.body.append(cover)
      }
    })
    const snap = async (path) => {
      // Wait for the compositor to present the canvas at the new viewport and camera.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
      )
      if (errors.length) throw Error(errors[0])
      await page.screenshot({ type: 'jpeg', quality: 96, path, timeout: 30000 })
    }
    const still = async (name) => {
      for (let i = 0; i < 5; i++) {
        await page.evaluate(() => advance())
        await page.waitForTimeout(80)
      }
      await page.waitForTimeout(160)
      await snap(out + name + '.jpg')
    }
    async function take(name, frames, setup, move, arg) {
      await page.evaluate(setup, arg)
      await page.evaluate(() => {
        advance()
        advance()
      })
      await page.waitForTimeout(125)
      for (let i = 0; i < frames; i++) {
        await page.evaluate(move, [i / (frames - 1), arg])
        if (!preview || [0, Math.floor(frames / 2), frames - 1].includes(i)) await snap(frame(name, i))
      }
      console.log(
        name,
        frames,
        await page.evaluate(() => [
          g.city.id,
          g.mode,
          Math.round(g.s.speed * 3.6),
          Math.round(g.s.z),
          g.s.damage,
        ]),
      )
    }
    await page.setViewportSize({ width: 1800, height: 790 })
    await page.evaluate(() => {
      scene(21, 0.97, 0, true)
      g.time = 10
      g.player.colors[0] = '#29c8fa'
      point([-8.65, 1.38, 86.35], [-5.52, 1.25, 78.8], 34)
    })
    await still('night')
    await page.evaluate(() => brand())
    await snap(out + 'cover.jpg')
    await page.evaluate(() => document.getElementById('cover').remove())
    await page.setViewportSize({ width: 1100, height: 550 })
    for (const [i, car] of cars.entries()) {
      await page.evaluate(
        ([i, color]) => {
          g.player.index = i
          g.player.colors[i] = color
          g.refresh()
          scene(15.5, 0.68, 0, true)
          point([-8.88, 1.42, 74.92], [-4, 0.86, 80], 28)
        },
        [i, car.color],
      )
      await still('car-' + i)
      await page.evaluate(() => point([4.2, 1.12, 80], [-4, 0.70, 80], 21.6))
      await still('car-' + i + '-side')
      await page.evaluate(() => point([-9.32, 1.57, 85.3], [-4, 0.73, 80.24], 24))
      await still('car-' + i + '-rear')
    }
    await page.setViewportSize(viewport)
    await page.evaluate(() => {
      g.player.index = 0
      g.refresh()
      g.player.colors[0] = '#29c8fa'
      scene(17.5, 0.72)
      g.do('divisions')
    })
    await still('divisions')
    await page.evaluate(() => {
      g.do('drive')
      g.do('map')
    })
    await still('map')
    await take(
      'garage',
      72,
      () => {
        g.back()
        g.time = 10
        g.do('garage')
        g.rig.look = -1.64
        scene(20, 0.9)
      },
      () => advance(),
    )
    await take(
      'beauty',
      48,
      () => {
        g.do('home')
        scene(21, 0.94, 0, true)
      },
      ([t]) => {
        const a = 1.08 - 0.68 * t,
          r = 7.05 + 0.7 * t
        point([-4 - Math.sin(a) * r, 1.05 + 0.6 * t, 80 + Math.cos(a) * r], [-4, 0.94, 79.8], 31)
        advance()
      },
    )
    await take(
      'race',
      120,
      () => {
        g.player.colors[0] = '#e1edff'
        g.do('race', 0)
        scene(21, 0.94)
        run(360, 0)
        run(245, 0.16)
        run(264)
      },
      () => {
        run()
        advance()
      },
    )
    await take(
      'cabin',
      72,
      () => scene(17.65, 0.65, 2),
      () => {
        run()
        advance()
      },
    )
    await take(
      'city',
      72,
      () => {
        g.do('home')
        g.do('tour')
        g.rig.elapsed = 1.1
        scene(16, 0.4, 0, true)
      },
      () => advance(),
    )
    await take(
      'ring',
      72,
      () => {
        g.do('home')
        g.do('garage')
        g.player.credits = 3500
        g.do('preview', 1)
        g.do('select')
        g.do('race', 1)
        scene(14, 0.22, 1)
        run(360, 0)
        run(195, 0.28)
        run(420)
      },
      () => {
        run()
        advance()
      },
    )
    await page.evaluate(() => g.do('free'))
    for (const [i, { id }] of divisions.entries()) {
      await page.evaluate((id) => {
        g.do('divisions')
        g.do('travel', id)
      }, id)
      await page.waitForFunction((id) => g.city.id === id && g.mode === 'drive', id, { polling: 80 })
      await take(
        'drive-' + id,
        84,
        (i) => {
          g.player.index = [0, 1, 3, 4, 2, 0, 1, 3][i]
          g.refresh()
          g.show('drive')
          scene(
            [15, 10, 17, 14, 8, 16, 11, 9][i],
            [0.24, 0.1, 0.4, 0.55, 0.63, 0.18, 0.03, 0.27][i],
            i % 2,
          )
          g.s.reset(-4, i === 0 ? 98 : 82)
          g.s.speed = 22
          g.time = 3 + i
          run(15, 0.5)
        },
        ([t, i]) => {
          run(5, 0.52)
          g.rig.look = (0.16 - 0.3 * t) * (i % 2 ? 1 : -1)
          advance()
        },
        i,
      )
      await take(
        'landmark-' + id,
        60,
        (i) => {
          g.do('tour')
          scene([12, 10, 16, 14, 9, 15, 11, 9][i], 0.15, 0, true)
          const title = document.createElement('div')
          title.id = 'division-title'
          title.style.cssText =
            'position:absolute;bottom:40px;left:48px;padding:10px 20px;background:#031227e8;color:white;font:800 italic 32px Cond;border-left:5px solid #65f0c2;display:flex;align-items:center;gap:16px'
          title.textContent = g.city.name.toUpperCase()
          const bn = document.createElement('span')
          bn.lang = 'bn'
          bn.style.cssText = 'font:700 21px Bangla;color:#9fffe1'
          bn.textContent = g.city.bn
          title.append(bn)
          document.body.append(title)
        },
        ([t, i]) => {
          const a = (i % 2 ? 1 - t : t) - 0.5
          const h = [10, 11.5, 6.5, 7, 11.4, 8, 9, 9][i]
          point(
            [8 - 3 * t, 8 + 6 * t, -66 + 30 * a + 15],
            [-38, h, -66],
            i === 4 ? 43 : i === 1 ? 46 : 40,
          )
          advance()
        },
        i,
      )
      await page.evaluate(() => document.getElementById('division-title').remove())
      await snap(out + 'poster-' + id + '.jpg')
    }
    if (errors.length) throw Error(errors[0])
    if (!preview) writeFileSync(out + 'build.txt', build)
  } finally {
    await browser.close()
  }
}

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args])
const jpeg = (src, name, width) =>
  ffmpeg(
    '-i',
    src,
    '-vf',
    'scale=' + width + ':-2:flags=lanczos',
    '-q:v',
    '2',
    '-frames:v',
    '1',
    docs + name + '.jpg',
  )
const webp = (src, name, width, height) =>
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '87',
    '-resize',
    String(width),
    String(height),
    src,
    '-o',
    media + name + '.webp',
  ])

// Splice the original frames before H.264 compression. Each entry is a shot,
// its duration in frames, and the first frame to include.
function encode(file, shots) {
  const list = shots.flatMap(([name, count, start = 0]) =>
    Array.from({ length: count }, (_, i) => frame(name, start + i)),
  )
  const input = out + 'edit-%04d.jpg'
  for (const [i, src] of list.entries())
    copyFileSync(src, out + 'edit-' + String(i).padStart(4, '0') + '.jpg')
  ffmpeg(
    '-framerate',
    '24',
    '-i',
    input,
    '-frames:v',
    String(list.length),
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace',
    'bt709',
    '-c:v',
    'libx264',
    '-crf',
    '23',
    '-preset',
    'slow',
    '-g',
    '48',
    '-movflags',
    '+faststart',
    file,
  )
  console.log(file, list.length / 24, 'seconds')
}
function publishMedia() {
  if (readFileSync(out + 'build.txt', 'utf8') !== build || hash(game) !== build)
    throw Error('Record frames for this build first')
  for (const { id } of divisions) {
    encode(media + 'drive-' + id + '.mp4', [
      ['drive-' + id, 84],
      ['landmark-' + id, 60],
    ])
    webp(out + 'poster-' + id + '.jpg', 'landmark-' + id, 896, 504)
  }
  encode(docs + 'highlights.mp4', [
    ['race', 96],
    ['cabin', 60, 6],
    ['city', 48, 8],
    ...divisions.map(({ id }) => ['landmark-' + id, 24, 17]),
    ['garage', 60, 4],
    ['ring', 72],
    ['beauty', 48],
  ])
  webp(out + 'night.jpg', 'night', 1800, 790)
  for (const [i, car] of cars.entries()) {
    const name = 'car-' + i,
      src = out + name + '.jpg'
    webp(src, name, 1100, 550)
    for (const view of ['side', 'rear']) {
      const angle = name + '-' + view
      webp(out + angle + '.jpg', angle, 1100, 550)
    }
    jpeg(src, car.name.toLowerCase().replaceAll(' ', '-'), 512)
  }
  for (const name of ['garage', 'ring', 'city', 'cabin']) webp(frame(name, 32), name, 1280, 720)
  jpeg(out + 'cover.jpg', 'bangladesh', 1800)
  jpeg(out + 'poster-dhaka.jpg', 'dhaka-shaheed-minar', 896)
  jpeg(out + 'poster-sylhet.jpg', 'sylhet-clock', 896)
  jpeg(out + 'divisions.jpg', 'dhaka-divisions', 1152)
  jpeg(out + 'map.jpg', 'dhaka-map', 1152)
  jpeg(frame('garage', 30), 'dhaka-garage', 1152)
  jpeg(frame('cabin', 32), 'dhaka-cockpit', 1152)
  jpeg(frame('race', 34), 'highlights', 1280)
  jpeg(frame('race', 40), 'dhaka-sprint', 880)
  // A smaller looping excerpt for GitHub's README, with a reduced-motion still.
  ffmpeg(
    '-framerate',
    '24',
    '-i',
    out + 'race-%03d.jpg',
    '-vf',
    'fps=12,scale=880:-2:flags=lanczos',
    '-frames:v',
    '60',
    out + 'loop-%03d.png',
  )
  const loop = Array.from(
    { length: 60 },
    (_, i) => out + 'loop-' + String(i + 1).padStart(3, '0') + '.png',
  )
  execFileSync('img2webp', [
    '-loop',
    '0',
    '-lossy',
    '-q',
    '68',
    '-d',
    '83',
    ...loop,
    '-o',
    docs + 'dhaka-sprint.webp',
  ])
  writeFileSync('site/capture.sha256', build + String.fromCharCode(10))
}
if (!process.argv.includes('--encode')) await record()
if (!preview) publishMedia()
