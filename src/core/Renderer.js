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
  renderer.toneMappingExposure = 1.07
  document.getElementById('view').replaceChildren(renderer.domElement)
  return renderer
}

// City meshes animate through materials and instance buffers. Their object
// transforms stay fixed, so avoid recomputing the whole city every frame.
export function freezeTransforms(root) {
  root.updateMatrixWorld(true)
  root.traverse(object => {
    object.matrixAutoUpdate = false
    object.matrixWorldAutoUpdate = false
  })
}

// Prepare nearby streets in every viewing direction before handing over
// control. Otherwise their first buffer uploads and shader links interrupt
// acceleration each time another batch enters the camera's view.
export async function prepareScene(renderer, scene, camera, position, radius = 800) {
  const states = [], sphere = new T.Sphere()
  scene.updateMatrixWorld(true)
  try {
    scene.traverse(object => {
      if (!object.isMesh) return
      states.push([object, object.visible, object.frustumCulled])
      if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere()
      if (object.isInstancedMesh && !object.boundingSphere) object.computeBoundingSphere()
      sphere.copy(object.boundingSphere ?? object.geometry.boundingSphere).applyMatrix4(object.matrixWorld)
      object.visible = Math.hypot(sphere.center.x - position.x, sphere.center.z - position.z) < radius + sphere.radius
      object.frustumCulled = false
    })
    await renderer.compileAsync(scene, camera)
  } finally {
    for (const [object, visible, culled] of states) {
      object.visible = visible
      object.frustumCulled = culled
    }
  }
}
// Preserve distant road markings and signs at oblique camera angles. Only
// filter mipmapped surface textures; environment and render targets keep
// their own sampling configuration. Run once per renderer/world/car load.
export function textureDetail(root, maximum) {
  const textures = new Set()
  root.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      if (!material) continue
      for (const value of Object.values(material))
        if (
          value?.isTexture &&
          value.generateMipmaps &&
          !value.isRenderTargetTexture &&
          value.mapping === T.UVMapping
        )
          textures.add(value)
    }
  })
  for (const map of textures) {
    const anisotropy = Math.max(1, maximum)
    if (map.anisotropy === anisotropy) continue
    map.anisotropy = anisotropy
    map.needsUpdate = true
  }
}
export function shadow() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  // Broad underbody occlusion with a tighter contact patch at each tire.
  const shade = (x, y, w, h, alpha, blur) => {
    ctx.globalAlpha = alpha
    ctx.filter = 'blur(' + blur + 'px)'
    ctx.fillRect(x - w / 2, y - h / 2, w, h)
  }
  shade(64, 128, 89, 196, 0.54, 10)
  shade(64, 128, 73, 176, 0.8, 5)
  for (const x of [27, 101]) for (const y of [68, 188]) shade(x, y, 13, 24, 0.98, 2)
  const obj = new T.Mesh(
    new T.PlaneGeometry(2.9, 6),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.96,
      map: new T.CanvasTexture(canvas),
      depthWrite: false,
    }),
  )
  obj.rotation.x = -Math.PI / 2
  obj.position.y = 0.025
  return obj
}
