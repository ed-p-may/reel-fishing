import { clamp, depth, offset } from './lake.js'

// Approximate local metres digitized from the SBA's June 2026 GEI survey.
// Only the dense-patch traces and largest observation clusters are represented.
const beds = [
  [-355, 235, -338, 360, 41],
  [-338, 360, -350, 510, 39],
  [-350, 510, -302, 610, 31],
  [224, 68, 390, -60, 43],
  [390, -60, 452, -132, 37],
  [435, -277, 508, -340, 38],
  [445, -124, 564, -136, 39],
  [-159, 905, -80, 905, 28],
  [145, 554, 167, 490, 25],
]
export const beach = { x: 55, z: 939, yaw: -0.64 }
export const buoySeason = (month) => month >= 6 && month <= 8
export function inSwimArea(x, z) {
  const dx = x - beach.x,
    dz = z - beach.z
  const along = dx * Math.sin(beach.yaw) - dz * Math.cos(beach.yaw)
  return along >= -6 && along <= 29 && Math.abs(dx * Math.cos(beach.yaw) + dz * Math.sin(beach.yaw)) < 10
}
export const buoyPoint = (distance, right) => offset(beach, distance, right)
function mappedGrowth(x, z) {
  let max = 0
  for (const [a, b, c, d, r] of beds) {
    const u = c - a,
      v = d - b
    const t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v))
    const square = ((x - a - t * u) ** 2 + (z - b - t * v) ** 2) / (r * r)
    max = Math.max(max, 1 - square)
  }
  return max
}
export function plants(x, z, month, bed = depth(x, z)) {
  if (!bed || bed > 20 || inSwimArea(x, z)) return 0
  const growth = [0, 0.12, 0.1, 0.15, 0.31, 0.56, 0.85, 1, 1, 0.86, 0.58, 0.3, 0.16][month]
  const slope = Math.hypot(depth(x + 6, z) - depth(x - 6, z), depth(x, z + 6) - depth(x, z - 6)) / 12
  const outlet = clamp((z - 425) / 210) * clamp((-x - 120) / 185)
  const light = clamp((15 - bed) / 9)
  const shelf = light * clamp(1.12 - slope * 2.5)
  const patch = 0.75 + 0.16 * Math.cos(x * 0.14 + z * 0.035) + 0.09 * Math.sin(z * 0.27 - x * 0.094)
  return (
    growth *
    clamp((0.065 + (0.51 + 0.66 * outlet) * shelf + mappedGrowth(x, z) * 0.97) * patch) *
    clamp((20 - bed) / 4)
  )
}
export function habitatWeight(id, cover, bed, z) {
  // Pickerel and bluegill use cover. Bass and crappie favour its edges.
  switch (id) {
    case 0:
      return 1 - 0.63 * cover
    case 1:
      return 1 + 0.3 * cover
    case 2:
      return 0.77 + 1.65 * cover
    case 3:
      return 0.87 + cover * (2.65 - 2.08 * cover)
    case 4:
      return 1 + cover * (1.83 - 1.78 * cover) * (z < bed - 1 ? 1 : 0.25)
    case 5:
      return 0.75 + 1.5 * cover
    default:
      return 1
  }
}
