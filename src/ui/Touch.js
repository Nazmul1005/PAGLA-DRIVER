const paths = {
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  gas: 'm5 14 7-7 7 7M5 20l7-7 7 7',
  stop: 'M6 5h12v14H6zM9 8v8m3-8v8m3-8v8',
  pause: 'M8 5v14m8-14v14',
  map: 'm3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15',
  camera: 'M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
  recover: 'M4 10a8 8 0 1 1 0 6M4 3v7h7',
  vehicle: 'M3 12 6 5h12l3 7v7H3zM3 12h18M6 15h2m8 0h2',
  interact: 'M5 21V3c6-4 9 4 15 0v11c-6 4-9-4-15 0',
  hand: 'M5 16V8m14 8V8M9 15V6a3 3 0 0 1 6 0v9l2 3v3H7v-3z',
}
function control(action, label, hold = false) {
  return (
    '<button type="button" data-touch="' +
    action +
    '" ' +
    (hold ? 'data-hold aria-pressed="false" ' : '') +
    'aria-label="' +
    label +
    '">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    paths[action] +
    '"/></svg>' +
    '<span>' +
    label +
    '</span></button>'
  )
}

export class TouchControls {
  pointers = new Map()
  constructor(g) {
    this.g = g
    this.root = document.getElementById('touch')
    this.root.innerHTML =
      '<div class="touch-toolbar">' +
      control('pause', 'Pause') +
      control('map', 'Map') +
      control('camera', 'Camera') +
      control('recover', 'Recover') +
      '</div>' +
      '<div class="touch-context">' +
      control('vehicle', 'Get out') +
      control('interact', 'Events') +
      control('hand', 'Handbrake', true) +
      '</div>' +
      '<div class="touch-steering">' +
      control('left', 'Left', true) +
      control('right', 'Right', true) +
      '</div>' +
      '<div class="touch-pedals">' +
      control('stop', 'Brake / reverse', true) +
      control('gas', 'Accelerate', true) +
      '</div>'
    this.root.addEventListener('contextmenu', (e) => e.preventDefault())
    this.root.addEventListener('pointerdown', (e) => {
      const button = e.target.closest('[data-hold]')
      if (!button || g.mode !== 'drive') return
      e.preventDefault()
      this.pointers.set(e.pointerId, button)
      button.setPointerCapture(e.pointerId)
      button.classList.add('is-held')
      button.setAttribute('aria-pressed', 'true')
    })
    const release = (e) => {
      const button = this.pointers.get(e.pointerId)
      this.pointers.delete(e.pointerId)
      if (button && ![...this.pointers.values()].includes(button)) {
        button.classList.remove('is-held')
        button.setAttribute('aria-pressed', 'false')
      }
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      this.root.addEventListener(event, release)
    this.root.addEventListener('click', (e) => {
      const button = e.target.closest('[data-touch]')
      if (button && !button.hasAttribute('data-hold') && g.mode === 'drive')
        g.action(button.dataset.touch)
    })
  }
  down(action) {
    for (const button of this.pointers.values())
      if (button.dataset.touch === action) return true
    return false
  }
  reset() {
    const pointers = [...this.pointers]
    this.pointers.clear()
    for (const [id, button] of pointers) {
      button.classList.remove('is-held')
      button.setAttribute('aria-pressed', 'false')
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id)
    }
  }
  show() {
    this.reset()
    this.root.hidden = !this.g.touch || this.g.mode !== 'drive'
    this.update()
  }
  update() {
    const { g } = this
    if (this.root.hidden) return
    const set = (action, label, hidden = false) => {
      const button = this.root.querySelector('[data-touch=' + action + ']')
      button.hidden = hidden
      if (button.getAttribute('aria-label') !== label) {
        button.setAttribute('aria-label', label)
        button.lastElementChild.textContent = label
      }
    }
    set('hand', g.walker ? 'Run' : 'Handbrake')
    set('gas', g.walker ? 'Forward' : 'Accelerate')
    set('stop', g.walker ? 'Back' : 'Brake / reverse')
    set('vehicle', g.walker ? 'Get in' : 'Get out', !!g.race)
    set(
      'interact',
      g.near >= 0 ? 'Start race' : 'Events',
      !!g.race || !!g.walker,
    )
  }
}
