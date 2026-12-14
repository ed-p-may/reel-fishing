import * as T from 'three'
import { random } from './lake.js'

const tau = 2 * Math.PI
const up = new T.Vector3(0, 1, 0)
const radial = (a, reach, rise) => new T.Vector3(Math.cos(a) * reach, rise, Math.sin(a) * reach)

function paint(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.lineCap = 'round'
  return ctx
}

function texture(ctx) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function line(ctx, x, y, X, Y, width, color) {
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(X, Y)
  ctx.stroke()
}

function leaf(ctx, x, y, size, angle, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, size, size * 0.52, angle, 0, tau)
  ctx.fill()
}

// The base of each twig fan sits at bottom centre. Forks bend out of the
// main axis, with gaps between the tufts and brighter new growth at the tips.
function spray(pine, winter, fall, variant, shrub = false) {
  const ctx = paint(512, 512)
  const r = random(3945 + variant)
  const hue = pine ? [110, 126, 138][variant] : fall ? [15, 32, 44][variant] : shrub ? 69 + variant * 4 : 84 + variant * 5
  function fork(x, y, a, len, n) {
    const X = x + Math.sin(a) * len,
      Y = y - Math.cos(a) * len
    if (shrub && (X < 26 || X > 486 || Y < 28 || (winter && !n && r() < 0.48))) return
    line(
      ctx,
      x,
      y,
      X,
      Y,
      (shrub && winter ? 2.6 : 1.5) + n ** 2 * 0.52,
      shrub && winter ? ['#ac9171', '#937761', '#81624c', '#6f5644', '#68503f'][n]
        : winter && !pine ? '#574f49' : n ? '#604937' : '#715039',
    )
    if (n) {
      fork(X, Y, a * 0.76 + r() * 0.54 - 0.27, len * (0.67 + r() * 0.12), n - 1)
      for (const sign of [-1, 1]) {
        const t = 0.28 + r() * 0.72
        fork(
          x + (X - x) * t,
          y + (Y - y) * t,
          a * 0.78 + sign * (0.4 + r() * 0.74),
          len * (0.53 + r() * 0.32),
          n - 1,
        )
      }
    }
    if (shrub && n < 2) {
      if (winter && r() > 0.055) return
      for (let j = 0; j < (winter ? 2 : 7); j++) {
        const b = a + (j % 2 ? -1 : 1) * (0.26 + r() * 1.48)
        const radius = 7 + r() * 9
        const t = r()
        const u = X - t * (X - x) + radius * Math.sin(b)
        const v = Y - t * (Y - y) - radius * Math.cos(b)
        if (u < radius || u > 512 - radius || v < radius || v > 512 - radius) continue
        const tone = 6 + (500 - v) * 0.059 + r() * 34
        const ink = 'hsl(' + (winter ? 28 : hue + 9 * r()) + ',29%,'
        const turn = b - Math.PI / 2
        const breadth = radius * (0.46 + r() * 0.36)
        ctx.fillStyle = ink + tone + '%)'
        ctx.beginPath()
        ctx.ellipse(u, v, radius, breadth, turn, 0, tau)
        ctx.fill()
        ctx.fillStyle = ink + (tone + 8) + '%)'
        ctx.beginPath()
        ctx.ellipse(u, v, radius, breadth * 0.89, turn, 0, Math.PI)
        ctx.fill()
        line(ctx, u, v, u - radius * Math.sin(b), v + radius * Math.cos(b), 1.4, ink + (tone + 27) + '%)')
        leaf(ctx, u + 0.35 * breadth, v - 0.22 * breadth, radius * 0.2, turn, ink + (tone - 5) + '%)')
      }
      return
    }
    if (n < 2 && (!winter || r() < 0.012)) {
      for (let j = 0; j < (winter ? 3 : 8); j++) {
        const b = r() * tau,
          d = r() * (winter ? 9 : 35)
        const lit = winter ? 18 + (500 - Y) * 0.036 + 21 * r()
          : 15 + (500 - Y) * 0.036 + 21 * r() + 7 * Math.cos(0.069 * X + 0.012 * Y)
        leaf(
          ctx,
          X + d * Math.sin(b),
          Y + d * Math.cos(b),
          winter ? 6 + r() * 11 : 6.2 + r() * 9.6,
          b,
          `hsl(${winter ? 29 : hue + r() * 14 - 7},${fall ? 65 : 39}%,${lit}%)`,
        )
      }
    }
  }
  if (pine) {
    // Separate ranks of needles along short lateral shoots. The gaps
    // between shoots must survive downsampling on the offshore view.
    function needles(x, y, a, length) {
      const dx = length * Math.sin(a), dy = -length * Math.cos(a)
      line(ctx, x, y, x + dx, y + dy, 4, '#544537')
      for (let j = 0; j < 65; j++) {
        const t = r(), u = x + t * dx, v = y + t * dy
        const b = a + (j % 2 ? -1 : 1) * (0.31 + r() * 1.17)
        const len = (12 + r() * 23) * (1.18 - 0.41 * t)
        const lit = 14 + 13 * r() + t * 14 + (448 - y) * 0.022
        line(ctx, u, v, u + len * Math.sin(b), v - len * Math.cos(b),
          1.6 + r() * 2, 'hsl(' + hue + ',27%,' + lit + '%)')
      }
    }
    line(ctx, 256, 512, 256, 50, 6, '#524238')
    needles(256, 161, 0, 122)
    for (let j = 0; j < 13; j++) {
      const y = 477 - j * 29 + r() * 12
      const side = j % 2 ? 1 : -1
      const len = (95 + 80 * r()) * (1 - j * 0.041)
      needles(256, y, side * (0.59 + r() * 0.83), len)
    }
  } else if (winter && !shrub) fork(256, 512, 0, 153, 3)
  else if (shrub) {
    for (const side of [-1, 0, 1]) fork(256, 512, side * 0.58 - 0.1 + r() * 0.2, side ? 112 : 138, 4)
  } else {
    fork(256, 512, -0.14, 152, 4)
    fork(256, 474, 0.73, 124, 3)
    fork(256, 448, -0.81, 103, 3)
  }
  return texture(ctx)
}

