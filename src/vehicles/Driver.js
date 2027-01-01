import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { height, mix } from '../world/Layout.js'
import { doorHinge, doorAngle } from './Coachwork.js'

const { sin, cos, PI } = Math
const { smoothstep } = T.MathUtils
const V = T.Vector3
const sides = [-1, 1]
const up = new V(0, 1, 0)
export const doorstep = { x: 1.46, z: 0.88, yaw: -0.87 }
export function doorOpen(phase, progress) {
  if (phase !== 'enter' && phase !== 'exit') return 0
  const t = phase === 'enter' ? 1 - progress : progress
  return smoothstep(t, 0.08, 0.29) - smoothstep(t, 0.73, 0.94)
}
export function strideLength(speed) {
  return 1.12 + 0.43 * smoothstep(speed, 0, 1.75) + 1.27 * smoothstep(speed, 1.75, 4.8)
}

// Loft the clothing in millimetres. Each part has its own joint origin, with
// all its trims baked into the same vertex-coloured mesh. Share across cars.
const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.77 })
const shapes = new Map()
const ink = 0x101723,
  leather = 0x1d2c3b,
  teal = 0x08605e,
  turquoise = 0x19d5ac,
  ivory = 0xf4efe0,
  denim = 0x253346,
  skin = 0xae653f,
  hair = 0x211817
function part(group, name, build) {
  if (!shapes.has(name)) {
    const pieces = []
    function add(color, geo, x = 0, y = 0, z = 0, rz = 0, ry = 0) {
      const rgb = new T.Color(color),
        colors = []
      for (let i = 0; i < geo.attributes.position.count; i++) colors.push(rgb.r, rgb.g, rgb.b)
      geo.deleteAttribute('uv')
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      pieces.push(geo.rotateZ(rz).rotateY(ry).translate(x, y, z))
    }
    function oval(c, x, y, z, w, h, d, rz, ry) {
      add(c, new T.SphereGeometry(1, 12, 8).scale(w, h, d), x, y, z, rz, ry)
    }
    function line(c, r, ...points) {
      const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
      add(c, new T.TubeGeometry(path, points.length * 2, r, 6))
    }
    function shell(color, rows, n = 16) {
      const vertices = [],
        indices = []
      rows.forEach(([y, w, d, z = 0, x = 0], j) => {
        for (let i = 0; i < n; i++) {
          const a = (i * 2 * PI) / n
          vertices.push(x + sin(a) * w, y, z + cos(a) * d)
          const p = j * n + i,
            q = j * n + ((i + 1) % n)
          if (j) indices.push(p - n, q - n, q, q, p, p - n)
        }
      })
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      add(color, geo)
    }
    build({ shell, oval, line })
    shapes.set(name, mergeGeometries(pieces).scale(0.001, 0.001, 0.001))
  }
  const mesh = new T.Mesh(shapes.get(name), cloth)
  mesh.name = name
  mesh.castShadow = true
  group.add(mesh)
  return mesh
}

