import * as T from 'three'
import { shrubs } from './woodland.js'
import { bathhouse } from './access.js'
import { clamp, gis, height, random } from './lake.js'

const tint = (hex, k = 1) => new T.Color(hex).multiplyScalar(k)
const solid = 0,
  clapboard = 1,
  stone = 2,
  shingles = 3,
  glass = 4,
  shakes = 5

export function cottages(scene, shade, day, maps, grade, rng, month) {
  const entries = [],
    beds = [],
    planting = random(2731)
  const pick = (a) => a[Math.floor(rng() * a.length)]
  const cells = new Map()
  const lamps = random(974)
  // Local X is the ridge; keep each mapped footprint and orientation.
  gis.houses.forEach(([x, z, w, l, a]) => {
    if (bathhouse(x, z)) return
    if (l > w) {
      ;[w, l] = [l, w]
      a += Math.PI / 2
    }
    const neighbor = Math.abs(x - 50.51) < 0.2 && Math.abs(z - 996.3) < 0.2
    const y = height(x, z),
      h = rng() < 0.55 || neighbor ? 3.6 : 6.55,
      e = w / 2,
      d = l / 2,
      rise = Math.min(4, d * (0.48 + rng() * 0.47)),
      siding = tint(
        neighbor ? 0x76695e : pick([0xded0ba, 0xc9b596, 0x954f41, 0xa7acac, 0x817361, 0x65716a]),
      ),
      roof = tint(pick([0x797779, 0x887d7b, 0x717c7f])),
      trim = tint(0xe8dfcd),
      c = Math.cos(a),
      sn = Math.sin(a)
    // Sample the terrain cells under the entire rotated footprint, including
    // all four vertices of each intersecting cell. Carry masonry past grade.
    const radius = Math.hypot(d, e) + 6
    let bottom = -0.55
    for (let X = Math.ceil((x - radius) / 4) * 4; X <= x + radius; X += 4)
      for (let Z = Math.ceil((z - radius) / 4) * 4; Z <= z + radius; Z += 4) {
        const distance = Math.max(
          Math.abs(c * (X - x) + sn * (Z - z)) - e,
          Math.abs(c * (Z - z) - sn * (X - x)) - d,
        )
        if (distance > 6) continue
        bottom = Math.min(bottom, height(X, Z) - y - 0.28)
        if (Math.max(Math.abs(X), Math.abs(Z)) >= 1500) continue
        const i = (X + 1500) / 4 + ((Z + 1500) / 4) * 751,
          k = 0.45 + 0.55 * clamp(distance / 5)
        shade[i] *= k
      }
    const occupied = lamps() < 0.47
    const cell = Math.floor(x / 300) + Math.floor(z / 300) * 32
    if (!cells.has(cell)) cells.set(cell, { walls: [], paint: [], details: [], faces: [] })
    const { walls, paint, details, faces } = cells.get(cell)

    function ground(u, b) {
      return grade(x + c * u - sn * b, z + sn * u + c * b) - y
    }
    // Local UV in metres except for normalized window coordinates. Store
    // clearance at the vertices so contact shading follows the hillside.
    let shelter = 1
    function face(col, kind, verts, uv, light = 0) {
      const i = walls.length / 3
      for (let j = 0; j < verts.length; j++) {
        const [u, v, b] = verts[j]
        walls.push(x + c * u - sn * b, y + v, z + sn * u + c * b)
        const ao = shelter * (v === h && (kind === clapboard || kind === shakes) ? 0.32 : 1)
        paint.push(col.r * ao, col.g * ao, col.b * ao)
        const base = kind === stone || kind === clapboard || kind === shakes
        details.push(
          uv ? uv[j][0] : u + b,
          uv ? uv[j][1] : v,
          kind,
          base ? v - ground(u, b) : light,
        )
      }
      faces.push(i, i + 1, i + 2)
      if (verts.length === 4) faces.push(i, i + 2, i + 3)
    }
    const detail = y < 18,
      wood = tint(0x72503a),
      masonry = tint(0xe3e6e6),
      shadeTrim = trim.clone().multiplyScalar(0.54),
      accent = tint([0x293c38, 0x3a4852, 0x73382a][Math.floor(Math.abs(x)) % 3]),
      sidingType = Math.cos(z) > 0.3 ? shakes : clapboard,
      lower = siding.clone().multiplyScalar(0.66)
    const elevations = []
    for (const side of [-1, 1]) {
      for (const gable of [false, true]) {
        const depth = gable ? e : d,
          pt = (u, v, b = 0) => (gable ? [side * (depth + b), v, u] : [u, v, side * (depth + b)])
        function land(u, b) {
          const [p, , q] = pt(u, 0, b)
          return ground(p, q)
        }
        elevations.push({ gable, pt, land, length: gable ? d : e })
      }
    }
    // Look past the immediate bank to find the lake side even on a flat lot.
    const front = elevations.reduce((p, q) => (q.land(0, 32) < p.land(0, 32) ? q : p))
    for (const facade of elevations) {
      const { gable, pt, land, length } = facade
      const lake = front === facade
      function rect(col, left, low, right, high, gap = 0, kind = solid) {
        face(col, kind, [
          pt(left, low, gap),
          pt(right, low, gap),
          pt(right, high, gap),
          pt(left, high, gap),
        ])
      }
      function box(col, u, v, b, w, h, l, kind = solid) {
        const left = u - w / 2,
          right = u + w / 2,
          top = v + h
        for (const t of [b, b + l]) rect(col, left, v, right, top, t, kind)
        for (const t of [left, right])
          face(col, kind, [pt(t, v, b), pt(t, v, b + l), pt(t, top, b + l), pt(t, top, b)])
        face(col, solid, [
          pt(left, top, b),
          pt(right, top, b),
          pt(right, top, b + l),
          pt(left, top, b + l),
        ])
      }
      // A lean-to roof, also used for each half of the main roof.
      function slope(u, span, peak, tail, start, end) {
        const a = pt(u - span, peak, start),
          b = pt(u + span, peak, start),
          c = pt(u + span, tail, end),
          f = pt(u - span, tail, end),
          run = Math.hypot(end - start, peak - tail)
        face(
          roof,
          shingles,
          [a, b, c, f],
          [
            [0, run],
            [2 * span, run],
            [2 * span, 0],
            [0, 0],
          ],
        )
        const down = ([x, y, z]) => [x, y - 0.17, z]
        for (const [p, q] of [
          [a, f],
          [b, c],
          [c, f],
        ])
          face(trim, solid, [p, q, down(q), down(p)])
        face(shadeTrim, solid, [a, b, c, f].map(down))
      }
      function window(u, base, top, width, b, door = false) {
        const half = width / 2
        rect(trim, u - half - 0.096, base - 0.08, u + half + 0.096, top + 0.1, b + 0.105)
        const light = occupied && lamps() < 0.49 ? 0.42 + lamps() * 0.72 : 0
        if (door) {
          rect(accent, u - half, base, u + half, top, b + 0.125)
          rect(wood, u - half + 0.1, base + 0.12, u + half - 0.1, base + 0.8, b + 0.14)
          base += 0.94
          b += 0.035
        }
        function corners(gap, inset) {
          return [
            pt(u - half + inset, base + inset, b + gap),
            pt(u + half - inset, base + inset, b + gap),
            pt(u + half - inset, top - inset, b + gap),
            pt(u - half + inset, top - inset, b + gap),
          ]
        }
        const pane = corners(0.115, 0.06)
        const reflection = 0.62 + 0.25 * Math.cos(u * 1.67 + base + x)
        face(
          trim,
          glass,
          pane,
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
          light || -reflection,
        )
        if (!detail) return
        const frame = corners(0.19, 0)
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4
          face(j === 0 ? trim : shadeTrim, solid, [frame[j], frame[k], pane[k], pane[j]])
        }
        if (!door) box(trim, u, base - 0.085, b, width + 0.32, 0.075, 0.24)
      }

      if (gable) {
        face(siding, sidingType, [pt(-d, h), pt(d, h), pt(0, h + rise)])
        if (rise > 1.85) window(0, h + 0.23, h + Math.min(1.39, rise * 0.62), 0.83, 0)
      } else {
        slope(0, e + 0.57, h + rise, h - (0.62 * rise) / d, -d, 0.62)
        if (facade === elevations[0] && w > 7 && Math.sin(x) > 0.03) {
          box(tint(0x854f3e), -e * 0.57, h, -d * 0.72, 0.79, rise + 0.8, 0.66)
          box(shadeTrim, -e * 0.57, h + rise + 0.8, -d * 0.72 - 0.08, 0.96, 0.15, 0.82)
        }
      }
      // Keep a central entry bay under the porch even when the quieter
      // elevations need an even number of windows.
      const count = lake
        ? Math.min(9, 2 * Math.floor(length / 2.9) + 1)
        : Math.max(1, Math.min(9, Math.floor((2 * length) / 2.9)))
      const center = Math.floor(count / 2),
        bay = (2 * length) / count
      const axis = (k) => -length + (k + 0.5) * bay
      const entrance = axis(center)
      const walkout = detail && land(entrance, 0) < -2.45
      const porch = detail && lake && length > 1.8 && land(entrance, 1.25) < 0.42
      const level = walkout ? -2.55 : 0.39
      const span = Math.min(length - Math.abs(entrance) - 0.1, walkout ? 5.2 : 3.9)
      const cover = walkout || h > 5 || Math.sin(x) > -0.3
      for (let k = 0; k < count; k++) {
        const u = axis(k),
          left = u - bay / 2,
          right = u + bay / 2
        const ground = land(u, 0)
        const underRoof = cover && porch && Math.abs(u - entrance) <= span + 0.2
        shelter = underRoof ? 0.38 : 1
        const base = detail && ground < -1.78 ? -2.55 : 0.35
        rect(masonry, left, bottom, right, base, 0, stone)
        if (base < 0) {
          rect(lower, left, base, right, 0.35, 0, shakes)
          const door = porch && walkout && k === center
          if (ground < -2.05)
            window(u, door ? level : -1.9, -0.24, door ? 1.1 : Math.min(1.82, bay - 0.6), 0, door)
        }
        shelter = underRoof && !walkout ? 0.55 : 1
        const split = h - 1.15
        rect(siding, left, 0.35, right, split, 0, sidingType)
        shelter = 1
        rect(siding, left, split, right, h, 0, sidingType)
        rect(shadeTrim, left, 0.28, right, 0.41, 0.035)
        for (let t = 2.75; t < h; t += 2.95) {
          shelter = underRoof && !walkout && t === 2.75 ? 0.48 : 1
          const door = porch && !walkout && k === center && t === 2.75
          if (ground > t - 0.95) continue
          const wide = lake && !door && bay > 2.85 && Math.sin(z) < 0.32
          window(u, door ? 0.4 : t - 1.62, t, wide ? 1.94 : 1.06, 0, door)
          if (!wide && !door && detail && bay > 2.51 && Math.sin(x * 12) < 0.45) {
            for (const dir of [-1, 1]) {
              const a = u + dir * 0.83
              rect(accent, a - 0.165, t - 1.7, a + 0.165, t + 0.1, 0.07)
            }
          }
        }
      }
      shelter = 1
      for (const edge of [-length, length - 0.14]) rect(trim, edge, 0.35, edge + 0.14, h, 0.025)
      rect(shadeTrim, -length, h - 0.21, length, h, 0.03)

      if (detail && !gable && rise > 2.55 && count >= 3 && Math.cos(x) < 0.4) {
        // A pair of dormers, each tucked into the slope at the cheeks.
        const offset = -d * 0.18,
          ridge = h + rise * 0.18,
          head = ridge + 1.54
        for (const u of [-e * 0.48, e * 0.48]) {
          rect(siding, u - 0.96, ridge - 0.01, u + 0.96, head, offset, sidingType)
          window(u, ridge + 0.14, head - 0.19, 1.1, offset)
          const back = (-d * (head - h + 0.37)) / rise
          for (const j of [-1, 1]) {
            const t = u + j * 0.96
            face(siding, sidingType, [
              pt(t, ridge, offset),
              pt(t, head, offset),
              pt(t, head + 0.37, back),
            ])
          }
          slope(u, 1.16, head + 0.37, head, back, offset + 0.23)
        }
      }
      if (!porch) continue
      // Short stairs face the lake. On a steep bank, instead descend
      // along the contour at the end of the veranda that reaches land first.
      const depth = walkout ? 1.57 : 2.12,
        nosing = depth + 0.15
      let steps = 1
      while (steps <= 10 && level - steps * 0.18 > land(entrance, nosing + steps * 0.3)) steps++
      const stair = steps <= 10
      const curb = level - 0.21
      let sideExit = 0,
        treads = 0
      if (!stair) {
        for (let n = 1; !sideExit && n <= 19; n++) {
          for (const j of [-1, 1]) {
            const end = entrance + j * (span + 0.29 * n)
            const ground = land(end, depth - 0.73)
            if (ground + y < 0.35 || level - n * 0.185 > ground) continue
            if (level - n * 0.185 < ground - 0.29) continue
            sideExit = j
            treads = n
            break
          }
        }
      }
      if (stair || sideExit) {
        const side = sideExit * (span + Math.max(3.32, treads * 0.29 + 0.62))
        const [u, , b] = pt(entrance + side, 0, depth + (stair ? steps * 0.3 + 0.4 : 1.32))
        entries.push({ x: x + c * u - sn * b, z: z + sn * u + c * b })
      }
      // Step the fieldstone skirt and planted retaining courses down to
      // grade. Keep the waterline and the terrain under the player intact.
      if (!stair || walkout || steps > 6) {
        const segments = Math.ceil(span / 1.15)
        const width = span / segments
        for (const j of [-1, 1]) {
          for (let n = 0; n < segments; n++) {
            const u = entrance + j * (n + 0.5) * width
            const toe = Math.min(land(u - width / 2, depth), land(u + width / 2, depth))
            const base = Math.min(curb - 0.1, toe - 0.64)
            shelter = 0.66
            box(masonry, u, base, 0, width, curb - base, depth - 0.19, stone)
            shelter = 1
          }
          // Return the stone apron into the hill on the sheltered
          // side, leaving veranda stair landings unobstructed.
          if (j !== sideExit) {
            const u = j * (length + 0.21)
            for (let k = 0; k < 4; k++) {
              const b = depth - 1.35 * k,
                toe = land(u, b)
              const top = Math.min(0.24, toe + 0.84)
              if (toe + y < 0.4 || top - toe < 0.15) continue
              box(masonry, u, toe - 0.78, b - 1.35, 0.42, top - toe + 0.78, 1.38, stone)
              box(tint(0x98887a), u, top, b - 1.36, 0.53, 0.095, 1.4)
            }
          }
          const start = stair ? 1.1 : 0
          const extent = Math.min(length + 0.76, span + 2.2)
          const pieces = Math.ceil((extent - start) / 2.45)
          const run = (extent - start) / pieces
          for (let n = 0; n < pieces; n++) {
            const u = entrance + j * (start + run * (n + 0.5))
            const tiers = level - land(u, depth) > 1.25 ? 2 : 1
            for (let tier = 0; tier < tiers; tier++) {
              const back = depth + tier * 1.34
              const face = back + 1.34
              const ground = land(u, face)
              const cap = Math.min(level - 0.39, ground + 0.78 + planting() * 0.28)
              if (ground + y < 0.24 || cap < ground + 0.26) break
              const foot = Math.min(ground, land(u - run / 2, face), land(u + run / 2, face)) - 0.47
              box(masonry, u, foot, back - 0.18, run, cap - foot, 1.52, stone)
              box(tint(0x524131), u, cap, back - 0.18, run, 0.03, 1.23)
              box(tint(0x938574), u, cap, face - 0.32, run, 0.11, 0.39)
              const size = 0.59 + planting() * 0.84
              for (let i = 0; i < 3; i++) {
                const a = u + ((i - 1) * 0.33 + planting() * 0.12) * run
                const b = back + 0.2 + planting() * 0.68
                const [p, v, q] = pt(a, Math.max(cap, land(a, b)), b)
                beds.push([
                  x + c * p - sn * q,
                  y + v,
                  z + sn * p + c * q,
                  size * (0.68 + planting() * 0.58),
                ])
              }
            }
          }
        }
      }
      box(wood, entrance, curb, 0, 2 * span, 0.21, depth)
      box(shadeTrim, entrance, level - 0.1, depth, 2 * span, 0.1, 0.05)
      const bays = Math.max(2, Math.ceil((span * 2) / 2.8))
      if (cover) {
        slope(entrance, span + 0.28, level + 2.92, level + 2.55, 0, depth + 0.37)
        box(trim, entrance, level + 2.3, depth - 0.23, 2 * span + 0.22, 0.22, 0.23)
      }
      for (let k = 0; k <= bays; k++) {
        const post = entrance + (span - 0.09) * ((2 * k) / bays - 1)
        if (stair && Math.abs(post - entrance) < 0.86) continue
        const footing = Math.min(land(post, depth) - 0.58, curb - 0.1)
        shelter = 0.58
        box(masonry, post, footing, depth - 0.43, 0.47, curb - footing, 0.49, stone)
        shelter = 1
        box(trim, post, level, depth - 0.19, 0.16, cover ? 2.4 : 1.05, 0.16)
        box(shadeTrim, post, level, depth - 0.24, 0.26, 0.24, 0.26)
      }
      for (const j of [-1, 1]) {
        const end = entrance + j * (span - 0.09),
          opening = stair ? 0.86 : 0
        const run = span - opening,
          mid = entrance + j * (opening + run * 0.5)
        if (sideExit === j) {
          const start = entrance + j * span
          for (let k = 1; k <= treads; k++) {
            const u = start + j * (k - 0.5) * 0.29,
              v = level - k * 0.185
            const foot = Math.min(v - 0.24, land(u, depth) - 0.48)
            box(masonry, u, foot, depth - 1.37, 0.29, v - foot, 1.32, stone)
            box(shadeTrim, u, v - 0.075, depth - 1.4, 0.33, 0.08, 1.39)
            if (k === treads || k % 4 === 0) box(trim, u, v - 0.12, depth - 0.16, 0.105, 1.1, 0.105)
          }
          const finish = start + j * 0.29 * treads,
            foot = level - 0.185 * treads
          for (const b of [depth - 0.16, depth - 0.06]) {
            face(trim, solid, [
              pt(start, level + 0.98, b),
              pt(finish, foot + 0.98, b),
              pt(finish, foot + 0.88, b),
              pt(start, level + 0.88, b),
            ])
          }
        } else box(trim, end, level + 0.87, 0, 0.107, 0.09, depth - 0.1)
        box(trim, mid, level + 0.87, depth - 0.165, run, 0.09, 0.11)
        rect(shadeTrim, mid - run / 2, level + 0.1, mid + run / 2, level + 0.17, depth - 0.1)
        for (let t = opening + 0.12; t < span - 0.1; t += 0.2) {
          const r = entrance + j * t
          rect(trim, r - 0.027, level + 0.14, r + 0.027, level + 0.89, depth - 0.116)
        }
        // A few cedar planters tucked behind the rail.
        if (run > 1.24 && Math.cos(z + j) > -0.4) {
          box(wood, mid, level, depth - 0.81, 1.07, 0.43, 0.46)
          box(wood, mid, level + 0.41, depth - 0.85, 1.15, 0.08, 0.54)
          for (let i = 0; i < 14; i++) {
            const stem = mid + 0.48 * Math.sin(i * 2.3)
            const top = level + 0.74 + 0.13 * Math.cos(i * 9 + x)
            const b = depth - 0.55 + Math.sin(i * 5) * 0.17
            face(tint(i % 3 ? 0x446335 : 0x7e903a), solid, [
              pt(stem, level + 0.46, b),
              pt(stem - 0.15, top, b + 0.13),
              pt(stem, top + 0.09, b),
              pt(stem + 0.12, top, b - 0.1),
            ])
            if (i % 3 === 0)
              rect(
                tint(j > 0 ? 0xeae0b7 : 0xb63732),
                stem - 0.05,
                top,
                stem + 0.05,
                top + 0.09,
                b + 0.07,
              )
          }
        }
        if (!stair) continue
        const rail = entrance + j * 0.85
        const finish = depth + steps * 0.3,
          foot = level - steps * 0.18
        box(trim, rail, level, depth - 0.18, 0.12, 1.02, 0.12)
        box(trim, rail, foot - 0.22, finish - 0.12, 0.12, 1.22, 0.12)
        face(trim, solid, [
          pt(rail, level + 0.95, depth - 0.12),
          pt(rail, foot + 0.95, finish - 0.12),
          pt(rail, foot + 0.85, finish - 0.12),
          pt(rail, level + 0.85, depth - 0.12),
        ])
      }
      if (stair) {
        for (let k = 1; k <= steps; k++) {
          const v = level - k * 0.18,
            b = depth + (k - 1) * 0.3
          const foot = Math.min(v - 0.25, land(entrance, b) - 0.45)
          box(masonry, entrance, foot, b, 1.76, v - foot, 0.3, stone)
          box(shadeTrim, entrance, v - 0.07, b, 1.85, 0.08, 0.34)
        }
      }
    }
  })
  shrubs(scene, beds, month >= 10 || month < 5)
  // One shared shader and one culled draw per occupied 300 m cell.
  const material = cottageMaterial(day, maps)
  for (const { walls, paint, details, faces } of cells.values()) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(walls, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(paint, 3))
    geometry.setAttribute('detail', new T.Float32BufferAttribute(details, 4))
    geometry.setIndex(faces)
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
  return entries
}

