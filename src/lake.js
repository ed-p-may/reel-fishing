import { accessHeight } from './access.js'
import gis from '../data/gis.json' with { type: 'json' }
export { gis }
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b))
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
let bowl, hills, cover, sentinel
export function initLake(buf) {
  bowl = new Int16Array(buf, 0, 1501 ** 2)
  hills = new Int16Array(buf, bowl.byteLength, 501 ** 2)
  cover = new Uint8Array(buf, bowl.byteLength + hills.byteLength, 400 ** 2)
  sentinel = new Uint8Array(buf, cover.byteOffset + cover.byteLength)
}
export function height(x, z) {
  const far = Math.max(Math.abs(x), Math.abs(z)) >= 1500
  const a = far ? hills : bowl,
    n = far ? 501 : 1501,
    step = far ? 32 : 2
  const u = clamp(x / step + (n - 1) / 2, 0, n - 1.001),
    v = clamp(z / step + (n - 1) / 2, 0, n - 1.001)
  const i = Math.floor(u) + Math.floor(v) * n,
    s = u % 1,
    t = v % 1
  return accessHeight(
    x,
    z,
    ((a[i] * (1 - s) + a[i + 1] * s) * (1 - t) + (a[i + n] * (1 - s) + a[i + n + 1] * s) * t) /
      (far ? 10 : 100),
  )
}
// Rendered triangles inside the two half-metre access patches, away from
// the two-metre perimeter blend. Use for detail contact, never for depth.
export function patchHeight(x, z) {
  const a = Math.floor(x * 2) / 2, b = Math.floor(z * 2) / 2
  const i = (x - a) * 2, j = (z - b) * 2
  return i + j < 1
    ? height(a, b) * (1 - i - j) + height(a + 0.5, b) * i + height(a, b + 0.5) * j
    : height(a + 0.5, b + 0.5) * (i + j - 1) + height(a + 0.5, b) * (1 - j) + height(a, b + 0.5) * (1 - i)
}

export const depth = (x, z) => Math.max(0, -height(x, z) / 0.3048)
export const forest = (x, z) => cover[Math.floor(x / 8 + 200) + 400 * Math.floor(z / 8 + 200)] / 255
export const start = { x: -480, z: -745, yaw: 1.855 }
// The public launch and four established piers have planted clearings.
export const woodedDocks = [
  start,
  { x: 650, z: -160, yaw: 4.45 },
  { x: 10, z: 990, yaw: 0 },
  { x: -450, z: -190, yaw: 1.55 },
  { x: 80, z: -1000, yaw: 3.14 },
]
export const docks = [
  ...woodedDocks,
  // Clockwise from the north shore. Gameplay sites within 65 m of mapped
  // homes, selected between existing trees with launch lanes on both sides.
  { x: 150, z: -846, yaw: -2.44 },
  { x: 579, z: -512, yaw: -2.16 },
  { x: 629, z: -383, yaw: -2.01 },
  { x: 647, z: -303, yaw: -1.96 },
  { x: 485, z: 14, yaw: -0.66 },
  { x: 425, z: 57, yaw: -0.53 },
  { x: 332, z: 86, yaw: -0.15 },
  { x: 220, z: 179, yaw: -1.19 },
  { x: 190, z: 268, yaw: -1.4 },
  { x: 181, z: 410, yaw: -1.46 },
  { x: 175, z: 515, yaw: -1.52 },
  { x: 170, z: 586, yaw: -1.6 },
  { x: 127, z: 689, yaw: -1.15 },
  { x: 92, z: 800, yaw: -1.4 },
  { x: -50, z: 984, yaw: -0.17 },
  { x: -262, z: 974, yaw: -0.46 },
  { x: -336, z: 994, yaw: 0.4 },
  { x: -358, z: 883, yaw: 1.27 },
  { x: -437, z: 927, yaw: 0.8 },
  { x: -508, z: 885, yaw: 0.27 },
  { x: -618, z: 877, yaw: 0.33 },
  { x: -703, z: 843, yaw: 2.32 },
  { x: -571, z: 812, yaw: 2.56 },
  { x: -531, z: 740, yaw: 2.02 },
  { x: -521, z: 634, yaw: 1.78 },
  { x: -511, z: 536, yaw: 1.89 },
  { x: -445, z: 358, yaw: 1.79 },
  { x: -450, z: 270, yaw: 1.79 },
  { x: -438, z: 186, yaw: 1.52 },
  { x: -436, z: 81, yaw: 1.49 },
  { x: -446, z: -67, yaw: 1.6 },
  { x: -447, z: -250, yaw: 1.38 },
  { x: -463, z: -347, yaw: 1.36 },
  { x: -483, z: -429, yaw: 1.36 },
  { x: -513, z: -584, yaw: 1.24 },
  { x: -509, z: -683, yaw: 1.89 },
  { x: -420, z: -803, yaw: 2.46 },
  { x: -323, z: -900, yaw: 2.24 },
]
export const forward = (y) => [Math.sin(y), -Math.cos(y)]
export function offset(p, along, right = 0, yaw = p.yaw) {
  const [a, b] = forward(yaw)
  return { x: p.x + a * along - b * right, z: p.z + b * along + a * right }
}
export function siteDocks() {
  for (const d of docks) {
    let site
    // Search closest first. Most seeds are already within a metre of shore.
    for (let distance = 0; !site && distance <= 300; distance += 0.5) {
      for (const s of [-distance, distance]) {
        const p = offset(d, s),
          q = offset(d, s + 1)
        if (height(p.x, p.z) >= 0 && height(q.x, q.z) < 0) {
          site = p
          break
        }
      }
    }
    if (!site) throw Error('No shoreline at dock')
    Object.assign(d, site)
  }
}
export function pier(x, z) {
  for (const d of docks) {
    const u = x - d.x,
      v = z - d.z
    if (Math.abs(u) > 12 || Math.abs(v) > 12) continue
    const [a, b] = forward(d.yaw),
      l = u * a + v * b
    if (l >= -3 && l <= 11 && Math.abs(v * a - u * b) < 1.32) return d
  }
}

export function brightness(x, z) {
  const value =
    sentinel[
      clamp(Math.floor(x / 32 + 250), 0, 499) + 500 * clamp(Math.floor(z / 32 + 250), 0, 499)
    ]
  return clamp(value / 51, 0.63, 1.55)
}

// Two channels preserve centimetres under bilinear filtering, including byte carries.
export function depthPixels() {
  const data = new Uint8Array(bowl.length * 2)
  for (let i = 0; i < bowl.length; i++) {
    const cm = Math.max(0, -bowl[i])
    data[2 * i] = cm >> 8
    data[2 * i + 1] = cm & 255
  }
  return data
}
