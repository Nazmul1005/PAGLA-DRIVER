// A launch link can enable the same controls on devices with mixed input.
export function touchDevice(env = globalThis) {
  const params = new URLSearchParams(env.location?.search || '')
  return params.get('touch') === '1' || !!env.matchMedia?.('(pointer: coarse)').matches
}

// Capability hints choose a starting point; measured frame time still adapts
// the result. Missing hints (including iOS) use the standard profile.
export function mobileProfile(env = globalThis) {
  const { hardwareConcurrency: cores = 0, deviceMemory: memory = 0 } = env.navigator || {}
  if ((cores > 0 && cores <= 2) || (memory > 0 && memory <= 2))
    return { tier: 'light', dpr: 1.5, pixels: 1280 * 720, anisotropy: 4 }
  if (cores >= 8 && (!memory || memory >= 6))
    return { tier: 'high', dpr: 2.5, pixels: 2560 * 1440, anisotropy: 8 }
  return { tier: 'standard', dpr: 2, pixels: 1920 * 1080, anisotropy: 8 }
}
