import test from 'node:test'
import assert from 'node:assert/strict'
import { menuMusic } from '../src/audio/MenuMusic.js'

test('The stereo score has no clipping, silent sections or jumps at the loop boundary', () => {
  const { channels, rate } = menuMusic({
    createBuffer(count, length, rate) {
      const channels = Array.from({ length: count }, () => new Float32Array(length))
      return { channels, rate, getChannelData: (i) => channels[i] }
    },
  })
  assert.equal(channels.length, 2)
  assert.notDeepEqual(channels[0], channels[1])
  for (const audio of channels) {
    assert.ok(Math.abs(audio[0] - audio.at(-1)) < 0.01)
    for (let start = 0; start < audio.length; start += rate) {
      let peak = 0
      const end = Math.min(audio.length, start + rate)
      for (let i = start; i < end; i++) peak = Math.max(peak, Math.abs(audio[i]))
      assert.ok(peak > 0.01 && peak < 1, 'Peak at second ' + start / rate + ' was ' + peak)
    }
  }
})
