import { Physics, step } from '../vehicles/Physics.js'
import { pedestrianGap, recoveryClear } from '../vehicles/Contacts.js'
import { tune, cars } from '../vehicles/Cars.js'
import { grid, gap, clamp, parkingLot } from '../world/Layout.js'
import {city,selectCity,metropolis} from '../world/Bangladesh.js'
import { inCore } from '../world/CityPlan.js'
import { load, profile, save, landmarks, travel, refreshLandmarks } from '../gameplay/Save.js'
import { events, Race } from '../gameplay/Race.js'
import { Walker, stopped, doorClear } from '../gameplay/OnFoot.js'
import { Sound } from '../audio/Audio.js'
import { lines } from '../audio/Dialogue.js'
import { Rig, cameraNames } from './Camera.js'
import { Input, defaults } from './Input.js'
import { touchDevice, mobileProfile } from './Device.js'
import { Interface } from '../ui/Interface.js'
export class Game {
  s = new Physics()
  rig = new Rig()
  sound = new Sound()
  mode = 'home'
  time = 0
  frames = 0
  race = null
  walker = null
  stack = []
  waypoint = null
  clock = 0
  timer = 0
  constructor() {
    this.touch = touchDevice()
    this.display = mobileProfile()
    Object.assign(this, load())
    this.city=selectCity(this.player.division)
    refreshLandmarks()
    this.s.reset(...this.player.place)
    this.refresh()
    this.input = new Input(this)
  }
  start() {
    this.ui = new Interface(this)
    // Try autoplay on open. Input retries on the first gesture if blocked.
    this.sound.start()
    this.sound.ctx?.addEventListener('statechange', () => this.ui.updateSound())
    const visibility = () => {
      if (document.hidden) this.sound.ctx?.suspend().catch(() => {})
      else this.sound.start()
    }
    document.addEventListener('visibilitychange', visibility)
    if (document.hidden) visibility()
    this.show('home')
    let prev = performance.now(),
      bank = 0
    setInterval(() => {
      const now = performance.now()
      bank += Math.min(0.25, (now - prev) * 0.001)
      prev = now
      if (document.hidden) {
        bank = 0
        return
      }
      this.input.poll()
      while (bank >= step) {
        if (this.mode === 'drive') this.tick()
        bank -= step
      }
    }, this.touch ? 1000 / 60 : 6)
    addEventListener('pagehide', () => save(this))
  }
  persist() {
    if (!save(this)) this.ui.note('Browser storage unavailable · Session only')
  }
  refresh() {
    const p = this.player
    this.s.spec = tune(p.index, p.level[p.index])
    this.preview = p.index
  }
  show(mode, back = false) {
    this.input.reset(false)
    this.clearReaction()
    if (this.mode === 'drive') this.persist()
    if (['drive', 'home', 'pause', 'results'].includes(mode)) this.stack = []
    else if (!back && mode !== this.mode) this.stack.push(this.mode)
    if (mode === 'garage') this.preview = this.player.index
    this.mode = mode
    this.ui.dismiss()
    this.rig.fresh = true
    this.rig.look = 0
    this.binding = null
    this.ui.show()
  }
  back() {
    if (this.mode === 'results') return this.do('free')
    this.show(this.stack.pop() || 'drive', true)
  }
  action(k, code) {
    if(this.mode==='loading') return
    if (k === 'pause' || code === 'Escape') {
      if (this.mode === 'drive') this.show('pause')
      else if (this.mode !== 'home') this.back()
      return
    }
    if(this.mode==='divisions' && (code==='ArrowLeft'||code==='ArrowRight')){this.ui.move(code==='ArrowLeft'?-1:1);return}
    if (this.mode === 'tour') {
      if (k === 'tour' || code === 'Enter') this.back()
      return
    }
    if (this.mode === 'drive') {
      if (k === 'vehicle') return this.vehicle()
      if (this.walker) {
        if (this.walker.phase !== 'foot') return
        if (k === 'camera') {
          this.walker.close = !this.walker.close
          return
        }
        if (k === 'interact') return this.ui.note('Get in your car to start a race')
      }
      if (k === 'camera') {
        this.opt.cam = (this.opt.cam + 1) % cameraNames.length
        this.rig.fresh = true
        this.ui.note(cameraNames[this.opt.cam])
        this.persist()
      }
      if (k === 'interact' && !this.race) {
        if (this.near >= 0) this.do('race', this.near)
        else this.show('events')
      }
      if (k === 'recover') this.recover()
    } else {
      if (k === 'enter' || code === 'Enter') {
        this.ui.confirm()
        return
      }
      if (
        (k === 'gas' && code === 'ArrowUp') ||
        (k === 'stop' && code === 'ArrowDown') ||
        k === 'up' ||
        k === 'down'
      ) {
        this.ui.move(k === 'up' || k === 'gas' ? -1 : 1)
        return
      }
      if (this.mode === 'home' && k === 'gas') {
        this.do('drive')
        return
      }
      if (this.mode === k) {
        this.back()
        return
      }
      if (this.mode !== 'home') return
    }
    if (['tour', 'map', 'guide', 'garage','divisions'].includes(k)) this.do(k)
  }
  vehicle() {
    if (this.race) return this.ui.note('Get out in Free Roam after the race')
    const { s, world, footObstacles, walker } = this
    if (walker) {
      const message = walker.enter(s, world, footObstacles)
      if (message) this.ui.note(message)
      return
    }
    if (!stopped(s)) return this.ui.note('Stop the car to get out')
    if (!doorClear(s, world, footObstacles)) return this.ui.note('Leave more room by the driver’s door')
    this.ui.dismiss()
    this.rig.look = 0
    this.walker = new Walker(s)
    this.persist()
  }
  get focus() {
    return this.walker?.phase === 'foot' ? this.walker : this.s
  }
  get traffic() {
    const vehicle = this.parkingDriver?.vehicle
    return vehicle && !this.race ? this.life.traffic.concat(vehicle) : this.life.traffic
  }
  get footObstacles() {
    const person = this.parkingDriver?.footObstacle
    return person ? this.traffic.concat(person) : this.traffic
  }
  remap(code) {
    if (code === 'Escape') {
      this.binding = null
      this.ui.show()
      return
    }
    if (!/^(Key[A-Z]|Digit[0-9]|Space|Shift(Left|Right))$/.test(code)) {
      this.ui.note('Use a letter, number, Space or Shift')
      return
    }
    const keys = this.opt.keys,
      other = Object.keys(keys).find((k) => keys[k] === code)
    if (other && keys[this.binding] === 'Escape') {
      this.ui.note('Choose an unused key for pause')
      return
    }
    if (other) keys[other] = keys[this.binding]
    keys[this.binding] = code
    this.binding = null
    this.persist()
    this.ui.show()
  }
  checkArrival() {
    const { x, z, yaw } = this.s
    // Saved positions can predate a building or land in a new traffic pattern.
    this.life.update(x, z, this.time, this.sky.night, this.opt.quality, true, null, this.sky.wet)
    this.parkingDriver?.tick(this.s, null, 0)
    const crowd = this.life.tickPedestrians(this.s, this.time)
    if (this.parkingDriver?.person) crowd.push(this.parkingDriver.person)
    const water = inCore(x, z) ? gap(x) > 16 && gap(z) > 16 &&
      (z > 1120 || (x > 320 && x < 480 && z > 160 && z < 480)) : metropolis().water(x, z) && !metropolis().nearest(x, z, 12)
    if (water || this.world.blocked(x, 0, z) || !recoveryClear(x, z, yaw, null, this.traffic) ||
        crowd.some(person => pedestrianGap(this.s, person) < 0)) {
      if (!this.recover()) this.s.reset()
    }
  }
  recover() {
    const s = this.s
    let recovered = false
    if (this.race) recovered = this.race.recover(s, this.world)
    else if (!inCore(s.x, s.z)) {
      const plan = metropolis(), near = plan.nearest(s.x, s.z)
      if (near) for (const offset of [0, 8, -8, 16, -16, 30, -30]) {
        const p = plan.at(near.edge, near.along + offset)
        if (!recoveryClear(p.x, p.z, p.yaw, this.world, this.traffic)) continue
        s.reset(p.x, p.z, p.yaw); recovered = true; break
      }
    } else {
      const x = clamp(s.x, -1600, 1600), z = clamp(s.z, -1600, 1600)
      const vertical = gap(x) < gap(z)
      const yaw = vertical ? (z < -1500 ? Math.PI : 0) : (x > 1500 ? -Math.PI / 2 : Math.PI / 2)
      // Try the closest spot first, then both directions along that road.
      for (const offset of [0, -6, 6, -12, 12, -18, 18, -24, 24]) {
        const px = vertical ? grid(x) : x + offset, pz = vertical ? z + offset : grid(z)
        if (Math.max(Math.abs(px), Math.abs(pz)) > 1600) continue
        if (!recoveryClear(px, pz, yaw, this.world, this.traffic)) continue
        s.reset(px, pz, yaw)
        recovered = true
        break
      }
    }
    if (!recovered) {
      this.ui.note('Road blocked. Try recovery again in a moment.')
      return false
    }
    this.clearReaction()
    this.walker = null
    this.rig.fresh = true
    this.ui.note('Car recovered and repaired')
    return true
  }
  get near() {
    return events.findIndex((e, i) => i <= this.player.wins.length + 1 && this.distance(e.points[0]) < 26)
  }
  reached([x, z], radius) {
    const from = this.focus
    if (Math.hypot(from.x - x, from.z - z) >= radius) return false
    // Only the east ramp connects parking to the street. Don't collect through a wall.
    if (parkingLot(x, z) === parkingLot(from.x, from.z)) return true
    return Math.max(x, from.x) >= -16 && z > 176 && z < 304 && from.z > 176 && from.z < 304
  }
  distance([x, z]) {
    return Math.hypot(this.s.x - x, this.s.z - z)
  }
  do(command, n) {
    if (command === 'listen') return this.sound.start()
    const p = this.player,
      i = this.preview,
      c = cars[i]
    this.sound.beep(470)
    switch (command) {
      case 'divisions':
        if(this.race) return this.ui.note('Finish or leave the race to travel')
        this.show(command)
        break
      case 'map-in':
      case 'map-out':
      case 'map-fit':
      case 'map-car': {
        const view = this.mapView ||= { x: 0, z: 0, r: 5200 }
        if (command === 'map-fit') Object.assign(view, { x: 0, z: 0, r: 5200 })
        else if (command === 'map-car') Object.assign(view, { x: this.s.x, z: this.s.z, r: 1100 })
        else view.r = clamp(view.r * (command === 'map-in' ? 0.68 : 1 / 0.68), 450, 5200)
        this.ui.show()
        break
      }
      case 'travel': {
        if(this.race || this.mode!=='divisions') return
        if(n===city.id) return this.do('drive')
        this.walker = null
        this.show('loading')
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          travel(p,n)
          this.city=selectCity(p.division)
          refreshLandmarks()
          this.loadWorld()
          this.waypoint=null
          this.s.reset(...p.place)
          this.do('drive')
          this.ui.note(city.name+' · '+city.road+' · Keep left')
        }))
        break
      }
      case 'back':
        this.back()
        break
      case 'home':
        this.walker = null
        this.race = null
        this.s.reset(...p.place)
        this.show('home')
        break
      case 'new':
        if (p.started || p.owned.length > 1 || p.level[0]) this.show('confirm')
        else this.do('reset')
        break
      case 'reset':
        this.player = profile()
        this.refresh()
        this.waypoint = null
        this.do('free')
        break
      case 'free':
        this.walker = null
        this.race = null
        this.waypoint = null
        this.s.reset()
        this.do('drive')
        break
      case 'drive':
        if (!this.race && (this.mode === 'home' || this.mode === 'loading' || this.stack.includes('home')))
          this.checkArrival()
        p.started = true
        this.show('drive')
        this.persist()
        break
      case 'race':
        if (n > p.wins.length + 1) return
        this.walker = null
        this.persist()
        this.race = new Race(n, this.s)
        this.waypoint = null
        p.started = true
        this.show('drive')
        this.persist()
        break
      case 'garage':
        if (this.race) {
          this.ui.note('Finish or leave the race to change cars')
          return
        }
        this.show(command)
        break
      case 'preview':
        this.preview = (i + n + cars.length) % cars.length
        this.ui.show()
        break
      case 'select':
        if (!p.owned.includes(i)) {
          if (p.credits < c.cost) return
          p.credits -= c.cost
          p.owned.push(i)
        }
        if (i !== p.index) this.s.reset(this.s.x, this.s.z, this.s.yaw)
        p.index = i
        p.started = true
        this.refresh()
        this.persist()
        this.ui.show()
        this.ui.note(c.name + ' equipped')
        break
      case 'paint':
        if (p.owned.includes(i)) {
          p.started = true
          p.colors[i] = n
          this.persist()
          this.ui.show()
        }
        break
      case 'upgrade': {
        const cost = (p.level[i] + 1) * 850
        if (!p.owned.includes(i) || p.credits < cost || p.level[i] >= 3) return
        p.level[i]++
        p.credits -= cost
        p.started = true
        this.s.spec = tune(p.index, p.level[p.index])
        this.persist()
        this.ui.show()
        break
      }
      case 'tour':
        this.rig.elapsed = 0
        this.show('tour')
        break
      case 'bind':
        this.binding = n
        this.ui.show()
        break
      case 'bindings':
        this.opt.keys = { ...defaults }
        this.persist()
        this.ui.show()
        break
      case 'landmark':
        this.waypoint=landmarks[6].slice(0,2)
        this.ui.show()
        break
      case 'clear':
        this.waypoint = null
        this.ui.show()
        break
      case 'mute':
        if (this.opt.volume) {
          this.opt.previousVolume = this.opt.volume
          this.opt.volume = 0
        } else this.opt.volume = this.opt.previousVolume || 0.48
        this.persist()
        this.ui.show()
        break
      case 'full':
        ;(document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen()
        ).catch(() => this.ui.note('Fullscreen unavailable'))
        break
      default:
        this.show(command)
    }
  }
  clearReaction() {
    if (!this.reaction) return
    this.sound.stopReaction()
    this.reaction = null
  }
  pedestrianHit({ person, change }) {
    person.react(this.time, this.s.x, this.s.z)
    if (this.reaction) return
    // Rotate through every line for this voice before repeating one.
    const voice = person.seed & 1, bank = lines[voice]
    this.nextLine ??= lines.map(set => Math.floor(Math.random() * set.length))
    const [key, text] = bank[this.nextLine[voice]]
    this.nextLine[voice] = (this.nextLine[voice] + 1) % bank.length
    this.reaction = { text, until: this.time + 3.5 }
    this.sound.pedestrian(key, change)
  }
  tick() {
    const r = this.race,
      s = this.s,
      p = this.player
    // Traffic and the player must share a clock even between rendered frames.
    this.time += step
    if (this.reaction && this.time >= this.reaction.until) this.clearReaction()
    const people = this.walker ? null : this.life.tickPedestrians(s, this.time)
    if (r) {
      const before = Math.ceil(-r.time),
        gate = r.next
      r.tick(s, step, this.input, this.world, this.sky.wet, people)
      if (before > 0 && before !== Math.ceil(-r.time)) this.sound.beep(before === 1 ? 960 : 620)
      if (gate !== r.next) this.sound.beep(780)
      if (r.finished) {
        p.credits += r.reward
        if (r.won) {
          if (!p.wins.includes(r.index)) p.wins.push(r.index)
          p.best[r.index] = Math.min(p.best[r.index] || Infinity, r.time)
        }
        this.show('results')
        this.persist()
      }
    } else {
      this.life.tickTraffic(s, this.time, this.walker)
      this.parkingDriver?.tick(s, this.walker, step)
      if (people && this.parkingDriver?.person) people.push(this.parkingDriver.person)
      if (this.walker) {
        if (!this.walker.tick(s, this.input, this.world, this.footObstacles, this.sound, this.ui)) {
          this.walker = null
          this.rig.look = 0
          this.rig.fresh = true
        }
      } else s.tick(this.input, this.world, this.traffic, this.sky.wet, people)
      this.timer += step
      if (this.timer > 4) {
        this.timer = 0
        this.persist()
      }
      if (this.waypoint && this.reached(this.waypoint, 19)) {
        this.waypoint = null
        this.ui.note('Waypoint reached')
      }
      for (let j = 0; j < landmarks.length; j++)
        if (!p.found.includes(j) && this.reached(landmarks[j], 32)) {
          p.found.push(j)
          p.credits += 650
          this.ui.note(landmarks[j][2] + ' discovered   +৳650')
          this.persist()
        }
    }
    if (people && s.pedestrianHit && !r?.finished) this.pedestrianHit(s.pedestrianHit)
  }
}
