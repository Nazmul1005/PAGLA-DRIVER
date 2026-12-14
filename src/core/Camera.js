import * as T from 'three'
import { height, parking, tunnel } from '../world/Layout.js'
import { halfLength, halfWidth } from '../vehicles/Contacts.js'
const { sin, cos, PI, atan2 } = Math
const aim = new T.Vector3(),
  pos = new T.Vector3(),
  probe = new T.Vector3()
export const cameraNames = ['Chase', 'Close chase', 'Cockpit', 'Hood', 'Cinematic']
function vehicleBlocksView(point, vehicles) {
  for (const v of vehicles) {
    const dx = point.x - v.x, dz = point.z - v.z
    if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue
    const c = cos(v.yaw), s = sin(v.yaw)
    const w = v.width ? v.width / 2 : halfWidth
    const l = v.length ? v.length / 2 : halfLength
    if (Math.abs(dx * c + dz * s) > w + 0.2 || Math.abs(dz * c - dx * s) > l + 0.2) continue
    const roof = v.kind === 'bus' ? 3.3 : v.kind === 'rickshaw' || v.kind === 'cng' ? 2 : 1.55
    if (point.y < height(v.x, v.z) + roof + 0.15) return true
  }
  return false
}
export function pose(root, s) {
  const { x, z, yaw } = s,
    a = sin(yaw),
    b = cos(yaw)
  root.position.set(x, height(x, z) + 0.022, z)
  root.rotation.set(
    (height(x + a, z - b) - height(x - a, z + b)) / 2,
    -yaw,
    (height(x + b, z + a) - height(x - b, z - a)) / 2,
    'YXZ',
  )
}
export class Rig {
  yaw = 0
  look = 0
  drag = false
  fresh = true
  elapsed = 0
  reach = 1
  update(cam, world, s, car, mode, opt, dt, time, vehicles = []) {
    const { x, z, speed, yaw } = s,
      y = height(x, z),
      a = sin(yaw),
      b = cos(yaw)
    const fast = Math.min(Math.abs(speed) / 75, 1),
      i = opt.cam,
      wide = cam.aspect
    let f = opt.fov + fast * 12
    if (mode === 'home' || mode === 'garage') {
      const garage = mode === 'garage',
        angle = garage ? time * 0.2 + this.look : 0.72 + 0.044 * sin(time * 0.26),
        distance = (garage ? 9.3 : 8.5) * Math.max(1, 1.68 / wide)
      const tx = sin(angle),
        tz = cos(angle)
      pos.set(x - tx * distance, y + (garage ? 1.45 : 1.02 + 0.06 * cos(time * 0.26)), z + tz * distance)
      const offset = distance * (garage ? 0.106 : 0.082) * wide
      aim.set(x - tz * offset, y + (garage ? 1.04 : 1.18), z - tx * offset)
      f = garage ? 33 : 31
    } else if (mode === 'tour') {
      const stop = Math.floor(this.elapsed / 10) % 5,
        t = this.elapsed % 10
      const [u, v, dir] = [
        [0, 138, 0],
        [-960, 320, 0],
        [240, -1120, PI / 2],
        [1120, 800, 0],
        [-740, 1440, PI / 2],
      ][stop]
      const d = sin(dir),
        e = cos(dir),
        h = stop === 4 ? 24 : stop === 0 ? 9 : 48
      pos.set(u + d * t * 32, h + 4 * cos(t * 0.4), v - e * t * 32)
      aim.set(pos.x + d * 80 + e * 10 * sin(t * 0.5), h * 0.45, pos.z - e * 80 + d * 10 * sin(t * 0.5))
      f = 68
      this.elapsed += dt
    } else if (i === 2 || i === 3) {
      pos
        .copy(i === 2 ? car.eye : probe.set(0, 1.02, -1.39))
        .applyQuaternion(car.root.quaternion)
        .add(car.root.position)
      aim.set(
        pos.x + sin(yaw + this.look),
        pos.y + car.root.rotation.x - (i === 2 ? 0.13 : 0.054),
        pos.z - cos(yaw + this.look),
      )
      f += i === 2 ? 15 : 3
    } else {
      // Recoil can send the car backwards without the driver selecting reverse.
      const follow = yaw + (s.reversing && speed < -1 ? PI : 0)
      this.yaw = this.fresh
        ? follow
        : this.yaw + atan2(sin(follow - this.yaw), cos(follow - this.yaw)) * (1 - Math.exp(-dt * 7))
      const orbit = i === 4,
        theta = this.yaw + this.look + (orbit ? 1.25 * sin(time * 0.47) : 0),
        d = (orbit ? 9 : i === 1 ? 5.25 : 7.1) + fast * 0.8
      const up = orbit ? 1.8 + 1.1 * cos(time * 0.87) : i === 1 ? 1.68 : 2.36
      aim.set(x + sin(this.yaw) * 3, y + 1.07 + car.root.rotation.x * 3, z - cos(this.yaw) * 3)
      pos.set(x - sin(theta) * d, y + up - car.root.rotation.x * d * 0.7 + s.heave, z + cos(theta) * d)
      // Pull in before crossing a wall or a following vehicle. Ease back out
      // when the view clears so passing traffic cannot snap the camera away.
      let reach = 1
      for (let k = 1; k <= 20; k++) {
        const u = k / 20
        probe.set(x, y + 1, z).lerp(pos, u)
        if (world.blocked(probe.x, probe.y, probe.z) || vehicleBlocksView(probe, vehicles)) {
          reach = Math.max(0, u - 0.064)
          break
        }
      }
      this.reach = this.fresh || reach < this.reach ? reach : reach + (this.reach - reach) * Math.exp(-6 * dt)
      if (this.reach < 1) {
        pos.lerpVectors(probe.set(x, Math.max(pos.y, y + 2.3), z), pos, this.reach)
        aim.lerpVectors(probe.set(x, y + 0.65, z), aim, this.reach)
      }
      pos.y = Math.max(pos.y, height(pos.x, pos.z) + 0.4)
      if (parking(x, z) || tunnel(x, z)) pos.y = Math.min(pos.y, y + 3.7)
    }
    if (!this.drag && mode !== 'garage') this.look *= Math.exp(-dt * 5)
    cam.fov = this.fresh ? f : cam.fov + (f - cam.fov) * (1 - Math.exp(-dt * 9))
    cam.position.copy(pos)
    cam.lookAt(aim)
    // Short, damped recoil, aligned to the impact and gentler inside the car.
    if (mode === 'drive' && s.collision?.age < 0.48) {
      const { change, age, right, rear } = s.collision
      const jolt = Math.min(1, change / 22) * Math.exp(-9 * age) * (i === 2 ? 0.55 : 1)
      cam.rotateX(jolt * (0.038 * sin(age * 76) - 0.016 * rear))
      cam.rotateZ(jolt * 0.055 * right * cos(age * 42))
    }
    cam.updateProjectionMatrix()
    this.fresh = false
  }
}
