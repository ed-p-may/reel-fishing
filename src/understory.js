import { walkTufts } from './pier-walk.js'
import * as T from 'three'
import { random, clamp, forest, pier } from './lake.js'
import { clearing, sand, surface, west, across, uphill } from './access.js'

// Each curved pinna carries two rows of pointed lobes. One small atlas
// supplies the fine margins and veins without a triangle for every tooth.
function fernLeaves() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const r = random(3872)
  for (let row = 0; row < 4; row++) {
    const y = 64 + 128 * row
    for (const side of [-1, 1]) {
      for (let i = 0; i < 17; i++) {
        const t = i / 17
        const x = 5 + 235 * t + 5 * r()
        const span = (31 + 27 * r()) * (1 - t ** 1.6) ** 0.64
        const tip = x + 12 + 12 * r()
        const edge = y + span * side
        const tone = 59 + r() * 22 + 7 * side
        ctx.fillStyle = 'hsl(' + (row === 3 ? 48 : 74) + ',36%,' + tone + '%)'
        ctx.beginPath()
        ctx.moveTo(x - 3, y - side * 3)
        ctx.quadraticCurveTo(x + 1, edge - 4 * side, tip, edge)
        ctx.quadraticCurveTo(tip - 1, edge - side * span * 0.74, x + 14, y)
        ctx.fill()
        ctx.strokeStyle = '#fff6acee'
        ctx.lineWidth = 2.4
        ctx.beginPath()
        ctx.moveTo(x + 7, y)
        ctx.lineTo(tip - 2, edge - 4 * side)
        ctx.stroke()
      }
    }
    ctx.fillStyle = '#e3d685'
    ctx.fillRect(0, y - 3.5, 246, 7)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = row === 3 ? '#a95217ee' : '#76422780'
    for (let i = 0; i < 48; i++) {
      ctx.beginPath()
      ctx.ellipse(255 - r() ** 2 * 144, y + r() * 60 - 30, 1 + r() * 5, 1 + r() * 2, r(), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
  }
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}

function fern() {
  const r = random(346)
  const positions = [], colors = [], uv = [], faces = []
  function vertex(p, u, v, light) {
    positions.push(...p)
    colors.push(light * 1.37, light * 1.08, light * 0.96)
    uv.push(u, v)
    return positions.length / 3 - 1
  }
  function join(i) {
    faces.push(i - 3, i - 2, i, i, i - 1, i - 3)
  }
  for (let j = 0; j < 7; j++) {
    const angle = 2.4 * j + r() * 0.48
    const dx = Math.sin(angle), dz = Math.cos(angle)
    const reach = 0.45 + j * 0.095 + r() * 0.14
    const high = 1.32 - reach * 0.66 + 0.21 * r()
    const lean = r() * 0.33 - 0.16
    const sag = 1.22 + 0.38 * reach
    const point = (t, side, lift) => {
      const s = reach * t, w = side + t * t * lean
      return [dx * s + dz * w, high * t * (2.18 - sag * t) + lift - 0.019, dz * s - dx * w]
    }
    for (let n = 0; n <= 12; n++) {
      const t = n / 12, width = 0.009 - t * 0.006
      const tone = 0.19 + t * 1.17
      vertex(point(t, -width, 0), -1, 0, tone)
      const i = vertex(point(t, width, 0), -1, 0, tone)
      if (n) join(i)
    }
    // Short curled stalks left at the base of the crown.
    for (const sign of [-1, 1]) {
      const u = 0.045 + 0.012 * ((j + (sign + 1)) % 4)
      for (const t of [0, u, u * 1.5]) {
        const w = sign * (0.014 + t * 0.31), h = -2.9 * t * t
        vertex(point(t, w - 0.011, h), -1, 0, 0.18)
        const i = vertex(point(t, w + 0.011, h), -1, 0, 0.32)
        if (t) join(i)
      }
    }
    const twist = r() * 0.6 - 0.3
    for (let k = 0; k < 24; k++) {
      const t = 0.19 + 0.033 * k + 0.026 * (r() - 0.5)
      const side = k % 2 ? -1 : 1
      const span = (r() < 0.085 ? 0.063 : 0.129 + 0.093 * r()) * Math.sin(Math.PI * (t - 0.09) * 1.04) ** 0.7
      const width = 0.048 + 0.047 * (1 - t)
      const shade = (0.68 + 0.86 * t) * (0.69 + 0.59 * r())
      const row = j > 4 && r() < 0.26 ? 0 : 1 + Math.floor(3 * r())
      const sweep = 0.077 + 0.072 * r()
      for (const u of [0, 0.54, 1]) {
        const bend = span * u * (side * twist + 0.31 - (row ? 0.52 : 0.8) * u)
        for (const edge of [-1, 1]) {
          const s = t + (sweep - t * 0.032) * u + edge * width * (0.55 - 0.19 * u * u)
          const p = point(s, side * span * u, bend + edge * u * 0.013)
          const i = vertex(p, u, (row + (edge + 1) / 2) / 4, shade * (0.64 + u * 0.68))
          if (edge === 1 && u) join(i)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Flowers share a draw call. The instance tint selects ivory or yellow,
// while the vertex colours carry the darker stems and warm pollen.
function wildflowers() {
  const pts = [], colors = [], faces = []
  const r = random(347), shape = random(761)
  function vertex(p, rgb, light) {
    pts.push(...p)
    for (const channel of rgb) colors.push(channel * light)
    return pts.length / 3 - 1
  }
  function join(i, stride) {
    faces.push(i - stride - 1, i - stride, i, i, i - 1, i - stride - 1)
  }
  const green = [0.19, 0.27, 0.064]
  for (let j = 0; j < 5; j++) {
    const a = 2.4 * j + r() * 0.6
    const dx = Math.sin(a), dz = Math.cos(a)
    const reach = 0.16 + 0.55 * r()
    const tall = 1.06 - 0.77 * reach + 0.21 * r()
    const end = reach * 0.47
    const stalk = (t) => {
      const bend = (0.55 + 0.25 * Math.sin(j * 5)) * t * (1 - t)
      return [dx * end * t - dz * bend * 0.29, (tall + 0.052) * t - 0.052, dz * end * t + dx * bend * 0.29]
    }
    for (let s = 0; s <= 6; s++) {
      const t = s / 6
      const [x, y, z] = stalk(t)
      const width = 0.0068 - 0.003 * t
      for (let k = 0; k <= 3; k++) {
        const theta = k * Math.PI * 2 / 3
        const i = vertex([x + width * Math.cos(theta), y, z + width * Math.sin(theta)], green, 0.25 + t)
        if (s && k) join(i, 4)
      }
    }
    for (let k = 0; k < 5; k++) {
      const [x, y, z] = stalk((k + 1) / 7)
      const b = a + k * 2.67, u = Math.sin(b), v = Math.cos(b)
      const length = (0.19 - 0.023 * k) * (0.82 + 0.42 * shape())
      for (const t of [0, 0.46, 1]) {
        for (const side of [-1, 0, 1]) {
          const w = side * (t === 0.46 ? 0.029 : 0.001)
          const h = y + length * t * (1.52 - t) - Math.abs(w) * 0.46
          const i = vertex([x + u * t * length - v * w, h, z + v * t * length + u * w],
            green, (0.36 + t) * (side ? 0.88 : 1.19))
          if (t && side !== -1) join(i, 3)
        }
      }
    }
    const [x, y, z] = stalk(1)
    const slope = shape() * 0.63 - 0.315
    const head = (b, u, v, h) => {
      const p = Math.cos(b) * u - Math.sin(b) * v
      const q = Math.sin(b) * u + Math.cos(b) * v
      return [x + p, y + h + slope * (p * dx + q * dz), z + q]
    }
    for (let k = 0; k < 5; k++) {
      const b = a + k * 1.257 + shape() * 0.12
      const length = 0.044 + 0.012 * shape()
      const lift = 0.012 + 0.019 * r()
      const curl = 0.004 + 0.009 * r()
      const shade = 0.83 + shape() * 0.36
      for (const t of [0, 0.39, 0.76, 0.94, 1]) {
        const w = length * (0.074 + 0.43 * Math.sin(Math.PI * t ** 1.4) ** 0.48)
        for (const side of [-1, 0, 1]) {
          const h = lift * t + curl * Math.abs(side) * Math.sin(t * Math.PI)
          const p = head(b, length * t, side * w, h)
          const i = vertex(p, [1.07, 0.98, 0.68 + t * 0.24], shade * (0.55 + t * 0.71))
          if (t && side !== -1) join(i, 3)
        }
      }
    }
    for (let layer = 0; layer < 3; layer++) {
      for (let k = 0; k <= 8; k++) {
        const b = k * Math.PI / 4
        const p = head(b, [0.011, 0.014, 0][layer], 0, [-0.007, 0.007, 0.016][layer])
        const i = vertex(p, layer ? [1.12, 0.49, 0.045] : green, 0.62 + 0.29 * layer)
        if (layer && k) join(i, 9)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Each plant is one reusable clump. Lay blades on arcs and fold leaves down
// the midrib so that backlit plants have a fine, broken silhouette.
function clump(kind, winter) {
  if (kind === 1) return fern()
  if (kind === 2) return wildflowers()
  const r = random(345 + kind)
  const pts = [],
    colors = [],
    indices = []
  function leaf(a, b, c, shade, d) {
    const i = pts.length / 3
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      pts.push(...p)
      const k = (0.22 + clamp(p[1] * 1.7) * 0.94) * shade
      colors.push(k, k, k * 0.91)
    }
    indices.push(i, i + 1, i + 2)
    if (d) indices.push(i, i + 2, i + 3)
  }
  // Thin folded leaves in small windrows between the taller plants.
  if (kind === 3) {
    for (let j = 0; j < 11; j++) {
      const x = r() * 2 - 1,
        z = r() * 0.88 - 0.44
      const a = r() * 6.28,
        dx = Math.cos(a),
        dz = Math.sin(a)
      const p = (t, w, h) => [x + t * dx - w * dz, h, z + t * dz + w * dx]
      const shade = 1.15 + r()
      for (const side of [-1, 1]) {
        leaf(
          p(-0.2, 0, 0.015),
          p(-0.03, side * 0.086, 0.13),
          p(0.23, 0, 0.052),
          shade,
          p(0, 0, 0.069),
        )
      }
    }
  } else
    for (let j = 0; j < 14; j++) {
      const a = 2.4 * j + r() * 0.6,
        dx = Math.sin(a),
        dz = Math.cos(a)
      const reach = 0.16 + 0.55 * r()
      const tall = 1.06 - 0.77 * reach + 0.21 * r()
      const point = (s, y, w) => [dx * s + dz * w, y, dz * s - dx * w]
      const w = (0.008 + 0.015 * r()) * (winter ? 0.84 : 1)
      const x = r() * 0.99
      const base = point(x, -0.09, -w)
      const mid = point(x + reach * 0.39, tall * 0.67, -w * 0.62),
        pair = point(x + reach * 0.39, tall * 0.67, w * 0.62)
      leaf(base, point(x, -0.09, w), pair, 0.86, mid)
      leaf(mid, pair, point(x + reach, tall, 0), 0.93 + r() * 0.4)
    }
  // Short, fine blades help the clumps taper into the surrounding sod.
  if (kind === 0)
    for (let j = 0; j < 19; j++) {
      const x = (r() - 0.5) * 2.5,
        z = (r() - 0.5) * 2.5
      const h = 0.13 + 0.32 * r()
      leaf(
        [x - 0.014, -0.15, z],
        [x + 0.014, -0.15, z + 0.019],
        [x + 0.21 * r(), h, z - 0.19 * r()],
        0.85 + r() * 0.27,
      )
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Populate a small moving patch, seeded by world cell so a return trip
// sees the same drifts. No allocation of blades along the entire shoreline.
export function understory(scene, month, grade, occupied, survey, worn, offRock = () => true) {
  const winter = month >= 11 || month < 4
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = survey.time
    shader.uniforms.gust = survey.wind
    shader.vertexShader =
      'uniform float breeze, gust;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 root = instanceMatrix[3].xyz;
      float fade=1.-smoothstep(19.,30.,distance(root.xz,cameraPosition.xz));
      vec3 transformed=position*fade;
      float phase=dot(root.xz,vec2(.71,1.08))+breeze*1.85;
      transformed.xz += position.yy*position.yy*vec2(.14,.07)*fade*gust*(sin(phase)+.32*sin(phase*2.34));`,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      'normal=normalize(normal*.36+mat3(viewMatrix)*vec3(0.,1.,0.));',
    )
  }
  const plants = [13200, 760, 460, 1600].map((limit, i) => {
    let material = mat
    if (i === 1 && !winter) {
      material = mat.clone()
      material.map = fernLeaves()
      material.alphaTest = 0.285
      material.onBeforeCompile = (shader) => {
        mat.onBeforeCompile(shader)
        shader.uniforms.rain = survey.rain
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          `vec2 bias = fract(root.xz * vec2(12.4,8.3)) - .5;
           transformed.y *= 1. + .48 * dot(position.xz, bias);
           transformed.xz += .32 * position.y * bias * fade;
           #include <project_vertex>`,
        )
        shader.fragmentShader = 'uniform float rain;\n' + shader.fragmentShader.replace(
          '#include <map_fragment>',
          `diffuseColor *= vMapUv.x < 0. ? vec4(1.38,1.,.68,1.) : texture2D(map,vMapUv);
           diffuseColor.rgb *= 1. - .36 * rain;`,
        ).replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
           if (vMapUv.x >= 0.) {
             float edge = 1. - abs(dot(normal,normalize(vViewPosition)));
             float thin = abs(fract(4. * vMapUv.y) - .5);
             float nearLeaf = 1. - smoothstep(2.,12.,length(vViewPosition));
             vec3 light = vec3(.38,.24,.094) * (.38 + .49*edge + thin*1.7) * (1. - rain) * nearLeaf;
             reflectedLight.indirectDiffuse += irradiance * (diffuseColor.rgb * light +
               vec3(.026,.026,.021)*rain*smoothstep(.78,.99,edge)*nearLeaf);
           }`,
        )
      }
    }
    const m = new T.InstancedMesh(clump(i, winter), material, limit)
    m.receiveShadow = true
    m.frustumCulled = false
    m.layers.set(1)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(m)
    return m
  })
  const o = new T.Object3D(),
    paint = new T.Color()
  // Cache just the active cells. On a step across a cell boundary
  // only the entering strip needs terrain, road and pier tests.
  const cache = new Map()
  const tufts = walkTufts(winter)
  function populate(u, v) {
    const group = [...(tufts.get(u + v * 1024) ?? [])]
    const r = random(Math.imul(73856093, u) ^ Math.imul(19349663, v))
    for (let i = 0; i < 75; i++) {
      const cx = (u + r()) * 8,
        cz = (v + r()) * 8
      const habitat =
        0.48 +
        0.26 * Math.sin(cx * 1.19 + cz * 0.43) +
        0.21 * Math.cos(cz * 0.95 - cx * 0.8) +
        0.22 * Math.sin(cz * 0.61 + cx * 0.36)
      const extent = 0.4 + r() * 1.32
      for (let j = 0; j < 2 + habitat * 9; j++) {
        let X = cx + extent * (r() - 0.5),
          Z = cz + extent * (r() - 0.5)
        const chance = r(),
          scale = r(),
          angle = r() * 6.28,
          shade = r()
        if (chance > habitat * 0.84 + 0.15) continue
        let h = grade(X, Z)
        if (h < 0.035 || worn(X, Z) || pier(X, Z)) continue
        const fringe = sand(X, Z) && h > 0.34 && !sand(X + 0.46, Z + 0.89)
        if (sand(X, Z) && !fringe) continue
        const lawn = clearing(X, Z)
        if (lawn && !fringe) {
          const col = surface(X, Z, h, winter)
          if (![0x98935d, 0x7a9144, 0x8b8b4e, 0x7c9544].includes(col)) continue
          if (west(X, Z) && across(X, Z) < -5 && uphill(X, Z) < 20) continue
        } else if (occupied(X, Z) && h > 1.8 && chance > 0.13) continue
        const thick = clamp(habitat + 0.17 * Math.sin(X * 3.9 + Z * 3.5))
        const cover = forest(X, Z)
        if (!fringe && chance > thick * (lawn ? 0.37 : 0.84)) continue
        const fern = !lawn && cover > 0.18 && scale > 0.893 && !winter
        const bloom = !winter && thick > 0.69 && shade > 0.952 && month > 4 && month < 10
        const kind = fern ? 1 : bloom ? 2 : 0
        const size = fringe
          ? 0.07 + scale * 0.21
          : fern
            ? 0.18 + 0.31 * shade
            : lawn
              ? 0.042 + 0.074 * scale
              : (0.052 + 0.26 * scale) * (0.3 + 1.28 * thick)
        let spread = 1.84
        // Find nearby soil without advancing the cell's random sequence.
        if (fern && !offRock(X, Z)) {
          for (let n = 0; n < 8; n++) {
            const a = angle + 2.4 * n
            const reach = size * spread + n * 0.08
            const u = X + reach * Math.cos(a), v = Z + reach * Math.sin(a)
            const y = grade(u, v)
            if (y < 0.035 || !offRock(u, v) || worn(u, v) || clearing(u, v) ||
                pier(u, v) || sand(u, v) || occupied(u, v)) continue
            X = u
            Z = v
            h = y
            spread *= 0.85
            break
          }
          if (!offRock(X, Z)) continue
        }

        const tint = winter
          ? scale > 0.64
            ? 0xc5a66c
            : 0x96815f
          : fern
            ? 0x547838
            : bloom
              ? angle > 3
                ? 0xf8df8a
                : 0xfff8dc
              : scale > 0.75
                ? 0xa6ad57
                : thick > 0.6
                  ? 0x7f923e
                  : 0x657636
        group.push({
          X,
          Z,
          h,
          kind,
          size,
          spread,
          angle,
          tint,
          brightness: (0.62 + shade * 0.55) * (lawn ? 1 : 1 - cover * 0.37),
        })
      }
    }
    const drifts = random((u * 72857) ^ (v * 253939))
    for (let i = 0; i < 31; i++) {
      const X = 8 * (u + drifts()),
        Z = 8 * (v + drifts())
      const h = grade(X, Z)
      if (h < 0.28 || clearing(X, Z) || occupied(X, Z) || pier(X, Z) || worn(X, Z)) continue
      if (drifts() > 0.28 + forest(X, Z) * 0.71) continue
      group.push({
        X,
        Z,
        h: h + 0.008,
        kind: 3,
        size: 0.116 + 0.17 * drifts(),
        angle: drifts() * 2.6,
        tint: drifts() > 0.51 ? 0xb79351 : 0x9a7544,
        brightness: 0.65 + drifts() * 0.75,
      })
    }
    return group
  }
  let last
  return ({ x, z }) => {
    const ix = Math.floor(x / 8),
      iz = Math.floor(z / 8)
    if (ix + iz * 1024 === last) return
    last = ix + iz * 1024
    for (const m of plants) m.count = 0
    const current = new Set()
    for (let u = ix - 4; u <= ix + 4; u++)
      for (let v = iz - 4; v <= iz + 4; v++) {
        const key = u + v * 1024
        if ((u - ix) ** 2 + (v - iz) ** 2 > 28) continue
        current.add(key)
        if (!cache.has(key)) cache.set(key, populate(u, v))
        for (const { X, Z, h, kind, size, angle, tint, brightness, spread = 1.84 } of cache.get(key)) {
          if ((X - ix * 8 - 4) ** 2 + (Z - iz * 8 - 4) ** 2 > 36 ** 2) continue
          const m = plants[kind]
          if (m.count === m.instanceMatrix.count) continue
          o.position.set(X, h - 0.012, Z)
          o.rotation.y = angle
          o.scale.set(size * spread, size, size * spread)
          o.updateMatrix()
          m.setMatrixAt(m.count, o.matrix)
          m.setColorAt(m.count++, paint.set(tint).multiplyScalar(brightness))
        }
      }
    for (const cell of cache.keys()) if (!current.has(cell)) cache.delete(cell)
    for (const m of plants) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
