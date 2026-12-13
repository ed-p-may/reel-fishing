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
  const hue = pine ? [112, 132, 148][variant] : fall ? [15, 32, 44][variant] : 79 + variant * 9
  function fork(x, y, a, len, n) {
    const X = x + Math.sin(a) * len,
      Y = y - Math.cos(a) * len
    line(
      ctx,
      x,
      y,
      X,
      Y,
      1.5 + n ** 2 * 0.52,
      winter && !pine ? '#574f49' : n ? '#604937' : '#715039',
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
    if (pine && n < 2) {
      for (let i = 0; i < 37; i++) {
        const t = r(),
          u = x + (X - x) * t,
          v = y + (Y - y) * t
        const b = a + (r() - 0.5) * 2.9,
          d = 6 + r() * 24
        const lit = 11 + 16 * t + 18 * r() + (430 - v) * 0.036
        line(
          ctx,
          u,
          v,
          u + d * Math.sin(b),
          v - d * Math.cos(b),
          1.05 + r() * 2.4,
          `hsl(${hue + r() * 15 - 10},26%,${lit}%)`,
        )
      }
    } else if (!pine && n < 2 && (!winter || r() < (shrub ? 0.27 : 0.012))) {
      for (let j = 0; j < (winter ? 3 : 14); j++) {
        const b = r() * tau,
          d = r() * (winter ? 9 : 35)
        const lit = 18 + (500 - Y) * 0.036 + 21 * r()
        leaf(
          ctx,
          X + d * Math.sin(b),
          Y + d * Math.cos(b),
          6 + r() * 11,
          b,
          `hsl(${winter ? 29 : hue + r() * 14 - 7},${fall ? 65 : 39}%,${lit}%)`,
        )
      }
    }
  }
  if (winter && !pine && !shrub) fork(256, 512, 0, 153, 3)
  else for (const side of [-1, 0, 1]) fork(256, 512, side * 0.58, side ? 108 : 133, 4)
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
  const shades = [0.07, 0.26, 0.46].map((shade) => {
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
  const foot = new T.Vector3()
  const base = new T.Vector3(0, trunk, 0)
  line(atlas, px(foot), py(foot), px(base), py(base), (2 * radius * 768) / width, '#564b3f')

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
            .addScaledVector(delta, t)
            .addScaledVector(cross, s * size * (0.36 + 0.2 * t))
            .addScaledVector(fold, Math.abs(s) * size * -0.14)
          if (bent) pos.y += curve * size * t * (1 - t)
          if (pine) {
            pos.y -= size * (angle === roll ? 0.14 : 0.06) * t * Math.abs(s)
            if (angle !== roll) pos.lerp(a, 0.8)
          }
          const k = tips.vertex(pos, (s + 1) * 0.5, t, light * (0.32 + 0.78 * t))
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
        const w = ((size * 768) / width) * (pine ? 0.42 : 1),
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
          -Math.max(w * 0.54, h * (pine ? 1.08 : 1)),
          w,
          Math.max(w * 0.54, h * (pine ? 1.08 : 1)),
        )
        atlas.restore()
      },
    ])
  }

  if (pine) {
    // Irregular whorls with a bare inner crotch and curved, upturned tips.
    // Some mature trees have shed several of their lowest tiers.
    const tiers = [13, 12, 10][variant]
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
        const drop = 0.19 + r() * 0.38 - 0.45 * t - variant * 0.07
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
          const start = root.clone().lerp(mid, 0.48 + q * 0.17)
          const angle = a + right * (0.52 + r() * 0.94)
          const reach = len * (0.26 + r() * 0.23)
          const hang = (0.22 + 0.69 * r()) * (1 - t) - t * 0.14
          tuft(
            start,
            radial(angle, reach, -reach * hang),
            reach * (0.69 + r() * 0.36),
            right * (r() - 0.28) * 1.32,
            exposure + 0.12 * q + 0.13 * r(),
            0.35 + hang * 0.57,
          )
        }
        tuft(mid, tip, len * 0.45, r() - 0.5, 0.69 + exposure, -0.32 - drop)
      }
    }
    tuft(new T.Vector3(0, 0.9, 0), radial(0, 0.004, 0.1), 0.073, 0, 1.1)
  } else {
    function fork(start, angle, pitch, len, thickness, n) {
      const delta = radial(angle, len * Math.sin(pitch), len * Math.cos(pitch))
      const end = start.clone().add(delta)
      limb(start, end, thickness, thickness * 0.57, n > 1 ? 8 : 4)
      if (!n) {
        const size = (0.123 + r() * 0.063) * (winter ? 0.74 : 1)
        const light = 0.39 + 0.66 * end.y + 0.14 * r()
        tuft(
          start.clone().lerp(end, 0.45),
          delta.normalize().multiplyScalar(size),
          size,
          r() * 3,
          light,
        )
        return
      }
      fork(end, angle + r() - 0.5, pitch * 0.75 + r() * 0.23, len * 0.73, thickness * 0.65, n - 1)
      for (const sign of [-1, 1]) {
        fork(
          start.clone().lerp(end, 0.48 + r() * 0.5),
          angle + sign * (0.55 + r() * 1.37),
          pitch * 0.53 + 0.34 + r() * 0.82,
          len * (0.57 + r() * 0.2),
          thickness * 0.51,
          n - 1,
        )
      }
    }
    for (let j = 0; j < 7; j++) {
      const pitch = j === 0 ? 0.06 : 0.32 + variant * 0.065 + j * 0.093 + r() * 0.22
      fork(
        base,
        j * 2.4 + r() * 0.5,
        pitch,
        0.212 + r() * 0.028 - pitch * 0.033,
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
export function sections(scene, locations, shape, material, place) {
  const groups = new Map()
  for (const point of locations) {
    const cell = Math.floor(point[0] / 96) + Math.floor(point[2] / 96) * 64
    if (!groups.has(cell)) groups.set(cell, [])
    groups.get(cell).push(point)
  }
  for (const group of groups.values()) {
    const mesh = new T.InstancedMesh(shape, material, group.length)
    group.forEach((point, i) => place(mesh, i, point))
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    mesh.userData.shoreSection = true
    scene.add(mesh)
  }
}

// A compact rosette of bent stems reads in the round at walking height.
export function shrubs(scene, locations, winter) {
  const r = random(9745)
  const shoots = batch()
  for (let j = 0; j < 9; j++) {
    const angle = j * 2.4
    const reach = 0.12 + 0.43 * (j / 9)
    const height = 1.14 - reach * 0.84 + r() * 0.18
    for (const t of [0, 0.5, 1]) {
      const p = radial(angle, reach * (1 - (1 - t) ** 2), t * height)
      for (const s of [-1, 0, 1]) {
        const side = radial(angle + Math.PI / 2, s * (0.28 + 0.1 * t), -0.07 * Math.abs(s))
        const k = shoots.vertex(p.clone().add(side), (s + 1) / 2, t, 0.41 + t * 0.69)
        if (t && s !== -1) shoots.join(k, 3)
      }
    }
  }
  const mat = new T.MeshLambertMaterial({
    map: spray(false, winter, false, 0, true),
    side: T.DoubleSide,
    vertexColors: true,
    alphaTest: 0.29,
    alphaToCoverage: true,
  })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
       normal = normalize(normal * .48 + mat3(viewMatrix) * vec3(0., 1., 0.));`,
    )
  }
  const obj = new T.Object3D(),
    tint = new T.Color()
  sections(scene, locations, shoots.geometry(), mat, (bushes, i, [x, y, z, size]) => {
    obj.position.set(x, y - 0.07, z)
    obj.rotation.y = r() * tau
    obj.scale.set(size, size * (0.78 + r() * 0.28), size * (0.83 + r() * 0.44))
    obj.updateMatrix()
    bushes.setMatrixAt(i, obj.matrix)
    tint
      .set([0xffcf86, 0xbbdfc7, 0x9db6ab, 0xdef5d1][Math.floor(r() * 4)])
      .multiplyScalar(0.52 + r() * 0.65)
    bushes.setColorAt(i, tint)
  })
}
