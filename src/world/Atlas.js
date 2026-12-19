import * as T from 'three'
import { city } from './Bangladesh.js'
import { paintVillage } from './Village.js'
import { paintGround } from './Ground.js'
import { ATLAS_WIDTH, ATLAS_HEIGHT } from './AtlasSize.js'

const { PI } = Math

// One texture for masonry, painted shop signs, street-level interiors, adverts and vegetation.
const paints = ['#d4c7b2', '#b1775e', '#dbbc94', '#a5b8af', '#7a939c', '#a67668', '#c5c1ba', '#c3ad8e']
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
  canvas.width = ATLAS_WIDTH
  canvas.height = ATLAS_HEIGHT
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
  const merchandise = ['#b7955a', '#9f4b33', '#476861', '#6c794e', '#bcc4c2', '#646e7c', '#e0d5aa']
  const paint = () => merchandise[Math.floor(random() * merchandise.length)]
  // Eight distinct businesses share the same area once used by four shelf patterns.
  // Paint in storefront proportions before packing the interiors side by side.
  function storefront(i) {
    c.scale(0.5, 1)
    const warm = i === 0 || i === 3 || i === 7
    const light = warm ? '#ffe2a2' : '#e3f4fa'
    rect(shade(0, 0, 0, 256, '#080c0f', warm ? '#9d7451' : '#626a68', '#1a2122'), 0, 0, 512, 256)
    // A recessed entrance and reflected light on the floor.
    const door = [274, 92, 202, 345, 278, 47, 192, 250][i]
    rect('#11191b', door, 49, 100, 146)
    rect(shade(0, 190, 0, 256, '#433d33', '#a2937d'), 0, 190, 512, 66)
    for (let x = 18; x < 512; x += 100) rect('#1c222452', x, 190, 2, 66)
    if (i === 0 || i === 7) {
      // Pendant lamps, a chalkboard, stools and a brass tea urn.
      rect('#6b543c', 25, 52, 133, 98)
      rect('#173232', 29, 57, 125, 88)
      for (let y = 67; y < 140; y += 12) {
        rect('#ead9b3', 39, y, 36 + random() * 42, 3)
        rect('#c3956b', 126, y, 18, 3)
      }
      for (const x of i === 0 ? [106, 218, 405] : [165, 369]) {
        rect('#1d2120', x - 1, 0, 2, 53)
        const halo = c.createRadialGradient(x, 65, 0, x, 65, 79)
        halo.addColorStop(0, '#ffc676bf')
        halo.addColorStop(1, '#ff902600')
        rect(halo, x - 80, 0, 160, 145)
        dot('#35251d', x, 57, 13)
        rect(light, x - 15, 61, 30, 6)
      }
      rect('#473025', 12, 154, 226, 68)
      for (let x = 22; x < 235; x += 15) rect('#b270415c', x, 158, 8, 60)
      rect('#c5ab8a', 9, 147, 233, 10)
      for (const x of [53, 121, 368, 441]) {
        rect('#251f19', x, 189, 34, 8)
        for (const j of [0, 30]) rect('#241d19', x + j, 197, 4, 38)
      }
      rect('#312826', 347, 157, 128, 11)
      rect('#271e1c', 410, 168, 7, 55)
      if (i === 7) {
        rect(shade(171, 0, 215, 0, '#714322', '#ffe3ad', '#895c34'), 171, 93, 44, 54)
        rect('#e6b05f', 167, 91, 52, 5)
        for (let j = 32; j < 164; j += 18) rect('#ddd0bf', j, 130, 13, 17)
      }
    } else if (i === 5) {
      // Hanging lengths of fabric with vertical folds and a woven border.
      for (let x = 161; x < 490; x += 29) {
        rect(paint(), x, 55, 29, 151)
        rect(shade(x, 0, x + 29, 0, '#160f1599', '#ffffff22', '#2518186f'), x, 55, 29, 151)
        rect('#c99f54', x, 184, 27, 6)
      }
    } else if (i === 6 || i === 3) {
      // Tiered fruit crates or trays behind the sweet counter.
      for (let y = 94; y < 204; y += 36)
        for (let x = 16; x < 490; x += 82) {
          if (x > door - 48 && x < door + 88) continue
          const fill = (i === 6 ? ['#b5351b', '#6e9737', '#e2a82e'] : ['#deb270', '#e19b36', '#fff6dd'])[Math.floor(random() * 3)]
          rect('#31251d', x, y - 5, 80, 33)
          for (let j = 0; j < 28; j++) {
            const u = x + 7 + random() * 64, v = y + random() * 22
            dot('#372711', u, v + 2, 7)
            dot(fill, u, v, 6)
            dot('#fff6c250', u - 2, v - 2, 2)
          }
          rect('#846040', x, y + 22, 80, 10)
          rect('#f0dbad', x + 28, y + 21, 20, 10)
        }
    } else {
      // Medicine cartons, handset displays or stacks of books.
      for (let y = 69; y < 192; y += 32) {
        for (let x = 18; x < 490; x += i === 4 ? 9 : 21) {
          if (x > door - 18 && x < door + 102) continue
          const h = 13 + random() * 14
          rect(i === 1 ? '#b8c3bd' : i === 2 ? '#131d25' : paint(), x, y - h, i === 4 ? 7 : 17, h)
          if (i === 1) rect(paint(), x, y - 8, 17, 4)
          if (i === 2) rect(paint(), x + 2, y - h + 2, 13, h - 6)
        }
        rect('#21272a', 15, y, 482, 5)
      }
      rect(i === 1 ? '#28615b' : '#484743', 216, 149, 268, 71)
      rect('#aca897', 211, 145, 276, 6)
      if (i === 1) {
        rect('#defaff', 330, 175, 48, 12)
        rect('#defaff', 345, 164, 17, 34)
      }
    }
    for (const x of [35, 310]) rect(light, x, 24, 155, 4)
    if (i === 2 || i === 7) {
      const left = i === 2 ? 0 : 380
      rect(shade(left, 0, left + 132, 0, '#172021', '#666964', '#343c3d'), left, 0, 132, 230)
      for (let y = 0; y < 230; y += 7) rect('#11191b9c', left, y, 132, 2)
    }
    // Darkened glass, aluminum jambs and a soft shadow beneath the awning.
    rect(shade(0, 0, 0, 240, '#070b11da', '#2b445934', '#19232884', '#10141682'), 0, 0, 512, 256)
    for (const x of [5, door, door + 100, 500]) {
      rect('#181d20', x, 0, 9, 241)
      rect('#818787', x + 7, 9, 2, 229)
    }
    rect('#bfc9c8', door + 77, 102, 4, 47)
    rect('#232a2b', 0, 239, 512, 17)
    rect('#7f786b', 0, 242, 512, 3)
  }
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
        for (let j = 0; j < 256; j++)
          for (let k = -1; k < 26; k++) {
            rect(random() > 0.45 ? '#733d3467' : '#d48c6767', 10 * k + 5 * (j % 2), j * 4, 9.5, 3.5)
          }
      }
      for (let y = 0; y < 1024; y += 64) {
        rect(shade(0, y, 0, y + 35, '#10161cff', '#18202530', '#15202800'), 0, y, 256, 35)
        rect('#f6f2e676', 0, y, 256, 2)
        for (let b = 0; b < 4; b++) {
          const x = 64 * b,
            office = i === 4 || i === 6,
            balcony = !office && b === i % 4
          const w = [40, 30, 48, 36, 61, 38, 56, 44][i],
            u = x + (64 - w) / 2,
            top = y + (office ? 5 : 12),
            h = office ? (i === 4 ? 53 : 42) : 34
          const warm = random() > 0.87
          const glass = warm ? '#ecc588' : random() > 0.5 ? '#58727f' : '#33434a'
          rect('#1c2022ad', u - 2, top - 2, w + 4, h + 5)
          rect(shade(0, top, 0, top + h, '#0f171b', glass, warm ? '#90754e' : '#172326'), u, top, w, h)
          if (random() > 0.6) {
            const length = random() * h * 0.8
            rect('#d0cbb87a', u + 1, top + 1, w - 2, length)
            for (let j = 3; j < length; j += 3) rect('#101e2240', u + 1, top + j, w - 2, 1)
          } else if (random() > 0.55) {
            rect('#ddd4bd47', u + 1, top + 1, random() * w * 0.4, h - 2)
          }
          // Narrow glazing bars and deep shadow directly below each lintel.
          rect('#1b2629', u + w * 0.5, top, 1.5, h)
          rect('#1b2629', u, top + 8, w, 1.6)
          rect(shade(0, top, 0, top + 10, '#04080cd4', '#0c111800'), u, top, w, 10)
          rect('#e4e6de5e', u, top + h, w, 1)
          if (!office) {
            if (i % 2) for (let j = 0; j < 4; j++) rect('#171b1aba', u, top + 8 + j * 7, w, 1)
            rect('#e8dabb', u - 3, top - 4, w + 6, 2)
            rect(shade(0, top + h, 0, top + h + 10, '#2925229c', '#25232000'), u - 2, top + h + 2, w + 4, 8)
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
            rect(shade(0, y + 6, 0, y + 59, '#151717', '#534739'), x, y + 6, 63, 53)
            rect('#37494d', x + 8, y + 12, 40, 40)
            rect('#191d1f', x + 28, y + 12, 2, 40)
            for (let k = 0; k < 9; k++) rect('#c2c1ba', x + k * 7, y + 33, 1, 21)
            rect('#e5dcc4', x, y + 32, 63, 2)
            rect('#ece2d3', x, y + 53, 63, 5)
            if (random() < 0.7)
              for (let j = 0; j < 3; j++) rect(paint(), x + 6 + 16 * j, y + 31, 13, 10 + random() * 11)
          }
        }
        for (let j = 0; j < 38; j++) rect('#352c201d', random() * 256, y, 1 + random() * 3, random() * 48)
        rect('#42352c59', 0, y + 61, 256, 3)
      }
      if (i !== 4) {
        // Drainpipe, brackets and streaking on the adjacent plaster.
        const x = i % 2 ? 64 : 192
        rect(shade(x - 5, 0, x + 9, 0, '#0f0e0b00', '#1516199d', '#14141200'), x - 5, 0, 14, 1024)
        rect('#70736c', x, 0, 3, 1024)
        rect('#b5b6a4', x, 0, 1, 1024)
        for (let y = 39; y < 1024; y += 64) rect('#414245', x - 1, y, 5, 2)
      }
      rect(shade(0, 0, 256, 0, '#1b1f235e', '#00000000', '#111b1f26'), 0, 0, 256, 1024)
      rect(shade(0, 760, 0, 1024, '#272d3000', '#1521256a'), 0, 760, 256, 264)
    })
    cell((i % 4) * 512, 1024 + Math.floor(i / 4) * 128, 512, 128, () => {
      const [accent, name, description] = shops[i]
      rect(accent, 0, 0, 512, 128)
      rect('#fff2c2', 8, 6, 496, 3)
      rect('#fff2c2', 8, 119, 496, 3)
      const label = i === 7 ? city.bn + ' চা ঘর' : name
      text(label, 259, 56, 60, '#19120eb8', 466)
      text(label, 256, 52, 60, i === 3 ? '#4a2310' : '#fff9d6', 466)
      text(i === 7 ? localProduct : description, 256, 99, 24, i === 3 ? '#571703' : '#fff', 446)
      rect(shade(0, 0, 0, 128, '#110f0db0', '#fff5c009', '#0b121735'), 0, 0, 512, 128)
      for (const x of [17, 495]) for (const y of [16, 112]) dot('#b7b3a1', x, y, 3)
    })
    cell((i % 4) * 256, 1536 + Math.floor(i / 4) * 256, 256, 256, () => storefront(i))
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
        ['#192718', '#355127', '#7f6729', '#bd512b'],
        ['#101f19', '#263f20', '#4d6f35', '#88a14e'],
        ['#11211c', '#233e24', '#365c2c', '#668542'],
      ][i]
      function grow(x, y, len, a, n) {
        const u = Math.max(14, Math.min(241, x + len * Math.sin(a))),
          v = Math.max(14, y - len * Math.cos(a))
        c.strokeStyle = n > 3 ? '#4e4133' : '#312d28'
        c.lineWidth = 0.3 + n * n * 0.32
        c.beginPath()
        c.moveTo(x, y)
        c.quadraticCurveTo((x + u) / 2 + (random() - 0.5) * len * 0.19, (y + v) / 2, u, v)
        c.stroke()
        if (n) {
          for (const side of [-1, 0, 1])
            grow(u, v, len * (0.62 + random() * 0.12), a * 0.68 + side * (0.46 + 0.65 * random()), n - 1)
        } else {
          const size = 6 + random() * 9
          for (let k = 0; k < 36; k++) {
            const dx = size * (random() * 2 - 1), dy = size * (random() * 1.7 - 0.85)
            const light = 0.74 - v / 250 - dy / 32 + 0.6 * random()
            c.fillStyle = palette[Math.min(3, Math.max(0, Math.floor(4 * light)))]
            c.beginPath()
            c.ellipse(u + dx, v + dy, 1.5 + random() * 2.4, 0.8 + random(), random() * Math.PI, 0, 2 * Math.PI)
            c.fill()
          }
        }
      }
      grow(128, 256, i === 2 ? 78 : 69, 0, 5)
    })
  cell(1792, 1536, 256, 256, () => {
    c.lineWidth = 9
    c.strokeStyle = '#8a6a4a'
    c.beginPath()
    c.moveTo(128, 256)
    c.quadraticCurveTo(146, 142, 128, 65)
    c.stroke()
    // A shadowed edge and the scars the fallen fronds leave behind.
    c.strokeStyle = '#6d5138'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(133, 256)
    c.quadraticCurveTo(151, 142, 133, 65)
    c.stroke()
    c.strokeStyle = '#5e452f'
    c.lineWidth = 1.5
    for (let i = 0; i < 20; i++) {
      const t = i / 20
      const x = 128 + 18 * t * t
      c.beginPath()
      c.moveTo(x - 5, 256 - t * 191)
      c.lineTo(x + 5, 254 - t * 191)
      c.stroke()
    }
    for (let i = 0; i < 13; i++) {
      const dx = Math.cos(i * 2.4) * 114,
        dy = Math.sin(i * 2.4) * 44
      c.strokeStyle = ['#2f5b40', '#3d6c46', '#4b7d4d'][i % 3]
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
  // The village shares the atlas so the world still ships as one texture.
  paintVillage(c, random, cell, rect, dot, shade)
  // The rural ground surfaces sit in the last band of the atlas.
  paintGround(c, random, cell, rect, dot, shade)

  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
