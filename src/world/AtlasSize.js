// The world ships as one atlas texture, so every surface in the city and in
// the village shares the same draw call. The canvas grew taller as the rural
// belts were added, so the texture is wider than it is high and the UV maths
// needs both dimensions.
export const ATLAS_WIDTH = 2048
export const ATLAS_HEIGHT = 3072

// Every tile is addressed in pixels, and the mesh builders convert those
// pixels into texture coordinates. The half-pixel inset keeps the bilinear
// sampler from bleeding between neighbouring cells.
export function atlasUV(tx, ty, tw, th) {
  return {
    l: (tx + 3) / ATLAS_WIDTH,
    r: (tx + tw - 3) / ATLAS_WIDTH,
    t: 1 - (ty + 3) / ATLAS_HEIGHT,
    d: 1 - (ty + th - 3) / ATLAS_HEIGHT,
  }
}
