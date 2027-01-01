import {city} from '../world/Bangladesh.js'
import {divisionCards} from './Divisions.js'
import { tune } from '../vehicles/Cars.js'
import { events } from '../gameplay/Race.js'
import { district, districts } from '../world/Layout.js'
import { landmarks } from '../gameplay/Save.js'
import { keyName, labels } from '../core/Input.js'
import { cameraNames } from '../core/Camera.js'
import { stopped } from '../gameplay/OnFoot.js'
import { directions, drawMap, mapTarget } from './Map.js'
import { TouchControls } from './Touch.js'
const icons = {
  drive: 'M6 3L21 12 6 21Z',
  new: 'M4 12h16M12 4v16',
  free: 'M12 2a10 10 0 1 0 .01 0M16 8l-2 6-6 2 2-6z',
  events: 'M4 22V3M5 4c6-5 9 5 16 0v11c-8 4-10-5-16 0M10 4v4l6 2V6M5 8l5-1v6m6 1v-4l5-1',
  garage: 'M3 12l2.5-6h13l2.5 6v6H3zM3 12h18M6 15h2m8 0h2M5 18v2m14-2v2',
  settings:
    'M4 6h5m4 0h7M4 12h10m4 0h2M4 18h3m4 0h9M11 4a2 2 0 1 0 .01 0m5 6a2 2 0 1 0 .01 0m-7 6a2 2 0 1 0 .01 0',
  credits: 'M12 2a10 10 0 1 0 .01 0M12 11v6m0-10v.5',
  full: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  mute: 'M3 9v6h4l6 5V4L7 9zM16 9q3 3 0 6m3-9q6 6 0 12',
  off: 'M3 9v6h4l6 5V4L7 9zM17 10l5 5m0-5l-5 5',
  divisions: 'M2 6h17l3 3-3 3H2zM13 12v10M10 6V2M14 6V2M10 12v10',
  pin: 'M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0M14 10a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  map: 'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15',
  back: 'M20 12H4l7-7M4 12l7 7',
  guide: 'M2 5h20v14H2zM6 9h1m3 0h1m3 0h1m3 0h.1M7 14h10',
  tour: 'M3 6h12v13H3zM15 10l6-3v11l-6-3',
  home: 'M2 12l10-9 10 9M5 10v11h14V10',
  arrow: 'M5 12h14l-6-6m6 6l-6 6',
  clock: 'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  moon: 'M20 15A9 9 0 0 1 9 3a9.3 9.3 0 1 0 11 12z',
  sun: 'M12 7a5 5 0 1 0 .01 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12l2 2M4 20l2-2M18 6l2-2',
  cloud: 'M6 18a5 5 0 0 1 0-10 6 6 0 0 1 11 2 4 4 0 0 1 1 8z',
}
const ico = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[n] + '"/></svg>'
const $ = (id) => document.getElementById(id),
  ui = $('ui'),
  hud = $('hud')
const fmt = (n) => n.toLocaleString('en-BD'),
  pad = (n) => String(n).padStart(2, '0')
const timer = (t) =>
  pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t) % 60) + '.' + pad(Math.floor(t * 100) % 100)
const weather = ['Clear', 'Cloudy', 'Light rain', 'Heavy rain', 'Storm', 'Fog']
const key = (k) => '<kbd>' + keyName(k) + '</kbd>'
function button(cmd, body, value = '', cls = '', disabled = false) {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    cmd +
    '" data-val="' +
    value +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    body +
    '</button>'
  )
}
const iconButton = (cmd, title, icon = cmd) =>
  '<button class="icon" data-act="' +
  cmd +
  '" aria-label="' +
  title +
  '" title="' +
  title +
  '">' +
  ico(icon) +
  '</button>'
const menu = (rows) =>
  '<nav>' +
  rows.map(([cmd, label]) => button(cmd, ico(cmd) + label + '<i>' + ico('arrow') + '</i>')).join('') +
  '</nav>'
