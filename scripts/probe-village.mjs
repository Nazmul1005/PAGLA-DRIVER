// List the world points where a village block sits, so a camera can be
// pointed at a village from the lane rather than from inside a house.
// Usage: node scripts/probe-village.mjs
import { villageCluster } from '../src/world/City.js'
import { city } from '../src/world/Bangladesh.js'

const hits = []
for (let x = -1520; x < 1600; x += 160)
  for (let z = -1520; z < 1120; z += 160) {
    const c = villageCluster(x, z, city.seed)
    if (c > 0.55) hits.push({ x, z, cluster: +c.toFixed(2) })
  }
hits.sort((a, b) => b.cluster - a.cluster)
for (const h of hits.slice(0, 14)) console.log(h.x, h.z, h.cluster)