function cottageMaterial(day, maps) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sunlight = day
    shader.uniforms.fieldstone = { value: maps.stone }
    shader.uniforms.cedar = { value: maps.shingles }
    shader.vertexShader =
      'attribute vec4 detail; varying vec4 facade;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfacade=detail;',
      )
    shader.fragmentShader =
      'uniform float sunlight; uniform sampler2D fieldstone, cedar; varying vec4 facade;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        vec2 st=facade.xy;
        float finish=facade.z;
        if(finish>3.5 && finish<4.5){
          // Reflected sky and tree line move with the player. Filter the
          // sash bars away before they become narrower than a pixel.
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          vec2 viewUV=vec2(dot(ray.xz,vec2(1.13,.92)),ray.y);
          float canopy=texture2D(cedar,viewUV*vec2(.35,.27)).g;
          float horizon=ray.y+.084*sin(ray.x*28.)+.067*sin(ray.z*56.)+canopy*.55;
          vec2 aa=max(fwidth(st),vec2(.0001));
          vec2 sash=1.-smoothstep(vec2(.012,.023),vec2(.012,.023)+aa*.65,abs(st-.5));
          sash*=1.-smoothstep(vec2(.035),vec2(.125),aa);
          float pane=1.-max(sash.x,sash.y);
          float reveal=smoothstep(0.,.09,min(min(st.x,1.-st.x),1.-st.y));
          float sky=smoothstep(.07,.29,horizon);
          float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
          float glint=exp(-abs(horizon-.21)*11.);
          float blind=smoothstep(.04,.24,min(st.x,1.-st.x)+ray.x*.047);
          float curtain=mix(.47,1.,smoothstep(.42,.56,st.y));
          float clarity=facade.w>0. ? .62 : -facade.w;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.037,.039),pane);
          vec3 reflected=mix(vec3(.022,.047,.031)*canopy,vec3(.107,.192,.254),sky);
          reflected*=curtain*clarity*mix(.48,1.,vColor.g);
          reflected+=vec3(.18,.20,.21)*(glint*.48+grazing*.95)*(.5+clarity);
          reflected+=vec3(.066,.05,.04)*(1.-blind)*curtain;
          reflected*=.68+.41*reveal;
          vec3 indoors=vec3(1.45,.63,.195)*max(0.,facade.w)*(1.-smoothstep(.03,.63,sunlight));
          totalEmissiveRadiance+=pane*(reflected*sunlight+indoors)*(.46+.54*reveal);
        }else if(finish>2.5 && finish<3.5){
          diffuseColor.rgb*=texture2D(cedar,st/4.9).rgb;
        }else if(finish>.5){
          if(finish<1.5){
            float course=st.y*6.35;
            float aa=fwidth(course);
            float lip=1.-smoothstep(.02,.2,fract(course));
            diffuseColor.rgb*=1.-.38*lip*(1.-smoothstep(.12,.65,aa));
            diffuseColor.rgb*=.86+.53*texture2D(cedar,st*vec2(.087,.23)).r;
          }else if(finish>4.5){
            diffuseColor.rgb*=.36+1.42*texture2D(cedar,st/4.18).rgb;
          }else{
            diffuseColor.rgb*=texture2D(fieldstone,st/3.4).rgb;
          }
          diffuseColor.rgb*=mix(.38,1.,smoothstep(-.12,1.36,facade.w));
        }
        `,
      )
  }
  return material
}
