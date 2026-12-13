import * as T from 'three'

// All signs, windows, shopfronts and plant cutouts share one texture.
const swatches = ['#ff176f', '#08dfff', '#ff823a', '#9362ff', '#ff327a', '#2deeb9', '#ffca5d', '#25afff']
const titles = [
  '街角珈琲',
  '電脳楽園',
  '首都食堂',
  '深夜市場',
  '天空庭園',
  '光速鉄道',
  '東雲百貨',
  '青空電気',
]
const latin = ['KISSA', 'EDEN', 'YOKOCHO', 'NIGHT MART', 'SORA', 'EXPRESS', 'AKATSUKI', 'AOZORA']
export function cityAtlas(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
  function rect(color, ...args) {
    c.fillStyle = color
    c.fillRect(...args)
  }
  function dot(color, x, y, r) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fill()
  }
  function shade(x, y, u, v, ...colors) {
    const g = c.createLinearGradient(x, y, u, v)
    colors.forEach((t, i) => g.addColorStop(i / (colors.length - 1), t))
    return g
  }
  function text(str, x, y, size, fill, width = 480) {
    c.fillStyle = fill
    c.font = '900 ' + size + 'px Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, x, y, width)
  }
  function cell(x, y, w, h, fn) {
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    fn()
    c.restore()
  }
  for (let i = 0; i < 8; i++) {
    const accent = swatches[i],
      warm = [0, 2, 6].includes(i)
    cell(i * 256, 0, 256, 1024, () => {
      rect(shade(0, 0, 0, 1024, '#324567', '#273450', '#121e32', '#201c35'), 0, 0, 256, 1024)
      const row = i % 3 === 0 ? 24 : 19,
        col = i % 2 ? 11 : 16
      for (let y = 2; y < 1024; y += row) {
        const lit = random() > 0.85
        rect('#0204159b', 0, y, 256, row * 0.86)
        for (let x = 0; x < 256; x += col) {
          const a = lit || random() > 0.75
          const color = random() > 0.79 ? accent : warm ? '#ffba81' : '#a6eaff'
          c.globalAlpha = a ? 0.18 + random() * 0.7 : 0.07 + random() * 0.1
          rect(a ? color : '#6e8ec0', x, y, col - 1, row * 0.74)
          if (a) {
            rect('#fff', x, y, col - 1, 1.3)
            rect('#020d1e', x, y + row * 0.35, random() * col, row * 0.4)
          }
          c.globalAlpha = 1
        }
        if (i === 4 || (i === 1 && y % 6 < 1)) rect('#102033', 0, y, 256, 5)
      }
      for (let x = 2; x < 256; x += 64) {
        rect('#0c1625', x, 0, 5, 1024)
        rect('#3d4e6b', x, 0, 1, 1024)
      }
      rect(shade(0, 510, 0, 1024, '#10102200', '#020513b0'), 0, 510, 256, 514)
    })
    cell(i * 128, 1536, 128, 512, () => {
      rect('#0a0c26', 0, 0, 128, 512)
      rect(accent, 5, 5, 118, 502)
      if (i % 3 !== 2) rect('#10132c', 8, 8, 112, 496)
      c.shadowColor = accent
      c.shadowBlur = 15
      Array.from(titles[i]).forEach((letter, j) =>
        text(letter, 64, 92 + j * 103, 90, i % 3 === 2 ? '#10132c' : accent, 108),
      )
      c.shadowBlur = 0
      text(latin[i], 64, 472, 20, '#f6f9ff', 100)
    })
    if (i < 4)
      cell(i * 512, 1024, 512, 256, () => {
        rect('#0b1022', 0, 0, 512, 256)
        rect(shade(0, 79, 0, 256, accent, '#273252', '#0f1328', accent), 0, 77, 512, 180)
        for (let row = 0; row < 3; row++) {
          for (let k = 0; k < 43; k++)
            rect(
              [accent, '#0a1222', '#facd8d', '#6e91bd'][Math.floor(random() * 4)],
              k * 12,
              137 + row * 28,
              10,
              17 * random() + 5,
            )
          rect('#05091a', 0, 156 + row * 28, 512, 4)
        }
        for (let k = 0; k < 8; k++) {
          rect('#0c1326', 64 * k, 66, 6, 192)
          rect('#ffffff20', 64 * k + 9, 68, random() * 26, 160)
          rect('#ffeee4', 64 * k + 8, 88, 54, 3)
        }
        rect('#0a1422', 215, 88, 90, 164)
        rect('#52758a', 220, 94, 80, 150)
        rect('#20273d', 257, 92, 5, 152)
        rect('#fff', 224, 161, 72, 2)
        c.shadowColor = accent
        c.shadowBlur = 12
        text(titles[i], 130, 39, 54, accent, 219)
        text(latin[i], 376, 40, 35, '#fff', 192)
        rect(accent, 0, 4, 512, 3)
        rect(accent, 0, 68, 512, 5)
      })
    if (i < 4)
      cell(i * 512, 1280, 512, 256, () => {
        rect(shade(0, 256, 500, 0, '#040b29', accent, '#101152'), 0, 0, 512, 256)
        c.shadowBlur = 20
        c.shadowColor = accent
        if (i === 0) {
          dot('#ffdc90', 388, 123, 105)
          for (let j = 0; j < 10; j++) rect('#251338', 276, 115 + j * 12, 224, j + 1)
          c.fillStyle = '#11132d'
          c.beginPath()
          c.moveTo(0, 222)
          c.lineTo(160, 168)
          c.lineTo(212, 188)
          c.lineTo(328, 102)
          c.lineTo(353, 103)
          c.lineTo(512, 194)
          c.lineTo(512, 256)
          c.lineTo(0, 256)
          c.fill()
        } else if (i === 1) {
          c.lineWidth = 6
          c.strokeStyle = '#c4ffff'
          for (let j = 0; j < 16; j++) {
            c.beginPath()
            c.ellipse(390, 130, 98, 48, (j * Math.PI) / 16, 0, Math.PI * 2)
            c.stroke()
          }
        } else if (i === 2) {
          for (let j = 0; j < 7; j++) dot(j % 2 ? '#e4540f' : '#ffe54b', 403 + j * 5, 125, 150 - j * 17)
        } else {
          c.translate(358, 120)
          c.rotate(0.24)
          for (let j = 0; j < 4; j++) rect('#ff2aa0', -78 + j * 43, -128, 27, 252)
          c.rotate(-0.24)
          c.translate(-358, -120)
        }
        text(['日 の 出', '量子研究所', 'ターボ', '星 雲'][i], 147, 80, 57, '#fff', 254)
        text(['SUNRISE', 'MIRAI LABS', 'TURBO 98', 'NEBULA'][i], 147, 149, 48, '#fff', 250)
        text('S H U T O    •    2 0 8 9', 147, 205, 16, '#e9f9ff')
        c.shadowBlur = 0
        for (let y = 0; y < 256; y += 4) rect('#08042740', 0, y, 512, 1.5)
      })
  }
  for (let i = 0; i < 3; i++)
    cell(1024 + 256 * i, 1536, 256, 256, () => {
      const palette = [
        ['#a63665', '#e56086', '#ffaacd', '#ffdfdd'],
        ['#123432', '#15604c', '#3b9961', '#96d275'],
        ['#162d37', '#125353', '#1a8679', '#54c6a4'],
      ][i]
      function grow(x, y, len, a, n) {
        const u = Math.max(14, Math.min(241, x + len * Math.sin(a))),
          v = Math.max(14, y - len * Math.cos(a))
        c.strokeStyle = n > 3 ? '#543335' : '#342c32'
        c.lineWidth = 0.4 + n * n * 0.3
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(u, v)
        c.stroke()
        if (n) {
          for (const side of [-1, 0, 1])
            grow(u, v, len * (0.62 + random() * 0.12), a * 0.68 + side * (0.46 + 0.65 * random()), n - 1)
        } else {
          for (let k = 0; k < 22; k++) {
            const dx = random() * 23 - 11,
              dy = random() * 23 - 11
            dot(
              palette[Math.min(3, Math.floor((1 - v / 256 - dy / 20 + random()) * 1.75))] || palette[0],
              u + dx,
              v + dy,
              1 + random() * 3,
            )
          }
        }
      }
      grow(128, 256, i === 2 ? 81 : 74, 0, 5)
    })
  cell(1792, 1536, 256, 256, () => {
    c.lineWidth = 9
    c.strokeStyle = '#875e40'
    c.beginPath()
    c.moveTo(128, 256)
    c.quadraticCurveTo(146, 142, 128, 65)
    c.stroke()
    for (let i = 0; i < 13; i++) {
      const dx = Math.cos(i * 2.4) * 114,
        dy = Math.sin(i * 2.4) * 44
      c.strokeStyle = ['#236757', '#499467', '#5fb367'][i % 3]
      c.lineWidth = 2.2
      for (let j = 0; j < 55; j++) {
        const t = j / 55,
          x = 128 + dx * t,
          y = 65 + dy * t - 100 * t * (1 - t),
          w = Math.sin(Math.PI * t) * 12
        c.beginPath()
        c.moveTo(x - w, y + w)
        c.lineTo(x, y)
        c.lineTo(x + w, y + w * 1.7)
        c.stroke()
      }
    }
  })
  cell(1024, 1792, 256, 256, () => {
    rect(shade(0, 0, 0, 256, '#f1feff', '#4babcc', '#25c3d8', '#fbffff'), 0, 0, 256, 256)
    for (let i = 0; i < 620; i++)
      rect('#ecffff28', random() * 256, random() * 256 - 42, 1 + random() * 4, 10 + random() * 90)
  })
  cell(1280, 1792, 256, 256, () => {
    const cloud = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    cloud.addColorStop(0, '#fff')
    cloud.addColorStop(0.35, '#ffffffab')
    cloud.addColorStop(1, '#ffffff00')
    rect(cloud, 0, 0, 256, 256)
  })
  cell(1536, 1792, 256, 256, () => {
    for (let j = 0; j < 46; j++) {
      c.fillStyle = ['#14543e', '#2c966c', '#75c156'][j % 3]
      c.beginPath()
      c.moveTo(128, 257)
      let x = random() * 250
      c.quadraticCurveTo(x, random() * 100, x, random() * 190)
      c.lineTo(116 + random() * 24, 257)
      c.fill()
    }
  })
  rect('#ffffff', 1792, 1792, 256, 256)
  cell(1792, 1792, 96, 256, () => {
    rect(shade(0, 0, 96, 0, '#61b8b6', '#146b8c', '#22577b', '#136a84', '#86ddcb'), 0, 0, 96, 256)
    for (let i = 0; i < 750; i++)
      rect('#d4ffff3a', random() * 96, random() * 256, random() * 9, 0.2 + random())
  })
  cell(1888, 1792, 96, 256, () => {
    rect(
      shade(0, 0, 96, 0, '#4b5538', '#947353', '#635241', '#83664d', '#716350', '#976e45', '#475537'),
      0,
      0,
      96,
      256,
    )
    for (let i = 0; i < 1800; i++)
      rect(
        random() > 0.5 ? '#d6a7716e' : '#3d42295f',
        random() * 96,
        random() * 256,
        random() * 2,
        random() * 5,
      )
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