const title = (name, tag = 'PAGLA DRIVER') => '<small>' + tag + '</small><h2>' + name + '</h2>'
const logo = '<div class="brand" role="heading" aria-level="1"><b>PAGLA</b> <b>DRIVER</b><div>BANGLADESH<span lang="bn">পাগলা ড্রাইভার</span></div></div>'
const balance = (p) => '<span class="balance"><strong>৳</strong>' + fmt(p.credits) + '</span>'
const paint = [
  ['#e1edff', 'Pearl'], ['#29c8fa', 'Azure'], ['#ed1829', 'Rosso'], ['#ff2156', 'Cherry'],
  ['#ec7327', 'Amber'], ['#ffee53', 'Lemon'], ['#8c46fa', 'Violet'], ['#23e69c', 'Jade'], ['#171728', 'Carbon'],
]
// Keep both launch finishes available after repainting a saved car.
const originalPaint = { 1: '#fa2956', 2: '#32c8ff' }
function swatches(index, stock, current) {
  const options = paint.slice()
  if (!options.some(([value]) => value === stock)) options.push([stock, 'Factory paint'])
  if (originalPaint[index]) options.push([originalPaint[index], 'Original paint'])
  if (!options.some(([value]) => value === current)) options.push([current, 'Saved paint'])
  return options
}
const row = (a, b) => '<div class="row"><span>' + a + '</span>' + b + '</div>'
const stat = (a, b, level) =>
  row(a, '<div class="scale"><em style="width:' + Math.round(100 * level) + '%"></em></div><b>' + b + '</b>')
