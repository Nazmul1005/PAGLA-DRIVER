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
  for (let j = 0; j < height; j++) {
    const sky = Math.max(0, (j - 128) / 128)
    const light = j < 128 ? 0.027 : 0.17 + 0.61 * sky
    panel(0, j, width, 1, light * 0.6, light * 0.75, light)
  }
  for (let i = 0; i < 32; i++) {
    const x = i * 16,
      h = 26 + ((i * 53) % 61)
    panel(x, 120, 15, h, 0.013, 0.019, 0.041)
    for (let y = 136; y < 115 + h; y += 6) {
      if ((y + i * 17) % 5 < 2) panel(x + 2, y, 11, 2, 0.6, 1.5, 2.6)
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = i * 128
    panel(x + 4, 126, 48, 5, 2.4, 4, 7.5)
    panel(x + 61, 120, 7, 56, 7.1, 0.39, 2.25)
    panel(x + 68, 120, 2, 56, 8, 3.1, 4)
    panel(x + 82, 133, 30, 28, 0.52, 3, 5.5)
    panel(x + 21, 148, 28, 6, 5, 4.5, 4.4)
    panel(x + 5, 196, 89, 12, 4, 4.8, 6.2)
    panel(x + 92, 104, 19, 10, 0.52, 0.86, 1.8)
  }
  const map = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType)
  map.mapping = T.EquirectangularReflectionMapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.colorSpace = T.LinearSRGBColorSpace
  map.needsUpdate = true
  scene.environment = map
  return map
}
