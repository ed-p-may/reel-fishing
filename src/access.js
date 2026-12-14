// Local metres. The ramp drive runs uphill towards Route 183. The beach
// axes follow the water's edge rather than the bathhouse ridge.
export const ramp = { x: -489, z: -728.4, yaw: 1.855 }
export const beachStart = { x: 84, z: 954, yaw: -1.15 }
export const rampStart = { x: -519, z: -737.2, yaw: ramp.yaw }
export const bathhouse = (x, z) => Math.hypot(x - 89.86, z - 969.55) < 1
export const patches = [
  [-664, -792, -464, -696],
  [32, 904, 184, 1028],
]
const clamp = (t) => Math.min(1, Math.max(0, t))
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const a = Math.sin(ramp.yaw),
  b = Math.cos(ramp.yaw)
export const uphill = (x, z) => -(x - ramp.x) * a + (z - ramp.z) * b
export const across = (x, z) => (x - ramp.x) * b + (z - ramp.z) * a
export const west = (x, z) => x > -664 && x < -464 && z > -792 && z < -696
export const east = (x, z) => x > 32 && x < 184 && z > 904 && z < 1028
const beachBack = (x, z) => 0.51 * (x - 60) + 0.86 * (z - 942)
const beachSide = (x, z) => 0.86 * (x - 60) - 0.51 * (z - 942)
export function sand(x, z) {
  if (!east(x, z)) return false
  const side = beachSide(x, z),
    back = beachBack(x, z)
  const irregular =
    0.71 * Math.sin(side * 1.28) + 0.32 * Math.cos(side * 3.5) + 0.27 * Math.sin(side * 6.8)
  return Math.abs(side) < 14 + 0.48 * Math.sin(back * 1.48) && back < 10 + irregular
}
export function clearing(x, z) {
  if (west(x, z)) {
    const u = uphill(x, z),
      r = across(x, z)
    return u > -7 && r < 17 && r > (u < 29 ? -32 : u < 52 ? -22 : u < 147 ? -16 : -10)
  }
  if (east(x, z))
    return (
      z > 914 &&
      z < 1019 &&
      ((x < 119 && z < 988 + 0.23 * (x - 60) && x > 39) ||
        (x > 79 && x < 162 && z > 971) ||
        (x > 147 && z > 940 && z < 986))
    )
  return false
}
// Remove the steep DEM-to-water transition only above the waterline.
// Blend the reconstructed crossfalls back to the source beyond the lots.
export function accessHeight(x, z, h) {
  if (h <= 0) return h
  if (west(x, z)) {
    const u = uphill(x, z),
      r = across(x, z)
    const mix =
      smooth((44 - Math.abs(r)) / 19) *
      smooth((175 - u) / 38) *
      smooth((x + 664) / 12) *
      smooth((-464 - x) / 14) *
      smooth((z + 792) / 14) *
      smooth((-696 - z) / 12)
    const lane = smooth((Math.abs(r) - 5.6) / 1.8)
    const toe = Math.max(0, u - 0.19 * r)
    const grade =
      0.12 * Math.min(12, toe) +
      0.022 * Math.max(0, u - 12) +
      0.023 * Math.max(0, u - 70) +
      0.021 * Math.max(0, u - 118)
    const verge = 0.55 * lane * smooth((23 - u) / 14)
    return (
      h +
      mix *
        (Math.min(
          h * (0.42 + 0.56 * smooth((u - 22) / 72)),
          0.04 + grade + verge + 0.012 * Math.abs(r),
        ) -
          h)
    )
  }
  if (east(x, z)) {
    const mix =
      smooth((x - 32) / 16) *
      smooth((184 - x) / 32) *
      smooth((z - 904) / 17) *
      smooth((1028 - z) / 29)
    const v = Math.max(0, beachBack(x, z))
    const grade = 0.065 + 0.045 * v + 0.06 * Math.max(0, x - 73) + 0.032 * Math.max(0, v - 11)
    const lawn = Math.min(0.39 * h, grade)
    const upland = Math.max(0.34, h - 5.6)
    const k = smooth(Math.max((x - 80) / 44, (z - 963) / 30))
    return h + mix * (Math.min(h, lawn + (upland - lawn) * k) - h)
  }
  return h
}
export const roads = [
  [
    [179, 951],
    [163, 961],
    [154, 973],
    [151, 990],
    [141, 1005],
    [132, 1008],
    [114, 1000],
    [107, 992],
    [109, 979],
  ],
  [
    [109, 988],
    [98, 990],
    [84, 986],
    [70, 977],
    [54, 962],
  ],
]
const distance = (x, z, [a, b], [c, d]) => {
  const f = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((a - c) ** 2 + (b - d) ** 2))
  return Math.hypot(x - a - f * (c - a), z - b - f * (d - b))
}
// Vertex colours on the actual walking surface, so the pavement cannot
// cross through the terrain or float over it at a change of grade.
export const leftEdge = (u) =>
  -5.6 - 14 * smooth((u - 12) / 10) + 9 * smooth((u - 33) / 18) + 3 * smooth((u - 97) / 18)
export const rightEdge = (u) => 5.6 + 6 * smooth((u - 15) / 17) - 11 * smooth((u - 94) / 19)

// Signed metres inside the ramp drive or the pull-off alongside it.
function driveMargin(u, r) {
  const drive = Math.min(u + 2, 174 - u, r - leftEdge(u), rightEdge(u) - r)
  const bay = Math.min(u - 117, 137 - u, r + 15, -6 - r)
  return Math.max(drive, bay)
}

function pathMargin(x, z, path, radius) {
  let margin = -Infinity
  for (let i = 1; i < path.length; i++)
    margin = Math.max(margin, radius - distance(x, z, path[i - 1], path[i]))
  return margin
}

function parkingMargin(x, z) {
  return Math.max(
    Math.min(x - 106, 131 - x, z - 975, 999 - z),
    Math.min(x - 141, 158 - x, z - 983, 998 - z),
  )
}

// Interpolate signed distances across a two-metre shoulder. Only the
// main beach drive is paved. The adjoining gravel path stays unpainted.
// The shader needs three metres each way for curved turns and wheel wear.
export function pavementCover(x, z, extended = false) {
  let margin
  if (west(x, z)) margin = driveMargin(uphill(x, z), across(x, z))
  else if (east(x, z)) margin = Math.max(pathMargin(x, z, roads[0], 3.45), parkingMargin(x, z))
  else margin = -3
  const cover = 0.5 + 0.5 * margin
  return extended ? Math.min(2, Math.max(-1, cover)) : clamp(cover)
}

const launchLawn = 0x7a9144, beachLawn = 0x7c9544

export function isLawn(x, z, h) {
  const color = surface(x, z, h, false)
  return color === launchLawn || color === beachLawn
}

export function surface(x, z, h, winter) {
  if (west(x, z)) {
    const u = uphill(x, z),
      r = across(x, z)
    if (driveMargin(u, r) > 0) return u < 4 ? 0x999995 : 0x77777a
    if (u > 0 && u < 160 && r > -30 && r < 16 && h > 0) return winter ? 0x98935d : launchLawn
  }
  if (east(x, z)) {
    if (sand(x, z)) return h < 0.15 ? 0xb6a384 : 0xd1bd98
    if (h <= 0) return
    if (pathMargin(x, z, roads[0], 3.45) > 0) return 0x98948a
    if (pathMargin(x, z, roads[1], 1.66) > 0) return 0x938977
    if (parkingMargin(x, z) > 0) return 0x9b978e
    if (clearing(x, z)) return winter ? 0x8b8b4e : beachLawn
  }
}
