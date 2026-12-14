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
  shakes = 5,
  fascia = 6,
  soffit = 7,
  coping = 8,
  decking = 9,
  joist = 10,
  plinth = 11,
  girder = 12

export function cottages(scene, shade, day, maps, grade, rng, month, rain) {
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
      trim = tint(0xf5f1e6),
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
    if (!cells.has(cell)) cells.set(cell, { walls: [], paint: [], details: [], bays: [], faces: [] })
    const { walls, paint, details, bays, faces } = cells.get(cell)

    function ground(u, b) {
      return grade(x + c * u - sn * b, z + sn * u + c * b) - y
    }
    // Local UV in metres except for normalized window coordinates. Store
    // clearance at the vertices so contact shading follows the hillside.
    let shelter = 1, porchShade = null
    function face(col, kind, verts, uv, light = 0) {
      const i = walls.length / 3
      const wall = kind === clapboard || kind === shakes
      const width = Math.abs(verts[0][0] - verts[1][0]) + Math.abs(verts[0][2] - verts[1][2])
      const framing = kind === joist || kind === girder
      const local = framing || kind === plinth
      // The last channel distinguishes exposed end grain from long faces.
      const faceData = framing ? width : light
      // Signed distance to a window centre in 1/32 m units. Keep gable
      // triangles and non-wall faces outside the drip zone.
      const half = wall && verts.length === 4 ? Math.min(127, Math.round(16 * width)) : 0
      const horizontal = (kind === solid || kind === decking || kind === coping) && verts.every((p) => p[1] === verts[0][1])
      for (let j = 0; j < verts.length; j++) {
        const [u, v, b] = verts[j]
        walls.push(x + c * u - sn * b, y + v, z + sn * u + c * b)
        bays.push(half ? (j === 0 || j === 3 ? -half : half) : 127)
        const shade = porchShade && (wall || kind === stone) ? porchShade(u, v, b) : shelter
        const ao = shade * (v === h && wall ? 0.32 : 1)
        paint.push(Math.round(clamp(col.r * ao) * 255), Math.round(clamp(col.g * ao) * 255),
          Math.round(clamp(col.b * ao) * 255))
        const base = kind === stone || wall
        details.push(
          uv ? uv[j][0] : horizontal ? u : u + b,
          uv ? uv[j][1] : horizontal ? b : local ? v - verts[0][1] : v,
          kind,
          base ? v - ground(u, b) : faceData,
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
      function box(col, u, v, b, w, h, l, kind = solid, showTop = true) {
        const left = u - w / 2,
          right = u + w / 2,
          top = v + h
        // No rear face for a sill or skirt that backs onto the wall.
        if (b !== 0) rect(col, left, v, right, top, b, kind)
        rect(col, left, v, right, top, b + l, kind)
        for (const t of [left, right])
          face(col, kind, [pt(t, v, b), pt(t, v, b + l), pt(t, top, b + l), pt(t, top, b)])
        if (!showTop) return
        const cap = kind === stone ? tint(0x756a59) : col
        const finish = kind === decking || kind === coping ? kind : solid
        face(cap, finish, [
          pt(left, top, b),
          pt(right, top, b),
          pt(right, top, b + l),
          pt(left, top, b + l),
        ])
      }
      function underside(col, u, v, b, width, depth) {
        face(col, solid, [
          pt(u - width / 2, v, b), pt(u + width / 2, v, b),
          pt(u + width / 2, v, b + depth), pt(u - width / 2, v, b + depth),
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
          face(trim, fascia, [p, q, down(q), down(p)], [[0, 1], [1, 1], [1, 0], [0, 0]])
        face(shadeTrim, soffit, [a, b, c, f].map(down), [[0, 0], [2 * span, 0], [2 * span, run], [0, run]])
      }
      function window(u, base, top, width, b, door = false) {
        const half = width / 2
        const previous = shelter
        shelter = Math.sqrt(shelter)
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
        const divided = !door && width < 1.45 ? 2 : 0
        const reflection = 0.62 + 0.25 * Math.cos(u * 1.67 + base + x)
        const lamp = light || -reflection
        const left = divided, right = divided + 1
        if (!detail || door) {
          face(trim, glass, pane, [[left, 0], [right, 0], [right, 1], [left, 1]], lamp)
        } else {
          // Lap the lower sash behind the upper meeting rail, keeping the
          // perimeter of the opening and one light level for the whole room.
          const mid = (base + top) / 2
          const pair = (v, gap) => [pt(u - half + 0.06, v, b + gap), pt(u + half - 0.06, v, b + gap)]
          const bottom = pair(mid - 0.022, 0.115)
          const upper = pair(mid + 0.022, 0.158)
          face(trim, glass, [pane[0], pane[1], bottom[1], bottom[0]],
            [[left, 0], [right, 0], [right, 0.48], [left, 0.48]], lamp)
          face(shadeTrim, solid, [bottom[0], bottom[1], upper[1], upper[0]])
          face(trim, glass, [upper[0], upper[1], pane[2], pane[3]],
            [[left, 0.52], [right, 0.52], [right, 1], [left, 1]], lamp)
        }
        if (!detail) {
          shelter = previous
          return
        }
        // Close the outside returns as well as the sloping reveal. The
        // original trim rectangle remains the backing for the sash.
        const frame = corners(0.173, -0.031)
        const jamb = corners(0.105, -0.096)
        const wall = corners(0, -0.096)
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4
          face(j === 0 ? trim : shadeTrim, solid, [frame[j], frame[k], pane[k], pane[j]])
          if (j && !door) face(shadeTrim, solid, [jamb[j], jamb[k], wall[k], wall[j]])
        }
        if (!door) {
          box(trim, u, base - 0.085, b, width + 0.32, 0.075, 0.24, plinth)
          underside(shadeTrim, u, base - 0.085, b, width + 0.32, 0.24)
          // Project the cap past the jambs. The dark underside casts the
          // narrow line above the glass even on the shaded elevations.
          rect(trim, u - half - 0.134, top + 0.054, u + half + 0.134, top + 0.128, b + 0.218)
          underside(tint(0x4a4a43), u, top + 0.054, b, width + 0.268, 0.218)
        }
        shelter = previous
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
      // Share the same falloff on both sides of each bay boundary.
      if (cover && porch) porchShade = (u, v, b) => {
        const edge = Math.abs((gable ? b : u) - entrance) - span
        const depth = 1 - T.MathUtils.smoothstep(edge, -0.5, 1.1)
        return 1 - 0.61 * depth * (1 - T.MathUtils.smoothstep(v - level, 2.35, 3.12))
      }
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
      porchShade = null
      // Extend both boards to their outside intersection at the corner.
      rect(trim, -length - 0.025, 0.35, -length + 0.14, h, 0.025)
      rect(trim, length - 0.14, 0.35, length + 0.025, h, 0.025)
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
              box(tint(0x98887a), u, top, b - 1.36, 0.53, 0.095, 1.4, coping)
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
              const slabs = Math.max(1, Math.round(run / 0.86))
              const unit = run / slabs
              for (let k = 0; k < slabs; k++) {
                const center = u - run / 2 + (k + 0.5) * unit
                box(tint(0x9b907e, 0.91 + 0.12 * Math.sin(center * 43)), center,
                  cap, face - 0.32, unit - 0.024, 0.085 + 0.015 * Math.sin(center * 31), 0.39 + 0.02 * Math.cos(center * 39), coping)
              }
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
      // Leave the floor framing visible from the water. End the joists
      // just behind the board noses and carry them over a recessed beam.
      const undersideY = level - 0.038
      const bays = Math.max(2, Math.ceil((span * 2) / 2.8))
      const timber = tint(0x886449)
      box(wood, entrance, undersideY, 0, 2 * span, 0.038, depth, decking)
      underside(wood.clone().multiplyScalar(0.45), entrance, undersideY, 0, 2 * span, depth)
      const intervals = Math.ceil((2 * span - 0.16) / 0.49)
      for (let i = 0; i <= intervals; i++) {
        const u = entrance + (span - 0.08) * (2 * i / intervals - 1)
        box(timber, u, curb, 0, 0.084, 0.172, depth - 0.034, joist, false)
        underside(timber, u, curb, 0, 0.084, depth - 0.034)
      }
      box(timber, entrance, curb, depth - 0.034, 2 * span - 0.076, 0.172, 0.034, joist, false)
      box(timber, entrance, curb - 0.213, depth - 0.478, 2 * span, 0.213, 0.226, girder, false)
      underside(timber, entrance, curb - 0.213, depth - 0.478, 2 * span, 0.226)
      if (cover) {
        slope(entrance, span + 0.28, level + 2.92, level + 2.55, 0, depth + 0.37)
        box(shadeTrim, entrance, level + 2.29, depth - 0.24, 2 * span + 0.22, 0.22, 0.25)
        underside(shadeTrim, entrance, level + 2.29, depth - 0.24, 2 * span + 0.22, 0.25)
        box(trim, entrance, level + 2.31, depth, 2 * span + 0.22, 0.085, 0.04)
        // Box the rafter tails in a painted soffit over the porch beam.
        underside(trim, entrance, level + 2.447, depth - 0.04, 2 * span + 0.46, 0.4)
      }
      for (let k = 0; k <= bays; k++) {
        const post = entrance + (span - 0.09) * ((2 * k) / bays - 1)
        if (stair && Math.abs(post - entrance) < 0.86) continue
        const footing = Math.min(land(post, depth) - 0.58, curb - 0.4)
        shelter = 0.58
        box(masonry, post, footing, depth - 0.595, 0.47, curb - 0.286 - footing, 0.46, stone)
        box(tint(0x847668), post, curb - 0.286, depth - 0.61, 0.5, 0.073, 0.49, coping)
        shelter = 1
        box(trim, post, level, depth - 0.19, 0.16, cover ? 2.4 : 1.05, 0.16)
        box(shadeTrim, post, level, depth - 0.24, 0.26, 0.24, 0.26, plinth)
        box(wood, post, level, depth - 0.247, 0.277, 0.021, 0.274)
        box(trim, post, level + 0.225, depth - 0.252, 0.283, 0.046, 0.285)
        if (cover) {
          box(shadeTrim, post, level + 2.15, depth - 0.225, 0.23, 0.1, 0.23)
          box(trim, post, level + 2.23, depth - 0.27, 0.32, 0.066, 0.32)
        }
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
        } else {
          // Stop short of the window. Both rails bear on the return post.
          box(trim, end, level, 0.24, 0.116, 1.02, 0.116)
          box(trim, end, level + 0.87, 0.295, 0.107, 0.09, depth - 0.405)
          box(shadeTrim, end, level + 0.1, 0.295, 0.078, 0.07, depth - 0.405)
          for (let b = 0.47; b < depth - 0.23; b += 0.195) {
            face(trim, solid, [
              pt(end, level + 0.14, b), pt(end, level + 0.14, b + 0.054),
              pt(end, level + 0.89, b + 0.054), pt(end, level + 0.89, b),
            ])
          }
        }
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
  shrubs(scene, beds, month >= 10 || month < 5, rain)
  // One shared shader and one culled draw per occupied 300 m cell.
  const material = cottageMaterial(day, maps, rain)
  for (const { walls, paint, details, bays, faces } of cells.values()) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(walls, 3))
    geometry.setAttribute('color', new T.Uint8BufferAttribute(paint, 3, true))
    geometry.setAttribute('detail', new T.Float32BufferAttribute(details, 4))
    geometry.setAttribute('bayOffset', new T.Int8BufferAttribute(bays, 1))
    geometry.setIndex(faces)
    // The duplicated face vertices cost more than the indices. Pack only
    // unit normals and linear paint, keeping metre coordinates at full precision.
    geometry.computeVertexNormals()
    const source = geometry.attributes.normal.array
    const normal = new Int16Array(source.length)
    for (let i = 0; i < source.length; i++) normal[i] = Math.round(source[i] * 32767)
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3, true))
    const mesh = new T.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
  return entries
}

function cottageMaterial(day, maps, rain) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sunlight = day
    shader.uniforms.rain = rain
    shader.uniforms.fieldstone = { value: maps.stone }
    shader.uniforms.granite = { value: maps.wash }
    shader.uniforms.trees = { value: maps.turf }
    shader.uniforms.cedar = { value: maps.shingles }
    shader.vertexShader =
      'attribute vec4 detail; attribute float bayOffset; varying vec4 facade; varying float eave, bay;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfacade=detail; bay=bayOffset/32.;\n' +
          // Top of the one or two storey wall. Interpolation falls to
          // zero at the split 1.15 m below the plate.
          'eave=float(abs(detail.y-3.6)<.001 || abs(detail.y-6.55)<.001);',
      )
    shader.fragmentShader =
      'uniform float rain, sunlight; uniform sampler2D fieldstone, cedar, trees, granite; varying vec4 facade; varying float eave, bay;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        vec2 st=facade.xy;
        float finish=facade.z;
        float exposure=1.;
        if(finish>3.5 && finish<4.5){
          // Keep the lower sash clear beneath the six small upper lights.
          bool divided=st.x>1.5;
          if(divided) st.x-=2.;
          vec2 aa=max(fwidth(st),vec2(.0001));
          vec2 sash=1.-smoothstep(vec2(.009,.02),vec2(.009,.02)+aa*.74,abs(st-.5));
          if(divided){
            float upper=smoothstep(.48,.52,st.y);
            sash.x=upper*(1.-smoothstep(.006,.006+aa.x*.74,abs(abs(st.x-.5)-.1667)));
            sash.y=max(sash.y,1.-smoothstep(.005,.005+aa.y*.65,abs(st.y-.75)));
          }
          sash*=1.-smoothstep(vec2(.033),vec2(.112),aa);
          float pane=1.-max(sash.x,sash.y);
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          vec2 viewUV=vec2(dot(ray.xz,vec2(1.13,.92)),ray.y);
          float canopy=texture2D(trees,viewUV*vec2(.39,.49)).g;
          float horizon=ray.y+.038*sin(ray.x*28.)+.022*sin(ray.z*56.)+canopy*.53+.031*sin(ray.x*238.+ray.z*73.);
          float reveal=smoothstep(0.,.087,min(min(st.x,1.-st.x),1.-st.y));
          float sky=smoothstep(.236,.295,horizon);
          float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
          float glint=exp(-abs(horizon-.285)*28.);
          float clarity=facade.w>0. ? .42+.35*fract(facade.w*6.) : -facade.w;
          float roomSeed=fract(clarity*47.57);
          float pleats=.67+.16*cos(st.x*65.+ray.x*11.)+.12*cos(st.x*43.+ray.z*14.);
          float curtainAt=.032+.4*roomSeed*roomSeed;
          float blind=smoothstep(curtainAt,curtainAt+.014,min(st.x,1.-st.x)+ray.x*.073);
          vec3 room=mix(vec3(.147,.118,.083)*pleats,vec3(.006,.009,.013),blind);
          room*=.16+.87*fract(clarity*16.52);
          float clouds=smoothstep(.078,.163,texture2D(fieldstone,viewUV*.39).g);
          vec3 daylight=mix(vec3(.046,.095,.185),vec3(.327,.356,.379),clouds);
          vec3 reflected=mix(vec3(.05,.078,.043)*(.25+canopy*2.),daylight,sky);
          reflected=mix(reflected,vec3(.129,.142,.147)*sky,rain*.88)*(.69+.14*sin(ray.x*6.+ray.y*5.));
          reflected*=mix(.19,1.19,clarity)*(.72+.69*fract(clarity*73.))*mix(.41,1.,vColor.g)*(.66+.4*smoothstep(.42,.58,st.y));
          reflected+=vec3(.12,.145,.168)*(glint*.24+grazing*.69)*(.5+clarity);
          reflected+=room*(1.-grazing);
          float edge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
          float rail=1.-smoothstep(.012,.012+aa.x,edge);
          pane*=1.-rail;
          reflected*=.32+.68*smoothstep(.013,.054,edge);
          vec3 indoors=vec3(1.45,.63,.195)*max(0.,facade.w)*(1.-smoothstep(.03,.63,sunlight));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.021,.024),pane);
          totalEmissiveRadiance+=pane*(reflected*sunlight*(1.-.22*rain)+indoors*(.72+.28*blind))*(.28+.72*reveal);
        }else if(finish>10.5 && finish<11.5){
          float stain=texture2D(granite,st*vec2(2.73,1.61)).r;
          float damp=1.-smoothstep(.002,.024+stain*.42,st.y);
          float damage=texture2D(granite,st*vec2(1.48,2.42)).g;
          float worn=1.-smoothstep(.074,.105,damage);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.136,.069),worn);
          diffuseColor.rgb*=mix(vec3(.46+stain*3.1),vec3(.23,.18,.11),damp)*(1.-.47*rain);
        }else if(finish>9.5){
          float edge=st.y/(finish>11.5?.213:.172);
          float chip=texture2D(granite,st*vec2(.62,1.75)).r;
          float grain=texture2D(cedar,st*vec2(.32,2.6)).g;
          float wood=.38+chip*1.47+grain*2.3;
          if(facade.w<.24){
            float ring=length(vec2(fract(st.x*1.5)-.5,st.y*2.3-.22)+chip*.12);
            wood=(.44+chip*2.3+.15*sin(ring*89.))*(1.-smoothstep(.004,.028,fwidth(ring))*.15);
          }
          float contact=smoothstep(.71,1.,edge)*.58+.28*(1.-smoothstep(0.,.12,edge));
          diffuseColor.rgb*=wood*(1.-contact)*(1.-.43*rain);
        }else if(finish>8.5){
          float board=st.x*7.3;
          float seam=1.-smoothstep(.01,.06,fract(board));
          diffuseColor.rgb*=(.78+(.06*sin(floor(board)*71.)-.47*seam)*(1.-smoothstep(.12,.62,fwidth(board))))*(1.-.53*rain);
        }else if(finish>7.5){
          float chip=texture2D(granite,st*.51).g;
          diffuseColor.rgb*=(.42+4.4*chip)*(1.-.57*rain);
        }else if(finish>6.5){
          float plank=st.x*7.;
          float footprint=fwidth(plank);
          float seam=abs(fract(plank)-.5);
          float joints=(1.-smoothstep(.012,.05+min(footprint,.18),seam))*(1.-smoothstep(.09,.39,footprint));
          diffuseColor.rgb*=(.79-.17*joints+.039*sin(floor(plank+.5)*23.));
        }else if(finish>5.5){
          float drip=smoothstep(.77,.81,st.y);
          float bead=smoothstep(.1,.14,st.y)*(1.-smoothstep(.16,.21,st.y));
          diffuseColor.rgb*=mix(.74+.24*bead,.18,drip)*(1.-.32*rain);
        }else if(finish>2.5 && finish<3.5){
          diffuseColor.rgb*=texture2D(cedar,st/4.9).rgb*(1.-.51*rain);
        }else if(finish>.5){
          if(finish<1.5 || finish>4.5){
            // Offset the cedar joints each course. Average out the lips
            // and shadow lines as the rows fall below a screen pixel.
            bool shake=finish>4.5;
            float course=st.y*(shake?4.04:6.35);
            if(shake) course+=.043*sin(course*2.13);
            float row=floor(course);
            float offset=fract(sin(row*12.43)*314.71);
            float unit=st.x*(5.53+offset*3.61)+offset;
            unit+=.19*sin(unit*1.77)+.086*cos(unit*3.21);
            float seed=fract(sin(floor(unit+.5)*42.17+row*17.16)*127.8);
            vec2 fade=1.-smoothstep(vec2(.14),vec2(.89),fwidth(st)*6.);
            float joint=1.-smoothstep(.009,.074+min(.17,fwidth(st.x)*2.4),abs(fract(unit)-.5));
            float lap=fract(course+(shake?.077*(seed-.5):0.));
            float lip=1.-smoothstep(.025,.245,lap);
            float edge=smoothstep(.904,.994,lap);
            float grain=texture2D(cedar,st*vec2(.23,.105)).r;
            float tone=.94+.57*grain+fade.y*(.22*offset-.11);
            tone*=1.+fade.y*(edge*.145-lip*.41);
            if(shake){
              tone*=1.+fade.x*(.46*(seed-.5)-joint*.26);
              float bleach=clamp(.152+.12*offset+.12*seed+grain*.29,0.,.47);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.4,.44,.16))),bleach)*1.26;
            }
            vec3 up=mat3(viewMatrix)*vec3(0.,1.,0.);
            normal=normalize(normal+up*fade.y*(.069-.24*lip+.05*edge));
            exposure=1.-.75*smoothstep(.02,.98,eave);
            float sill=mod(1.05-st.y,2.95);
            float width=1.-smoothstep(.57,.84,abs(bay));
            float streak=texture2D(granite,st*vec2(2.3,.14)).r;
            float runoff=width*(1.-smoothstep(.03,.64,sill))*(.09+.32*smoothstep(.079,.185,streak));
            tone*=1.-.51*smoothstep(.31,.4,st.y)*(1.-smoothstep(.66,.88,st.y));
            diffuseColor.rgb*=tone*(1.-rain*exposure*(.41+runoff));
          }else{
            vec3 rock=texture2D(fieldstone,st/3.4).rgb;
            float field=1.-smoothstep(.17,.29,rock.g);
            float mineral=texture2D(granite,st*.37).g;
            vec3 rubble=mix(vec3(.136,.124,.107)*(.76+mineral*1.62),rock*(1.+mineral*4.7+1.1*(1.-field)),field);
            diffuseColor.rgb*=rubble*(1.-.56*rain);
            totalEmissiveRadiance+=vec3(.014,.021,.029)*rain*sunlight*field*smoothstep(.09,.23,mineral);
            vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
            vec3 a=cross(dy,normal), b=cross(normal,dx);
            float det=dot(dx,a);
            normal=normalize(normal-.029*sign(det)*(a*dFdx(field)+b*dFdy(field))/max(abs(det),1e-8));
          }
          diffuseColor.rgb*=mix(.38,1.,smoothstep(-.12,1.36,facade.w));
        }else{
          float grain=texture2D(granite,st*vec2(.82,.17)).r;
          float dirt=1.-smoothstep(.28,.62,length(diffuseColor.rgb));
          float chalk=smoothstep(.62,.94,length(diffuseColor.rgb));
          exposure=1.-.48*chalk;
          float fleck=texture2D(granite,st*2.72).r;
          float chip=chalk*(1.-smoothstep(.09,.115,fleck));
          diffuseColor.rgb*=(.77+.57*grain)*(1.-.11*dirt-.48*chip)*(1.-rain*.38*exposure);
        }
        if(finish<3.5 || finish>4.5) {
          float rim=1.-abs(dot(nonPerturbedNormal,normalize(vViewPosition)));
          float upward=inverseTransformDirection(nonPerturbedNormal,viewMatrix).y;
          float streak=texture2D(granite,st*vec2(.87,.097)).g;
          float damp=smoothstep(.082,.221,streak);
          diffuseColor.rgb*=1.-rain*exposure*(.17+.41*damp);
          totalEmissiveRadiance+=vec3(.083,.087,.09)*rain*sunlight*exposure*
            (.029+2.16*pow(rim,4.4)+1.45*smoothstep(.05,.83,upward))*(.61+.61*damp);
        }
        `,
      )
  }
  return material
}
