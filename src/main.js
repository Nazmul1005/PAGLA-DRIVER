import * as T from 'three'
import { City } from './world/City.js'
import { Roads } from './world/Roads.js'
import { Life } from './world/Life.js'
import { ParkingDriver } from './world/ParkingDriver.js'
import { Sky } from './world/Sky.js'
import { Effects } from './core/Effects.js'
import { startRenderer, shadow, textureDetail, freezeTransforms, prepareScene } from './core/Renderer.js'
import { FrameBudget, renderSize } from './core/Performance.js'
import { pose } from './core/Camera.js'
import { Game } from './core/Game.js'
import { Markers } from './gameplay/Markers.js'
import { Obstacles, parking, tunnel, clamp } from './world/Layout.js'
import { createCar } from './vehicles/Models.js'
const params = new URLSearchParams(location.search),
  boot = document.getElementById('boot')
const parked = {
  x: -4,
  z: 80,
  speed: 0,
  steer: 0,
  throttle: 0,
  brake: 0,
  yaw: 0,
  rpm: 850,
  heave: 0,
  roll: 0,
  pitch: 0,
}
async function init() {
  await Promise.all(['700 24px Bangla','800 24px Body'].map(font=>document.fonts.load(font)))
  const g = new Game(),
    scene = (g.scene = new T.Scene()),
    camera = (g.camera = new T.PerspectiveCamera(60, 1, 0.039, 1060))
  let world,city,roads,life,region,prepare = true
  g.loadWorld=()=>{
    prepare = true
    if(region){
      scene.remove(region)
      const assets=new Set([roads.mirror,roads.grit,roads.dry,roads.wet,roads.water])
      region.traverse(obj=>{
        if(obj.isInstancedMesh) assets.add(obj)
        if(obj.geometry) assets.add(obj.geometry)
        if(obj.material) assets.add(obj.material)
      })
      for(const asset of assets){
        if(asset?.map) assets.add(asset.map)
        if(asset?.bumpMap) assets.add(asset.bumpMap)
        asset?.dispose?.()
      }
    }
    region=new T.Group()
    scene.add(region)
    world=g.world=new Obstacles()
    city=new City(region,world.add)
    roads=g.roads=new Roads(region,world.add)
    life=g.life=new Life(region,world.add)
    freezeTransforms(region)
    // The reflection plane follows road elevation; all other city transforms
    // remain fixed while their materials and instance data keep animating.
    roads.plane.matrixAutoUpdate = roads.plane.matrixWorldAutoUpdate = true
    g.textureDetail?.(region)
  }
  g.loadWorld()
  g.parkingDriver = new ParkingDriver(scene)
  const sky = (g.sky = new Sky(scene, () => g.sound.thunder()))
  const fx = (g.fx = new Effects(scene)),
    markers = new Markers(scene),
    garage = new Map()
  if (params.has('debug')) window.paglaDriver = g
  const budget = new FrameBudget(g.touch)
  g.frameBudget = budget
  let renderer,
    adaptive = 1,
    sample = 0,
    secs = 0,
    prev = performance.now(),
    changing = false,
    safe = false
  function resize() {
    const { shadows } = g.opt
    const size = renderSize(innerWidth, innerHeight, devicePixelRatio, g.opt, adaptive, g.touch && g.display)
    const aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight)
    if (camera.aspect !== aspect) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    }
    const canvas = renderer.domElement
    if (canvas.width !== size.width || canvas.height !== size.height)
      renderer.setSize(size.width, size.height, false)
    const shadowsOn = shadows && !safe
    if (fx.sun.castShadow !== shadowsOn) {
      fx.sun.castShadow = shadowsOn
      // Drop cached passes that still reference the previous shadow map.
      // Include both road materials even if all visible segments are dry.
      const receivers = new Set([roads.wet, roads.dry])
      region.traverse((mesh) => {
        if (mesh.receiveShadow) receivers.add(mesh.material)
      })
      for (const material of receivers) material.dispose()
    }
    renderer.shadowMap.enabled = shadowsOn
    renderer.shadowMap.type = T.PCFShadowMap
  }
  g.resize = () => {
    adaptive = budget.reset()
    resize()
  }
  window.addEventListener('resize', g.resize)
  document.addEventListener('visibilitychange', () => {
    prev = performance.now()
    budget.resetWindow()
  })
  async function bind(gl) {
    changing = true
    renderer = g.renderer = await startRenderer(gl)
    g.textureDetail = root => textureDetail(root, Math.min(
      renderer.getMaxAnisotropy(), g.touch ? g.display.anisotropy : 4,
    ))
    g.textureDetail(scene)
    g.backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'
    fx.post = null
    prepare = true
    renderer.onDeviceLost = () => fallback(new Error('Device unavailable'))
    resize()
    changing = false
  }
  async function fallback(e) {
    if (changing) return
    if (safe) {
      changing = true
      return fail(e)
    }
    safe = true
    changing = true
    if (g.mode === 'drive') g.show('pause')
    g.ui.note('Switching to compatibility graphics')
    try {
      await bind(true)
    } catch (err) {
      fail(err)
    }
  }
  await bind(params.has('gl'))
  g.start()
  function frame(now) {
    requestAnimationFrame(frame)
    if (changing || document.hidden) { prev = now; return }
    const elapsed = (now - prev) * 0.001,
      dt = clamp(elapsed, 0, 0.125)
    prev = now
    g.advance(elapsed)
    const { mode, opt, s, player, rig } = g,
      home = mode === 'home' || mode === 'garage' || (g.stack.includes('home') && mode !== 'tour'),
      drive = mode === 'drive',
      tour = mode === 'tour'
    const motion = home || tour || drive ? dt : 0
    if (!drive) g.time += motion
    if (tour || drive) g.clock += dt
    g.weather = opt.weather === -1 ? [0, 1, 2, 3, 4, 5][Math.floor(g.clock / 82) % 6] : opt.weather
    g.hour = opt.hour === -1 ? (15.5 + g.clock / 38) % 24 : opt.hour
    const actor = home ? parked : s,
      index = mode === 'garage' ? g.preview : player.index,
      q = safe ? 0 : opt.quality
    if (!garage.has(index)) {
      const car = createCar(index, player.colors[index])
      car.root.add(shadow())
      g.textureDetail(car.root)
      scene.add(car.root)
      garage.set(index, car)
    }
    const car = garage.get(index)
    for (const o of garage.values()) o.root.visible = o === car && !tour
    car.setPaint(player.colors[index])
    pose(car.root, actor)
    const walker = home || tour ? null : g.walker
    car.update(actor, motion, !home && !walker && opt.cam === 2, sky.night, walker, sky.wet)
    const vehicles = g.race ? g.race.rivals : g.traffic
    rig.update(camera, world, actor, car, home && mode !== 'garage' ? 'home' : mode, opt, dt, g.time, vehicles, walker)
    const { x, z } = tour ? camera.position : walker || actor
    sky.update(
      home && opt.weather === -1 && g.clock === 0 ? 0 : dt,
      g.time,
      actor,
      camera,
      g.weather,
      g.hour,
      q,
    )
    fx.lights(actor, sky, tour ? camera.position : null, walker, g.time, q)
    city.update(x, z, g.time, sky.night, q, sky.cover, sky.wet, sky.wind)
    const moisture = home && opt.weather === -1 ? Math.max(0.32, sky.wet) : sky.wet
    const reflect = opt.reflections && moisture > 0.015 && !safe && (adaptive > 0.64 || home) && !tour
    roads.update(x, z, g.time, moisture, reflect, sky.night)
    life.update(x, z, g.time, sky.night, q, !g.race, walker, sky.wet)
    g.parkingDriver.update(x, z, motion, sky.night, !home && !tour && !g.race)
    markers.update(g.race, motion, !home && !tour, sky.night)
    g.sound.update(s, opt, sky.rain, life.train, parking(x, z) || tunnel(x, z), drive, walker)
    if (prepare) {
      prepare = false
      changing = true
      boot.hidden = false
      boot.textContent = 'Preparing streets…'
      prepareScene(renderer, scene, camera, { x, z }).then(() => {
        changing = false
        prev = performance.now()
        budget.resetWindow()
      }).catch(error => {
        changing = false
        fallback(error)
      })
      return
    }
    try {
      fx.render(renderer, camera, q, home, s.speed, g.touch)
    } catch (e) {
      fallback(e)
      return
    }
    g.frames++
    g.draws = renderer.info.render.drawCalls
    g.ui.update()
    boot.hidden = true
    // Keep a fixed render size when comparing builds with the profiling tool.
    const next = params.has('debug') && params.has('benchmark') ? adaptive : budget.sample(elapsed)
    if (next !== adaptive) { adaptive = next; resize() }
    if (++sample > 60) {
      g.fps = Math.round(60 / Math.max(0.01, secs))
      sample = 0
      secs = 0
    } else secs += elapsed
  }
  requestAnimationFrame(frame)
}
function fail(e) {
  console.error(e.stack)
  boot.hidden = false
  boot.textContent = 'Graphics unavailable. Enable WebGPU or WebGL 2 and reload.'
}
init().catch(fail)
