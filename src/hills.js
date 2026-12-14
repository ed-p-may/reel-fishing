import * as T from 'three'
import { brightness, clamp, forest, height, random } from './lake.js'

export const surveyEdge = 1500, hillEdge = 1536, hillStep = 64

// Keep the existing sky colour and weather density. Add depth to the
// middle slopes, tapering back to the normal haze from across the lake.
export const hillFog = `
#include <fog_vertex>
#ifdef USE_FOG
  float valley = smoothstep(165.,680.,vFogDepth)*(1.-smoothstep(1100.,1900.,vFogDepth));
  vFogDepth += 396.*valley*smoothstep(1500.,1690.,outerRange);
#endif
`

// The old outer terrain represents mature canopy. Keep the rise beyond
// the individually drawn crowns, but meet the survey at ground level.
export function hillHeight(x, z) {
  const t = clamp((Math.max(Math.abs(x), Math.abs(z)) - 1730) / 610)
  return height(x, z) + 11 * t * t * (3 - 2 * t)
}

// Walk two concentric square boundaries in the same direction, advancing
// whichever ring reaches the next station first. Every 4 m survey edge and
// every 64 m hill edge is shared with exactly one transition triangle.
export function joinHills(pts, colors, indices, extent) {
  const len = extent * 2 / hillStep + 1
  const start = pts.length / 3
  const innerCount = 2 * surveyEdge / 4, outerCount = 2 * hillEdge / hillStep
  const stride = [1, len, -1, -len]
  const lo = (extent - hillEdge) / hillStep, hi = (extent + hillEdge) / hillStep
  const corners = [lo * len + lo, lo * len + hi, hi * len + hi, hi * len + lo]
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < innerCount; i++) {
      const s = i * 4 - surveyEdge
      const x = [s, surveyEdge, -s, -surveyEdge][side]
      const z = [-surveyEdge, s, surveyEdge, -s][side]
      pts.push(x, height(x, z), z)
      colors.push(1, 1, 1)
    }
    let i = 0, j = 0
    while (i < innerCount || j < outerCount) {
      const a = start + side * innerCount + i
      const b = corners[side] + j * stride[side]
      const wrap = (k) => k === start + 4 * innerCount ? start : k
      if ((i + 1) * outerCount <= (j + 1) * innerCount && i < innerCount) {
        indices.push(a, wrap(a + 1), b)
        i++
      } else {
        indices.push(wrap(a), b + stride[side], b)
        j++
      }
    }
  }
}

// Sample the actual diagonal of each coarse triangle for the outer trees.
function hillside(x, z) {
  const a = Math.floor(x / hillStep) * hillStep, b = Math.floor(z / hillStep) * hillStep
  const u = (x - a) / hillStep, v = (z - b) / hillStep
  const h = (i, j) => hillHeight(a + i * hillStep, b + j * hillStep)
  return u + v < 1
    ? (1 - u - v) * h(0, 0) + u * h(1, 0) + v * h(0, 1)
    : (u + v - 1) * h(1, 1) + (1 - u) * h(0, 1) + (1 - v) * h(1, 0)
}

// Fine sprays close up in a distant mip. Paint just the winter scaffold
// and its forks, using the same three forms at hedges and in stands.
export function winterCrown(kind) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  const rng = random(742 + kind)
  function limb(x, y, angle, length, depth) {
    const X = x + length * Math.sin(angle), Y = y - length * Math.cos(angle)
    ctx.strokeStyle = depth > 3 ? '#40352e' : '#5f5b54'
    ctx.lineWidth = 1.24 + depth ** 2 * 0.106
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.stroke()
    if (!depth || (depth < 3 && rng() < 0.19)) return
    const turn = rng() * 0.67 - 0.335
    limb(X, Y, angle * 0.82 + turn, length * (0.67 + rng() * 0.14), depth - 1)
    const side = rng() > 0.5 ? 1 : -1
    limb(X, Y, angle * 0.8 - side * (0.41 + 0.62 * rng()), length * 0.69, depth - 1)
  }
  limb(128, 256, 0, 74, 6)
  for (let j = 0; j < 5 + kind % 3; j++) {
    const angle = (j % 2 ? -1 : 1) * (0.49 + 0.71 * rng())
    limb(128, 203 - j * 3, angle, 26 + 20 * rng(), j % 3 ? 5 : 4)
  }
  const atlas = new T.CanvasTexture(canvas)
  atlas.colorSpace = T.SRGBColorSpace
  return { atlas, width: 1 }
}

