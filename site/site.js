const toggle = document.querySelector('#toggle')
const header = document.querySelector('header')
const links = [...header.querySelectorAll('nav a')]
const sections = links.map((a) => document.querySelector(a.hash))
function menu(open) {
  toggle.setAttribute('aria-expanded', String(open))
  header.classList.toggle('opened', open)
}
toggle.onclick = (event) => {
  menu(!header.classList.contains('opened'))
  if (!event.detail && header.classList.contains('opened')) links[0].focus()
}
document.addEventListener('click', (e) => {
  if (!toggle.contains(e.target)) menu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && header.classList.contains('opened')) {
    menu(false)
    toggle.focus()
  }
})
header.addEventListener('focusout', (e) => {
  if (!header.contains(e.relatedTarget)) menu(false)
})
let current = 0
function updateNav() {
  const index = Math.max(
    0,
    sections.findLastIndex((section) => section.getBoundingClientRect().top <= header.offsetHeight + 50),
  )
  if (index === current) return
  links[current].removeAttribute('aria-current')
  links[index].setAttribute('aria-current', 'location')
  current = index
}
window.addEventListener('scroll', updateNav, { passive: true })
window.addEventListener('resize', updateNav)
updateNav()

for (const picker of document.querySelectorAll('.picker')) {
  const choices = picker.querySelectorAll('button')
  const panels = picker.lastElementChild.children
  choices.forEach((choice, i) => {
    choice.onclick = () => {
      choices.forEach((button, j) => {
        button.setAttribute('aria-pressed', String(i === j))
        panels[j].hidden = i !== j
      })
    }
  })
}

if (window.matchMedia('(pointer: coarse)').matches)
  document.querySelector('[data-controls="touch"]').click()

// Keep the same camera angle when comparing models. Hidden images load lazily.
const angles = document.querySelectorAll('[data-angle]')
for (const control of angles) {
  control.onclick = () => {
    const view = control.dataset.angle
    for (const button of angles) button.setAttribute('aria-pressed', String(button === control))
    for (const photo of document.querySelectorAll('.cars [data-front]')) {
      const model = photo.closest('article').querySelector('h3').textContent
      photo.alt = model + ', ' + view + ' view'
      photo.src = photo.dataset[view]
    }
  }
}

const dialog = document.querySelector('dialog')
const shots = [...document.querySelectorAll('[data-shot]')]
const title = dialog.querySelector('#mediaTitle')
const image = dialog.querySelector('img')
const video = dialog.querySelector('video')
const pager = dialog.querySelector('#pager')
let cursor = 0
function showShot(index) {
  cursor = (index + shots.length) % shots.length
  const shot = shots[cursor]
  title.textContent = image.alt = shot.dataset.shot
  image.src = shot.href
  pager.querySelector('span').textContent = cursor + 1 + ' / ' + shots.length
}
function openViewer(movie) {
  video.hidden = !movie
  pager.hidden = image.hidden = movie
  dialog.showModal()
}
if (dialog.showModal) {
  document.querySelectorAll('[data-trailer], [data-drive]').forEach(
    (a) =>
      (a.onclick = (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || !video.canPlayType('video/mp4')) return
        event.preventDefault()
        title.textContent = a.dataset.title || 'Gameplay highlights'
        video.poster = (a.querySelector('img') || document.querySelector('.movie img')).src
        video.src = a.href
        openViewer(true)
        video.play().catch(() => {
          /* Native controls allow manual playback. */
        })
      }),
  )
  shots.forEach(
    (a, i) =>
      (a.onclick = (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        showShot(i)
        openViewer(false)
      }),
  )
}
pager.firstElementChild.onclick = () => showShot(cursor - 1)
pager.lastElementChild.onclick = () => showShot(cursor + 1)
dialog.onkeydown = (e) => {
  if (!image.hidden && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault()
    showShot(cursor + (e.key === 'ArrowRight' ? 1 : -1))
  }
}
dialog.querySelector('.close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
dialog.onclose = () => {
  if (video.hasAttribute('src')) {
    video.pause()
    video.removeAttribute('src')
    video.removeAttribute('poster')
    video.load()
  }
}
