import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { metropolis } from '../src/world/Bangladesh.js'

const option = (name, fallback) => {
  const i = process.argv.indexOf(name)
  return i < 0 ? fallback : process.argv[i + 1]
}
const output = option('--output', 'artifacts/performance/latest.json')
const cpu = Number(option('--cpu', '4'))
const duration = Number(option('--duration', '6000'))
const backend = option('--backend', 'metal')
const game = option('--game', 'dist/PAGLA-DRIVER.html')
const mobile = process.argv.includes('--mobile')
const executable = chromium.executablePath()
const cached = executable.replace(/chromium-\d+/, 'chromium-1248')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || (existsSync(executable) ? executable : cached),
  args: ['--enable-unsafe-webgpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
try {
  const page = await browser.newPage({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    ...(mobile ? { deviceScaleFactor: 2.75, isMobile: true, hasTouch: true } : {}),
    offline: true,
  })
  if (mobile) await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 })
    Object.defineProperty(navigator, 'deviceMemory', { value: 4 })
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(pathToFileURL(game).href + '?debug=1' + (process.argv.includes('--adaptive') ? '' : '&benchmark=1') + (backend === 'gpu' ? '' : '&gl=1'))
  await page.waitForFunction(() => window.paglaDriver?.frames >= 10, null, { timeout: 60000 })
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  await page.evaluate(() => {
    const g = paglaDriver
    Object.assign(g.opt, { hour: 17, weather: 2, volume: 0 })
    window.recording = null
    const wrap = (object, key, label) => {
      const original = object[key]
      object[key] = function (...args) {
        if (!window.recording) return original.apply(this, args)
        const start = performance.now()
        const result = original.apply(this, args)
        const entry = window.recording.methods[label] ||= []
        entry.push(performance.now() - start)
        return result
      }
    }
    for (const [object, key, name] of [
      [g, 'tick', 'physics'], [g.ui, 'update', 'hud'],
      [g.fx, 'render', 'render'], [g.fx, 'lights', 'lighting'],
      [g.fx.probe, 'update', 'environment'], [g.roads, 'update', 'roads'],
      [g.life, 'update', 'actors'], [g, 'resize', 'resize'],
    ]) wrap(object, key, name)
    new PerformanceObserver(list => {
      if (window.recording) window.recording.longTasks.push(...list.getEntries().map(e => e.duration))
    }).observe({ type: 'longtask', buffered: false })
    let previous = 0
    const frame = time => {
      requestAnimationFrame(frame)
      if (window.recording && previous) window.recording.frames.push(time - previous)
      previous = time
    }
    requestAnimationFrame(frame)
  })
  const plan = metropolis()
  const edge = plan.additions.find(e => e.a.x < -2500 && e.a.z < -1600)
  const position = plan.at(edge, edge.length / 2)
  const cases = [
    { name: 'menu', mode: 'home' },
    { name: mobile ? 'downtown-driving' : 'downtown', mode: 'drive', x: -4, z: 80, yaw: 0, gas: mobile },
    { name: 'metropolitan-navigation', mode: 'drive', ...position, waypoint: [2800, -2400] },
    ...(mobile ? [{ name: 'rain-driving', mode: 'drive', x: -4, z: 80, yaw: 0, gas: true, weather: 3 }] : []),
  ]
  const reports = []
  for (const scenario of cases) {
    if (option('--scenario', scenario.name) !== scenario.name) continue
    await page.evaluate(scenario => {
      const g = paglaDriver
      g.show(scenario.mode)
      g.opt.weather = scenario.weather ?? 2
      g.waypoint = scenario.waypoint ?? null
      if (scenario.mode === 'drive') g.s.reset(scenario.x, scenario.z, scenario.yaw)
    }, scenario)
    await page.waitForTimeout(2500)
    if (scenario.gas) {
      const box = await page.locator('[data-touch=gas]').boundingBox()
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] })
    }
    await page.evaluate(() => {
      window.environmentVersion = paglaDriver.fx.probe.map.version
      window.startTravel = paglaDriver.s.travel
      window.recording = { frames: [], methods: {}, longTasks: [] }
    })
    if (process.argv.includes('--profile')) {
      await session.send('Profiler.enable')
      await session.send('Profiler.start')
    }
    await page.waitForTimeout(duration)
    if (process.argv.includes('--profile')) {
      const { profile } = await session.send('Profiler.stop')
      mkdirSync(dirname(output), { recursive: true })
      writeFileSync(output + '.' + scenario.name + '.cpuprofile', JSON.stringify(profile))
    }
    const report = await page.evaluate(() => {
      const data = window.recording, g = paglaDriver
      window.recording = null
      const stats = values => {
        const sorted = values.slice().sort((a, b) => a - b)
        const total = values.reduce((a, b) => a + b, 0)
        return { count: values.length, total, mean: total / Math.max(1, values.length), p50: sorted[Math.floor(sorted.length * 0.5)] ?? 0, p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0, max: sorted.at(-1) ?? 0 }
      }
      return {
        frames: stats(data.frames), framesOver50ms: data.frames.filter(t => t > 50).length,
        methods: Object.fromEntries(Object.entries(data.methods).map(([key, values]) => [key, stats(values)])),
        longTasks: stats(data.longTasks), environmentUploads: g.fx.probe.map.version - window.environmentVersion,
        draws: g.draws, memory: g.renderer.info.memory, backend: g.backend,
        renderSize: [g.renderer.domElement.width, g.renderer.domElement.height],
        distanceDriven: g.s.travel - window.startTravel, throttle: g.input.gas,
      }
    })
    if (scenario.gas) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    reports.push({ name: scenario.name, ...report })
    console.log(JSON.stringify({ name: scenario.name, fps: +(1000 / report.frames.mean).toFixed(1), frameP95: report.frames.p95, longTasks: report.longTasks.count, environmentUploads: report.environmentUploads, hudMs: +report.methods.hud.mean.toFixed(3), renderSize: report.renderSize }))
  }
  if (errors.length) throw Error(errors.join('\n'))
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, JSON.stringify({ mobile, cpuThrottle: cpu, durationMs: duration, browser: browser.version(), reports }, null, 2) + '\n')
  console.log('Saved ' + output)
} finally {
  await browser.close()
}
