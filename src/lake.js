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
export const depth = (x, z) => Math.max(0, -height(x, z) / 0.3048)
export const forest = (x, z) => cover[Math.floor(x / 8 + 200) + 400 * Math.floor(z / 8 + 200)] / 255
export const start = { x: -480, z: -745, yaw: 1.855 }
// A short float next to the public launch, plus a few playable private-style piers.
export const docks = [
  start,
  { x: 650, z: -160, yaw: 4.45 },
  { x: 10, z: 990, yaw: 0 },
  { x: -450, z: -190, yaw: 1.55 },
  { x: 80, z: -1000, yaw: 3.14 },
]
export const forward = (y) => [Math.sin(y), -Math.cos(y)]
export function offset(p, along, right = 0, yaw = p.yaw) {
  const [a, b] = forward(yaw)
  return { x: p.x + a * along - b * right, z: p.z + b * along + a * right }
}
export function siteDocks() {
  for (const d of docks) {
    let near = Infinity,
      site
    for (let s = -300; s <= 300; s += 0.5) {
      const p = offset(d, s),
        q = offset(d, s + 1)
      if (height(p.x, p.z) >= 0 && height(q.x, q.z) < 0 && Math.abs(s) < near) {
        site = p
        near = Math.abs(s)
      }
    }
    if (!site) throw Error('No shoreline at dock')
    Object.assign(d, site)
  }
}
export function pier(x, z) {
  return docks.find((d) => {
    const [a, b] = forward(d.yaw),
      u = x - d.x,
      v = z - d.z,
      l = u * a + v * b
    return l >= -3 && l <= 11 && Math.abs(v * a - u * b) < 1.32
  })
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
