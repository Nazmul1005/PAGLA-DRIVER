import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Euler, Group, Vector3 } from 'three'
import { pose } from '../src/core/Camera.js'
import { coachwork, doorAngle, doorHinge } from '../src/vehicles/Coachwork.js'
import { createDriver, doorOpen, doorstep, strideLength } from '../src/vehicles/Driver.js'
import { height } from '../src/world/Layout.js'

function driver(roof = 1.3, car = { x: 0, z: 0, yaw: 0 }) {
  const body = new Group()
  pose(body, car)
  const rig = createDriver(body, roof)
  const object = (name) => body.getObjectByName(name)
  return {
    object,
    at: (name) => object(name).getWorldPosition(new Vector3()),
    update(occupant, cockpit = false, steering = 0) {
      rig.update(car, cockpit, occupant, steering)
      body.updateMatrixWorld(true)
    },
  }
}

test('Driver stays under each roof, reaches the moving door pull and grips the turning wheel', () => {
  for (const { roof } of coachwork) {
    const { object, update } = driver(roof)
    update(null)
    assert(new Box3().setFromObject(object('Head'), true).max.y < roof)
    for (const turn of [-1.2, 0, 1.2]) {
      update(null, true, turn)
      assert(!object('Head').visible)
      for (const side of [-1, 1]) {
        const grip = new Vector3(side * 0.157, 0.029, 0)
          .applyEuler(new Euler(-0.25, 0, turn))
          .add(new Vector3(0.399, 0.72, -0.132))
        assert(grip.distanceTo(object('Glove ' + side).position) < 1e-6)
      }
    }
    for (const progress of [0.09, 0.13, 0.17]) {
      const door = doorOpen('exit', progress)
      update({ phase: 'exit', progress, door })
      assert(object('Head').visible)
      const pull = new Vector3(0.734, 0.665, 0.005)
        .sub(doorHinge)
        .applyAxisAngle(new Vector3(0, 1, 0), doorAngle * door)
        .add(doorHinge)
      assert(pull.distanceTo(object('Glove 1').position) < 1e-6)
    }
  }
})

test('Both directions share one transition with staggered steps, a duck under the roof and no teleport at the sill', () => {
  const { update, at, object } = driver()
  const names = ['Head', 'Jacket', 'Glove 1', 'Glove -1', 'Trainer -1', 'Trainer 1']
  update(null)
  let previous = names.map(at)
  for (let frame = 0; frame <= 120; frame++) {
    const progress = frame / 120
    const door = doorOpen('exit', progress)
    if (progress >= 0.3 && progress <= 0.72) assert.equal(door, 1)
    update({ phase: 'exit', progress, door })
    const positions = names.map(at)
    if (frame === 48) assert(at('Head').y < 1)
    if (frame === 63) assert(at('Trainer 1').y < 0.12 && at('Trainer -1').y > 0.35)
    for (const part of object('Driver').children) {
      assert(part.matrixWorld.elements.every(Number.isFinite), part.name)
      assert(part.scale.y <= 1.1, part.name + ' stretched at progress ' + progress)
    }
    const reversed = doorOpen('enter', 1 - progress)
    assert(Math.abs(door - reversed) < 1e-8)
    update({ phase: 'enter', progress: 1 - progress, door: reversed })
    names.forEach((name, i) => {
      assert(at(name).distanceTo(positions[i]) < 1e-6)
      assert(previous[i].distanceTo(positions[i]) < 0.13, name)
    })
    previous = positions
  }
  update({ ...doorstep, phase: 'foot' })
  names.forEach((name, i) => assert(at(name).distanceTo(previous[i]) < 1e-6, name))
})

test('Foot placement stays in world space on a grade and plants through each walk and run stance', () => {
  const { update, at, object } = driver(1.3, { x: 0, z: 575, yaw: 2.56 })
  for (const speed of [1.75, 4.8]) {
    const yaw = 1.25
    let shoe
    for (const stride of [0, 0.1, 0.2]) {
      const distance = stride * strideLength(speed)
      update({
        phase: 'foot',
        speed,
        stride,
        x: distance * Math.sin(yaw),
        z: 702 - distance * Math.cos(yaw),
        yaw,
      })
      const current = at('Trainer 1')
      if (shoe) assert(shoe.distanceTo(current) < 1e-6)
      assert(Math.abs(current.y - height(current.x, current.z) - 0.101) < 1e-6)
      shoe = current
    }
    update({ phase: 'foot', speed, stride: 0, x: 160, z: -320, yaw: 0 })
    assert(at('Trainer 1').z < at('Trainer -1').z)
    assert(at('Glove 1').z > at('Glove -1').z)
  }
  update({ phase: 'foot', speed: 0, stride: 0, x: 160, z: -320, yaw: 0 })
  const size = new Box3().setFromObject(object('Driver'), true).getSize(new Vector3())
  assert(size.y > 1.7 && size.y < 1.85)
})
