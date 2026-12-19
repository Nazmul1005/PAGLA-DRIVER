import test from 'node:test'
import assert from 'node:assert/strict'
import { menuMusic } from '../src/audio/MenuMusic.js'
import { bumpMusic } from '../src/audio/BumpMusic.js'

const ctx = {
  createBuffer(count, length, rate) {
    const channels = Array.from({ length: count }, () => new Float32Array(length))
    return { channels, rate, getChannelData: (i) => channels[i] }
  },
}

test('Pedestrian stings have three distinct hooks and fade under the first spoken word', () => {
  const rms = (data) => Math.sqrt(data.reduce((total, v) => total + v * v, 0) / data.length)
  const hooks = []
  for (let i = 0; i < 3; i++) {
    const { channels, rate } = bumpMusic(ctx, i)
    assert.equal(channels.length, 1)
    const [audio] = channels
    assert.ok(audio.length <= 1.1 * rate)
    assert.equal(audio[0], 0)
    assert.equal(audio.at(-1), 0)
    const peak = audio.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    assert.ok(peak >= 0.7 && peak <= 0.8)
    const hook = audio.subarray(0, rate * 0.4)
    assert.ok(rms(audio.subarray(hook.length)) < rms(hook) * 0.25)
    for (const prior of hooks) assert.notDeepEqual(prior, hook)
    hooks.push(hook)
  }
  assert.deepEqual(bumpMusic(ctx).channels[0].subarray(0, hooks[0].length), hooks[0])
})

test('The stereo score has no clipping, silent sections or jumps at the loop boundary', () => {
  const { channels, rate } = menuMusic(ctx)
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
