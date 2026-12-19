import * as T from 'three'

// A live HDR light probe for glossy PBR surfaces. The equirectangular image
// is rebuilt from the current sky state, so car paint reflects the actual sky,
// the sun and the weather instead of a fixed studio backdrop.
//
// Three prefilters an equirectangular texture into a PMREM and caches it
// against the texture. Raising `needsPMREMUpdate` makes the renderer rebuild
// that cache from the current pixels, so the environment can follow the day
// without allocating a new render target every frame.

const WIDTH = 256,
  HEIGHT = 128

const zenith = new T.Color(),
  horizon = new T.Color(),
  ground = new T.Color(),
  tint = new T.Color()

export function studio(scene) {
  const pixels = new Uint16Array(WIDTH * HEIGHT * 4)
  const half = T.DataUtils.toHalfFloat
  const map = new T.DataTexture(pixels, WIDTH, HEIGHT, T.RGBAFormat, T.HalfFloatType)
  map.mapping = T.EquirectangularReflectionMapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearFilter
  map.colorSpace = T.LinearSRGBColorSpace
  map.needsUpdate = true
  scene.environment = map

  let last = -1

  function write(x, y, r, g, b) {
    const o = 4 * (y * WIDTH + x)
    pixels[o] = half(r)
    pixels[o + 1] = half(g)
    pixels[o + 2] = half(b)
    pixels[o + 3] = half(1)
  }

  // Rows begin at the nadir, matching the layout Three expects for an
  // equirectangular reflection map.
  function rebuild(sky) {
    const night = sky.night,
      cover = sky.cover,
      day = 1 - night
    const sun = sky.direction
    const altitude = Math.max(-1, Math.min(1, sun.y))
    // The sun sits low near the horizon, so the warm band spreads wide.
    const twilight = Math.exp(-altitude * altitude * 13)

    zenith.setHex(0x2f6ea8).lerp(tint.setHex(0x050a18), night)
    zenith.lerp(tint.setHex(0x4e5f6e).multiplyScalar(1 - 0.94 * night), cover * 0.9)
    horizon.setHex(0xcfd6d6).lerp(tint.setHex(0x2a3040), night)
    horizon.lerp(tint.setHex(0xffa763), twilight * 0.8 * (1 - cover * 0.6))
    horizon.lerp(tint.setHex(0x8e9aa4).multiplyScalar(1 - 0.9 * night), cover * 0.85)
    // The lower half carries the warm bounce of sunlit concrete and earth.
    ground.setHex(0x6b6152).lerp(tint.setHex(0x14161c), night)
    ground.lerp(tint.setHex(0x3d4148), cover * 0.7)

    for (let y = 0; y < HEIGHT; y++) {
      const phi = (y / (HEIGHT - 1)) * Math.PI,
        cosPhi = Math.cos(phi),
        sinPhi = Math.sin(phi)
      for (let x = 0; x < WIDTH; x++) {
        const theta = (x / WIDTH) * Math.PI * 2
        const dirX = sinPhi * Math.sin(theta),
          dirY = cosPhi,
          dirZ = sinPhi * Math.cos(theta)
        let r, g, b
        if (dirY >= 0) {
          const k = Math.pow(dirY, 0.62)
          r = horizon.r + (zenith.r - horizon.r) * k
          g = horizon.g + (zenith.g - horizon.g) * k
          b = horizon.b + (zenith.b - horizon.b) * k
        } else {
          const k = Math.pow(-dirY, 0.5)
          r = horizon.r + (ground.r - horizon.r) * k
          g = horizon.g + (ground.g - horizon.g) * k
          b = horizon.b + (ground.b - horizon.b) * k
        }
        // The sun disc and its aureole. This is the highlight that travels
        // across the bonnet as the car turns.
        const align = dirX * sun.x + dirY * sun.y + dirZ * sun.z
        const disc = Math.max(0, align)
        const aureole =
          Math.pow(disc, 260) * 30 + Math.pow(disc, 16) * 1.6 + Math.pow(disc, 4) * 0.17
        const strength = aureole * (1 - cover * 0.88) * day
        r += strength
        g += strength * 0.82
        b += strength * 0.6
        // A soft moon glow keeps the night side of the car readable.
        const moon = Math.pow(Math.max(0, -align), 70) * 0.55 * night
        r += moon * 0.62
        g += moon * 0.74
        b += moon
        // Lightning lifts the whole sky for a moment.
        if (sky.flash > 0.001) {
          const lift = sky.flash * 0.5
          r += lift
          g += lift
          b += lift * 1.1
        }
        write(x, y, Math.max(0, r), Math.max(0, g), Math.max(0, b))
      }
    }

    // A band of city silhouette just below the horizon gives the reflection
    // something to break against instead of a clean gradient.
    const band = Math.round(HEIGHT * 0.52)
    for (let i = 0; i < 26; i++) {
      const x = Math.floor((i / 26) * WIDTH),
        h = 3 + ((i * 37) % 9)
      const lit = i % 4 !== 0
      const r = lit ? 0.2 : 0.014,
        g = lit ? 0.17 : 0.016,
        b = lit ? 0.13 : 0.021
      for (let y = band; y < band + h; y++)
        for (let k = 0; k < 5; k++) write((x + k) % WIDTH, y, r, g, b)
    }

    map.needsUpdate = true
    // Ask Three to rebuild the prefiltered map from the new pixels.
    map.needsPMREMUpdate = true
  }

  // Rebuild at a low rate. The sky moves slowly and the car only needs the
  // broad shape of the environment to read correctly.
  function update(sky, time, quality = 1) {
    const interval = quality >= 2 ? 0.14 : 0.38
    if (time - last < interval) return
    last = time
    rebuild(sky)
  }

  return { map, update, rebuild }
}
