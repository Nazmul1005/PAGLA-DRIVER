// “Buriganga Nights” · 100 BPM. Each step is a sixteenth note. Render once so
// the groove stays in time even while a new car or city is being built.
const rate = 24000, step = rate * 0.15
const tau = 2 * Math.PI
const { sin, exp } = Math

// Bass root followed by the voicing for the electric keys, in MIDI notes.
const chords = [
  [33, 55, 60, 64, 71], // Am9
  [29, 57, 60, 64, 67], // Fmaj9
  [36, 55, 59, 64, 69], // Cmaj7/6
  [31, 55, 59, 62, 69], // Gadd9
  [38, 53, 60, 64, 69], // Dm9
  [40, 55, 59, 62, 67], // Em7
]
const changes = [0, 1, 2, 3, 0, 1, 4, 3, 0, 1, 2, 3, 4, 5, 1, 3]
const phrases = [
  [[2, 76], [5, 79], [6, 81], [10, 76], [14, 72]],
  [[1, 69], [6, 72], [9, 74], [10, 76]],
  [[0, 79], [3, 76], [7, 74], [10, 72], [12, 69]],
  [[2, 71], [5, 74], [10, 67], [14, 71]],
  [[0, 72], [3, 74], [6, 76], [9, 81], [12, 79], [14, 76]],
  [[2, 72], [6, 69], [12, 67]],
  [[0, 65], [3, 69], [7, 72], [10, 76], [13, 74]],
  [[0, 71], [6, 74], [9, 76], [12, 74], [15, 71]],
]

function sample(seconds, attack, wave) {
  const data = new Float32Array(rate * seconds)
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    data[i] = wave(t) * Math.min(1, t / attack, (seconds - t) / 0.025)
  }
  return data
}

function instrument(seconds, attack, wave) {
  const notes = new Map()
  return (pitch) => {
    if (!notes.has(pitch)) {
      const hz = 440 * 2 ** ((pitch - 69) / 12)
      notes.set(pitch, sample(seconds, attack, (t) => wave(t, tau * hz * t)))
    }
    return notes.get(pitch)
  }
}

export function menuMusic(ctx) {
  const buffer = ctx.createBuffer(2, 32 * 16 * step, rate)
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
  const keys = instrument(2.8, 0.018, (t, p) =>
    (sin(p + 0.6 * exp(-5 * t) * sin(2 * p)) + 0.42 * sin(1.003 * p)) * exp(-1.45 * t))
  const bass = instrument(0.68, 0.009, (t, p) =>
    (sin(p) + 0.36 * sin(2 * p) + 0.12 * sin(3 * p)) * exp(-3.7 * t))
  const pluck = instrument(1.15, 0.005, (t, p) => {
    const phase = p + 0.6 * exp(-34 * t) + 0.11 * sin(32 * t)
    return (sin(phase) + exp(-9 * t) * (0.52 * sin(phase * 2) + 0.3 * sin(phase * 3))) * exp(-4.5 * t)
  })
  const kick = sample(0.42, 0.002, (t) => sin(tau * 52 * t - 17 * exp(-38 * t)) * exp(-11 * t))
  let seed = 42, last = 0
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741824) - 1
  const snare = sample(0.25, 0.002, (t) => noise() * exp(-21 * t) + 0.55 * sin(tau * 189 * t) * exp(-38 * t))
  const hat = sample(0.13, 0.001, (t) => {
    const n = noise(), high = n - last
    last = n
    return high * exp(-44 * t)
  })

  for (let bar = 0; bar < 32; bar++) {
    // Wrap the tails and stereo echoes across the seam of the loop.
    const play = (at, data, level, pan = 0) => {
      const start = Math.round((bar * 16 + at + (at % 2 === 1 ? 0.08 : 0)) * step)
      for (let i = 0; i < data.length; i++) {
        const j = (start + i) % left.length, v = data[i] * level
        left[j] += v * (1 - pan)
        right[j] += v * (1 + pan)
      }
    }
    const [root, ...chord] = chords[changes[bar % 16]]
    const quiet = bar >= 16 && bar < 20
    const full = (bar >= 8 && bar < 16) || (bar >= 24 && bar < 31)
    chord.forEach((pitch, i) => {
      play(i * 0.08, keys(pitch), 0.056, i % 2 ? 0.32 : -0.32)
      if (full || quiet) play(10 + i * 0.05, keys(pitch), 0.03, i % 2 ? -0.25 : 0.25)
    })
    if (!quiet) {
      for (const at of full ? [0, 6, 8, 11] : [0, 6, 10]) play(at, kick, 0.33)
      for (const at of [4, 12]) play(at + 0.06, snare, 0.135)
      for (const at of [0, 6, 10, 14]) play(at, bass(root + (at === 14 ? 7 : 0)), at === 14 ? 0.1 : 0.17)
      if (full) play(3, bass(root + 12), 0.095)
    }
    for (let at = 0; at < 16; at += 2) {
      if (!quiet || at % 4) play(at, hat, at % 4 ? 0.052 : 0.023, at % 4 ? 0.3 : -0.3)
      if (full && at % 4) play(at + 1, hat, 0.022, -0.36)
    }
    const phrase = phrases[(bar + (bar >= 16 ? 4 : 0)) % 8]
    for (const [at, pitch] of phrase) {
      const note = pluck(quiet ? pitch - 12 : pitch)
      play(at, note, 0.105)
      play(at + 3, note, 0.029, 0.54)
      play(at + 6, note, 0.013, -0.54)
    }
  }
  return buffer
}
