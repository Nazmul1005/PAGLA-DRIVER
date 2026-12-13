import * as T from 'three'
export async function startRenderer(gl = false) {
  const renderer = new T.WebGPURenderer({
    forceWebGL: gl || !navigator.gpu,
    antialias: true,
    powerPreference: 'high-performance',
  })
  try {
    await renderer.init()
  } catch (e) {
    if (!gl) return startRenderer(true)
    throw e
  }
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.22
  document.getElementById('view').replaceChildren(renderer.domElement)
  return renderer
}
export function shadow() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.filter = 'blur(8px)'
  ctx.fillRect(16, 16, 96, 96)
  const obj = new T.Mesh(
    new T.PlaneGeometry(2.9, 6),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.93,
      map: new T.CanvasTexture(canvas),
      depthWrite: false,
    }),
  )
  obj.rotation.x = -Math.PI / 2
  obj.position.y = 0.025
  return obj
}
