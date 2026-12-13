import * as T from 'three'
import { city } from './Bangladesh.js'

// One texture for masonry, painted shop signs, street-level interiors, adverts and vegetation.
const paints = ['#e3d7bd', '#c49178', '#f9dfb3', '#c1d4cb', '#acd3de', '#daa195', '#dbd5cc', '#d1b58c']
const shops = [
  ['#b62617', 'মায়ের দোয়া হোটেল', 'ভাত   •   মাছ   •   ভর্তা'],
  ['#126746', 'সেবা ফার্মেসি', 'দিন রাত ২৪ ঘণ্টা খোলা'],
  ['#174184', 'বন্ধু টেলিকম', 'মোবাইল বিক্রয় ও সার্ভিসিং'],
  ['#e79619', 'বন্ধন মিষ্টান্ন ভাণ্ডার', 'দই   •   রসগোল্লা   •   সন্দেশ'],
  ['#016377', 'বইঘর', 'বই ও স্টেশনারি'],
  ['#872144', 'নকশা বস্ত্রালয়', 'শাড়ি   •   থ্রি পিস   •   পাঞ্জাবি'],
  ['#30592a', 'সকালের বাজার', 'ফল ও সবজি'],
  ['#9c291a', 'চায়ের আড্ডা', 'রঙ চা   •   দুধ চা   •   বিস্কুট'],
]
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
    c.font = '700 ' + size + 'px Bangla, Arial, sans-serif'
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
  const merchandise = ['#d5ad59', '#ce4825', '#498774', '#acbe6b', '#cfdae0', '#95aac4', '#f1e5bc']
  const paint = () => merchandise[Math.floor(random() * merchandise.length)]
  const localProduct = {
    dhaka: 'বাকরখানি',
    chattogram: 'মেজবানি খাবার',
    sylhet: 'সাতরঙা চা',
    rajshahi: 'খাঁটি আম',
    khulna: 'সুন্দরবনের মধু',
    barishal: 'পেয়ারা',
    rangpur: 'হাঁড়িভাঙ্গা আম',
    mymensingh: 'মুক্তাগাছার মণ্ডা',
  }[city.id]
  for (let i = 0; i < 8; i++) {
    // Facades have exactly sixteen 64-pixel storeys. Crop at floor lines for shorter buildings.
    cell(i * 256, 0, 256, 1024, () => {
      rect(paints[i], 0, 0, 256, 1024)
      if (i === 1 || i === 5) {
        rect('#b16c54', 0, 0, 256, 1024)
        for (let j = 0; j < 256; j++)
          for (let k = -1; k < 26; k++) {
            rect(random() > 0.45 ? '#8d382867' : '#fda87467', 10 * k + 5 * (j % 2), j * 4, 9.5, 3.5)
          }
      }
      for (let y = 0; y < 1024; y += 64) {
        rect(shade(0, y, 0, y + 52, '#14202069', '#15202800'), 0, y, 256, 52)
        rect('#f6f2e6b0', 0, y, 256, 2)
        for (let b = 0; b < 4; b++) {
          const x = 64 * b,
            office = i === 4,
            balcony = !office && b === i % 4
          const u = x + (office ? 2 : 10),
            w = office ? 60 : 44,
            top = y + (office ? 6 : 13),
            h = office ? 52 : 34
          const glass = random() > 0.87 ? '#ffe189' : random() > 0.5 ? '#244251' : '#427078'
          rect('#182223ad', u - 2, top - 2, w + 4, h + 5)
          rect(shade(0, top, 0, top + h, '#141e26', glass), u, top, w, h)
          rect('#e6e5cf54', u + 2, top + 2, random() * w * 0.6, h - 3)
          rect('#2c3034', u + w * 0.5, top, 1.5, h)
          if (!office) {
            for (let j = 0; j < 4; j++) rect('#22252090', u, top + 6 + j * 7, w, 1.5)
            rect('#e8dabb', u - 3, top - 4, w + 6, 2)
            if (random() < 0.32) {
              // Split AC cabinet with fan, hose and bracket.
              rect('#4441349e', x + 42, y + 46, 21, 15)
              rect('#e4e6d7', x + 42, y + 45, 20, 12)
              dot('#424847', x + 49, y + 51, 5)
              dot('#879298', x + 49, y + 51, 2)
              rect('#697177', x + 63, y + 34, 1, 19)
            }
          }
          if (balcony) {
            rect('#352e27', x, y + 6, 63, 53)
            rect('#527677', x + 8, y + 11, 40, 40)
            for (let k = 0; k < 9; k++) rect('#c2c1ba', x + k * 7, y + 33, 1, 21)
            rect('#e5dcc4', x, y + 32, 63, 2)
            rect('#ece2d3', x, y + 53, 63, 5)
            if (random() < 0.7)
              for (let j = 0; j < 3; j++) rect(paint(), x + 6 + 16 * j, y + 31, 13, 10 + random() * 11)
          }
        }
        for (let j = 0; j < 18; j++) rect('#352c200f', random() * 256, y, 1 + random() * 4, random() * 62)
        rect('#42352c59', 0, y + 61, 256, 3)
      }
      rect(shade(0, 760, 0, 1024, '#272d3000', '#1521256a'), 0, 760, 256, 264)
    })
    cell((i % 4) * 512, 1024 + Math.floor(i / 4) * 128, 512, 128, () => {
      const [accent, name, description] = shops[i]
      rect(accent, 0, 0, 512, 128)
      rect('#fff2c2', 8, 6, 496, 3)
      rect('#fff2c2', 8, 119, 496, 3)
      const label = i === 7 ? city.bn + ' চা ঘর' : name
      text(label, 256, 52, 60, i === 3 ? '#4a2310' : '#fff9d6', 466)
      text(i === 7 ? localProduct : description, 256, 99, 24, i === 3 ? '#571703' : '#fff', 446)
    })
    if (i < 4)
      cell((i % 2) * 512, 1536 + Math.floor(i / 2) * 256, 512, 256, () => {
        rect(shade(0, 0, 0, 256, '#120f0a', '#625248', '#191a21'), 0, 0, 512, 256)
        for (let y = 45; y < 208; y += 39) {
          for (let x = 0; x < 512; x += 14) {
            const h = 12 + random() * 23
            if (i === 2) dot(paint(), x, y + 21, 6 + random() * 3)
            else rect(paint(), x, y + 34 - h, 12, h)
          }
          rect('#292322', 0, y + 34, 512, 6)
          rect('#c1a36d', 0, y + 34, 512, 1)
        }
        rect('#151a21', 190, 28, 126, 229)
        rect('#514139', 201, 42, 100, 187)
        rect('#261e1b', 230, 47, 63, 183)
        for (let x = 0; x < 512; x += 160) {
          rect('#fff4d0', x + 19, 15, 119, 5)
          rect('#161e23', x, 0, 9, 256)
          rect('#fef6c62f', x + 16, 34, 34, 222)
        }
        if (i === 3)
          for (let j = 0; j < 40; j++) {
            rect('#617379', 0, j * 6, 190, 6)
            rect('#3c474b', 0, j * 6, 190, 2)
          }
        rect('#252325', 0, 240, 512, 16)
      })
    if (i < 4)
      cell(i * 512, 1280, 512, 256, () => {
        const bg = ['#006a4e', '#c9351c', '#103a75', '#f1b539'][i]
        rect(bg, 0, 0, 512, 256)
        if (i === 0) {
          dot('#ef493a', 398, 105, 82)
          for (let j = 0; j < 10; j++) rect('#053d38', 282 + 25 * j, 194 - random() * 80, 26, 140)
          rect('#48827a', 0, 214, 512, 42)
          for (let j = 0; j < 120; j++)
            rect('#fef7d34f', random() * 512, 214 + random() * 42, random() * 46, 2)
        } else if (i === 1) {
          dot('#f4b029', 398, 130, 105)
          dot('#fdf7c2', 398, 130, 87)
          dot('#753412', 398, 130, 67)
          dot('#b65422', 398, 130, 61)
          rect('#fff7d4', 476, 118, 25, 24)
        } else if (i === 2) {
          for (let k = 0; k < 3; k++) {
            const x = 333 + 49 * k,
              h = 90 + 34 * k
            rect('#b1ebf2', x, 200 - h, 42, h)
            for (let j = 1; j < h / 13; j++) rect('#113055', x + 5, 197 - 13 * j, 32, 9)
          }
        } else {
          for (let j = 0; j < 12; j++)
            dot(j % 3 ? '#267536' : '#66a836', 400 + 59 * Math.cos(j), 128 + 61 * Math.sin(j), 50)
          dot('#fff2a4', 400, 128, 46)
        }
        const ink = i === 3 ? '#31211c' : '#fff9d7'
        text([city.bn, 'চায়ের দেশ', 'স্বপ্ন নিবাস', localProduct][i], 154, 101, 79, ink, 276)
        text(
          [city.name.toUpperCase(), 'বাংলার স্বাদ', 'আপনার নতুন ঠিকানা', 'সেরা মানের পণ্য'][i],
          154,
          168,
          34,
          ink,
          275,
        )
      })
  }
  for (let i = 0; i < 3; i++)
    cell(1024 + 256 * i, 1536, 256, 256, () => {
      const palette = [
        ['#31401e', '#478738', '#bc4a1f', '#ff6437'],
        ['#19352c', '#357135', '#599439', '#a1c647'],
        ['#0f2921', '#295630', '#397337', '#72a640'],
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
    rect('#006a4e', 0, 0, 256, 256)
    c.fillStyle = '#f42a41'
    c.beginPath()
    c.ellipse(116, 128, 51, 85, 0, 0, 2 * Math.PI)
    c.fill()
  })
  cell(1280, 1792, 256, 80, () => {
    rect('#efc779', 0, 0, 256, 80)
    rect('#06493c', 6, 6, 244, 68)
    text(city.landmarkBn, 128, 29, 34, '#fff7e3', 230)
    text(city.landmark.toUpperCase(), 128, 59, 18, '#ffd891', 230)
  })
  cell(1280, 1880, 160, 160, () => {
    if (city.id === 'dhaka') dot('#f42a41', 80, 80, 76)
    if (city.id !== 'sylhet') return
    rect('#802a29', 0, 0, 160, 160)
    dot('#efb34c', 80, 80, 76)
    dot('#fff4cc', 80, 80, 68)
    c.translate(80, 80)
    for (let j = 0; j < 12; j++) {
      rect('#153947', -2, -64, 4, 10)
      c.rotate(Math.PI / 6)
    }
    c.rotate(Math.PI / 3)
    rect('#153947', -3, -51, 6, 54)
    c.rotate(-2 * Math.PI / 3)
    rect('#153947', -4, -36, 8, 40)
    dot('#bf3129', 0, 0, 6)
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
    rect(shade(0, 0, 96, 0, '#788249', '#5a7549', '#416861', '#4b775b', '#93ad70'), 0, 0, 96, 256)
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
