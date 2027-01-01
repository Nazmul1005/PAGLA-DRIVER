import { pose } from '../core/Camera.js'
import { shadow } from '../core/Renderer.js'
import { cars } from '../vehicles/Cars.js'
import { halfWidth, halfLength, pedestrianGap } from '../vehicles/Contacts.js'
import { doorstep, doorOpen, strideLength } from '../vehicles/Driver.js'
import { createCar } from '../vehicles/Models.js'
import { clamp, parkingLot } from './Layout.js'

// The two pull-through bays at x = -88 are 5.25 m from the nearest column.
// Follow the aisles on either side of the row with two right turns per trip.
const { PI, sin, cos, hypot, min, sqrt } = Math
const radius = 6, bend = PI * radius / 2, straight = 37.5 - 2 * radius
const trip = 10 + 2 * bend + straight
const carIndex = 2
function route(v, direction, distance) {
  const d = min(distance, trip - distance)
  const arc = clamp((d - 5) / radius, 0, PI / 2)
  const along = radius * (1 - cos(arc)) + Math.max(0, d - 5 - bend)
  v.x = -88 + direction * (min(d, 5) + radius * sin(arc))
  v.z = 233 + direction * (distance < trip / 2 ? along - 18.75 : 18.75 - along)
  v.yaw = direction * PI / 2 + (distance < trip / 2 ? arc : PI - arc)
  return d >= 5 && d <= 5 + bend
}

// The active car and the person walking away from it both have priority.
function blocked(point, s, walker, space) {
  return pedestrianGap(s, point) < space ||
    (walker && hypot(walker.x - point.x, walker.z - point.z) < space + (walker.phase === 'foot' ? 0.68 : 1.55))
}

export class ParkingDriver {
  vehicle = null
  direction = 1
  distance = 0
  phase = 'approach'
  delay = 0
  probe = {}
  constructor(scene) {
    this.scene = scene
    this.car = { mass: cars[carIndex].mass, width: 2 * halfWidth, length: 2 * halfLength,
      speed: 0, vx: 0, vz: 0, steer: 0, brake: 0 }
    route(this.car, this.direction, 0)
    this.driver = { phase: 'foot', speed: 0, time: 0, stride: 0, door: 0, progress: 0, width: 0.64, length: 0.64,
      seed: 0, react: () => {
        this.driver.speed = 0
        this.delay = 1.8
      } }
    this.stand(5)
    this.driver.yaw = this.car.yaw + doorstep.yaw
  }
  get person() {
    return this.vehicle && this.phase !== 'drive' && this.driver.phase === 'foot' ? this.driver : null
  }
  get footObstacle() {
    // Keep the doorstep clear throughout the entry and exit animations.
    return this.vehicle && this.phase !== 'drive' ? this.driver : null
  }
  stand(away) {
    this.away = away
    this.driver.x = this.car.x - this.direction * (doorstep.z + away)
    this.driver.z = this.car.z + this.direction * (doorstep.x + away * 0.21)
  }
  tick(s, walker, dt) {
    const focus = walker || s
    this.vehicle = parkingLot(focus.x, focus.z) || parkingLot(s.x, s.z) ? this.car : null
    if (!this.vehicle || !dt) return
    const p = this.driver, v = this.car
    p.time += dt
    if (this.delay > 0) {
      this.delay -= dt
      return
    }
    if (this.phase === 'drive') return this.drive(s, walker, dt)
    if (p.phase === 'foot') {
      const approaching = this.phase === 'approach'
      const left = approaching ? this.away : 5 - this.away
      const heading = left === 0 && approaching ? v.yaw + doorstep.yaw :
        v.yaw - Math.atan(0.21) + (approaching ? 0 : PI)
      const turn = Math.atan2(sin(heading - p.yaw), cos(heading - p.yaw))
      p.yaw += clamp(turn, -dt * 5, dt * 5)
      if (Math.abs(turn) > 0.12) return
      if (left > 0) {
        const pace = blocked(p, s, walker, 0.36) ? 0 : min(1.46, sqrt(6 * left))
        p.speed += clamp(pace - p.speed, -5 * dt, 4 * dt)
        const move = min(left, p.speed * dt / hypot(1, 0.21))
        this.stand(clamp(this.away + (approaching ? -move : move), 0, 5))
        p.stride += move * hypot(1, 0.21) / strideLength(p.speed)
        if (move === left) p.speed = 0
        return
      }
      if (!approaching) {
        this.phase = 'approach'
        this.delay = 2.4
        return
      }
      if (blocked(p, s, walker, 0.95)) return
      this.phase = p.phase = 'enter'
      p.progress = 0
    }
    if (!p.progress && blocked(p, s, walker, 0.95)) return
    p.progress = min(1, p.progress + dt / 2.65)
    p.door = doorOpen(p.phase, p.progress)
    if (p.progress === 1) {
      this.phase = p.phase === 'enter' ? 'drive' : 'leave'
      p.phase = 'foot'
      this.delay = 0.45
    }
  }
  drive(s, walker, dt) {
    const v = this.car, left = trip - this.distance
    // Sample the upcoming bend as well as the current heading. Start braking
    // before an obstruction, and keep a walking player's path clear.
    let limit = left, pace = 4.5
    for (let ahead = 0; ahead <= min(7, left); ahead += 0.5) {
      const corner = route(this.probe, this.direction, this.distance + ahead)
      if (corner) pace = min(pace, sqrt(3.1 ** 2 + 5 * ahead))
      if (blocked(this.probe, s, walker, 2.45)) {
        limit = Math.max(0, ahead - 0.8)
        break
      }
    }
    const target = min(pace, sqrt(5 * limit))
    v.brake = target < v.speed - 0.02 || !limit ? 1 : 0
    v.speed = limit > 0 ? v.speed + clamp(target - v.speed, -4.5 * dt, dt * 1.8) : 0
    this.distance = min(trip, this.distance + v.speed * dt)
    const turning = route(v, this.direction, this.distance)
    v.steer += clamp((turning ? Math.atan(2.68 / radius) : 0) - v.steer, -dt * 1.6, dt * 1.6)
    if (this.distance === trip) {
      this.direction *= -1
      this.distance = v.speed = v.brake = 0
      this.stand(0)
      this.phase = this.driver.phase = 'exit'
      this.driver.yaw = v.yaw + doorstep.yaw
      this.driver.progress = 0
      this.delay = 0.7
    }
    v.vx = sin(v.yaw) * v.speed
    v.vz = -cos(v.yaw) * v.speed
  }
  update(x, z, motion, night, visible) {
    const show = visible && parkingLot(x, z) && !!this.vehicle
    if (show && !this.model) {
      this.model = createCar(carIndex, 0xffb331)
      this.model.root.add(shadow())
      this.scene.add(this.model.root)
    }
    if (!this.model) return
    this.model.root.visible = show
    if (!show) return
    pose(this.model.root, this.car)
    this.model.update(this.car, motion, false, night, this.phase === 'drive' ? null : this.driver)
  }
}
