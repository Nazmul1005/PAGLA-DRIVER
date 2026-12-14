import { clamp, district } from '../world/Layout.js'
import { menuMusic } from './MenuMusic.js'

const banks = { Street: 4, Drift: 6, Sport: 6, Muscle: 8, Hyper: 10 }

// Long-running nodes are shared. Only momentary impacts and UI notes create
// more voices. AudioParam envelopes also run between browser frames.
export class Sound {
  start() {
    if (this.disabled) return
    try {
      if (!this.ctx) this.setup(new AudioContext({ latencyHint: 'interactive' }))
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      this.disabled = true
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  setup(ctx) {
    this.ctx = ctx
    const gain = (out, level = 0) => {
      const node = ctx.createGain()
      node.gain.value = level
      node.connect(out)
      return node
    }
    const lowPass = (out, hz) => {
      const node = ctx.createBiquadFilter()
      node.type = 'lowpass'
      node.frequency.value = hz
      node.connect(out)
      return node
    }
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 8
    limiter.knee.value = 10
    limiter.connect(ctx.destination)
    this.main = gain(limiter, 0)
    this.music = gain(this.main)
    this.drive = gain(this.main)
    this.cabin = lowPass(this.drive, 14000)
    // Reflections off the tunnel walls. A low-pass feedback path loses
    // high frequencies and energy on every trip around the delay line.
    this.echo = gain(this.drive)
    const delay = ctx.createDelay(0.25)
    delay.delayTime.value = 0.104
    this.cabin.connect(delay)
    const filtered = lowPass(this.echo, 1650)
    delay.connect(filtered)
    filtered.connect(gain(delay, 0.34))

    const pan = () => {
      const node = ctx.createStereoPanner()
      node.connect(this.cabin)
      return node
    }
    this.railPan = pan()
    this.riverPan = pan()
    this.noise = ctx.createBuffer(1, Math.ceil(3.1 * ctx.sampleRate), ctx.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const hiss = (hz, q, type = 'bandpass', out = this.cabin) => {
      const input = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        level = gain(out)
      f.type = type
      f.frequency.value = hz
      f.Q.value = q
      input.buffer = this.noise
      input.loop = true
      input.connect(f).connect(level)
      input.start(0, Math.random() * 3)
      return { pitch: f.frequency, level: level.gain }
    }
    const tone = (wave, out = this.cabin) => {
      const o = ctx.createOscillator(),
        level = gain(out)
      if (typeof wave === 'string') o.type = wave
      else o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(wave.length), new Float32Array(wave)))
      o.connect(level)
      o.start()
      return { pitch: o.frequency, level: level.gain }
    }
    this.intake = lowPass(this.cabin, 790)
    // Harmonic coefficients describe the exhaust pulse and the lower
    // mechanical rumble. Both are locked to the crankshaft speed.
    this.exhaust = tone(
      [0, 0.74, 0.35, 0.24, 0.19, 0.24, 0.21, 0.08, 0.07, 0.045, 0.04, 0.023, 0.021, 0.01],
      this.intake,
    )
    this.crank = tone([0, 0.14, 1, 0.43, 0.08, 0.16, 0.09, 0.056, 0.02], this.intake)
    this.gears = tone('sine')
    this.combustion = hiss(230, 0.83)
    this.tires = hiss(950, 9)
    this.scrub = hiss(730, 1.1)
    this.metal = hiss(1780, 2.2)
    this.hitPan = pan()
    this.wind = hiss(560, 0.65, 'lowpass')
    this.rain = hiss(4700, 0.52)
    this.rainSide = hiss(2100, 0.79)
    this.city = hiss(350, 1)
    this.river = hiss(1700, 0.4, 'bandpass', this.riverPan)
    this.rails = hiss(540, 0.65, 'bandpass', this.railPan)
    this.motor = tone('triangle', this.railPan)
    this.hitTime = -1

    // Share a single playhead across menus, previews and trips. Keep engine
    // audio available even if the browser cannot allocate the music buffer.
    try {
      const track = ctx.createBufferSource()
      track.buffer = menuMusic(ctx)
      track.loop = true
      track.connect(this.music)
      track.start()
    } catch (error) {
      console.warn('Menu music unavailable', error)
    }
  }

  // Two envelope types share the same one-shot routing. A zero final pitch
  // selects a low-pass filtered noise burst in place of a pitched note.
  burst(hz, endHz, level, duration, offset = 0, out = this.cabin) {
    const ctx = this.ctx
    if (ctx?.state !== 'running') return
    const t = ctx.currentTime + offset,
      envelope = ctx.createGain()
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(level, t + 0.006)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    envelope.connect(out)
    let src
    if (endHz) {
      src = ctx.createOscillator()
      src.frequency.setValueAtTime(hz, t)
      src.frequency.exponentialRampToValueAtTime(endHz, t + duration * 0.67)
      src.connect(envelope)
    } else {
      src = ctx.createBufferSource()
      src.buffer = this.noise
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = hz
      src.connect(f).connect(envelope)
    }
    src.start(t)
    src.stop(t + duration + 0.01)
  }

  beep(frequency = 650) {
    this.burst(frequency, frequency, 0.15, 0.25, 0, this.main)
    this.burst(frequency * 1.5, frequency * 1.5, 0.04, 0.17, 0.01, this.main)
  }

  thunder() {
    this.burst(1300, 0, 0.54, 0.39, 0.18)
    this.burst(142, 0, 2.5, 2.4, 0.23)
    this.burst(82, 35, 0.18, 1.9, 0.27)
    this.burst(240, 0, 0.94, 2.9, 0.66)
    this.burst(176, 0, 0.65, 2, 1.08)
  }

  update(s, opt, rain, train, inTunnel, running) {
    if (this.ctx?.state !== 'running') return
    const t = this.ctx.currentTime
    const set = (param, value, tau = 0.043) => param.setTargetAtTime(value, t, tau)
    set(this.main.gain, clamp(opt.volume, 0, 1), 0.022)
    set(this.music.gain, running ? 0 : opt.music, running || !opt.music ? 0.036 : 0.1)
    set(this.drive.gain, running ? 1 : 0, 0.028)
    if (!running) {
      this.gear = null
      return
    }
    const cockpit = opt.cam === 2
    set(this.cabin.frequency, cockpit ? 1560 : 15500, 0.071)
    set(this.echo.gain, inTunnel ? 0.61 : 0, 0.14)
    const rpm = s.rpm || 850,
      speed = Math.abs(s.speed),
      speedRatio = clamp(speed / 86, 0, 1)
    const load = s.throttle * (s.shift > 0 ? 0.26 : 1),
      cylinders = banks[s.spec?.type] || 4
    const firing = (rpm * cylinders) / 120 + 0.44 * Math.sin(t * 18) + 0.28 * Math.sin(t * 22)
    const voice = (v, level, hz) => {
      set(v.level, level)
      if (hz) set(v.pitch, hz, 0.031)
    }
    set(this.intake.frequency, 455 + rpm * 0.11 + load * 1380)
    voice(this.exhaust, (0.122 + 0.111 * load + 0.047 * speedRatio) * (cockpit ? 0.77 : 1), firing)
    voice(this.crank, 0.127 + 0.117 * load, rpm / 60)
    voice(this.combustion, 0.148 + 0.31 * load, 165 + firing * 0.79)
    voice(this.gears, 0.017 * speedRatio * load, 300 + speed * 13)
    const skid = clamp((s.slip + s.brake * 0.22) * Math.min(1, speed / 5), 0, 1)
    voice(this.tires, skid * 0.81, 840 + speed * 4 + Math.sin(t * 35) * 57)
    voice(this.scrub, skid * 0.32 + speedRatio * 0.077, 490 + speed * 9)
    voice(this.metal, s.scrape * (0.26 + 0.09 * Math.sin(92 * t)), 1210 + speed * 24)
    voice(this.wind, speedRatio ** 1.7 * (cockpit ? 0.16 : 0.42), 345 + speed * 10)
    const weather = rain * (inTunnel ? 0.12 : 1)
    voice(this.rain, 0.105 * weather)
    voice(this.rainSide, weather * (0.09 + 0.032 * Math.sin(t * 1.6)) + 0.092 * speedRatio * rain)
    voice(this.city, district(s.x, s.z) === 2 ? 0.019 : 0.096 + 0.022 * Math.sin(t * 0.97))

    const spatial = (x, z, node, radius) => {
      const dx = x - s.x,
        dz = z - s.z,
        d = Math.hypot(dx, dz)
      const pan = (dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw)) / Math.max(1, d)
      set(node.pan, clamp(pan, -1, 1), 0.076)
      return Math.max(0, 1 - d / radius) ** 2
    }
    // Follow the southern riverbank as the car approaches a crossing.
    voice(this.river, 0.23 * spatial(s.x, clamp(s.z, 1140, 1600), this.riverPan, 150))
    const proximity = train ? spatial(train.x, train.z, this.railPan, 204) : 0
    voice(this.rails, proximity * (0.42 + 0.14 * Math.sin(41 * t)))
    voice(this.motor, proximity * 0.124, 92 + proximity * 37)

    if (this.gear != null && s.gear !== this.gear) {
      this.burst(119, 51, 0.154, 0.172)
      this.burst(2350, 0, 0.217, 0.224)
    }
    this.gear = s.gear
    if (s.collision?.age < 0.15 && s.collision !== this.lastHit && t - this.hitTime > 0.095) {
      const strength = Math.min(1, s.collision.change / 18)
      this.lastHit = s.collision
      this.hitTime = t
      set(this.hitPan.pan, clamp(s.collision.right * 0.74, -1, 1), 0.006)
      this.burst(152, 35, 0.59 * strength, 0.458, 0, this.hitPan)
      this.burst(3150, 0, 1.39 * strength, 0.515, 0, this.hitPan)
      this.burst(748, 395, 0.135 * strength, 0.265, 0.046, this.hitPan)
      if (strength > 0.65) {
        for (let i = 0; i < 6; i++) {
          this.burst(7500, 0, 0.24 * strength, 0.16, 0.06 + i * i * 0.013, this.hitPan)
        }
      }
    }
  }
}
