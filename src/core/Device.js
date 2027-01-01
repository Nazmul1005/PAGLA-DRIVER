// A launch link can enable the same controls on devices with mixed input.
export function touchDevice(env = globalThis) {
  const params = new URLSearchParams(env.location?.search || '')
  return (
    params.get('touch') === '1' ||
    !!env.matchMedia?.('(pointer: coarse)').matches
  )
}