function face({ shell, oval, line }) {
  shell(skin, [
    [-111, 16, 23, -47],
    [-101, 43, 50, -34],
    [-73, 65, 78, -13],
    [-22, 80, 92],
    [15, 80, 95, 2],
    [56, 78, 96, 3],
    [94, 58, 73, 5],
    [116, 2, 2],
  ])
  // Swept hair, tapered neck and a short beard along the jawline.
  shell(hair, [
    [-67, 28, 25, 60],
    [-54, 54, 43, 51],
    [-7, 81, 65, 37],
    [36, 84, 85, 16],
    [61, 83, 104],
    [93, 79, 107, -3, -5],
    [122, 58, 78, 3, -12],
    [133, 2, 3, 8, -14],
  ])
  oval(0x2d2221, -16, 105, -44, 74, 32, 68, 0.19)
  oval(hair, 23, 100, -57, 58, 26, 57, -0.22)
  shell(0x37231f, [
    [-116, 6, 9, -47],
    [-107, 44, 50, -38],
    [-80, 67, 78, -16],
    [-61, 71, 78, -10],
  ])
  for (const s of sides) {
    oval(hair, 73 * s, 9, -18, 11, 40, 19)
    oval(skin, 80 * s, -19, 0, 14, 30, 18)
    oval(0x814128, 89 * s, -17, -3, 7, 18, 10)
    line(0x37231f, 6, [76 * s, -18, -21], [67 * s, -57, -37], [43 * s, -70, -75])
    // Dark glasses, bridge and ear pieces.
    oval(0xb8966a, 41 * s, 3, -89, 40, 28, 8, 0.09 * s, -0.38 * s)
    oval(0x112433, 41 * s, 3, -92, 38, 26, 8, 0.09 * s, -0.38 * s)
    line(ink, 4, [71 * s, 15, -77], [84 * s, 10, -39], [85 * s, 6, 4])
    line(0x344e5b, 2, [22 * s, 12, -105], [46 * s, 16, -98], [64 * s, 17, -90])
    line(hair, 4, [12 * s, 33, -90], [45 * s, 37, -78], [63 * s, 33, -56])
  }
  oval(skin, 0, -22, -91, 16, 28, 19)
  line(ink, 4, [-13, 10, -99], [0, 15, -103], [13, 10, -99])
  oval(hair, 0, -49, -93, 30, 7, 5)
  oval(0x874333, 0, -60, -92, 24, 6, 6)
}

function jacket({ shell, line, oval }) {
  shell(denim, [
    [-90, 10, 10],
    [-65, 139, 92],
    [-9, 168, 120],
    [75, 150, 105],
  ])
  shell(ink, [
    [0, 154, 107],
    [21, 165, 117],
    [78, 164, 115],
  ])
  shell(teal, [
    [43, 158, 115],
    [68, 179, 126],
    [103, 174, 122],
    [129, 178, 120],
    [210, 157, 110],
    [286, 174, 117],
    [375, 200, 131, -10],
    [430, 210, 120, -7],
    [475, 195, 105],
    [509, 56, 74],
  ])
  shell(leather, [
    [378, 205, 135, -9],
    [420, 212, 126, -7],
    [478, 208, 108],
    [511, 128, 83],
    [535, 56, 67],
  ])
  shell(ivory, [
    [370, 202, 133, -10],
    [389, 206, 133, -9],
  ])
  shell(turquoise, [
    [365, 202, 133, -10],
    [369, 204, 135, -10],
  ])
  shell(skin, [
    [500, 73, 71],
    [600, 64, 69, -23],
    [651, 47, 60, -28],
  ])
  shell(ink, [
    [488, 100, 93],
    [505, 105, 93],
    [553, 97, 95, -6],
    [559, 68, 70, -11],
  ])
  shell(turquoise, [
    [539, 101, 96, -6],
    [545, 101, 96, -6],
  ])
  line(ink, 7, [0, 25, -115], [0, 74, -128], [0, 213, -112], [0, 375, -144], [0, 530, -99])
  line(0xa8c0c9, 2, [0, 26, -121], [0, 74, -134], [0, 213, -118], [0, 375, -150], [0, 530, -105])
  for (const i of sides) {
    line(leather, 8, [i * 89, 91, -108], [i * 124, 174, -77], [i * 146, 231, -47])
    line(0x47837e, 2, [i * 146, 69, 77], [i * 143, 234, 58], [i * 168, 363, 65])
  }
  // Racing chevrons on the back and a Bangladesh patch on the chest.
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 42
    line(i === 2 ? turquoise : ivory, 12, [x - 18, 245, 110], [x + 17, 319, 111])
  }
  oval(0x00734e, -91, 320, -111, 49, 32, 9, 0, 0.36)
  oval(0xf44241, -89, 320, -120, 19, 18, 5, 0, 0.36)
}

