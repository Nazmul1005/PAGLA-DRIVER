import { height, clamp, surface } from '../world/Layout.js'
import { cars } from './Cars.js'
import { resolveContacts, resolvePedestrians } from './Contacts.js'
export const step = 1 / 120
// Body-frame dynamic bicycle. Yaw is clockwise from north. Forces in N, lengths in m.
export class Physics {
  constructor(spec = cars[0]) {
    this.spec = spec
    this.reset()
  }
  reset(x = -4, z = 80, yaw = 0) {
    Object.assign(this, {
      x,
      z,
      yaw,
      speed: 0,
      side: 0,
      omega: 0,
      steer: 0,
      steerRate: 0,
      roll: 0,
      pitch: 0,
      heave: 0,
      bounce: 0,
      rpm: 850,
      gear: 1,
      shift: 0,
      brake: 0,
      reverseHold: 0,
      reversing: false,
      throttle: 0,
      slip: 0,
      impact: 0,
      collision: null,
      pedestrianHit: null,
      pedestrianContact: null,
      scrape: 0,
      damage: 0,
      panels: { front: 0, rear: 0, left: 0, right: 0 },
      ax: 0,
      travel: 0,
    })
  }
  tick(input, world, traffic = [], wet = 0, pedestrians) {
    const dt = step,
      c = this.spec,
      m = c.mass,
      u = this.speed,
      v = this.side,
      r = this.omega,
      V = Math.abs(u),
      sign = Math.sign(u),
      limit = c.top / 3.6
    const sa = Math.sin(this.yaw),
      ca = Math.cos(this.yaw),
      road = surface(this.x, this.z),
      mu = c.grip * road * (1 - 0.21 * wet)
    const hand = input.hand,
      target = input.turn * (0.53 / (1 + 0.00195 * u * u))
    // Ease into lock and back through center. Limit wheel speed on large inputs.
    const rate = 1.7 * (1 - 0.36 * Math.min(1, V / 40))
    const desiredRate = clamp(16 * (target - this.steer), -rate, rate)
    this.steerRate += (desiredRate - this.steerRate) * (1 - Math.exp(-64 * dt))
    this.steer += this.steerRate * dt

    // Brake wins over gas. A short stop separates braking from deliberate reverse.
    const reverseRequest = input.stop > 0 && !input.gas && !hand
    this.reverseHold = reverseRequest && V < 0.1 ? this.reverseHold + dt : 0
    this.reversing = this.reverseHold >= 0.25 || (this.reversing && u < -0.1)
    const pedal = input.stop ? -input.stop : input.gas
    const braking = input.stop ? !(reverseRequest && this.reversing) : u < -0.1 && input.gas > 0
    const pressure = braking ? Math.abs(pedal) : 0
    this.brake = hand ? 1 : this.brake + clamp(pressure - this.brake, -20 * dt, 12 * dt)
    this.throttle = braking ? 0 : Math.abs(pedal)
    const ratio = V / limit,
      gear = u < -0.3 ? -1 : Math.min(6, 1 + Math.floor(ratio * 6)),
      red = gear < 0 ? 13 : (limit * gear) / 6
    if (this.gear !== gear) {
      this.gear = gear
      this.shift = 0.105
    }
    this.shift = Math.max(0, this.shift - dt)
    this.rpm +=
      (Math.min(8050, 850 + (V / red) * 6560 + this.throttle * 430 + this.slip * 950) - this.rpm) * dt * 15
    const drag = 0.00065 * u * u + 0.17 + 2.3 * (1 - road)
    const power =
      pedal > 0
        ? c.acc * (1 - 0.58 * ratio) + (0.00065 * limit * limit + 0.17 - c.acc * 0.42) * ratio ** 3
        : 5 * (1 - V / 13)
    const drive = this.throttle * Math.sign(pedal) * Math.max(0, power) * (this.shift ? 0.38 : 1) *
      (1 - 0.32 * this.damage - 0.16 * this.panels.front)
    const resist = Math.min(V / dt, drag + this.brake * (hand ? 5.5 : c.braking))
    const a = 1.22,
      b = 1.43,
      L = a + b
    const Fz = clamp((9.81 * b - 0.45 * this.ax) / L, 2, 8)
    const nf = mu * Fz,
      nr = mu * (9.81 - Fz) * (hand ? 0.37 : 1)
    const fx = clamp(drive - sign * resist, -(nf + nr), nf + nr)
    const budget = Math.sqrt(Math.max(0.21, 1 - (fx / (nf + nr)) ** 2))
    const front = Math.atan2(u * Math.tan(this.steer) - v - a * r, Math.max(V, 3))
    const rear = Math.atan2(b * r - v, Math.max(V, 3))
    const fy = nf * budget * Math.tanh(front * 9),
      ry = nr * budget * Math.tanh((rear * 10) / c.drift)
    const yTorque = m * (fy * a - ry * b),
      inertia = m * 1.72 * (0.8 + (0.2 * m) / 1350)
    this.omega += dt * (yTorque / inertia - r * (hand ? 0.32 : 1.05 + Math.abs(v) * 0.32))
    this.side += dt * (fy + ry - u * r - v * (hand ? 0.34 : 0.94))
    const slope = (height(this.x + sa, this.z - ca) - height(this.x - sa, this.z + ca)) / 2
    this.ax = fx - 9.81 * slope
    this.speed = clamp(u + dt * (this.ax + v * r), -13, limit)
    if ((braking || hand) && !this.throttle && Math.abs(this.speed) < 0.1) this.speed = 0
    this.slip = clamp(
      (Math.abs(rear) - 0.085) * 2.4 +
        (hand ? 0.45 : 0) +
        (Math.abs(drive - fx) > 0.5 && this.throttle ? 0.25 : 0),
      0,
      1,
    )
    const oldX = this.x, oldZ = this.z, oldYaw = this.yaw
    this.yaw += this.omega * dt
    const vx = this.speed * sa + this.side * ca,
      vz = -this.speed * ca + this.side * sa
    this.x += vx * dt
    this.z += vz * dt
    this.travel += V * dt
    this.pedestrianHit = null
    if (pedestrians) resolvePedestrians(this, pedestrians, oldX, oldZ, oldYaw)
    resolveContacts(this, world, traffic, inertia, dt)
    this.roll += dt * 8 * ((fy + ry) * 0.0055 - this.roll)
    this.pitch += dt * 9 * (this.ax * 0.0045 - this.pitch)
    this.bounce +=
      dt * (Math.sin(this.travel * 2) * V * (1.04 - road) * 0.55 - 180 * this.heave - 15 * this.bounce)
    this.heave += this.bounce * dt
  }
}
