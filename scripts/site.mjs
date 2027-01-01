import { createHash } from 'node:crypto'
import { copyFile, cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { cars } from '../src/vehicles/Cars.js'
import { divisions } from '../src/world/Bangladesh.js'
import { events, Race } from '../src/gameplay/Race.js'

const dest = 'artifacts/pages'
const game = 'PAGLA-DRIVER.html'
const digest = async (file) => createHash('sha256').update(await readFile(file)).digest('hex')
const captured = (await readFile('site/capture.sha256', 'utf8')).trim()
if (captured !== (await digest('dist/' + game))) {
  console.warn('Showcase footage was recorded with another game build. Run npm run showcase to refresh it.')
}
const taka = (n) => '৳' + n.toLocaleString('en-US')
const render = (items, fn) => items.map(fn).join('\n')
const data = {
  repo: 'https://github.com/Nazmul1005/PAGLA-DRIVER',
  size: ((await stat('dist/' + game)).size / 1e6).toFixed(1),
  actions: `<a class="action primary" href="${game}">{play} Play now</a>
           <a class="action mobile" href="${game}?touch=1">{phone} Play on mobile</a>
           <a class="action" href="${game}" download="${game}">{download} Download</a>`,
  stats: render(
    [
      [divisions.length, 'Cities'],
      [cars.length, 'Cars'],
      [events.length, 'Events'],
      [divisions.length * 7, 'Discoveries'],
    ],
    ([num, label]) => `<div><strong>${num}</strong> ${label}</div>`,
  ),
  shots: render(
    [
      ['cabin', 'Cockpit view'],
      ['city', 'Dhaka from above'],
      ['garage', 'Inside the garage'],
      ['ring', 'Ring Road Loop'],
    ],
    ([id, title]) =>
      `<a href="media/${id}.webp" data-shot="${title}"><img width="1280" height="720" src="media/${id}.webp" loading="lazy" alt="${title}"><span class="caption">${title} {expand}</span></a>`,
  ),
  cityChoices: render(
    divisions,
    (c, i) => `<button aria-pressed="${!i}">${c.name}<span lang="bn">${c.bn}</span></button>`,
  ),
  cities: render(
    divisions,
    (c, i) => `<figure ${i ? 'hidden' : ''}>
   <a href="media/drive-${c.id}.mp4" data-drive="${c.id}" data-title="${c.name} · ${c.landmark}" aria-label="Watch ${c.name} drive, 6 seconds">
    <img width="896" height="504" src="media/landmark-${c.id}.webp" alt="${c.landmark} in ${c.name}" loading="lazy">
    <span class="drive-play">{play} Watch <small>00:06</small></span>
   </a>
   <figcaption><span>{pin} ${c.name} · ${c.river} River</span><strong>${c.landmark}</strong></figcaption>
 </figure>`,
  ),
  carChoices: render(
    cars,
    (c, i) => `<button aria-pressed="${!i}"><i style="background:${c.color}"></i>${c.name}</button>`,
  ),
  cars: render(
    cars,
    (c, i) => `<article ${i ? 'hidden' : ''}>
   <img width="1100" height="550" data-front="media/car-${i}.webp" data-side="media/car-${i}-side.webp" data-rear="media/car-${i}-rear.webp" src="media/car-${i}.webp" alt="${c.name}, front view" loading="lazy">
   <div class="specs"><span>${c.type} · ${c.cost ? taka(c.cost) : 'Included'}</span><h3>${c.name}</h3>
   <dl>${render(
     [
       ['Top speed', c.top, 'km/h'],
       ['Acceleration', c.acc, 'm/s²'],
       ['Grip', c.grip, 'g'],
       ['Braking', c.braking, 'm/s²'],
       ['Weight', c.mass, 'kg'],
     ],
     ([key, val, unit]) => `<div><dt>${key}</dt><dd>${val} ${unit}</dd></div>`,
   )}</dl></div>
 </article>`,
  ),
  routes: render(events, (e, i) => {
    const km = (new Race(i, { reset() {} }).total / 1000).toFixed(2)
    const goal = e.limit
      ? `Finish in ${e.limit}s`
      : e.target
        ? `${e.target} drift points + finish`
        : e.laps > 1
          ? `Finish first · ${e.laps} laps`
          : 'Finish first'
    return `<li>${routeMap(e.points)}<div><strong>${e.name}</strong><small>${e.type}</small></div><span>${km} km</span><span>${goal}</span><b>${taka(e.reward)}</b></li>`
  }),
  bindings: render(
    [1, 2, 3],
    (input, i) =>
      `<dl ${i ? 'hidden' : ''}>${render(
        [
          ['Accelerate', 'W / ↑', 'Right trigger', 'Hold Accelerate'],
          ['Brake, hold to reverse', 'S / ↓', 'Left trigger', 'Hold Brake / reverse'],
          ['Steer', 'A D / ← →', 'Left stick', 'Hold Left / Right'],
          ['Handbrake', 'Space', 'A', 'Hold Handbrake'],
          ['Get in / out', 'F', 'Left stick click', 'Tap Get in / Get out'],
          ['Enter event', 'E', 'X', 'Tap Start race / Events'],
          ['Repair & recover', 'R', 'Left bumper', 'Tap Recover'],
          ['Switch camera', 'C', 'Y', 'Tap Camera'],
          ['City tour', 'J', 'Right bumper', 'Main menu → City tour'],
          ['World map', 'M', 'View', 'Tap Map'],
          ['Choose city', 'B', 'Pause menu', 'Pause → Change division'],
          ['Garage', 'G', 'Pause menu', 'Pause → Garage'],
          ['Controls', 'H', 'Pause menu', 'Pause → Controls'],
          ['Pause / back', 'Esc', 'Start / B', 'Tap Pause / Back'],
          ['Menu selection', '↑ ↓ Enter', 'D-pad + A', 'Tap a button'],
          ['Look around', 'Drag', '', 'Drag the scene'],
          ['Set waypoint', 'Click map', '', 'Tap a road on the map'],
        ].filter((row) => row[input]),
        (row) => `<div><dt>${row[0]}</dt><dd><kbd>${row[input]}</kbd></dd></div>`,
      )}</dl>`,
  ),
}

// Center each course on the same canvas, preserving its aspect ratio and start line.
function routeMap(points) {
  const axes = [0, 1].map((i) => points.map((p) => p[i]))
  const mid = axes.map((a) => (Math.min(...a) + Math.max(...a)) / 2)
  const scale = Math.min(...axes.map((a, i) => (i ? 48 : 80) / (Math.max(...a) - Math.min(...a))))
  const path = points.map((p) => p.map((v, i) => Math.round((v - mid[i]) * scale) + (i ? 30 : 46)))
  return `<svg aria-hidden="true" viewBox="0 0 92 60"><polyline points="${path.join(' ')}"/><circle cx="${path[0][0]}" cy="${path[0][1]}" r="4"/></svg>`
}

const template = await readFile('site/index.html', 'utf8')
const html = template
  .replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!Object.hasOwn(data, name)) throw Error('Unknown field ' + name)
    return data[name]
  })
  .replace(/\{([a-z]+)\}/g, (_, name) => {
    if (!template.includes('id="' + name + '"')) throw Error('Unknown icon ' + name)
    return `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`
  })