function limbs(group, i) {
  const arm = part(group, 'Sleeve', ({ shell }) => {
    shell(
      leather,
      [
        [-350, 10, 10],
        [-330, 53, 49],
        [-299, 59, 63],
        [-248, 63, 67],
        [-217, 68, 71],
        [-196, 61, 67],
        [-83, 73, 84],
        [-9, 78, 83],
        [29, 65, 71],
        [57, 42, 47],
        [63, 0, 0],
      ],
      12,
    )
    shell(
      teal,
      [
        [-289, 62, 68],
        [-230, 68, 72],
        [-171, 69, 76],
        [-100, 74, 86],
      ],
      12,
    )
    shell(
      ivory,
      [
        [-121, 75, 84],
        [-86, 77, 87],
      ],
      12,
    )
    shell(
      turquoise,
      [
        [-81, 77, 87],
        [-68, 78, 87],
      ],
      12,
    )
  })
  const forearm = part(group, 'Cuff', ({ shell }) => {
    shell(
      leather,
      [
        [-288, 36, 31],
        [-225, 45, 42],
        [-181, 44, 48],
        [-150, 52, 56],
        [-136, 48, 52],
        [-89, 59, 63],
        [-8, 59, 60],
        [31, 44, 45],
        [47, 4, 4],
      ],
      12,
    )
    shell(
      ink,
      [
        [-289, 38, 37],
        [-216, 47, 46],
      ],
      12,
    )
    shell(
      turquoise,
      [
        [-235, 46, 45],
        [-224, 48, 46],
      ],
      12,
    )
  })
  const hand = part(group, 'Glove ' + i, ({ line, oval }) => {
    oval(ink, 7 * i, 0, 42, 39, 46, 54)
    oval(leather, 8 * i, 3, 66, 33, 44, 27)
    for (let j = 0; j < 4; j++) {
      const y = 29 - j * 21,
        x = 39 - Math.abs(j - 1) * 4
      line(ink, 11, [15 * i, y, 57], [x * i, y, 30], [x * i, y, -6], [19 * i, y, -26], [0, y, -24])
      oval(0x49606c, 24 * i, y, 58, 13, 9, 16)
    }
    line(ink, 15, [-14 * i, 6, 60], [-29 * i, 36, 33], [-23 * i, 52, 6])
    for (const j of [-1, 1])
      line(turquoise, 3, [0, j * 8, 93], [15 * i, j * 8 + 9, 90], [24 * i, j * 8 + 12, 84])
  })
  const thigh = part(group, 'Thigh', ({ shell }) => {
    shell(
      denim,
      [
        [-489, 6, 6],
        [-467, 55, 51],
        [-422, 66, 69],
        [-391, 69, 74],
        [-368, 65, 70],
        [-337, 73, 81],
        [-286, 75, 92],
        [-158, 86, 103],
        [-41, 91, 114],
        [44, 72, 79],
        [70, 19, 25],
      ],
      12,
    )
  })
  const shin = part(group, 'Shin', ({ shell }) => {
    shell(
      denim,
      [
        [-425, 42, 44],
        [-381, 48, 52],
        [-357, 45, 47],
        [-341, 53, 54],
        [-286, 49, 55],
        [-139, 64, 72, 9],
        [-79, 61, 65, 6],
        [-42, 66, 70],
        [12, 62, 66],
        [45, 41, 38],
        [56, 3, 4],
      ],
      12,
    )
  })
  const boot = part(group, 'Trainer ' + i, ({ shell, line }) => {
    shell(
      ink,
      [
        [-85, 1, 1, -47],
        [-85, 52, 122, -56],
        [-74, 58, 130, -58],
        [-50, 60, 133, -57],
      ],
      16,
    )
    shell(
      ivory,
      [
        [-76, 60, 130, -58],
        [-54, 62, 135, -58],
        [-50, 60, 134, -58],
      ],
      16,
    )
    shell(
      leather,
      [
        [-53, 61, 134, -58],
        [-33, 60, 129, -59],
        [-22, 57, 114, -48],
        [4, 52, 83, -16],
        [26, 51, 64, 3],
        [54, 49, 56, 3],
        [57, 39, 47, 3],
      ],
      16,
    )
    for (let j = 0; j < 4; j++)
      line(
        ivory,
        3,
        [-27, j * 9 - 19, j * 12 - 129],
        [0, j * 9 - 14, j * 12 - 134],
        [27, j * 9 - 19, j * 12 - 129],
      )
    line(turquoise, 7, [i * 58, -39, -87], [i * 55, -29, -28], [i * 41, -4, 33])
  })
  return { i, arm, forearm, hand, thigh, shin, boot }
}

