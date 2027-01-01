import { mobileProfile } from './Device.js'

const pixels = [1280 * 720, 1920 * 1080, 2560 * 1440]

// Input, physics and drawing share one animation frame. Limit catch-up work
// after a stall so it cannot keep the main thread behind on the next frame.
export class FixedClock {
  bank = 0
  constructor(step, maximum = 8) {
    this.step = step
    this.maximum = maximum
  }
  reset() {
    this.bank = 0
  }
  advance(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return 0
    this.bank += Math.min(seconds, this.step * this.maximum)
    const ticks = Math.min(this.maximum, Math.floor((this.bank + 1e-10) / this.step))
    this.bank = Math.max(0, this.bank - ticks * this.step)
    return ticks
  }
}

// Window mode follows the display shape with a bounded pixel count. Explicit
// resolutions and render scale remain available for players choosing detail.
export function renderSize(width, height, dpr, opt, adaptive = 1, mobile = false) {
  const w = Math.max(1, width),
    h = Math.max(1, height)
  const phone = mobile === true ? mobileProfile() : mobile
  const clarity = opt.clarity ?? 0
  const sharp = phone && clarity === 1,
    battery = phone && clarity === 2
  const cap = sharp ? 2560 * 1440 : battery ? 1280 * 720 : phone?.pixels
  const density = sharp ? 3 : battery ? 1 : phone?.dpr
  const base = opt.resolution
    ? opt.resolution / (phone ? Math.min(w, h) : h)
    : Math.min(phone ? density : 1.5, dpr, Math.sqrt((phone ? cap : pixels[opt.quality]) / (w * h)))
  // Keep at least CSS-pixel detail in automatic mobile mode. A player's
  // explicit scale/resolution remains authoritative. Maximum clarity locks
  // the chosen resolution instead of silently lowering it under load.
  const floor = phone && !opt.resolution ? Math.min(base, 1) : 0
  const ratio = Math.min(
    Math.max(base * (sharp ? 1 : adaptive), floor) * opt.scale,
    4096 / w,
    3072 / h,
  )
  return { width: Math.max(1, Math.round(w * ratio)), height: Math.max(1, Math.round(h * ratio)) }
}

export class FrameBudget {
  scale = 1
  elapsed = 0
  frames = 0
  slow = 0
  fast = 0
  constructor(mobile = false) {
    this.mobile = mobile
    // High-density phones must be able to reach CSS-pixel resolution when
    // their GPU is overloaded. renderSize keeps the automatic image at least
    // that sharp, and Maximum clarity still holds the player's chosen size.
    this.minimum = mobile ? 0.4 : 0.5
    this.slowFrame = mobile ? 1 / 27 : 0.022
    this.fastFrame = mobile ? 1 / 34 : 0.018
    this.warmup = mobile ? 2 : 0
  }
  reset() {
    this.scale = 1
    this.warmup = this.mobile ? 2 : 0
    this.resetWindow()
    return this.scale
  }
  resetWindow() {
    this.elapsed = this.frames = this.slow = this.fast = 0
  }
  sample(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return this.scale
    if (this.warmup > 0) {
      this.warmup -= Math.min(seconds, 0.25)
      return this.scale
    }
    this.elapsed += Math.min(seconds, 0.25)
    this.frames++
    if (seconds > this.slowFrame) this.slow++
    if (this.elapsed < 0.75) return this.scale
    const mean = this.elapsed / this.frames
    if (mean > this.slowFrame && this.slow > this.frames * 0.25) {
      this.scale = Math.max(this.minimum, this.scale * (this.mobile ? 0.9 : 0.86))
      this.fast = 0
    } else if (mean < this.fastFrame) {
      this.fast += this.elapsed
      if (this.fast >= 6) {
        this.scale = Math.min(1, this.scale + 0.04)
        this.fast = 0
      }
    } else this.fast = 0
    this.elapsed = this.frames = this.slow = 0
    return this.scale
  }
}