function batch() {
  const points = [],
    uv = [],
    colors = [],
    indices = []
  return {
    vertex(v, u, t, light) {
      points.push(v.x, v.y, v.z)
      uv.push(u, t)
      colors.push(light, light, light)
      return points.length / 3 - 1
    },
    join(i, stride) {
      indices.push(i - stride - 1, i - stride, i, i, i - 1, i - stride - 1)
    },
    geometry() {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      g.setIndex(indices)
      g.computeVertexNormals()
      return g
    },
  }
}

// Use the same branch skeleton for the walk-up models and distant silhouettes.
// The atlas is painted once in depth order, never regenerated as the camera moves.
export function crown(i, winter, fall) {
  const pine = i < 3,
    variant = i % 3
  const r = random(9045 + i)
  const bark = batch(),
    tips = batch()
  const atlas = paint(768, 768)
  const map = spray(pine, winter, fall, variant)
  const layers = []
  // Project sunlit ends and shaded undersides from the same spray texture.
  const shades = [0, 0.25, 0.52].map((shade) => {
    const stamp = paint(512, 512)
    stamp.drawImage(map.image, 0, 0)
    stamp.globalCompositeOperation = 'source-atop'
    stamp.fillStyle = 'rgba(14,22,19,' + shade + ')'
    stamp.fillRect(0, 0, 512, 512)
    return stamp.canvas
  })
  const width = pine ? 0.72 : 1.04
  const trunk = pine ? 0.21 : 0.26
  const radius = pine ? 0.009 : 0.013
  const px = (p) => 384 + (p.x * 768) / width
  const py = (p) => 768 * (1 - p.y)
  const base = new T.Vector3(0, trunk, 0)
  // Carry the root flare and bark colour into the distant silhouette.
  const grain = random(174 + i)
  const half = (radius * 768) / width
  for (let j = -9; j <= 9; j++) {
    const offset = j * half / 9
    const tone = ['#594d44', '#423937', '#73665a', '#857866'][Math.floor(4 * grain())]
    line(atlas, 384 + offset, 730, 384 + offset * 0.85, py(base), 2.3, tone)
    if (j % 3 === 0) line(atlas, 384 + offset, 722, 384 + offset * 0.9, 635 + grain() * 51, 3, '#32281f')
    line(atlas, 384 + offset, 729, 384 + offset * (2.7 + grain()), 768, 4.5, tone)
  }

  function limb(a, b, start, end, sides = 5) {
    const axis = b.clone().sub(a)
    const right = radial(Math.atan2(axis.z, axis.x) + Math.PI / 2, 1, 0)
    const outward = axis.clone().cross(right).normalize()
    for (const t of [0, 1]) {
      const size = t ? end : start
      for (let j = 0; j <= sides; j++) {
        const angle = (j / sides) * tau
        const p = (t ? b : a)
          .clone()
          .addScaledVector(right, Math.cos(angle) * size)
          .addScaledVector(outward, Math.sin(angle) * size)
        const k = bark.vertex(p, j / sides, (t * axis.length()) / (tau * start), 0.75 + 0.33 * p.y)
        if (t && j) bark.join(k, sides + 1)
      }
    }
    layers.push([
      a.z,
      () =>
        line(
          atlas,
          px(a),
          py(a),
          px(b),
          py(b),
          Math.max(1.4, ((start + end) * 768) / width),
          '#53483c',
        ),
    ])
  }

  function tuft(a, delta, size, roll, light, curve = 0) {
    // Two differently inclined, folded fans keep shoots full from below.
    const side = delta.clone().cross(up).normalize()
    const axis = delta.clone().normalize()
    for (const angle of [roll, roll + 1.21]) {
      const cross = side.clone().applyAxisAngle(axis, angle)
      const fold = axis.clone().cross(cross)
      // The heavier fan arches before the needles turn down. The smaller
      // crossing fan conceals the join without mirroring the silhouette.
      const bent = curve && angle === roll
      for (const t of bent ? [0, 0.55, 1] : [0, 1]) {
        for (const s of [-1, 0, 1]) {
          const pos = a
            .clone()
            .addScaledVector(delta, angle === roll ? t : t * 0.83 + 0.04)
            .addScaledVector(fold, angle === roll ? 0 : size * 0.056)
            .addScaledVector(cross, s * size * (0.36 + 0.2 * t))
            .addScaledVector(fold, Math.abs(s) * size * (pine ? -0.14 : -0.044))
          if (bent) pos.y += curve * size * t * (1 - t)
          if (!pine && !winter) pos.y -= Math.abs(s) * t * size * 0.064
          if (pine) {
            pos.y -= size * (angle === roll ? 0.14 : 0.06) * t * Math.abs(s)
            if (angle !== roll) pos.lerp(a, 0.13)
          }
          const k = tips.vertex(pos, (s + 1) * 0.5, t, light * (0.23 + 1.01 * t))
          if (t && s !== -1) tips.join(k, 3)
        }
      }
    }
    if (winter && !pine) {
      // Minifying whole twig clusters fills the holes between boughs.
      // Retain the fork and its leader in the distant winter silhouette.
      const b = a.clone().add(delta)
      const c = a
        .clone()
        .lerp(b, 0.55)
        .addScaledVector(side, size * 0.28)
      layers.push([
        a.z,
        () => {
          // Accumulate the many fine forks that otherwise disappear at
          // the smallest mip levels, keeping bare crowns airy.
          line(atlas, px(a), py(a), px(b), py(b), 2.4, '#564e48')
          for (let j = 1; j <= 5; j++) {
            const f = j * 0.18
            const x = px(a) * (1 - f) + px(b) * f,
              y = py(a) * (1 - f) + py(b) * f
            line(atlas, x, y, x + (j % 2 ? 1 : -1) * 28, y - 36, 1.65, '#766961')
          }
          line(atlas, (px(a) + px(b)) / 2, (py(a) + py(b)) / 2, px(c), py(c), 1.1, '#665e55')
        },
      ])
      return
    }
    layers.push([
      a.z + delta.z / 2,
      () => {
        const w = ((size * 768) / width) * (pine ? 1.05 : 1),
          h = 768 * Math.hypot(delta.x / width, delta.y)
        // Avoid stamping broad round tufts for boughs seen end-on.
        if (pine && h < w * 0.54 && a.y < 0.91) return
        atlas.save()
        atlas.translate(px(a), py(a))
        atlas.rotate(Math.atan2(delta.x / width, delta.y))
        const lit = light + delta.y * 2 + a.z * 0.41 - a.y * 0.24
        atlas.drawImage(
          shades[lit > 0.77 ? 0 : lit > 0.58 ? 1 : 2],
          -w * 0.5,
          -Math.max(w * 0.54, h * (pine ? 1.17 : 1)),
          w,
          Math.max(w * 0.54, h * (pine ? 1.17 : 1)),
        )
        atlas.restore()
      },
    ])
  }

  if (pine) {
    // Irregular whorls with a bare inner crotch and curved, upturned tips.
    // Some mature trees have shed several of their lowest tiers.
    const tiers = [14, 13, 11][variant]
    const first = trunk + [0, 0.115, 0.245][variant]
    limb(base, new T.Vector3(0, 0.96, 0), radius, 0.001, 9)
    for (let j = 0; j < tiers; j++) {
      const t = j / tiers,
        y = first + (0.96 - first) * (t + (r() - 0.5) * 0.026)
      const arms = 4 + Math.floor(r() * 4)
      const spread = (0.233 + r() * 0.078) * (1 - t) ** [0.94, 0.64, 0.33][variant]
      for (let k = 0; k < arms; k++) {
        const a = j * 2.4 + (tau * (k + r() * 0.53)) / arms
        const len = spread * (0.52 + r() * 0.5)
        const root = new T.Vector3(0, Math.max(trunk, y + r() * 0.034), 0)
        const drop = 0.25 + r() * 0.46 - 0.4 * t - variant * 0.07
        const mid = root.clone().add(radial(a, len * 0.45, -len * drop * 0.45))
        const axis = a + r() * 0.47 - 0.235
        const tip = radial(axis, len * 0.56, len * (0.17 - drop * 0.37))
        // Only the inner two-thirds need solid wood. Beyond that point
        // the painted stems continue right out to the curling ends.
        limb(root, mid, len * 0.013, len * 0.007)
        limb(mid, mid.clone().addScaledVector(tip, 0.34), len * 0.007, len * 0.002)
        const exposure = 0.1 + 0.45 * t + 0.26 * r()
        for (let q = 0; q < 4; q++) {
          const right = q % 2 ? 1 : -1
          const start = root.clone().lerp(mid, 0.37 + q * 0.205)
          const angle = a + right * (0.52 + r() * 0.94)
          const reach = len * (0.31 + r() * 0.29)
          const hang = (0.23 + 0.83 * r()) * (1 - t) + t * 0.19
          tuft(
            start,
            radial(angle, reach, -reach * hang),
            reach * (0.38 + r() * 0.26),
            right * (r() - 0.28) * 1.32,
            exposure + 0.12 * q + 0.13 * r(),
            0.47 + hang * 1.43,
          )
        }
        tuft(mid, tip, len * 0.41, r() - 0.5, 0.43 + exposure, -0.32 - drop)
      }
    }
    // Small upward-facing shoots overlap the last whorls. They also
    // keep the leader legible in the lowest mip levels of the atlas.
    for (let j = 0; j < 24; j++) {
      const t = j / 24
      const a = j * 2.4 + variant
      const start = new T.Vector3(0, 0.72 + 0.22 * t, 0)
      const len = (0.091 + 0.023 * Math.sin(a * 2.4)) * (1 - 0.62 * t)
      tuft(start, radial(a, len, len * (0.78 * t - 0.37)), len * 0.99, a, 0.87 + 0.27 * t, -0.68)
    }
    tuft(new T.Vector3(0, 0.9, 0), radial(0, 0.004, 0.1), 0.073, 0, 1.1)
  } else {
    function fork(start, angle, pitch, len, thickness, n) {
      const delta = radial(angle, len * Math.sin(pitch), len * Math.cos(pitch))
      const end = start.clone().add(delta)
      let bend
      if (n > 1) {
        bend = start.clone().lerp(end, 0.42)
        bend.add(radial(angle + 1.24, len * 0.159 * Math.sin(21 * angle), len * 0.082))
        limb(start, bend, thickness * 1.24, thickness * 0.81, 6)
        limb(bend, end, thickness * 0.81, thickness * 0.57, 6)
      } else limb(start, end, thickness, thickness * 0.57, 4)
      if (!winter && n === 1 && end.y > 0.58) {
        const side = angle + 1.1 + 0.32 * Math.sin(107 * end.y)
        tuft(start.clone().lerp(end, 0.44), radial(side, 0.097, 0.042), 0.119, side * 0.5, 0.83)
      }
      if (!n) {
        const size = (0.096 + r() * 0.051) * (winter ? 0.74 : 1)
        const light = 0.18 + 0.78 * end.y + 0.82 * r()
        tuft(
          start.clone().lerp(end, 0.24),
          delta.normalize().multiplyScalar(size).addScaledVector(up, winter ? 0 : 0.003),
          size,
          r() * 3,
          light,
        )
        return
      }
      fork(end, angle + r() - 0.5, pitch * 0.69 + r() * 0.28, len * 0.68, thickness * 0.65, n - 1)
      for (const sign of [-1, 1]) {
        const t = 0.48 + r() * 0.5
        // Both side shoots start beyond the bend at 42% of limb length.
        const joint = bend ? bend.clone().lerp(end, (t - 0.42) / 0.58) : start.clone().lerp(end, t)
        fork(
          joint,
          angle + sign * (0.55 + r() * 1.37),
          pitch * 0.51 + 0.41 + r() * 0.96,
          len * (0.57 + r() * 0.2),
          thickness * 0.51,
          n - 1,
        )
      }
    }
    const leader = base.clone().add(radial(2.4 * variant, 0.014, 0.077))
    limb(base, leader, radius, radius * 0.74, 9)
    for (let j = 0; j < 6; j++) {
      const pitch = j === 0 ? 0.26 : 0.31 + variant * 0.05 + j * 0.079 + r() * 0.21
      fork(
        base.clone().lerp(leader, [1, 0.73, 0.49, 0.96, 0.24, 0.01][j]),
        j * 2.4 + r() * 0.5,
        pitch,
        0.179 + r() * 0.029 - pitch * 0.003,
        j === 0 ? radius : radius * (0.45 + r() * 0.29),
        3,
      )
    }
  }
  for (const [, draw] of layers.sort((a, b) => a[0] - b[0])) draw()
  const shadow = atlas.createLinearGradient(0, 0, 0, 768)
  shadow.addColorStop(0, 'rgba(27,26,19,0)')
  shadow.addColorStop(0.78, 'rgba(27,26,19,0.23)')
  atlas.globalCompositeOperation = 'source-atop'
  atlas.fillStyle = shadow
  atlas.fillRect(0, 0, 768, 768)
  // Bias the normals towards the rounded crown so sun crosses the
  // individual fans continuously, with darker recesses near the leader.
  const foliage = tips.geometry()
  const { position, normal } = foliage.attributes
  const n = new T.Vector3()
  for (let j = 0; j < position.count; j++) {
    const x = position.getX(j),
      z = position.getZ(j)
    n.fromBufferAttribute(normal, j)
    if (n.y < 0) n.negate()
    n.multiplyScalar(0.28)
    n.set(n.x + 3 * x, n.y + 0.4, n.z + 3 * z).normalize()
    normal.setXYZ(j, n.x, n.y, n.z)
  }
  return {
    bark: bark.geometry(),
    tips: foliage,
    map,
    atlas: texture(atlas),
    width,
    trunk,
    radius,
  }
}