// A soft patch still grounds the soles when real-time shadows are disabled.
function shade(group) {
  const geo = new T.CircleGeometry(1, 24).rotateX(-PI / 2)
  const colors = []
  for (let i = 0; i < geo.attributes.position.count; i++) colors.push(0, 0, 0, i === 0 ? 0.48 : 0)
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  group.add(mesh)
  mesh.scale.set(0.52, 1, 0.43)
  return mesh
}

// Two-link IK. Project the elbow or knee guide onto the plane normal to
// the reach direction. This keeps the joint on the same side during pivots.
const dir = new V(),
  axis = new V(),
  joint = new V(),
  pole = new V()
function point(mesh, a, b, rest) {
  mesh.position.copy(a)
  mesh.scale.y = dir.subVectors(a, b).length() / rest
  mesh.quaternion.setFromUnitVectors(up, dir.normalize())
}
function bend(upper, lower, start, end, a, b) {
  const d = Math.max(0.001, axis.subVectors(end, start).length())
  axis.normalize()
  const along = (a * a - b * b + d * d) / (2 * d)
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  joint
    .copy(start)
    .addScaledVector(axis, along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
  point(upper, start, joint, a)
  point(lower, joint, end, b)
}

const column = new V(0.399, 0.72, -0.132)
const identity = new T.Quaternion()
const wheel = new T.Quaternion(),
  turn = new T.Quaternion(),
  euler = new T.Euler()
const hip = new V(),
  shoulder = new V(),
  wrist = new V(),
  target = new V(),
  offset = new V()
const inverse = new T.Matrix4(),
  align = new T.Quaternion()

export function createDriver(body, roof) {
  const group = new T.Group()
  group.name = 'Driver'
  body.add(group)
  const torso = part(group, 'Jacket', jacket),
    head = part(group, 'Head', face)
  const arms = sides.map((i) => limbs(group, i)),
    shadow = shade(group)
  const seat = Math.min(0.494, roof - 0.773)

  function update(s, cockpit, occupant, wheelAngle) {
    const foot = occupant?.phase === 'foot'
    // Reverse one choreography to use precisely the same contact positions
    // getting in and out. t=0 is hands on wheel, t=1 is standing at the door.
    const t = !occupant
      ? 0
      : foot
        ? 1
        : occupant.phase === 'enter'
          ? 1 - occupant.progress
          : occupant.progress
    const time = occupant?.time || 0,
      speed = foot ? occupant.speed || 0 : 0
    const run = smoothstep(speed, 1.75, 4.8),
      move = smoothstep(speed, 0, 0.75)
    const phase = (occupant?.stride || 0) % 1,
      step = phase * PI * 2
    const swing = move * cos(step),
      breathe = sin(time * 2.4)
    const ease = (a, b) => smoothstep(t, a, b)
    const slide = ease(0.21, 0.68),
      rise = ease(0.409, 0.75),
      stand = ease(0.73, 0.97)
    const twist = ease(0.14, 0.45) - ease(0.52, 0.76),
      lean = ease(0.06, 0.47) - ease(0.56, 0.73)
    const close = ease(0.58, 0.73) - ease(0.93, 1)
    const yaw = foot ? 0 : 1.21 * twist + doorstep.yaw * ease(0.67, 0.88)
    const stance = (1 - move) * 0.01 * sin(time * 1.6) + move * 0.026 * sin(step)
    const bob = move * (0.02 + run * 0.027) * -cos(2 * step)

    // Cancel all chassis transforms when walking. Blend out the suspension
    // and road bank as the driver transfers their weight to the pavement.
    group.position.set(0, 0, 0)
    group.quaternion.identity()
    if (foot || rise) {
      body.updateWorldMatrix(true, false)
      inverse.copy(body.matrixWorld).invert()
      if (foot) {
        const { x, z, yaw } = occupant
        group.position.set(x, height(x, z) + 0.016, z).applyMatrix4(inverse)
        group.quaternion.setFromRotationMatrix(inverse).multiply(align.setFromAxisAngle(up, -yaw))
      } else {
        const a = s.yaw || 0,
          c = cos(a),
          d = sin(a)
        const x = (s.x || 0) + c * doorstep.x - d * doorstep.z,
          z = (s.z || 0) + d * doorstep.x + c * doorstep.z
        target.set(x, height(x, z) + 0.016, z).applyMatrix4(inverse)
        group.quaternion
          .setFromRotationMatrix(inverse)
          .multiply(align.setFromAxisAngle(up, -a))
          .slerp(identity, 1 - rise)
        group.position
          .copy(target)
          .sub(offset.set(doorstep.x, 0, doorstep.z))
          .multiplyScalar(rise)
          .add(offset)
          .sub(offset.applyQuaternion(group.quaternion))
      }
    }
    const x = foot ? 0 : 0.399 + 0.961 * slide + 0.1 * stand
    const z = foot ? 0 : 0.227 - 0.064 * twist + 0.189 * rise + 0.464 * ease(0.65, 0.89)
    const h = mix(seat, 0.936, rise) - close * 0.069 + bob - move * 0.031
    torso.position.set(x + stand * stance * cos(yaw), h, z + stand * stance * sin(yaw))
    torso.scale.y = mix(0.845, 1, rise) + 0.005 * breathe * stand
    const pitch = 0.079 * (1 - slide) - 0.85 * lean - 0.506 * close - stand * (0.047 + run * 0.21)
    torso.rotation.set(
      pitch + (s.pitch || 0) * (1 - slide),
      -yaw - 0.12 * swing,
      0.037 * move * sin(step) + (s.roll || 0) * (1 - slide),
      'YXZ',
    )
    head.visible = !cockpit || !!occupant
    torso.visible = head.visible
    head.position
      .set(0, 0.684 * torso.scale.y, -0.033)
      .applyQuaternion(torso.quaternion)
      .add(torso.position)
    head.rotation.set(
      -0.28 * lean - 0.15 * close + 0.02 * stand * breathe,
      -yaw -
        (s.steer || 0) * 0.74 * (1 - slide) -
        0.5 * (ease(0, 0.22) - ease(0.27, 0.48)) +
        0.071 * stand * sin(time * 1.3),
      0.04 * twist,
      'YXZ',
    )
    shadow.visible = rise > 0
    shadow.material.opacity = rise
    shadow.position.set(x, 0.014, z)
    if (foot) {
      const { x, z, yaw } = occupant
      const dx = height(x + 0.5, z) - height(x - 0.5, z)
      const dz = height(x, z + 0.5) - height(x, z - 0.5)
      shadow.quaternion.setFromUnitVectors(up, offset.set(-dx, 1, -dz).normalize().applyAxisAngle(up, yaw))
    } else shadow.quaternion.identity()
    wheel.setFromEuler(euler.set(-0.25, 0, wheelAngle || 0, 'XYZ'))
    for (const { i, arm, forearm, hand, thigh, shin, boot } of arms) {
      const right = i > 0
      // The outside foot plants first. The other clears the sill while the
      // shoulders are already outside. Two short steps clear the door arc.
      const lift = right ? ease(0.24, 0.52) : ease(0.39, 0.66)
      const back = right ? ease(0.63, 0.81) : ease(0.711, 0.91)
      const legYaw = mix(1.19 * twist, yaw, back) - swing * (0.24 + 0.16 * run)
      hip
        .set(0.093 * i, 0, 0)
        .applyAxisAngle(up, -legYaw)
        .add(torso.position)
      const footPos = boot.position
      let angle = i * 0.065,
        roll = 0
      if (foot) {
        // Linear travel during stance cancels actor displacement, keeping the
        // shoe planted. At a run the flight phase grows and the heel kicks up.
        const cycle = (phase + (right ? 0 : 0.5)) % 1,
          contact = 0.5 - 0.23 * run
        const flight = Math.max(0, (cycle - contact) / (1 - contact))
        const wave = sin(PI * flight)
        const travel = cycle < contact ? cycle - contact / 2 : contact * (0.5 - smoothstep(flight, 0, 1))
        const forward = move * travel * strideLength(speed)
        roll = -wave * move * (0.37 + 0.71 * run) * Math.max(0, cos(2.75 * flight))
        footPos.set(i * (0.132 - 0.034 * move), 0.085 + wave * move * (0.11 + run * 0.23), forward)
        const a = occupant.yaw
        footPos.y +=
          height(
            occupant.x + cos(a) * footPos.x - sin(a) * forward,
            occupant.z + sin(a) * footPos.x + cos(a) * forward,
          ) - height(occupant.x, occupant.z)
      } else {
        footPos
          .set(0.399 + i * 0.127, 0.275, -0.48)
          .lerp(target.set(right ? 1.35 : 1.18, 0.085, right ? 0.38 : 0.1), lift)
        footPos.y += sin(PI * lift) * 0.31
        footPos.lerp(
          target.set(
            doorstep.x + i * 0.132 * cos(doorstep.yaw),
            0.085,
            doorstep.z + i * 0.132 * sin(doorstep.yaw),
          ),
          back,
        )
        footPos.y += sin(PI * back) * 0.105
        angle = mix(mix(0, 1.33, twist), doorstep.yaw, back) + i * 0.065
        roll = 0.41 * (1 - lift)
      }
      boot.rotation.set(roll, -angle, 0, 'YXZ')
      pole.set(i * (0.09 + 0.24 * (1 - rise)), 0, -1).applyAxisAngle(up, -legYaw)
      bend(thigh, shin, hip, footPos, 0.437, 0.423)

      shoulder
        .set(0.197 * i, 0.444 * torso.scale.y, 0)
        .applyQuaternion(torso.quaternion)
        .add(torso.position)
      hand.quaternion.copy(wheel)
      hand.position
        .set(0.157 * i, 0.029, 0)
        .applyQuaternion(wheel)
        .add(column)
      const release = right ? ease(0, 0.095) : ease(0.22, 0.46)
      if (release) {
        const reach = -i * swing
        target
          .set(
            (0.261 + move * 0.009) * i,
            -0.181 + move * 0.047 + run * 0.265 + Math.max(0, reach) * (0.09 + run * 0.13),
            -0.091 - run * 0.129 - reach * (0.234 + run * 0.016),
          )
          .applyQuaternion(torso.quaternion)
          .add(torso.position)
        hand.position.lerp(target, release)
        hand.quaternion.slerp(
          turn.setFromEuler(euler.set(-1.31 + run * 0.85 + reach * 0.54, -yaw, 0, 'YXZ')),
          release,
        )
      }
      // Brace against the seat edge and front pillar during the pivot. Keep
      // both hands clear of the thighs as the legs go through the aperture.
      if (t > 0 && t < 0.69) {
        const brace = right ? ease(0.13, 0.32) - ease(0.37, 0.548) : ease(0.24, 0.43) - ease(0.439, 0.638)
        if (right) target.set(0.849, 0.378, 0.462)
        else target.set(0.78, 0.802, -0.367)
        hand.position.lerp(target, brace)
        hand.quaternion.slerp(turn.setFromEuler(euler.set(-0.67, -yaw, 0.24 * i, 'YXZ')), brace)
      }
      if (right && t > 0 && t < 1) {
        const inside = ease(0, 0.082) - ease(0.177, 0.31)
        const outside = ease(0.56, 0.7) - ease(0.936, 1)
        const handle = ease(0.82, 0.93)
        if (inside || outside) {
          if (inside) target.set(0.734, 0.665, 0.005)
          else target.set(0.924, 0.94, 0.533).lerp(offset.set(0.95, 0.74, 0.425), handle)
          target
            .sub(doorHinge)
            .applyAxisAngle(up, doorAngle * (occupant.door ?? doorOpen(occupant.phase, occupant.progress)))
            .add(doorHinge)
          hand.position.lerp(target, inside + outside)
          const reach = target.subVectors(shoulder, hand.position).normalize()
          hand.quaternion.slerp(turn.setFromUnitVectors(offset.set(0, 0, 1), reach), inside + outside)
        }
      }
      wrist.set(0, 0, 0.077).applyQuaternion(hand.quaternion).add(hand.position)
      pole.set(0.36 * i, rise - 1, 0.53 + rise).applyAxisAngle(up, -yaw)
      bend(arm, forearm, shoulder, wrist, 0.305, 0.278)
    }
  }
  return { update }
}
