import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, PerspectiveCamera } from 'three'
import { pose, Rig } from '../src/core/Camera.js'
import { Physics, step } from '../src/vehicles/Physics.js'
import { createCar } from '../src/vehicles/Models.js'
import { Obstacles } from '../src/world/Layout.js'

const coast = { gas: 0, turn: 0, stop: 0, hand: false }

function strike(speed, yaw = 0, x = 0, width = 30) {
  const s = new Physics(), world = new Obstacles()
  s.reset(0, 3, yaw)
  world.add(x, 0, width, 0.14)
  s.speed = speed
  for (let i = 0; i < 240 && !s.impact; i++) s.tick(coast, world)
  assert(s.impact > 0)
  return s
}

test('Centered crashes decelerate without yaw, discriminate front/rear and spare parking bumps', () => {
  const bump = strike(1), hard = strike(35), reverse = strike(-12, Math.PI)
  assert.equal(bump.damage, 0)
  assert.equal(hard.omega, 0)
  assert(hard.speed < 0 && hard.speed > -4)
  assert(hard.panels.front > 0.9 && hard.panels.rear === 0)
  assert(reverse.panels.rear > 0 && reverse.panels.front === 0)
  assert(hard.damage > reverse.damage)
  assert(hard.z > 2.22)
})

test('The chase camera ignores crash recoil and turns for deliberate reverse', () => {
  const s = strike(35), world = new Obstacles(), rig = new Rig(), camera = new PerspectiveCamera()
  const car = { root: { rotation: { x: 0 } } }
  for (const stop of [0, 1]) {
    for (let i = 0; i < 240; i++) {
      s.tick({ ...coast, stop }, world)
      rig.update(camera, world, s, car, 'drive', { cam: 0, fov: 60 }, step, i * step)
    }
    assert(s.speed < -1 && s.impact === 0)
    assert(stop ? camera.position.z < s.z : camera.position.z > s.z)
  }
})

test('Chase cameras stay clear of a stopped bus and ease back as it leaves', () => {
  const s = new Physics(), world = new Obstacles(), camera = new PerspectiveCamera()
  const bus = { kind: 'bus', x: s.x, z: s.z + 9.12, width: 2.6, length: 10.56, yaw: Math.PI }
  const car = { root: { rotation: { x: 0 } } }
  for (const cam of [0, 1]) {
    const rig = new Rig()
    const frame = (traffic) => rig.update(camera, world, s, car, 'drive', { cam, fov: 60 }, step, 0, traffic)
    frame([])
    const far = camera.position.z
    frame([bus])
    const near = camera.position.z
    assert(near > s.z + 2.34 && near < bus.z - bus.length / 2)
    frame([])
    assert(camera.position.z > near && camera.position.z < far)
    for (let i = 0; i < 180; i++) frame([])
    assert(Math.abs(camera.position.z - far) < 0.01)
  }
})

test('Mirrored corner impacts spin in opposite directions and dent the struck side', () => {
  const l = strike(20, 0, -0.8, 0.2), r = strike(20, 0, 0.8, 0.2)
  assert(l.omega < -0.4 && r.omega > 0.4)
  assert(Math.abs(l.omega + r.omega) < 1e-8)
  assert(l.panels.left > 0 && l.panels.right === 0)
  assert(r.panels.right > 0 && r.panels.left === 0)
  assert(Math.abs(l.damage - r.damage) < 1e-8)
})

test('Glancing contacts preserve tangential speed and produce a scrape', () => {
  const s = new Physics(), world = new Obstacles()
  world.add(1.4, 0, 0.14, 80)
  s.reset(0, 0, 0.14)
  s.speed = 32
  for (let i = 0; i < 60 && !s.impact; i++) s.tick(coast, world)
  assert(s.speed > 28 && s.speed < 32)
  assert(s.scrape > 0 && s.damage < 0.1)
})

test('Momentum transfers to traffic and a heavy bus is harder to move than a CNG', () => {
  const world = new Obstacles()
  function rearEnd(mass, length) {
    const s = new Physics(), free = new Physics()
    const traffic = {
      x: 0, z: -length / 2 - 2.23, vx: 0, vz: -5, mass, length, yaw: 0,
      hit(x, z, spin) {
        this.vx += x
        this.vz += z
        this.omega = spin
      },
    }
    for (const car of [s, free]) {
      car.reset(0, 0)
      car.speed = 25
      car.tick(coast, world, car === free ? [] : [traffic])
    }
    assert(Number.isFinite(traffic.omega) && traffic.vz < -5)
    assert(Math.abs(s.spec.mass * (free.speed - s.speed) + mass * (traffic.vz + 5)) < 1e-6)
    return s
  }
  const cng = rearEnd(540, 2.6), bus = rearEnd(8600, 10.5)
  assert(bus.damage > cng.damage && bus.speed < cng.speed)
})

test('Overlap while separating produces positional correction without damage', () => {
  const s = new Physics(), world = new Obstacles()
  s.reset(0, 0)
  s.speed = 12
  s.tick(coast, world, [{ x: 0, z: 3.6, vx: 0, vz: 0, yaw: 0 }])
  assert(s.z < -0.8 && s.impact === 0 && s.speed > 11)
})

test('Crash damage reduces acceleration. Recovery restores bodywork, normals, power and camera state', (t) => {
  const original = globalThis.document
  t.after(() => { globalThis.document = original })
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) }
  const car = createCar(0), s = strike(40), world = new Obstacles()
  const body = car.root.children[0].children.filter((mesh) => mesh.isMesh)
  const snapshot = () => body.map(({ geometry: { attributes } }) => [attributes.position.array.slice(), attributes.normal.array.slice()])
  const originalShape = snapshot()
  car.update(s, step)
  pose(car.root, s)
  car.root.updateMatrixWorld(true)
  const bounds = new Box3()
  for (const mesh of body) if (!mesh.material.transparent) bounds.expandByObject(mesh, true)
  assert(bounds.min.y > 0, 'lower bodywork clipped through the road on impact')
  assert(car.eye.x > 0)
  assert(!originalShape.every(([rest], index) => rest.every((v, i) => v === body[index].geometry.attributes.position.array[i])))
  const sparks = car.root.children.find((mesh) => mesh.isInstancedMesh)
  assert(sparks.visible && sparks.count > 0 && sparks.instanceMatrix.array.every(Number.isFinite))
  function accelerate() {
    s.speed = 0
    for (let i = 0; i < 120; i++) s.tick({ ...coast, gas: 1 }, world)
    return s.speed
  }
  const damagedSpeed = accelerate()
  s.reset(0, 3)
  car.update(s, step)
  assert.equal(s.damage, 0)
  assert.equal(s.collision, null)
  assert(!sparks.visible)
  assert.deepEqual(snapshot(), originalShape)
  assert(accelerate() > damagedSpeed)
})