// Small shoreline objects disappear into the bank long before the
// trees do. Cull whole sections in both the main view and its reflection.
export function sectionGroups(locations) {
  const groups = new Map()
  for (const point of locations) {
    const cell = Math.floor(point[0] / 96) + Math.floor(point[2] / 96) * 64
    if (!groups.has(cell)) groups.set(cell, [])
    groups.get(cell).push(point)
  }
  return groups.values()
}

export function shoreSection(scene, group, shape, material, place) {
  if (!group.length) return
  const mesh = new T.InstancedMesh(shape, material, group.length)
  group.forEach((point, i) => place(mesh, i, point))
  mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  mesh.userData.shoreSection = true
  scene.add(mesh)
}

export function sections(scene, locations, shape, material, place) {
  for (const group of sectionGroups(locations)) shoreSection(scene, group, shape, material, place)
}

// Keep new stems out of the ledges. The neighbour search is bounded
// by the largest rock rather than the number of houses on the lake.
export function shrubClearance(rocks) {
  const cells = new Map()
  const key = (x, z) => Math.floor(x / 4) + 1024 * Math.floor(z / 4)
  for (const [x, , z, span] of rocks) {
    if (span < 0.42) continue
    const radius = span * 0.84 + 0.13
    const bounds = [x, z, radius]
    for (let i = Math.floor((x - radius) / 4); i <= (x + radius) / 4; i++)
      for (let j = Math.floor((z - radius) / 4); j <= (z + radius) / 4; j++) {
        const id = i + 1024 * j
        if (!cells.has(id)) cells.set(id, [])
        cells.get(id).push(bounds)
      }
  }
  return (x, z, scale = 1) =>
    !cells.get(key(x, z))?.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r * scale) ** 2)
}

