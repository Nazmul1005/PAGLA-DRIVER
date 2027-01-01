// Three short dotara replies over a low dhol stroke and two rim taps.
// Each row gives an onset in milliseconds, a MIDI note and its initial pitch bend.
const phrases = [
  [[0, 69, -0.13], [88, 71, 0], [137, 69, 0], [203, 66, 0.06], [304, 62, 0.24]],
  [[0, 62, 0.09], [72, 64, 0], [133, 66, -0.08], [219, 69, 0], [304, 74, -0.2]],
  [[0, 74, -0.08], [96, 72, 0.05], [161, 69, 0], [209, 72, 0], [304, 57, 0.31]],
]
const rate = 24000, tau = 2 * Math.PI
const { sin, exp } = Math

export function bumpMusic(ctx, variation = 0) {
  const buffer = ctx.createBuffer(1, rate, rate)
  const audio = buffer.getChannelData(0)
  function play(ms, duration, wave) {
    const start = ms * rate / 1000
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate
      audio[start + i] += wave(t) * Math.min(1, t / 0.002, (duration - t) / 0.024)
    }
  }

  for (const [ms, pitch, bend] of phrases[variation]) {
    const hz = 440 * 2 ** ((pitch - 69) / 12)
    const last = ms === 304
    play(ms, last ? 0.68 : 0.21, (t) => {
      // The paired strings beat slightly. Let the bright pick attack die away first.
      const p = tau * hz * (t - bend * exp(-29 * t) / 29) + 0.17 * sin(39 * t)
      const pick = 0.65 * sin(2 * p) + 0.38 * sin(3 * p) + 0.2 * sin(5 * p)
      return (sin(p) + 0.42 * sin(1.005 * p) + pick * exp(-23 * t)) * exp(-(last ? 7 : 17) * t)
    })
  }

  let seed = 71
  for (const [ms, hz, level] of [[0, 92, 2.1], [154, 238, 0.75], [244, 238, 0.9], [304, 92, 1.4]]) {
    play(ms, 0.29, (t) => {
      const noise = ((seed = (seed * 16807) % 2147483647) / 1073741824) - 1
      const p = tau * hz * t - 6 * exp(-48 * t)
      const drum = (sin(p) + 0.39 * sin(1.59 * p)) * exp(-0.15 * hz * t)
      return level * (drum + 0.7 * noise * exp(-86 * t))
    })
  }
  let peak = 0
  for (const v of audio) peak = Math.max(peak, Math.abs(v))
  for (let i = 0; i < audio.length; i++) audio[i] *= 0.75 / peak
  return buffer
}