await mkdir(dest + '/fonts', { recursive: true })
await cp('site/media', dest + '/media', { recursive: true })
for (const f of ['site.js', 'mark.svg', '_headers']) await copyFile('site/' + f, dest + '/' + f)
for (const f of ['highlights.mp4', 'highlights.jpg', 'bangladesh.jpg'])
  await copyFile('docs/showcase/' + f, dest + '/media/' + (f === 'bangladesh.jpg' ? 'cover.jpg' : f))
for (const [face, subset, file] of [
  ['orbitron', 'latin-900-normal', 'orbitron'],
  ['barlow', 'latin-500-normal', 'body'],
  ['barlow', 'latin-800-normal', 'bold'],
  ['barlow-condensed', 'latin-800-italic', 'display'],
  ['noto-sans-bengali', 'bengali-700-normal', 'bengali'],
]) {
  const base = 'node_modules/@fontsource/' + face
  await copyFile(`${base}/files/${face}-${subset}.woff2`, dest + '/fonts/' + file + '.woff2')
  await copyFile(base + '/LICENSE', dest + '/fonts/' + face + '-LICENSE.txt')
}
await copyFile('dist/' + game, dest + '/' + game)
// Change the URL only when the underlying image, movie, script or stylesheet changes.
const css = await readFile('site/style.css', 'utf8')
const assets = /(?:media[/][a-z0-9-]+[.](?:webp|jpg|mp4)|style[.]css|site[.]js)(?=[")])/g
const versions = new Map()
const versioned = (text) => text.replace(assets, (file) => file + '?v=' + versions.get(file))
for (const asset of new Set([...css.match(assets), ...html.match(assets)])) {
  if (asset === 'style.css') await writeFile(dest + '/style.css', versioned(css))
  versions.set(asset, (await digest(dest + '/' + asset)).slice(0, 12))
}
await writeFile(dest + '/index.html', versioned(html))
await writeFile(dest + '/.nojekyll', '')
console.log('Built ' + dest + '/index.html with the standalone game, trailer, gallery and guide.')
