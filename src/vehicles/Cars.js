export const cars = [
  ['Padma S1', 'Street', 0, 268, 9.4, 1.28, 1350, 12.9, 1, '#e1edff'],
  ['Meghna GT', 'Drift', 3200, 281, 9.9, 1.18, 1270, 12.4, 1.32, '#fa2956'],
  ['Surma R', 'Sport', 5400, 296, 10.2, 1.38, 1420, 14.1, 0.9, '#32c8ff'],
  ['Jamuna V8', 'Muscle', 7500, 319, 11.8, 1.24, 1680, 13, 1.14, '#ff943c'],
  ['Teesta X', 'Hyper', 11400, 354, 13.2, 1.52, 1390, 15, 0.85, '#95ffe2'],
].map(([name, type, cost, top, acc, grip, mass, braking, drift, color]) => ({
  name,
  type,
  cost,
  top,
  acc,
  grip,
  mass,
  braking,
  drift,
  color,
}))
export function tune(i, level = 0) {
  const c = cars[i]
  return {
    ...c,
    top: c.top + level * 9,
    acc: c.acc + level * 0.7,
    grip: c.grip + level * 0.045,
    braking: c.braking + level * 0.5,
  }
}
