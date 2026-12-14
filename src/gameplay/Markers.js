import * as T from 'three'
import { gateRadius } from './Race.js'
import { height } from '../world/Layout.js'
import { createCar } from '../vehicles/Models.js'
import { pose } from '../core/Camera.js'
import { shadow } from '../core/Renderer.js'
export class Markers {
  constructor(scene) {
    this.scene = scene
    this.bots = []
    this.gate = new T.Group()
    scene.add(this.gate)
    const solid = new T.MeshBasicMaterial({ color: new T.Color(0.04, 2, 3), fog: false })
    const beam = new T.MeshBasicMaterial({
      color: 0x2afaff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    const bar = (mat, x, y, w, h, d, angle = 0) => {
      const o = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
      o.position.set(x, y, 0)
      o.rotation.z = angle
      this.gate.add(o)
    }
    for (let sign of [-1, 1]) {
      bar(solid, sign * gateRadius, 3, 0.23, 6, 0.23)
      bar(beam, sign * gateRadius, 8, 0.8, 16, 0.8)
      bar(solid, sign * 0.8, 7.2, 1.96, 0.36, 0.4, sign * 0.62)
    }
    bar(beam, 0, 0.3, gateRadius * 2, 0.6, 1.6)
    bar(solid, 0, 0.03, gateRadius * 2, 0.035, 0.23)
  }
  update(race, dt, visible, night) {
    this.gate.visible = !!race && visible
    if (this.gate.visible) {
      const [x, z] = race.point,
        p = race.path[race.next - 1]
      this.gate.position.set(x, height(x, z), z)
      this.gate.rotation.y = Math.atan2(-p.dx, -p.dz)
      while (this.bots.length < race.rivals.length) {
        const i = this.bots.length,
          car = createCar(1 + i, ['#ff2948', '#29e4ff', '#ff9e38'][i])
        car.root.add(shadow())
        this.scene.add(car.root)
        this.bots.push(car)
      }
    }
    this.bots.forEach((bot, i) => {
      const r = race?.rivals[i]
      bot.root.visible = visible && !!r
      if (!bot.root.visible) return
      pose(bot.root, r)
      bot.update(r, dt, false, night)
    })
  }
}
