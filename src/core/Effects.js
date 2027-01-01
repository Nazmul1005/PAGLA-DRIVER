import * as T from 'three'
import { pass, uniform, uv, vec2, float, perspectiveDepthToViewZ } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { studio } from './Studio.js'
import { height, parking, tunnel } from '../world/Layout.js'
const warm = new T.Color(0xffb479), moon = new T.Color(0x99baff)
export class Effects {
  constructor(scene) {
    this.scene = scene
    this.hemi = new T.HemisphereLight(0xc9dfff, 0x796e5e, 0.85)
    this.sun = new T.DirectionalLight(0xa0eaff, 1.35)
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 0.5, far: 200 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.normalBias = 0.035
    this.sun.shadow.bias = -0.00017
    this.sun.shadow.radius = 1.6
    this.sun.shadow.mapSize.set(1024, 1024)
    this.tail = new T.PointLight(0xff240b, 0, 4)
    this.beam = new T.SpotLight(0xfff5de, 630, 66, 0.49, 0.68, 1.6)
    scene.add(this.sun, this.sun.target, this.hemi, this.tail, this.beam, this.beam.target)
    this.probe = studio(scene)
    this.shadowQuality = -1
  }
  // Shadow resolution follows the graphics quality setting. The frustum
  // stays tight around the car so the contact shadow under the body keeps
  // its crisp edge at every level; only the resolution and the filtering
  // radius change.
  shadows(quality) {
    if (quality === this.shadowQuality) return
    this.shadowQuality = quality
    const size = [512, 1024, 2048][quality] ?? 1024
    const shadow = this.sun.shadow
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size)
      // The old render target holds the previous resolution.
      if (shadow.map) {
        shadow.map.dispose()
        shadow.map = null
      }
    }
    // A wider kernel softens the penumbra as the resolution falls.
    shadow.radius = [1.1, 1.6, 2.4][quality] ?? 1.6
    shadow.bias = [-0.00034, -0.00017, -0.0001][quality] ?? -0.00017
  }
  lights(s, sky, tour, walker, time = 0, quality = 1) {
    const { x, z, yaw } = s,
      y = height(x, z),
      a = Math.sin(yaw),
      b = Math.cos(yaw),
      night = sky.night,
      day = 1 - night
    const { direction, cover, flash } = sky
    const sunHeight = Math.max(0, direction.y)
    // Refresh the light probe so glossy surfaces follow the sky and weather.
    this.probe.update(sky, time, quality)
    this.shadows(quality)
    this.scene.environmentIntensity = 0.34 + day * (0.86 - 0.34 * cover)
    // Keep the local shadow map over the street ahead, even on elevated roads.
    const focus = tour || walker
    if (focus) this.sun.target.position.set(focus.x, height(focus.x, focus.z), focus.z)
    else this.sun.target.position.set(x + 10 * a, y, z - 10 * b)
    this.sun.position.copy(direction)
    this.sun.position.y = Math.max(0.16, direction.y)
    this.sun.position.normalize().multiplyScalar(105).add(this.sun.target.position)
    this.sun.color.setHex(0xfff5e4).lerp(warm, (1 - sunHeight) ** 2).lerp(moon, night)
    this.sun.intensity = (0.57 * night + day * (1.25 + 3.1 * sunHeight)) * (1 - cover * 0.93) + flash * 3
    this.hemi.intensity = 0.43 + day * (1.01 + 0.4 * cover) + flash * 5
    const lamps = Math.max(night, sky.rain * 0.72)
    this.tail.position.set(x - 2.36 * a, y + 0.5, z + 2.36 * b)
    this.tail.intensity = tour ? 0 : (0.02 + lamps * 0.18) * (1 + 3.4 * (s.brake || 0))
    this.beam.position.set(x + 2.26 * a, y + 0.68, z - 2.26 * b)
    this.beam.target.position.set(x + 16 * a, height(x + 16 * a, z - 16 * b) - 0.35, z - 16 * b)
    this.beam.intensity = tour ? 0 : lamps * 550
    const street = walker || s
    if (!tour && (tunnel(street.x, street.z) || parking(street.x, street.z))) {
      this.beam.intensity = 580
      this.scene.environmentIntensity = 0.24
      this.sun.intensity = 0.08
      this.hemi.intensity = 0.47
    }
  }
  bind(renderer, camera) {
    this.post = new T.PostProcessing(renderer)
    const main = pass(this.scene, camera),
      image = main.getTextureNode(),
      glow = bloom(image, 0.17, 0.3, 1.13)
    // Four extra color samples. Vary the radius by view depth in the garage and speed on the road.
    this.focus = uniform(0)
    this.streak = uniform(0)
    const dist = main.getViewZNode().negate(),
      radius = dist.sub(9).div(18).clamp().mul(this.focus)
    const dir = uv().sub(0.5).mul(this.streak).mul(uv().sub(0.5).length())
    let color = image.mul(0.36)
    for (let i = 0; i < 4; i++)
      color = color.add(
        image
          .sample(
            uv()
              .add(dir.mul(i / 3))
              .add(vec2(i % 2 ? 1 : -1, i < 2 ? 1 : -1).mul(radius)),
          )
          .mul(0.16),
      )
    // Opposing depth samples cancel the slope of flat surfaces. Keep only nearby occlusion.
    const depth = main.getTextureNode('depth')
    const sampleDepth = (offset) =>
      perspectiveDepthToViewZ(
        depth.sample(uv().add(offset)).r,
        float(camera.near),
        float(camera.far),
      ).negate()
    let shade = float(0)
    for (const [x, y] of [
      [0.004, 0],
      [0, 0.007],
      [0.005, 0.009],
      [0.005, -0.009],
    ]) {
      const delta = vec2(x, y),
        a = dist.sub(sampleDepth(delta)),
        b = dist.sub(sampleDepth(delta.negate()))
      const local = a.abs().max(b.abs()).div(1.5).oneMinus().clamp()
      shade = shade.add(a.add(b).sub(0.018).mul(3).clamp().mul(local))
    }
    this.post.outputNode = color.mul(shade.mul(0.1).oneMinus()).add(glow)
  }
  render(renderer, camera, quality, menu, speed, clear = false) {
    if (quality === 2 && !this.failed) {
      try {
        if (!this.post) this.bind(renderer, camera)
        this.focus.value = menu && !clear ? 0.00115 : 0
        this.streak.value = menu || clear ? 0 : Math.max(0, Math.abs(speed) - 26) * 0.00032
        this.post.render()
        return
      } catch (e) {
        this.failed = true
        console.warn('Post-processing unavailable', e.message)
        renderer.setRenderTarget(null)
      }
    }
    renderer.render(this.scene, camera)
  }
}
