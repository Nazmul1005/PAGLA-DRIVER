const pixels = [1280 * 720, 1920 * 1080, 2560 * 1440]
const mobilePixels = [960 * 540, 1280 * 720, 1920 * 1080]

// Window mode follows the display shape with a bounded pixel count. Explicit
// resolutions and render scale remain available for players choosing detail.
export function renderSize(width, height, dpr, opt, adaptive = 1, mobile = false) {
  const w = Math.max(1, width), h = Math.max(1, height)
  const base = opt.resolution
    ? opt.resolution / h
    : Math.min(mobile ? 1 : 1.5, dpr, Math.sqrt((mobile ? mobilePixels : pixels)[opt.quality] / (w * h)))
  const ratio = Math.min(base * opt.scale * adaptive, 4096 / w, 3072 / h)
  return { width: Math.max(1, Math.round(w * ratio)), height: Math.max(1, Math.round(h * ratio)) }
}

export class FrameBudget {
  scale = 1
  elapsed = 0
  frames = 0
  slow = 0
  fast = 0
  reset() {
    this.scale = 1
    this.resetWindow()
    return this.scale
  }
  resetWindow() {
    this.elapsed = this.frames = this.slow = this.fast = 0
  }
  sample(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return this.scale
    this.elapsed += Math.min(seconds, 0.25)
    this.frames++
    if (seconds > 0.022) this.slow++
    if (this.elapsed < 0.75) return this.scale
    const mean = this.elapsed / this.frames
    if (mean > 0.022 && this.slow > this.frames * 0.25) {
      this.scale = Math.max(0.5, this.scale * 0.86)
      this.fast = 0
    } else if (mean < 0.018) {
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
