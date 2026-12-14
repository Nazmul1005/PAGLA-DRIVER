import * as T from 'three'

// A compact HDR light probe for glossy PBR surfaces. Rows begin at the
// nadir. Three prefilters the equirectangular texture once per renderer.
export function studio(scene) {
  const width = 512,
    height = 256,
    pixels = new Uint16Array(width * height * 4)
  const half = T.DataUtils.toHalfFloat
  function panel(x, y, w, h, r, g, b) {
    const red = half(r),
      green = half(g),
      blue = half(b)
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const offset = 4 * (j * width + (i % width))
        pixels[offset] = red
        pixels[offset + 1] = green
        pixels[offset + 2] = blue
        pixels[offset + 3] = half(1)
      }
  }
  // Cool overhead skylight, warm concrete at the horizon, dark pavement below.
  for (let j = 0; j < height; j++) {
    const sky = Math.max(0, (j - 128) / 128)
    const light = 0.015 + 0.09 * (j / 128) ** 4
    if (j < 128) panel(0, j, width, 1, light, light * 0.93, light * 0.85)
    else panel(0, j, width, 1, 1.5 - sky, 1.58 - sky * 0.82, 1.69 - sky * 0.55)
  }
  for (let i = 0; i < 32; i++) {
    const x = i * 16,
      h = 26 + ((i * 53) % 61)
    const sunlit = i % 5 < 2
    if (sunlit) panel(x, 123, 16, h, 0.63, 0.54, 0.44)
    else panel(x, 123, 16, h, 0.036, 0.05, 0.069)
    for (let y = 136; y < 115 + h; y += 6) {
      if ((y + i * 17) % 5 < 2) panel(x + 2, y, 12, 3, 0.33, 0.49, 0.63)
      else panel(x + 1, y, 13, 4, 0.017, 0.022, 0.026)
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = i * 128
    panel(x + 6, 131, 41, 2, 3.1, 2.6, 1.95)
    panel(x + 50, 126, 4, 58, 0.96, 0.91, 0.84)
    panel(x + 75, 127, 20, 64, 1.45, 1.72, 2.12)
    panel(x + 90, 131, 2, 62, 4.4, 4.2, 3.9)
    panel(x + 4, 196, 86, 7, 2.5, 2.9, 3.5)
  }
  const map = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType)
  map.mapping = T.EquirectangularReflectionMapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.colorSpace = T.LinearSRGBColorSpace
  map.needsUpdate = true
  scene.environment = map
  return map
}