// Composite a stand once from the six seasonal crowns. Several
// overlapping rows include a shorter, shadowed understory.
export function woodlot(shapes, kind, winter) {
  const rng = random(186 + kind)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  for (let i = 0; i < (winter ? 18 : 20); i++) {
    const x = 59 + 138 * rng()
    const pine = rng() < 0.036 + 0.32 * kind
    const tree = shapes[Math.floor(3 * rng()) + (pine ? 0 : 3)]
    const h = (i < (winter ? 9 : 6) ? 116 : 54) + 73 * rng() - 0.004 * (x - 128) ** 2
    const w = Math.min(116, tree.width * h * (winter ? 0.96 : 0.79))
    ctx.save()
    ctx.translate(x, 192)
    if (winter && !pine) ctx.transform(rng() < 0.5 ? -0.83 : 0.94, 0, rng() * 0.47 - 0.23, 1, 0, 0)
    ctx.drawImage(tree.atlas.image, -w / 2, -h, w, h)
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Leave the road and its neighboring 32 m cells clear of broad stands.
// Individual trees can occupy the verge up to the five-metre setback.
function standClearance({ map, frame }) {
  const roads = new Set(), marked = new Set()
  const key = (x, z) => Math.floor(x / 32) + 512 * Math.floor(z / 32)
  const { data, width } = map.image
  for (let j = 0; j < data.length; j++) {
    if (data[j] < 170) continue
    const x = frame.x + 2 * (j % width) + 1
    const z = frame.y + 2 * Math.floor(j / width) + 1
    if (Math.max(Math.abs(x), Math.abs(z)) < 1460) continue
    const cell = key(x, z)
    if (marked.has(cell)) continue
    marked.add(cell)
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) roads.add(cell + u + v * 512)
  }
  return (x, z) => !roads.has(key(x, z))
}

// Extend only the distant atlas batches. A separate seed keeps every
// existing tree, house and activity on its original placement sequence.
export function hillTrees(streets, occupied, grade) {
  const groves = Array.from({ length: 9 }, () => [])
  if (!streets) return groves
  const rng = random(24729), hedge = random(4388), edge = random(8392)
  const clear = standClearance(streets)
  // The road field saturates 3 m past the asphalt. Sample around
  // each trunk to keep the full five-metre verge free of stems.
  const rim = Array.from({ length: 8 }, (_, i) => [
    3.6 * Math.cos(i * Math.PI / 4), 3.6 * Math.sin(i * Math.PI / 4),
  ])
  const excluded = (x, z, d) => (d < 1580 && occupied(x, z))
    || rim.some(([u, v]) => streets.paved(x + u, z + v, 2.55))
  for (let j = 0; j < 86000; j++) {
    const d = 1451 + rng() ** 1.31 * 1680
    if (d >= surveyEdge && d < hillEdge) continue
    const a = j % 2 ? -d : d, b = d * (rng() * 2 - 1)
    const x = j % 4 < 2 ? a : b, z = j % 4 < 2 ? b : a
    const cover = d < 1595 ? forest(x, z) : clamp(1.62 - brightness(x, z))
    const grove = Math.sin(x / 49 + z / 63) * Math.cos(z / 47) + 0.56 * Math.sin(z / 18 - x / 31)
    const opening = 0.66 - 2.67 * clamp((d - 1600) / 338)
    const boundary = Math.abs(Math.sin(x * 0.017 + z * 0.028))
    const fringe = d < 1810 && boundary < 0.145
    const density = 0.019 + (fringe ? 0.72 : 0.96 * clamp(3.3 * (grove + 1.16 * (cover - 0.5) - opening)))
    if (rng() > density || excluded(x, z, d)) continue
    const h = d < surveyEdge ? grade(x, z) : hillside(x, z)
    if (d > 1560 && !fringe && clear(x, z)) {
      const hgt = 14 + rng() * 10 + 2 * grove
      const patch = Math.sin(x / 52 + Math.cos(z / 45)) * Math.cos(z / 43)
      const kind = Math.floor(2.99 * clamp(0.09 + 0.63 * patch + rng() * 0.81))
      const scale = 1.38 + 0.77 * rng()
      const light = 0.49 + 0.14 * patch + 0.13 * rng()
      const rotation = rng() * Math.PI
      if (d < 1790 && grove < -0.93 && patch < 0.3) continue
      groves[6 + kind].push([x, h - 4.3, z, hgt, rotation, scale, light])
      // Smaller, staggered groups break the cut edge at the pasture
      // and fill gaps exposed by the bare winter forks.
      if (d < 2230 && edge() < 0.49) {
        const X = x + 48 * edge() - 24, Z = z + 46 * edge() - 23
        if (clear(X, Z)) {
          const size = 11 + 12 * edge()
          groves[6 + Math.floor(edge() * 2)].push([X, hillside(X, Z) - 4.3, Z, size, edge() * Math.PI, 1.48, light])
        }
      }
      continue
    }
    const size = fringe ? 3 + 6 * rng() : (8 + 12 * rng()) * (1 + 0.14 * grove) + 2 * clamp((d - 1680) / 510)
    if (fringe) {
      // Broken hedges follow the same boundaries as the pasture tones.
      for (let k = -3; k <= 3; k++) {
        const X = x + k * 3.8 + hedge() * 5, Z = z - k * 2.3 + hedge() * 5
        const range = Math.max(Math.abs(X), Math.abs(Z))
        if (range < 1451 || (range >= surveyEdge && range < hillEdge)) continue
        if (excluded(X, Z, range) || hedge() < 0.39) continue
        const base = range < surveyEdge ? grade(X, Z) : hillside(X, Z)
        const s = 2.8 + hedge() ** 2 * 9
        groves[3 + Math.floor(3 * hedge())].push([X, base - s * 0.21, Z, s, hedge() * 3.14, 1.1 + hedge() * 0.36, 0.58 + hedge() * 0.52])
      }
    }
    // The open young pine stays among the saplings.
    const type = Math.floor(rng() * 6)
    groves[type === 1 && size > 7 ? 2 : type].push([x, h - 0.95, z, size, rng() * 3.14, 0.96 + rng() * 0.59, 0.36 + rng() * 0.48])
  }
  return groves
}

// Broad ground darkening under each grove. Four-metre samples match the
// survey spacing. No per-frame tree pass or shadow-map extension.
export function hillShade(groves, winter) {
  const n = 1600
  const data = new Uint8Array(n * n)
  groves.forEach((trees, kind) => {
    const pine = kind < 6 ? Number(kind < 3) : 0.036 + 0.32 * (kind - 6)
    const strength = winter ? 74 + 104 * pine : 178
    for (const [x, , z, h] of trees) {
      const u = x / 4 + n / 2 - 0.5, v = z / 4 + n / 2 - 0.5
      const radius = kind >= 6 ? 4.1 : 0.95 + h * 0.068
      for (let a = Math.ceil(u - radius); a <= u + radius; a++)
        for (let b = Math.ceil(v - radius); b <= v + radius; b++) {
          const weight = 1 - ((a - u) ** 2 + (b - v) ** 2) / radius ** 2
          if (weight <= 0) continue
          const i = a + b * n
          data[i] += (1 - data[i] / 255) * weight * strength
        }
    }
  })
  const map = new T.DataTexture(data, n, n, T.RedFormat)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