// Share the atlas when the beach and gardens are in the same season.
const shrubMaps = new WeakMap()
function shrubMap(scene, winter) {
  const cached = shrubMaps.get(scene)
  if (cached?.winter === winter) return cached.map
  const atlas = paint(1024, 1024)
  for (let j = 0; j < 4; j++) {
    const map = spray(false, winter, false, j, true)
    atlas.drawImage(map.image, j % 2 * 512, Math.floor(j / 2) * 512)
  }
  const map = texture(atlas)
  shrubMaps.set(scene, { winter, map })
  return map
}

// A cane carries compound leaves in alternating directions. Keep the
// petiole at the bottom centre so the fold pivots around the stem.
function brambleLeaves() {
  const ctx = paint(768, 768)
  ctx.scale(1.5, 1.5)
  const r = random(881)
  function cluster(x, y, a, size, hue) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.scale(size, size)
    line(ctx, 0, 0, 0, -38, 2.2, '#776038')
    for (const k of [-2, 2, -1, 1, 0]) {
      ctx.save()
      ctx.translate(0, -21 - (Math.abs(k) === 2 ? 0 : 17))
      ctx.rotate(k * 0.87 + r() * 0.44 - 0.22)
      const length = (k === 0 ? 62 : Math.abs(k) === 1 ? 52 : 42) - r() * 9
      const tone = 26 + r() * 20
      const color = 'hsl(' + (r() < 0.09 ? 36 : hue + r() * 13) + ',31%,'
      for (const side of [-1, 1]) {
        ctx.fillStyle = color + (tone + side * 3.5) + '%)'
        ctx.beginPath()
        ctx.moveTo(0, 0)
        const width = length * (0.25 + r() * 0.13)
        for (let n = 1; n <= 18; n++) {
          const t = n / 18
          const w = width * (n % 2 ? 1 : 0.86 - (r() < 0.14 ? 0.32 : r() * 0.1)) * Math.sin(Math.PI * t ** 0.81)
          ctx.lineTo(side * w, -t * length)
        }
        ctx.fill()
        for (let i = 0; i < 5; i++) {
          const h = length * (0.15 + 0.114 * i)
          line(ctx, 0, -h, side * width * 0.67, -h - length * 0.15, 0.69, '#ece2b72b')
          leaf(ctx, side * width * r() * 0.7, -h, 1 + r() * 2.6, -side, '#3527103a')
        }
      }
      line(ctx, 0, 0, 0, -length * 0.86, 0.84, '#daca8366')
      ctx.restore()
    }
    ctx.restore()
  }
  for (let j = 0; j < 4; j++) {
    const x = 128 + j % 2 * 256, y = 256 + Math.floor(j / 2) * 256
    const hue = 68 + j * 4
    line(ctx, x, y, x, y - 157, 2.5, '#805031')
    for (let k = 0; k < 5; k++) {
      const side = k % 2 ? 1 : -1
      const v = y - 23 - k * 24
      line(ctx, x, v + 17, x + 25 * side, v, 1.9, '#836b41')
      cluster(x + 25 * side, v, side * (0.64 + r() * 0.78), 0.81 + r() * 0.27, hue)
    }
    cluster(x, y - 155, r() * 0.67 - 0.33, 0.92, hue)
  }
  return texture(ctx)
}

