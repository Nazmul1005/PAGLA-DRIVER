export const defaults = {
  gas: 'KeyW',
  stop: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  hand: 'Space',
  vehicle: 'KeyF',
  camera: 'KeyC',
  tour: 'KeyJ',
  interact: 'KeyE',
  map: 'KeyM',
  divisions:'KeyB',
  garage: 'KeyG',
  recover: 'KeyR',
  pause: 'Escape',
  guide: 'KeyH',
}
const arrows = { ArrowUp: 'gas', ArrowDown: 'stop', ArrowLeft: 'left', ArrowRight: 'right' }
export const labels = {
  gas: 'Accelerate',
  stop: 'Brake / reverse',
  left: 'Steer left',
  right: 'Steer right',
  hand: 'Handbrake / run',
  vehicle: 'Get in / get out',
  camera: 'Camera',
  tour: 'City tour',
  interact: 'Interact',
  map: 'World map',
  garage: 'Garage',
  recover: 'Recover & repair',
  divisions:'Change division',
  pause: 'Pause',
  guide: 'Controls',
}
export const keyName = (code) => code.replace('Key', '').replace('Digit', '').replace('Escape', 'Esc')
export class Input {
  keys = new Set()
  held = []
  gas = 0
  stop = 0
  turn = 0
  forward = 0
  lookX = 0
  lookY = 0
  hand = false
  constructor(g) {
    this.g = g
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      g.sound.start()
      if (g.binding) {
        e.preventDefault()
        g.remap(e.code)
        return
      }
      if (e.target.matches('input,select') && e.code !== 'Escape') return
      const key = Object.keys(g.opt.keys).find((k) => g.opt.keys[k] === e.code) || arrows[e.code]
      if (!key && e.code !== 'Enter' && e.code !== 'Escape') return
      e.preventDefault()
      this.keys.add(e.code)
      g.action(key, e.code)
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => {
      this.keys.clear()
      g.rig.drag = false
      if (g.mode === 'drive') g.show('pause')
    })
    addEventListener('pointerdown', (e) => {
      g.sound.start()
      if (e.target.matches('#view canvas')) g.rig.drag = true
    })
    addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') g.sound.start()
    })
    for (const event of ['pointerup', 'pointercancel'])
      addEventListener(event, () => (g.rig.drag = false))
    addEventListener('pointermove', (e) => {
      if (!g.rig.drag) return
      const rate = 0.005 * g.opt.mouse
      if (g.walker?.phase === 'foot' && g.mode === 'drive') {
        g.walker.view += e.movementX * rate
        g.walker.pitch = Math.max(-0.24, Math.min(0.8, g.walker.pitch + e.movementY * rate))
      } else g.rig.look += e.movementX * rate
    })
  }
  poll() {
    const g = this.g,
      k = g.opt.keys,
      p = availablePad(),
      axis = p?.axes[0] || 0
    const down = (a, b) => this.keys.has(k[a]) || this.keys.has(b)
    this.gas = down('gas', 'ArrowUp') ? 1 : p?.buttons[7]?.value || 0
    this.stop = down('stop', 'ArrowDown') ? 1 : p?.buttons[6]?.value || 0
    this.turn =
      Number(down('right', 'ArrowRight')) - Number(down('left', 'ArrowLeft')) ||
      (Math.abs(axis) > 0.13 ? axis : 0)
    this.hand = this.keys.has(k.hand) || !!p?.buttons[0]?.pressed
    const stick = (i) => Math.abs(p?.axes[i]) > 0.13 ? p.axes[i] : 0
    this.forward = this.gas - this.stop || -stick(1)
    this.lookX = stick(2) * g.opt.mouse
    this.lookY = stick(3) * g.opt.mouse
    if (!p) this.held.length = 0
    else
      for (const [i, a] of pad) {
        const v = p.buttons[i]?.pressed
        if (v && !this.held[i]) g.action(a)
        this.held[i] = v
      }
  }
}
// Some embedded browsers restrict the Gamepad API even when the method exists.
function availablePad() {
  try {
    const pads = navigator.getGamepads?.()
    if (pads) for (const p of pads) if (p) return p
  } catch {}
}
const pad = [
  [0, 'enter'],
  [1, 'pause'],
  [2, 'interact'],
  [3, 'camera'],
  [4, 'recover'],
  [5, 'tour'],
  [8, 'map'],
  [9, 'pause'],
  [10, 'vehicle'],
  [12, 'up'],
  [13, 'down'],
]
