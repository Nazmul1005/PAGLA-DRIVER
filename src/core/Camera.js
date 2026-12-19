import * as T from 'three'
import { height, parking, tunnel } from '../world/Layout.js'
import { halfLength, halfWidth } from '../vehicles/Contacts.js'
const { sin, cos, PI, atan2 } = Math
const { lerp, clamp, smoothstep } = T.MathUtils
const aim = new T.Vector3(),
  pos = new T.Vector3(),
  pivot = new T.Vector3(),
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
  shoulder = 0
  lift = 0
  // Sweep the line of sight on the way in. Release gradually as traffic passes.
  clearance(world, vehicles, dt) {
    let reach = 1
    const steps = Math.ceil(pivot.distanceTo(pos) / 0.24)
    for (let k = 1; k <= steps; k++) {
      probe.lerpVectors(pivot, pos, k / steps)
      if (world.blocked(probe.x, probe.y, probe.z) || vehicleBlocksView(probe, vehicles)) {
        reach = Math.max(0, (k - 1.25) / steps)
        break
      }
    }
    this.reach = this.fresh || reach < this.reach ? reach : reach + (this.reach - reach) * Math.exp(-6 * dt)
    return this.reach
  }
  onFoot(world, s, w, vehicles, dt, aspect, interior, fov) {
    // Author one reversible move. An interior view cuts to the exterior for
    // the door action so the lens never travels through a windshield or roof.
    const foot = w.phase === 'foot'
    const t = foot ? 1 : w.phase === 'exit' ? w.progress : 1 - w.progress
    const door = interior ? 1 : smoothstep(t, 0, 0.32)
    const follow = smoothstep(t, 0.67, 1)
    const focus = smoothstep(t, 0.2, 0.72)
    this.shoulder = lerp(this.shoulder, Number(w.close), 1 - Math.exp(-dt * 9))
    const side = w.view + atan2(sin(s.yaw - 1.02 - w.view), cos(s.yaw - 1.02 - w.view)) * (1 - follow)
    const pitch = (w.pitch + 0.19) * follow
    const distance = (3.55 - 1.33 * this.shoulder + 0.055 * w.speed) * Math.cos(pitch)
    const offset = (0.1 + this.shoulder * 0.27) * follow
    const fx = lerp(s.x, w.x, 0.41 + 0.59 * focus)
    const fz = lerp(s.z, w.z, 0.41 + 0.59 * focus)
    const y = height(fx, fz)
    pivot.set(fx, y + 1.12, fz)
    const radius = lerp(4.26 * Math.max(1, 0.92 / aspect), distance, follow)
    const rise = lerp(0.8 + focus * 0.17, distance * Math.tan(pitch), follow)
    const h = lerp(0.79 + focus * 0.15, 1.02 + this.shoulder * 0.28, follow)
    const ax = fx + cos(side) * offset, az = fz + sin(side) * offset
    aim.lerp(probe.set(ax, y + h, az), door)
    pos.lerp(probe.set(ax - sin(side) * radius, y + h + rise, az + cos(side) * radius), door)
    if (door < 1) pivot.lerp(probe.set(s.x, height(s.x, s.z) + 1, s.z), 1 - door)
    // Follow the sightline across the parked car, including when the camera
    // has already cleared the opposite side. Ease down as the roof slides away.
    let lift = 0
    if (follow && Math.hypot(w.x - s.x, w.z - s.z) < 8) {
      const c = cos(s.yaw), a = sin(s.yaw)
      for (let i = 1; i <= 20; i++) {
        const k = i / 20
        probe.lerpVectors(pivot, pos, k)
        const dx = probe.x - s.x, dz = probe.z - s.z
        const right = Math.abs(dx * c + dz * a)
        const rear = Math.abs(dz * c - dx * a)
        const overlap = Math.min(1.17 - right, 2.43 - rear)
        const roof = 1.6 - 0.46 * smoothstep(rear, 0.68, 1.61)
        const needed = (height(s.x, s.z) + roof - pivot.y) / k + pivot.y - pos.y
        lift = Math.max(lift, Math.min(2.55, needed) * smoothstep(overlap, 0, 0.36))
      }
    }
    this.lift = Math.max(lift, this.lift * Math.exp(-dt * 6)) * follow
    pos.y += this.lift
    const reach = this.clearance(world, vehicles, dt)
    if (reach < 1) {
      pivot.y = y + 2.75
      pos.lerpVectors(pivot, pos, Math.max(0.025, reach))
    }
    return lerp(fov, lerp(43, 51 + 1.3 * w.speed, follow), door)
  }
  update(cam, world, s, car, mode, opt, dt, time, vehicles = [], walker = null) {
    const { x, z, speed, yaw } = s,
      y = height(x, z),
      a = sin(yaw),
      b = cos(yaw)
    const fast = Math.min(Math.abs(speed) / 75, 1),
      i = opt.cam,
      wide = cam.aspect,
      reverse = s.reversing && speed < -0.5,
      interior = i === 2 || i === 3
    let f = opt.fov + fast * 9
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
    } else if (interior) {
      const cockpit = i === 2
      const turn = reverse ? PI : clamp(this.look, -1.45, 1.45) + (s.steer || 0) * fast * 0.54
      pos
        .copy(reverse ? probe.set(0, 1.13, 2.1) : cockpit ? car.eye : car.hood)
        .applyQuaternion(car.root.quaternion)
        .add(car.root.position)
      aim.set(
        pos.x + sin(yaw + turn),
        pos.y + car.root.rotation.x * cos(turn) + (s.pitch || 0) * 0.42 - (reverse ? 0.19 : cockpit ? 0.207 : 0.10),
        pos.z - cos(yaw + turn),
      )
      f = reverse ? 72 : cockpit ? clamp(opt.fov + 15 + fast * 4, 64, 90) : f + 2
    } else {
      // Recoil can send the car backwards without the driver selecting reverse.
      const follow = yaw + (reverse ? PI : 0)
      this.yaw = this.fresh
        ? follow
        : this.yaw + atan2(sin(follow - this.yaw), cos(follow - this.yaw)) * (1 - Math.exp(-dt * 7))
      const orbit = i === 4, close = i === 1
      const theta = this.yaw + this.look + (orbit ? 1.16 * sin(time * 0.39) : 0)
      const d = ((orbit ? 8.4 : close ? 5.55 : 7.1) + fast * 0.45) * Math.max(1, 0.9 / wide)
      const up = orbit ? 2.1 + 0.79 * cos(time * 0.72) : close ? 1.91 : 2.56
      const lead = (orbit ? 1.1 : 3.1 + fast * 1.7) * Math.max(0, cos(this.look))
      const slope = car.root.rotation.x
      const dir = this.yaw + sin(follow - this.yaw) * 0.38
      aim.set(x + sin(dir) * lead, y + (orbit ? 0.91 : 1.02) + slope * lead * cos(dir - yaw), z - cos(dir) * lead)
      pos.set(x - sin(theta) * d, y + up - slope * d * cos(theta - yaw) + s.heave, z + cos(theta) * d)
      if (orbit) f -= 14
      if (!walker) {
        pivot.set(x, y + 1, z)
        const reach = this.clearance(world, vehicles, dt)
        if (reach < 1) {
          pos.lerpVectors(probe.set(x, Math.max(pos.y, y + 2.6), z), pos, reach)
          aim.lerpVectors(probe.set(x, y + 0.65, z), aim, reach)
        }
      }
    }
    if (walker) f = this.onFoot(world, s, walker, vehicles, dt, wide, interior || i === 4, f)
    if (walker || (!interior && mode === 'drive')) {
      pos.y = Math.max(pos.y, height(pos.x, pos.z) + 0.4)
      if (parking(pos.x, pos.z) || tunnel(pos.x, pos.z)) pos.y = Math.min(pos.y, height(pos.x, pos.z) + 3.7)
    }
    if (!this.drag && mode !== 'garage') this.look *= Math.exp(-dt * 5)
    cam.fov = this.fresh || (walker && walker.phase !== 'foot') ? f : lerp(cam.fov, f, 1 - Math.exp(-dt * 9))
    cam.position.copy(pos)
    cam.lookAt(aim)
    // Short, damped recoil, aligned to the impact and gentler inside the car.
    if (!walker && mode === 'drive' && interior && !reverse) cam.rotateZ((s.roll || 0) * 0.45)
    if (!walker && mode === 'drive' && s.collision?.age < 0.48) {
      const { change, age, right, rear } = s.collision
      const jolt = Math.min(1, change / 22) * Math.exp(-9 * age) * (i === 2 ? 0.55 : 1)
      cam.rotateX(jolt * (0.038 * sin(age * 76) - 0.016 * rear))
      cam.rotateZ(jolt * 0.055 * right * cos(age * 42))
    }
    cam.updateProjectionMatrix()
    this.fresh = false
  }
}
