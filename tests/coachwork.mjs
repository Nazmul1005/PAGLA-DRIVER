import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { cars } from '../src/vehicles/Cars.js'
import { halfLength, halfWidth } from '../src/vehicles/Contacts.js'
import { createCar } from '../src/vehicles/Models.js'
import { step } from '../src/vehicles/Physics.js'

function garage(t) {
  const original = globalThis.document
  t.after(() => {
    globalThis.document = original
  })
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) }
  return cars.map(({ color }, i) => createCar(i, color))
}

// Sample the actual surfaces, so swapping paint or changing mesh tessellation
// alone cannot make a car or a rim count as a different design.
function silhouette(body) {
  return [-1.9, -1, 0, 1, 1.9]
    .map((z) => {
      const ray = new Raycaster(new Vector3(0.15, 2, z), new Vector3(0, -1, 0))
      return Math.round(ray.intersectObject(body)[0].point.y * 100)
    })
    .join(',')
}

function spokePattern(leftWheel) {
  const rim = leftWheel.children[0]
  // Sample halfway out the spokes, stopping before the brake rotor.
  return Array.from({ length: 72 }, (_, i) => {
    const angle = (i * Math.PI) / 36
    const start = new Vector3(-0.3, 0.16 * Math.cos(angle), 0.16 * Math.sin(angle)).add(leftWheel.position)
    return Number(new Raycaster(start, new Vector3(1, 0, 0), 0, 0.2).intersectObject(rim).length > 0)
  }).join('')
}

test('Every model has distinct bodywork and alloys, with grounded tires inside the arches', (t) => {
  const bodies = new Set(),
    wheels = new Set()
  for (const [i, { root }] of garage(t).entries()) {
    const { name } = cars[i]
    root.updateMatrixWorld(true)
    root.traverse((mesh) => {
      if (!mesh.isMesh) return
      const { position, normal } = mesh.geometry.attributes
      assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), name)
    })
    const [body, ...axles] = root.children.filter((o) => o.isGroup)
    assert.equal(axles.length, 4, name)
    bodies.add(silhouette(body))
    wheels.add(spokePattern(axles.find((a) => a.position.x < 0)))
    const corners = new Set()
    for (const axle of axles) {
      const { min, max } = new Box3().setFromObject(axle, true)
      const { x, y, z } = axle.position
      corners.add([Math.sign(x), Math.sign(z)].join())
      assert(Math.abs(min.y) < 0.005, name)
      assert(min.x >= -halfWidth && max.x <= halfWidth && min.z >= -halfLength && max.z <= halfLength, name)
      const arch = new Raycaster(axle.position, new Vector3(0, 1, 0)).intersectObject(body)[0]
      assert(arch && arch.distance > max.y - y && arch.distance < max.y - y + 0.15, name)
    }
    assert.equal(corners.size, 4, name)
  }
  assert.equal(bodies.size, cars.length)
  assert.equal(wheels.size, cars.length)
})

test('Paint, rolling wheels, front steering and the driver’s forward view work across the collection', (t) => {
  for (const [i, car] of garage(t).entries()) {
    const { name } = cars[i]
    const [body, ...axles] = car.root.children.filter((o) => o.isGroup)
    const paint = body.children.find((o) => o.material?.isMeshPhysicalMaterial).material
    assert.equal('#' + paint.color.getHexString(), cars[i].color, name)
    car.setPaint('#184f92')
    assert.equal(paint.color.getHex(), 0x184f92, name)
    car.update({ speed: 15, steer: 0.25 }, step, true)
    for (const axle of axles) {
      assert(axle.children[0].rotation.x < 0, name)
      if (axle.position.z < 0) assert(axle.rotation.y < 0, name)
      else assert.equal(axle.rotation.y, 0, name)
    }
    car.root.updateMatrixWorld(true)
    const visible = []
    car.root.traverseVisible((o) => {
      if (o.isMesh) visible.push(o)
    })
    for (const slope of [-0.07, 0, 0.1]) {
      const ray = new Raycaster(car.eye, new Vector3(0, slope, -1).normalize())
      const hits = ray.intersectObjects(visible, false)
      assert(
        hits.length &&
          hits.every(({ object }) => object.material.transparent && object.material.opacity < 0.1),
        name,
      )
    }
  }
})

test('The right door, glass and trim swing clear of the sill, then close flush on all cars', (t) => {
  for (const [i, car] of garage(t).entries()) {
    const { name } = cars[i]
    const body = car.root.children[0]
    const hinge = body.getObjectByName('Driver door')
    const panels = [...body.children.filter((o) => o.isMesh), hinge]
    const ray = (y, z) => new Raycaster(new Vector3(0.68, y, z), new Vector3(1, 0, 0), 0, 0.47)
    const update = (occupant) => {
      car.update({}, step, false, 0, occupant)
      car.root.updateMatrixWorld(true)
      return new Box3().setFromObject(hinge, true).max.x
    }
    const closed = update(null)
    for (const y of [0.38, 0.56, 0.72, 1]) {
      const hits = ray(y, 0.1).intersectObject(hinge)
      assert(
        hits.some(({ object }) => object.material.transparent === (y === 1)),
        name,
      )
    }
    const halfway = update({ phase: 'exit', progress: 0.185, door: 0.5 })
    const open = update({ phase: 'exit', progress: 0.5, door: 1 })
    assert(closed < 1.2 && halfway > 1.43 && halfway < open && open > 1.95 && open < 2.06, name)
    for (const z of [-0.22, 0, 0.2, 0.41]) {
      for (const y of [0.34, 0.47, 0.62, 0.735, 0.86, 1]) {
        assert.equal(ray(y, z).intersectObjects(panels).length, 0, name + ' obstruction at ' + [y, z])
      }
      assert(ray(0.24, z).intersectObjects(panels).length > 0, name + ' missing sill')
    }
    assert.equal(update({ phase: 'enter', progress: 0.815, door: 0.5 }), halfway, name)
    assert.equal(update(null), closed, name)

    const sidePanel = ray(0.56, 0.1)
      .intersectObject(hinge)
      .find(({ object }) => object.material.isMeshPhysicalMaterial)
    const skin = sidePanel.object.geometry.attributes.position.array
    const rest = skin.slice()
    car.update(
      { damage: 0.5, collision: { age: 1 }, panels: { front: 0, rear: 0, right: 0.5, left: 0 } },
      step,
    )
    assert(
      skin.some((value, k) => k % 3 === 0 && value < rest[k] - 0.04),
      name + ' side impact',
    )
    update(null)
    assert.deepEqual(skin, rest, name + ' door repair')
  }
})