function brambleCanes(winter, distant = false) {
  const mesh = batch()
  const growth = random(9382), r = random(573)
  function branch(nodes, radius, light) {
    if (distant) {
      if (nodes.length === 5) return
      nodes = nodes.filter((_, i) => i % 3 === 0)
    }
    for (const [n, centre] of nodes.entries()) {
      const t = n / (nodes.length - 1)
      const dir = (nodes[n + 1] || centre).clone().sub(nodes[n - 1] || centre).normalize()
      const axis = new T.Vector3(1, 0, 0).cross(dir).normalize()
      const cross = dir.clone().cross(axis)
      const w = Math.max(0.0036, radius * (1 - 0.79 * t)) * (n === nodes.length - 1 ? 0.74 : 1)
      for (let k = 0; k <= 3; k++) {
        const p = centre.clone().addScaledVector(axis, w * Math.cos(k * tau / 3))
          .addScaledVector(cross, w * Math.sin(k * tau / 3))
        const i = mesh.vertex(p, -1, t, light * (0.14 + t * 1.93))
        if (n && k) mesh.join(i, 4)
      }
    }
  }
  for (let j = 0; j < 10; j++) {
    const a = j * 2.4 + growth() * 0.52
    const reach = 0.23 + j / 21 + growth() * 0.145
    const height = 0.95 - 0.68 * reach + growth() * 0.34
    const arc = 1.81 + reach * 1.03 + growth() * 0.16
    const steps = 18
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps
      return radial(a + 0.32 * Math.sin(3.7 * t + j),
        reach * (0.08 + t ** 1.12), height * Math.sin(arc * t) - 0.115)
    })
    branch(points, 0.009, 0.82 + growth() * 0.32)
    for (const i of [6, 11, 15]) {
      const angle = a + (growth() < 0.5 ? -1 : 1) * (0.57 + growth() * 1.71)
      const mid = points[i].clone().add(radial(angle, 0.123, 0.17 * growth()))
      const end = mid.clone().add(radial(angle + 0.54, 0.14, growth() * 0.24 - 0.08))
      const shoot = new T.QuadraticBezierCurve3(points[i], mid, end)
      branch(shoot.getPoints(4), 0.0046, 1.13)
    }
    if (winter) continue
    for (let n = 0; n < 10; n++) {
      const t = 0.13 + n * 0.081 + r() * 0.043
      const turn = a + n * 2.4 + 0.55 * r()
      const size = (0.33 + r() * 0.16) * (1.17 - 0.37 * t)
      const slope = (r() - 0.52) * 1.66
      const idx = Math.floor(steps * t)
      const centre = points[idx].clone().lerp(points[idx + 1], t * steps - idx)
      const direction = radial(turn, size * Math.cos(slope), size * Math.sin(slope))
      const tilt = r() * 0.61 - 0.31
      const light = (0.14 + t ** 1.4 * 1.29) * (0.64 + r() * 0.6)
      const curl = 0.05 + r() * 0.14
      const sides = distant ? [-1, 1] : [-1, 0, 1]
      for (const row of distant ? [0, 1] : [0, 0.53, 1]) {
        for (const side of sides) {
          const p = centre.clone().addScaledVector(direction, row)
          const bend = side * (tilt + 0.34 * row - 0.17) - 0.065 * Math.abs(side)
          p.add(radial(turn + Math.PI / 2, size * side * 0.51, size * (bend - curl * row * row)))
          const u = (n % 2 + (side + 1) / 2) / 2
          const v = (j % 2 + row) / 2
          const i = mesh.vertex(p, u, v, light * (0.59 + row * 0.6))
          if (row && side !== -1) mesh.join(i, sides.length)
        }
      }
    }
  }
  return mesh.geometry()
}

