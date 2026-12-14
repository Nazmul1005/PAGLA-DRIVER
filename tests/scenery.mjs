import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { city, divisions, selectCity } from '../src/world/Bangladesh.js'
import { City } from '../src/world/City.js'
import { height, Obstacles, surface } from '../src/world/Layout.js'
import { Life } from '../src/world/Life.js'
import { Roads } from '../src/world/Roads.js'

// Use real geometry and collision data. Only canvas painting is stubbed.
function prepare(t) {
  const original = city.id
  const ctx = new Proxy({ data: [] }, { get: (obj, key) => obj[key] ?? (() => ctx) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    delete globalThis.document
    selectCity(original)
  })
}

test('Tree trunks remain separated and utility lines share their supports across all divisions', (t) => {
  prepare(t)
  for (const d of divisions) {
    selectCity(d.id)
    const trunks = new Obstacles(), poles = new Obstacles()
    let count = 0, endpoints = 0
    const buildings = new City(new Scene(), (x, z, w, depth, h) => {
      if (w === 0.26 && depth === w) poles.add(x, z, w, depth, h)
      if (depth !== w || Math.abs(h - 13 * w) > 1e-6) return // Tree dimensions in City.plant
      for (const b of trunks.near(x, z)) {
        assert(x + w / 2 <= b.l || x - w / 2 >= b.r || z + w / 2 <= b.t || z - w / 2 >= b.b, d.name)
      }
      trunks.add(x, z, w, depth, h)
      count++
    })
    for (const block of buildings.blocks) {
      for (const mesh of [block.trees, block.near]) {
        if (!mesh) continue
        const p = mesh.geometry.attributes.position
        // Sloping edge pairs belong to the sagging wire strips.
        for (let i = 0; i < p.count; i += 4) {
          if (p.getY(i) === p.getY(i + 1)) continue
          assert(mesh === block.near, d.name)
          if (Math.abs(p.getY(i) - 7.65) > 0.001) continue
          assert(poles.blocked(p.getX(i), p.getY(i), p.getZ(i)), d.name)
          endpoints++
        }
      }
    }
    assert(count > 1000 && endpoints > 100, d.name)
  }
})

test('Walkers clear the street, guardrails, lamps and metro pillars in every division', (t) => {
  prepare(t)
  for (const d of divisions) {
    selectCity(d.id)
    const scene = new Scene(), world = new Obstacles()
    new Roads(scene, world.add)
    const life = new Life(scene, world.add)
    let count = 0
    life.walker = function (step, id, near) {
      // Read the rendered torso position from the first shell of each person.
      this.shell.mesh.count = 0
      this.box.mesh.count = 0
      Life.prototype.walker.call(this, step, id, near)
      const pose = this.shell.mesh.instanceMatrix.array
      const x = pose[12], z = pose[14]
      assert(surface(x, z) < 1, d.name)
      assert(!world.blocked(x, height(x, z) + 0.1, z), d.name + ' at ' + x + ', ' + z)
      count++
    }
    for (const time of [0, 23.4, 81]) {
      life.t = time
      life.q = 2
      for (life.x = -1440; life.x <= 1440; life.x += 160)
        for (life.z = -1440; life.z <= 960; life.z += 160) life.crowds()
    }
    assert(count > 1000, d.name)
  }
})