export class Interface {
  constructor(g) {
    this.g = g
    this.touch = new TouchControls(g)
    document.body.dataset.touch = String(g.touch)
    ui.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (b) {
        const { act, val } = b.dataset
        g.do(act, val !== undefined && val !== '' && Number.isFinite(Number(val)) ? Number(val) : val)
      } else if (e.target.id === 'world' && !g.race) {
        g.waypoint = mapTarget(e.target, g, e.clientX, e.clientY)
        g.persist()
        this.show()
      }
    })
    ui.addEventListener('input', (e) => {
      const el = e.target
      if (!el.name) return
      g.opt[el.name] = el.type === 'checkbox' ? el.checked : +el.value
      if (el.type === 'range') el.nextElementSibling.textContent = el.value
      g.persist()
      if (['quality', 'clarity', 'resolution', 'scale', 'shadows'].includes(el.name)) g.resize()
    })
    ui.addEventListener('pointerover', (e) => {
      const b = e.target.closest('nav button')
      if (b) {
        if (document.activeElement.closest('nav')) document.activeElement.blur()
        this.highlight(b)
      }
    })
  }
  highlight(b) {
    ui.querySelector('.current')?.classList.remove('current')
    b?.classList.add('current')
  }
  move(d) {
    const list = [...new Set(ui.querySelectorAll('nav button,section button:not(:disabled)'))]
    if (!list.length) return
    const b = list[(list.indexOf(ui.querySelector('.current')) + d + list.length) % list.length]
    this.highlight(b)
    b.focus()
  }
  confirm() {
    ;(
      ui.querySelector('button:focus') ||
      ui.querySelector('.current') ||
      ui.querySelector('section button:not(:disabled)')
    )?.click()
  }
  dismiss() {
    clearTimeout(this.to)
    $('toast').classList.remove('on')
  }
  note(txt) {
    $('toast').textContent = txt
    $('toast').classList.add('on')
    clearTimeout(this.to)
    this.to = setTimeout(() => $('toast').classList.remove('on'), 2300)
  }
  soundButton() {
    const { sound, opt } = this.g
    if (opt.volume && sound.ctx && sound.ctx.state !== 'running')
      return button('listen', ico('mute') + 'Enable sound', '', 'icon listen')
    return iconButton('mute', opt.volume ? 'Mute' : 'Enable sound', opt.volume ? 'mute' : 'off')
  }
  updateSound() {
    const control = ui.querySelector('header [data-act=listen], header [data-act=mute]')
    if (control) control.outerHTML = this.soundButton()
  }
  show() {
    const g = this.g,
      { mode: m, player: p, opt: o, race: r } = g,
      k = o.keys
    document.body.dataset.mode = m
    this.touch.show()
    hud.hidden = m !== 'drive'
    ui.innerHTML = ''
    this.last = 0
    this.lastRadar = 0
    if (m === 'drive') {
      hud.innerHTML =
        '<div id="dialogue" lang="bn" role="status"></div>' +
        '<div id="damage"></div><div id="place"></div><div id="climate"></div><div id="progress"></div><div id="compass"></div><div id="count"></div><div id="mini"><canvas id="radar" width="' + (g.touch ? 192 : 384) + '" height="' + (g.touch ? 192 : 384) + '"></canvas><span>' +
        (g.touch ? '' : key(k.map)) +
        ' MAP</span></div><div id="meter"><small>' +
        g.s.spec.name +
        '</small><div><b id="gear"></b><strong id="speed"></strong><i>KM/H</i></div><div id="tach"><em></em></div></div><div id="prompt"></div>'
      return
    }
    if (m === 'tour') {
      ui.innerHTML = '<footer>' + button('back', key(k.tour) + ' Exit city tour') + '</footer>'
      return
    }
    if (m === 'home') {
      ui.innerHTML =
        '<header>' +
        balance(p) +
        this.soundButton() +
        (document.fullscreenEnabled ? iconButton('full', 'Fullscreen') : '') +
        '</header><div class="start">' +
        logo +
        (g.touch ? '<p class="touch-intro">Touch controls ready · Landscape recommended</p>' : '') +
        menu([
          ...(p.started ? [['drive', 'Continue']] : []),
          ['new', 'New Game'],
          ['divisions', 'Division · '+city.name],
          ['free', 'Free Roam'],
          ['events', 'Race Events'],
          ['garage', 'Garage'],
          ['settings', 'Settings'],
          ['credits', 'Credits'],
        ]) +
        '</div><footer><div>' +
        button('guide', key(k.guide) + ' Controls') +
        button('tour', key(k.tour) + ' City tour') +
        '</div>' +
        button(
          'garage',
          '<span class="model"><small>' +
            ico('garage') +
            ' CURRENT VEHICLE</small>' +
            g.s.spec.name +
            '</span>' +
            key(k.garage),
          '',
          'modelBtn',
        ) +
        '</footer>'
    } else {
      let body = ''
      if (m==='loading') body=title('Preparing streets…','Bangladesh')
      if (m==='divisions') body=title('Choose a division','Bangladesh · Free roam')+divisionCards()+'<p>Select a city to drive. Your cars and money travel with you. Each city remembers your last stop.</p>'
      if (m === 'pause')
        body =
          title('Paused', r ? r.event.name : 'Free roam') +
          menu([
            ['drive', 'Resume'],
            ['map', 'World Map'],
            ...(!r
              ? [
                  ['divisions','Change division'],
                  ['garage', 'Garage'],
                  ['events', 'Race Events'],
                ]
              : [['free', 'Leave Race']]),
            ['settings', 'Settings'],
            ['guide', 'Controls'],
            ['home', 'Main Menu'],
          ])
      if (m === 'confirm')
        body =
          title('New game') +
          '<p>This replaces the current garage, money, discoveries and event records on this device.</p>' +
          button('reset', 'Start new game', '', 'primary') +
          button('back', 'Keep current save')
      if (m === 'credits')
        body =
          title('Credits') +
          '<p>PAGLA DRIVER takes you across all eight divisions of Bangladesh. Each city is a fictional course inspired by local streets, rivers and landmarks.</p>' +
          row('Design and development', 'Nazmul') +
          row('Menu music', 'Buriganga Nights') +
          row('Bengali voices', 'Indic Tiny TTS · Sulabh Katiyar · AI4Bharat Rasa') +
          row('Rendering', 'Three.js') +
          row('Typography', 'Orbitron · Barlow · Noto Sans Bengali') +
          row('Active renderer', g.backend) +
          button('tour', 'Tour the city', '', 'primary')
      if (m === 'results')
        body =
          title(
            r.won
              ? 'Victory'
              : r.event.limit
                ? 'Time up'
                : r.event.target
                  ? 'Target missed'
                  : 'Race finished',
            r.event.name,
          ) +
          row('Time', timer(r.time)) +
          (r.rivals.length ? row('Position', r.position + ' / 4') : '') +
          (r.event.target ? row('Drift', r.score + ' / ' + r.event.target) : '') +
          row('Payout', '+৳' + fmt(r.reward)) +
          button('race', 'Retry', r.index, 'primary') +
          button('events', 'Race events') +
          button('free', 'Free roam')
      if (m === 'garage') {
        const i = g.preview,
          c = tune(i, p.level[i]),
          owned = p.owned.includes(i),
          cost = (p.level[i] + 1) * 850
        body =
          title('Garage', 'Vehicle ' + pad(i + 1) + ' / 05') +
          '<div class="choose">' +
          button('preview', ico('left') + '<span>Previous</span>', -1) +
          '<b>' +
          c.name +
          '</b>' +
          button('preview', ico('right') + '<span>Next</span>', 1) +
          '</div><small>' +
          c.type +
          ' &nbsp; / &nbsp; ' +
          fmt(c.mass) +
          ' KG</small>' +
          stat('Top speed', c.top + ' km/h', c.top / 385) +
          stat('Acceleration', c.acc.toFixed(1) + ' m/s²', c.acc / 16) +
          stat('Grip', c.grip.toFixed(2) + ' g', c.grip / 1.7) +
          stat('Braking', c.braking.toFixed(1) + ' m/s²', c.braking / 17) +
          '<h4>Body paint</h4><div class="colors">' +
          swatches(i, c.color, p.colors[i])
            .map(([hex, name]) =>
              button(
                'paint',
                '<span style="background:' +
                  hex +
                  '" title="' +
                  name +
                  '"></span>',
                hex,
                p.colors[i] === hex ? 'swatch active' : 'swatch',
                !owned,
              ),
            )
            .join('') +
          '</div>' +
          button(
            'select',
            !owned ? 'Unlock · ৳' + fmt(c.cost) : p.index === i ? 'Equipped' : 'Equip vehicle',
            '',
            'primary',
            (!owned && p.credits < c.cost) || p.index === i,
          ) +
          (owned
            ? button(
                'upgrade',
                p.level[i] === 3
                  ? 'Fully upgraded'
                  : 'Stage ' + (p.level[i] + 1) + ' upgrade · ৳' + fmt(cost),
                '',
                'secondary',
                p.level[i] === 3 || p.credits < cost,
              )
            : '')
      }
      if (m === 'events')
        body =
          title('Race events', p.wins.length + ' of 6 won') +
          events
            .map((e, i) => {
              const locked = i > p.wins.length + 1,
                best = p.best[i],
                goal = e.target
                  ? e.target + ' drift'
                  : e.limit
                    ? e.limit + ' s'
                    : e.laps > 1
                      ? e.laps + ' laps'
                      : 'Finish first'
              return button(
                'race',
                '<b>' +
                  pad(i + 1) +
                  '</b><div>' +
                  e.name +
                  '<small>' +
                  e.type +
                  ' · ' +
                  goal +
                  '</small></div><span>' +
                  (locked ? 'Locked' : '৳' + fmt(e.reward)) +
                  (best ? '<small>✓ ' + timer(best) + '</small>' : '') +
                  '</span>',
                i,
                'event',
                locked,
              )
            })
            .join('') +
          '<p>Win a new event to unlock the next route.</p>'
      if (m === 'map')
        body =
          title(city.name+' · '+city.river, p.found.length + ' / ' + landmarks.length + ' landmarks') +
          '<canvas id="world" width="880" height="880"></canvas>' +
          (r
            ? '<p>' + r.event.name + ' · Checkpoint ' + r.next + '</p>'
            : '<p>' + (g.touch ? 'Tap' : 'Click') + ' a road to navigate. Pink numbers mark races.</p>' +
              (g.waypoint ? button('clear', 'Clear waypoint') : '') +
              button('events', 'Race events')+button('divisions','Change division')+button('landmark',city.landmark))
      if (m === 'guide')
        body =
          title('Controls') +
          (g.touch ? '<p>Hold the arrows to steer and the accelerator to drive. Hold Brake / reverse to stop, then reverse. You can steer and use a pedal together.</p><p>Hold Handbrake to drift. Use Camera, Recover, Map and Pause above. Tap Start race near an event, or open Events anywhere in free roam. Get out lets you walk; hold Run to move faster and drag the scene to look around.</p><p>Rotate your phone for a wider view. Graphics start in Performance on touch devices; adjust them in Settings.</p><h4>Keyboard &amp; gamepad</h4>' : '') +
          Object.entries(labels)
            .map(([a, b]) =>
              row(b, button('bind', g.binding === a ? 'Press a key' : keyName(k[a]), a, 'keybind')),
            )
            .join('') +
          '<p>In Free Roam, stop and press ' + key(k.vehicle) + ' to get out. Walk with the driving keys, hold ' + key(k.hand) + ' to run and drag to look around. Return to the car marked P and press ' + key(k.vehicle) + ' to get in.</p>' +
          '<p>Keep left. Hold the brake to reverse. Recover to repair damage and return to the road. Click a binding to change it. Arrows also drive.</p><p>Gamepad · Click the left stick to get in or out. Left stick to walk, right stick to look, A to run. RT / LT pedals, left stick steering, A handbrake, B back, X interact, Y camera, LB recover, RB tour, View map, Start pause.</p>' +
          button('bindings', 'Reset bindings', '', 'secondary')
      if (m === 'settings') {
        const select = (id, label, items, values) =>
          row(
            label,
            '<select aria-label="' +
              label +
              '" name="' +
              id +
              '">' +
              items
                .map(
                  (v, j) =>
                    '<option value="' +
                    (values?.[j] ?? j) +
                    '" ' +
                    (o[id] === (values?.[j] ?? j) ? 'selected' : '') +
                    '>' +
                    v +
                    '</option>',
                )
                .join('') +
              '</select>',
          )
        const range = (id, label, min, max, step) =>
          row(
            label,
            '<input aria-label="' +
              label +
              '" type="range" name="' +
              id +
              '" min="' +
              min +
              '" max="' +
              max +
              '" step="' +
              step +
              '" value="' +
              o[id] +
              '"><output>' +
              o[id] +
              '</output>',
          )
        const check = (id, label) =>
          row(
            label,
            '<input aria-label="' +
              label +
              '" type="checkbox" name="' +
              id +
              '" ' +
              (o[id] ? 'checked' : '') +
              '>',
          )
        body =
          title('Settings', g.backend) +
          select('quality', 'Graphics', ['Performance', 'Balanced', 'Cinematic']) +
          (g.touch ? select('clarity', 'Image clarity', ['Automatic', 'Maximum', 'Battery saver']) +
            '<p>Automatic adjusts to your phone. Maximum keeps the sharpest image and may run slower. Battery saver reduces resolution. Keep Render scale at 1 for normal clarity.</p>' : '') +
          select('resolution', 'Resolution', [g.touch ? 'Auto · device' : 'Window', '720p', '1080p', '1440p'], [0, 720, 1080, 1440]) +
          range('scale', 'Render scale', 0.5, 1.5, 0.1) +
          check('shadows', 'Shadow maps') +
          check('reflections', 'Road reflections') +
          range('volume', 'Master volume', 0, 1, 0.01) +
          range('music', 'Menu music', 0, 1, 0.01) +
          range('mouse', 'Look sensitivity', 0.25, 2, 0.05) +
          select('cam', 'Camera', cameraNames) +
          range('fov', 'Field of view', 48, 86, 1) +
          select('weather', 'Weather', ['Dynamic', ...weather], [-1, 0, 1, 2, 3, 4, 5]) +
          select('hour', 'Time', ['Dynamic', 'Dawn', 'Noon', 'Sunset', 'Night'], [-1, 6, 12, 18, 21]) +
          button('guide', 'Controls & bindings', '', 'secondary')
      }
      ui.innerHTML =
        '<header>' +
        balance(p) +
        '</header><section>' +
        body +
        '</section>' +
        (['results','loading'].includes(m) ? '' : '<footer>' + button('back', key('Esc') + ' Back') + '</footer>')
      if (m === 'map') drawMap($('world'), g, true)
    }
    this.highlight(ui.querySelector(m==='divisions'?'[aria-current=true]':m === 'confirm' ? 'section [data-act=back]' : 'nav button'))
    if (m === 'garage')
      for (const b of ui.querySelectorAll('.swatch')) b.setAttribute('aria-label', b.firstChild.title)
  }
  update() {
    const g = this.g,
      { s, race: r } = g
    if (g.mode !== 'drive') return
    const now = performance.now()
    if (now - this.last < (g.touch ? 80 : 35)) return
    this.last = now
    this.touch.update()
    const text = (id, str) => {
      const n = $(id)
      if (n.textContent !== String(str)) n.textContent = str
    }
    const html = (id, str) => {
      const n = $(id)
      if (n.lastMarkup !== str) {
        n.lastMarkup = str
        n.innerHTML = str
      }
    }
    text('dialogue', g.reaction?.text ?? '')
    text('speed', String(Math.round(Math.abs(s.speed) * 3.6)).padStart(3, '0'))
    text('gear', s.gear < 0 ? 'R' : s.gear)
    $('tach').firstChild.style.width = s.rpm / 81 + '%'
    const { walker, focus } = g
    hud.classList.toggle('outside', !!walker)
    hud.classList.toggle('boarding', !!walker && walker.phase !== 'foot')
    const guidance = !r && g.waypoint ? directions(focus, g.waypoint) : null
    const point = r?.point || guidance?.next,
      d = r ? g.distance(point) : guidance?.distance
    if (now - this.lastRadar >= (g.touch ? 160 : 35)) {
      drawMap($('radar'), g, false, guidance)
      this.lastRadar = now
    }
    html('place', ico('pin') + '<span>'+city.name+'</span> · ' + districts[district(focus.x, focus.z)])
    html('damage',s.damage>.005?'<strong>Damage '+Math.max(1,Math.round(s.damage*100))+'%</strong> &nbsp; '+(g.touch ? 'Tap Recover' : key(g.opt.keys.recover)+' Repair'):'')
    html(
      'climate',
      ico(g.weather ? 'cloud' : g.sky.night > 0.5 ? 'moon' : 'sun') +
        weather[g.weather] +
        ' &nbsp; ' +
        ico('clock') +
        pad(Math.floor(g.hour)) +
        ':' +
        pad(Math.floor((g.hour % 1) * 60)),
    )
    const k = g.opt.keys
    if (r) {
      const e = r.event
      $('progress').innerHTML =
        '<small>' +
        e.name +
        ' · ' +
        (r.rivals.length
          ? 'P' + r.position + '/4'
          : e.target
            ? r.score + ' / ' + e.target + ' DRIFT'
            : timer(Math.max(0, e.limit - r.time))) +
        '</small>' +
        timer(Math.max(0, r.time)) +
        '<small>GATE ' +
        r.next +
        '/' +
        (e.points.length - 1) +
        ' &nbsp; LAP ' +
        r.lap +
        '/' +
        e.laps +
        '</small>'
      text('count', r.time < 0 ? Math.ceil(-r.time) : r.time < 0.8 ? 'GO' : '')
    }
    if (point) {
      const segment = r?.path[r.next - 1],
        after = r?.path[r.next]
      const turn = segment?.corner ? segment.dx * after.dz - segment.dz * after.dx : 0
      const sign = turn > 0 ? 'RIGHT' : 'LEFT'
      const needsBrake = turn && s.speed > 17 && d < (s.speed * s.speed - 200) / (16 - 3 * g.sky.wet) + 21
      const cue = turn
        ? (needsBrake ? 'BRAKE · ' : '') + sign
        : r && r.next === r.path.length && r.lap === r.event.laps
          ? 'FINISH'
          : ''
      $('compass').classList.toggle('braking', !!needsBrake)
      html('compass', '<b>↑</b>' + Math.round(d) + ' M' + (cue ? ' &nbsp; ' + cue : ''))
      $('compass').firstChild.style.transform =
        'rotate(' + (Math.atan2(point[0] - focus.x, focus.z - point[1]) - (focus.view ?? focus.yaw)) + 'rad)'
    } else html('compass', '')
    const hints = []
    if (walker?.phase === 'foot') {
      if (walker.path) hints.push(key(k.vehicle) + ' Cancel')
      else {
        if (walker.nearby(s)) hints.push(key(k.vehicle) + ' Get in')
        else hints.push(ico('garage') + ' ' + Math.round(Math.hypot(s.x - walker.x, s.z - walker.z)) + ' m')
        hints.push(key(k.hand) + ' Run', key(k.camera) + ' View')
      }
    } else if (!walker && !r) {
      if (stopped(s)) hints.push(key(k.vehicle) + ' Get out')
      if (g.near >= 0) hints.push(key(k.interact) + ' ' + events[g.near].name)
      else if (s.travel < 110) hints.push(key(k.gas) + ' Drive', key(k.camera) + ' Camera')
    }
    html('prompt', g.touch ? '' : hints.join(' &nbsp; '))
  }
}