export function shrubs(scene, locations, winter, rain = { value: 0 }) {
  const r = random(9745)
  const shoots = batch()
  const bend = random(762)
  for (let j = 0; j < 9; j++) {
    const angle = j * 2.4 + bend() * 0.69
    const reach = 0.07 + 0.44 * (j / 9) + bend() * 0.13
    const height = 1.21 - reach * 0.91 + r() * 0.21 - bend() * 0.14
    // Tapered canes support the forked sprays even after leaf drop.
    const start = 0.075 + bend() * 0.16
    const foot = radial(angle, 0.027, -0.13)
    const elbow = radial(angle + 0.5 * Math.sin(j * 7), 0.053, start * height * 0.45)
    const fork = radial(angle, reach * 0.43, start * height)
    for (const [p, radius] of [[foot, 0.018], [elbow, 0.012], [fork, 0.006]]) {
      for (let k = 0; k <= 3; k++) {
        const v = p.clone().add(radial(k * tau / 3, radius, 0))
        const i = shoots.vertex(v, -1, 0, p === foot ? 0.34 : 0.86)
        if (k && p !== foot) shoots.join(i, 4)
      }
    }
    const twist = 0.31 + bend() * 0.47
    const width = 0.29 + bend() * 0.1
    for (const t of [0, 0.48, 1]) {
      const p = radial(angle, reach * (0.43 + 0.65 * Math.sin(2.04 * t)), height * (start + (1 - start) * t))
      for (const s of [-1, 0, 1]) {
        const arc = angle + Math.PI / 2 + s * 0.43 + (t - 0.52) * twist
        const side = radial(arc, s * width * (0.77 + 0.24 * Math.sin(t * Math.PI)), -0.067 * t * Math.abs(s))
        const u = (j % 2 + (s + 1) / 2) / 2
        const v = (Math.floor(j / 2) % 2 + t) / 2
        const k = shoots.vertex(p.clone().add(side), u, v, 0.13 + t * t * 1.26)
        if (t && s !== -1) shoots.join(k, 3)
      }
    }
    // Short side branches fill the lower skirt between tall canes.
    if (j < 4 || winter) continue
    const a = angle + 0.57
    const tip = radial(a, reach + 0.065, 0.37 + 0.24 * bend())
    for (const t of [0, 1]) {
      const p = t ? tip : fork
      for (const s of [-1, 0, 1]) {
        const v = p.clone().add(radial(a + Math.PI / 2 + s * 0.66, s * 0.22, s * 0.052 * t))
        const k = shoots.vertex(v, (j % 2 + (1 + s) / 2) / 2, t / 2, t ? 0.63 : 0.14)
        if (t && s !== -1) shoots.join(k, 3)
      }
    }
  }
  const mat = new T.MeshLambertMaterial({
    map: shrubMap(scene, winter),
    side: T.DoubleSide,
    vertexColors: true,
    alphaTest: 0.43,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec2 lean = fract(instanceMatrix[3].xz * vec2(17.68, 4.11)) - .5;
       transformed.xz += lean * .49 * max(0., position.y);
       transformed.y *= 1. + .62 * dot(lean, position.xz);`,
    )
    shader.fragmentShader = 'uniform float rain;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `diffuseColor *= vMapUv.x < 0. ? vec4(.15,.092,.051,1.) : texture2D(map,vMapUv);
       diffuseColor.rgb *= 1. - rain * .36;
       if (vMapUv.x >= 0.) {
         vec3 face = normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
         diffuseColor.a *= smoothstep(.045,.31,abs(dot(face,normalize(vViewPosition))));
       }`,
    ).replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
       if (vMapUv.x >= 0.) normal = normalize(normal * .62 + mat3(viewMatrix) * vec3(0., 1., 0.));`,
    ).replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
       #if NUM_DIR_LIGHTS > 0
         if (vMapUv.x >= 0.) {
           vec3 sun = directionalLights[0].direction;
           float shimmer = pow(max(0., dot(normal,normalize(sun+normalize(vViewPosition)))), 12.);
           reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb *
             (vec3(.26,.18,.082)*max(0.,-dot(sun,normal)) + (.035+.67*rain)*shimmer);
         }
       #endif
       #ifdef THICKET
         if (vMapUv.x >= 0.) {
           float rim = pow(1. - abs(dot(normal,normalize(vViewPosition))), 2.);
           vec3 sky = vec3(.71,.83,.93) * rain * smoothstep(.71,.99,rim) * .015;
           vec3 warm = vec3(.25,.151,.048) * rim * (1. - rain);
           if (!gl_FrontFacing) warm += vec3(.097,.13,.091);
           reflectedLight.indirectDiffuse += (sky + warm * diffuseColor.rgb) * irradiance;
         } else {
           float cane = vMapUv.y;
           float fleck = sin(cane*87. + 2.*sin(cane*233.));
           float grain = 1. + .19*fleck*(1.-smoothstep(.002,.036,fwidth(cane)));
           reflectedLight.indirectDiffuse *= grain;
           reflectedLight.directDiffuse *= grain;
         }
       #endif`,
    )
  }
  const obj = new T.Object3D(),
    tint = new T.Color()
  const shape = shoots.geometry()
  let canes, wild
  function plant(bushes, i, [[x, y, z, size, bramble], spin, high, wide, hue, light]) {
    obj.position.set(x, y - 0.07, z)
    obj.rotation.y = spin * tau
    obj.scale.set(size, size * (0.78 + high * 0.28), size * (0.83 + wide * 0.44))
    obj.updateMatrix()
    bushes.userData.shrub = true
    if (bramble) bushes.userData.bramble = canes
    bushes.setMatrixAt(i, obj.matrix)
    tint
      .set([0xffddac, 0xd5ddd2, 0xbac3b2, 0xece9cb][Math.floor(hue * 4)])
      .multiplyScalar(0.52 + light * 0.65)
    bushes.setColorAt(i, tint)
  }
  for (const group of sectionGroups(locations)) {
    // Sample in the original order so a wild patch never reshuffles its neighbours.
    const garden = [], thicket = []
    for (const p of group) {
      const bed = p[4] ? thicket : garden
      bed.push([p, r(), r(), r(), r(), r()])
    }
    shoreSection(scene, garden, shape, mat, plant)
    if (!thicket.length) continue
    if (!wild) {
      canes = { near: brambleCanes(winter), far: brambleCanes(winter, true) }
      wild = mat.clone()
      wild.onBeforeCompile = mat.onBeforeCompile
      wild.defines = { ...mat.defines, THICKET: 1 }
      wild.alphaTest = 0.27
      if (!winter) wild.map = brambleLeaves()
    }
    shoreSection(scene, thicket, canes.near, wild, plant)
  }
}
