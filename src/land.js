import { forestMeshes } from './forest.js'
import { cottages } from './cottages.js'
import { understory } from './understory.js'
import { groundMarks, paintGround } from './ground.js'
import { sand, patches, surface, clearing, bathhouse } from './access.js'
import { buildSites } from './sites.js'
import { sections, shrubs } from './woodland.js'
import { beach } from './habitat.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, brightness, height, gis, forest, start, offset, docks, clamp } from './lake.js'
const rng = random(709),
  pick = (a) => a[Math.floor(rng() * a.length)]
const tint = (hex, k = 1) => new T.Color(hex).multiplyScalar(k)
function mesh(scene, points, indices, colors, extra = {}) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (indices) g.setIndex(indices)
  g.computeVertexNormals()
  const m = new T.Mesh(
    g,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, ...extra }),
  )
  m.receiveShadow = true
  scene.add(m)
  return m
}
// Match the two terrain resolutions, including the shared coarse boundary.
function grade(x, z, patch = patches.find(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)) {
  const u = Math.floor(x / 4) * 4,
    v = Math.floor(z / 4) * 4,
    a = (x - u) / 4,
    b = (z - v) / 4
  const coarse =
    a + b < 1
      ? height(u, v) * (1 - a - b) + height(u + 4, v) * a + height(u, v + 4) * b
      : height(u + 4, v + 4) * (a + b - 1) + height(u + 4, v) * (1 - b) + height(u, v + 4) * (1 - a)
  if (!patch) return coarse
  const [left, top, right, bottom] = patch
  const rim = Math.min(x - left, right - x, z - top, bottom - z)
  return T.MathUtils.lerp(coarse, height(x, z), clamp(rim * 0.5))
}

// Use the submerged terrain for perspective and occlusion. Sample the full
// two-metre depth grid between the terrain vertices for the linework.
function drawSurvey(material, survey, maps, winter) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, survey)
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsite=position;',
      )
    shader.fragmentShader =
      'uniform bool topo; uniform highp sampler2D bathy; varying vec3 site;\nfloat ftAt(ivec2 i){return dot(texelFetch(bathy,i,0).rg,vec2(256.,1.))*255./30.48;}\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
#include <fog_fragment>
if(site.y>=0.) {
  float tide=.075+.046*(1.-smoothstep(15.,21.,length(site.xz-vec2(55.,939.))))+.039*sin(site.x*.95-site.z*1.43)+.022*sin(site.z*5.);
  gl_FragColor.rgb*=.58+.42*smoothstep(tide,tide+.14,site.y);
}
if(topo && site.y<0.){
 // Decode before interpolation to avoid stepped edges at byte transitions.
 vec2 grid=site.xz*.5+750.;
 ivec2 i=ivec2(grid);
 vec2 t=fract(grid);
 float feet=mix(mix(ftAt(i),ftAt(i+ivec2(1,0)),t.x),mix(ftAt(i+ivec2(0,1)),ftAt(i+ivec2(1,1)),t.x),t.y);
 float grad=max(.001,fwidth(feet));
 float px=abs(mod(feet+2.5,5.)-2.5)/grad;
 float major=1.-step(2.5,abs(mod(feet+5.,10.)-5.));
 // Project onto the dominant horizontal axis along the contour.
 vec3 slope=normalize(cross(dFdx(site),dFdy(site)));
 float run=abs(slope.x)>abs(slope.z)?site.z:site.x;
 float phase=abs(fract(run*.56)-.5);
 float ink=mix(1.-smoothstep(.24,.34,phase),1.,major);
 ink*=1.-smoothstep(.48,1.25+major*.55,px);
 float dist=distance(cameraPosition,site);
 // Continuous relief under the survey ink, with a small tonal step between isobaths.
 vec3 wash=mix(vec3(.21,.57,.53),vec3(.017,.103,.197),smoothstep(.0,42.,feet));
 wash*=1.-.043*fract(feet*.2);
 vec2 d=1./vec2(1501.);
 vec2 uv=(grid+.5)*d;
 vec2 grade=vec2(dot(texture2D(bathy,uv+vec2(d.x,0.)).rg-texture2D(bathy,uv-vec2(d.x,0.)).rg,vec2(256.,1.)),
 dot(texture2D(bathy,uv+vec2(0.,d.y)).rg-texture2D(bathy,uv-vec2(0.,d.y)).rg,vec2(256.,1.)))*4.18;
 wash*=clamp(.96+dot(grade,vec2(-.064,.085)),.71,1.17);

 vec3 bed=mix(gl_FragColor.rgb,wash,.81);
 bed*=1.-.22*major*(1.-smoothstep(1.,3.4,px));
 bed=mix(bed,vec3(.91,1.,.99),ink*(.65+.24*major)*(1.-smoothstep(.5,2.,grad)));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,bed,smoothstep(.1,2.7,feet)*(1.-smoothstep(88.,190.,dist)));
}
`,
      )
    paintGround(shader, maps, winter)
  }
}
function ground(scene, survey, winter, maps) {
  for (const [extent, step, hole] of [
    [8000, 64, 1472],
    [1500, 4, 0],
  ]) {
    const pts = [],
      colors = [],
      idx = [],
      cover = [],
      len = (extent * 2) / step + 1
    const detailCells = []
    for (let z = -extent; z <= extent; z += step)
      for (let x = -extent; x <= extent; x += step) {
        let h = height(x, z)
        if (step > 6) h += 11
        const c =
          h < 0
            ? tint(0x827958).lerp(tint(0x0e3640), clamp(-h * 0.7))
            : tint(
                sand(x, z)
                  ? 0xe7c999
                  : h < 1
                    ? 0xa28b68
                    : step > 6
                      ? winter
                        ? 0x555447
                        : 0x34534d
                      : forest(x, z) > 0.34
                        ? winter
                          ? 0x64533f
                          : 0x4e5834
                        : winter
                          ? 0xa4936c
                          : 0x899658,
                (0.81 + rng() * 0.32) * brightness(x, z),
              )
        const i = pts.length / 3
        pts.push(x, h, z)
        if (!hole) cover.push(forest(x, z), 0, 0, 1)
        colors.push(...c)
        if (
          x === extent ||
          z === extent ||
          (hole && x >= -hole && x < hole && z >= -hole && z < hole)
        )
          continue
        const patch = !hole && patches.find(([a, b, c, d]) => x >= a && x < c && z >= b && z < d)
        if (patch) detailCells.push({ x, z, i, patch })
        else idx.push(i, i + len, i + 1, i + 1, i + len, i + len + 1)
      }
    // Resolve the two-metre survey samples at both access points. Preserve
    // the coarse mesh boundary and original indices used for tree shadows.
    for (const { x, z, i, patch } of detailCells) {
      const [left, top, right, bottom] = patch
      const base = pts.length / 3
      for (let v = 0; v <= 8; v++)
        for (let u = 0; u <= 8; u++) {
          const X = x + u * 0.5,
            Z = z + v * 0.5
          const rim = Math.min(X - left, right - X, Z - top, bottom - Z)
          const h = grade(X, Z, patch)
          pts.push(X, h, Z)
          const col = surface(X, Z, h, winter)
          const paved = col === 0x77777a || col === 0x999995 || col === 0x98948a || col === 0x9b978e
          cover.push(clearing(X, Z) ? 0 : forest(X, Z), sand(X, Z) ? 1 : 0, paved ? 1 : 0, 1)
          const blend = col ? clamp(rim * 0.5) : 0
          const paint = tint(
            col || 0,
            0.985 +
              0.082 * Math.sin(X * 161 + Z * 82) * Math.cos(X * 65 - Z * 184) +
              0.088 * Math.sin(0.71 * X) * Math.sin(0.51 * Z) +
              0.07 * Math.cos(X * 0.25 + Z * 0.19),
          ).toArray()
          for (let ch = 0; ch < 3; ch++) {
            const row = (k) => T.MathUtils.lerp(colors[3 * k + ch], colors[3 * (k + 1) + ch], u / 8)
            const c = T.MathUtils.lerp(row(i), row(i + len), v / 8)
            colors.push(T.MathUtils.lerp(c, paint[ch], blend))
          }
          const k = base + v * 9 + u
          if (u && v) idx.push(k - 10, k - 1, k - 9, k - 9, k - 1, k)
        }
    }
    const ground = mesh(scene, pts, idx, colors, { side: T.FrontSide })
    if (!hole) {
      drawSurvey(ground.material, survey, maps, winter)
      ground.geometry.setAttribute('cover', new T.Float32BufferAttribute(cover, 4))
      ground.geometry.userData.firstDetail = len * len
      // Keep shared buffers and normals across boundaries. Only submit
      // the index ranges of sectors inside the main/reflected frustum.
      scene.remove(ground)
      const cells = new Map()
      for (let j = 0; j < idx.length; j += 6) {
        const i = idx[j],
          x = Math.floor(pts[3 * i] / 300),
          z = Math.floor(pts[3 * i + 2] / 300)
        const key = x + 16 * z
        if (!cells.has(key)) cells.set(key, { x, z, indices: [] })
        cells
          .get(key)
          .indices.push(idx[j], idx[j + 1], idx[j + 2], idx[j + 3], idx[j + 4], idx[j + 5])
      }
      for (const { x, z, indices } of cells.values()) {
        const g = new T.BufferGeometry()
        for (const [name, attr] of Object.entries(ground.geometry.attributes))
          g.setAttribute(name, attr)
        g.setIndex(indices)
        let low = Infinity,
          high = -Infinity
        for (const i of indices) {
          low = Math.min(low, pts[3 * i + 1])
          high = Math.max(high, pts[3 * i + 1])
        }
        g.boundingSphere = new T.Sphere(
          new T.Vector3(x * 300 + 150, (low + high) / 2, z * 300 + 150),
          Math.hypot(154, 154, (high - low) / 2),
        )
        const tile = new T.Mesh(g, ground.material)
        tile.receiveShadow = true
        scene.add(tile)
      }
      return ground.geometry
    }
  }
}
function streets(scene, map) {
  const pts = [],
    colors = [],
    idx = []
  for (const path of gis.roads) {
    for (let j = 1; j < path.length; j++) {
      const [x, z] = path[j - 1],
        [x2, z2] = path[j],
        l = Math.hypot(x2 - x, z2 - z)
      if (!l) continue
      const a = ((z2 - z) / l) * 3,
        b = ((x - x2) / l) * 3,
        n = Math.ceil(l / 4)
      for (let k = 0; k <= n; k++) {
        const i = pts.length / 3
        for (const s of [-1, 1]) {
          const X = x + ((x2 - x) * k) / n + a * s,
            Z = z + ((z2 - z) * k) / n + b * s
          pts.push(X, height(X, Z) + 0.22, Z)
          colors.push(...tint(0xd5d1cc))
        }
        if (k) idx.push(i - 2, i - 1, i, i, i - 1, i + 1)
      }
    }
  }
  const roads = mesh(scene, pts, idx, colors, { map })
  const uv = []
  for (let i = 0; i < pts.length; i += 3) uv.push(pts[i] / 3.5, pts[i + 2] / 3.5)
  roads.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
}
// Embed timber risers in the bank. Walking still follows surveyed grade.
export function trailSteps(scene, { steps, paths }, maps) {
  const gravel = [],
    indices = [],
    colors = [],
    uv = []
  for (const path of paths) {
    let last
    for (const { a, b, c, u, y, v, angle, step } of path) {
      const start = gravel.length / 3
      for (const [x, z, elevation, yaw] of [
        [a, c, b, last ?? angle],
        [u, v, y, angle],
      ]) {
        for (const t of [-1, -0.76, 0, 0.76, 1]) {
          const side = t * 0.78,
            X = x + side * Math.cos(yaw),
            Z = z - side * Math.sin(yaw)
          const edge = Math.abs(t) === 1
          const level = step ? y + 0.038 : grade(X, Z) + 0.019
          const base = edge ? Math.min(grade(X, Z) - 0.09, level - 0.14) : level
          gravel.push(X, base, Z)
          uv.push(X * 0.61, Z * 0.61)
          const k =
            (edge ? 0.32 : Math.abs(t) > 0.7 ? 0.79 : 1.12) * (step && elevation === y ? 0.77 : 1)
          colors.push(1.28 * k, 1.19 * k, 1.06 * k)
        }
      }
      for (let i = start; i < start + 4; i++) indices.push(i, i + 5, i + 1, i + 1, i + 5, i + 6)
      last = angle
    }
  }
  if (indices.length) {
    const bed = mesh(scene, gravel, indices, colors, { map: maps.wash })
    bed.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  }
  if (!steps.length) return
  const wood = new T.MeshLambertMaterial()
  wood.onBeforeCompile = (shader) => {
    shader.uniforms.timber = { value: maps.bark }
    shader.vertexShader =
      'varying vec3 crossTie;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncrossTie=position;',
      )
    shader.fragmentShader =
      'uniform sampler2D timber; varying vec3 crossTie;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 grain=vec2(crossTie.y*.13+crossTie.z*.1,crossTie.x*.48);
      diffuseColor.rgb*=(.32+texture2D(timber,grain).rgb*4.5)*mix(.36,1.,smoothstep(-.35,.65,crossTie.y));
    `,
      )
  }
  // Carry a single handrail along longer flights. Break at a landing
  // and on the last riser, so short runs remain open on both sides.
  const rails = []
  for (const path of paths) {
    let run = []
    for (const segment of [...path, null]) {
      if (segment?.step) {
        const { a, c, y, angle } = segment
        run.push(new T.Vector3(a + 0.8 * Math.cos(angle), y + 0.92, c - 0.8 * Math.sin(angle)))
        continue
      }
      if (run.length >= 5) {
        for (let j = 0; j < run.length; j++) {
          const start = run[j]
          if (j % 3 === 0 || j === run.length - 1)
            rails.push([start, start.clone().add(new T.Vector3(0, -1.34, 0)), 0.094])
          if (j) rails.push([run[j - 1], start, 0.087])
        }
      }
      run = []
    }
  }
  const sleepers = new T.InstancedMesh(new T.BoxGeometry(), wood, steps.length * 5 + rails.length)
  const o = new T.Object3D()
  let i = 0
  for (const [x, , z, a, h, top] of steps) {
    o.rotation.y = a
    // Two short stringer sections carry the edges of each timber
    // between adjacent treads and disappear into the bank on the high side.
    for (const side of [0, -1, 1, -2, 2]) {
      const rail = Math.abs(side) === 2
      const across = rail ? Math.sign(side) * 0.79 : side * 0.67
      const back = rail ? -0.26 : 0
      o.position.set(
        x + across * Math.cos(a) - back * Math.sin(a),
        top - h * 0.5 + (rail ? 0.018 : 0),
        z - across * Math.sin(a) - back * Math.cos(a),
      )
      o.scale.set(
        side ? 0.085 : 1.51,
        h + (rail ? 0 : side ? 0.14 : 0),
        rail ? 0.58 : side ? 0.094 : 0.22,
      )
      o.updateMatrix()
      sleepers.setMatrixAt(i, o.matrix)
      sleepers.setColorAt(i++, tint(side ? 0x594330 : 0x967753, 0.91 + 0.15 * Math.sin(top * 5)))
    }
  }
  const up = new T.Vector3(0, 1, 0)
  for (const [a, b, r] of rails) {
    o.position.lerpVectors(a, b, 0.5)
    o.scale.set(r, a.distanceTo(b) + 0.038, r)
    o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
    o.updateMatrix()
    sleepers.setMatrixAt(i, o.matrix)
    sleepers.setColorAt(i++, tint(0xb4976a))
  }
  sleepers.castShadow = sleepers.receiveShadow = true
  scene.add(sleepers)
}

function shoreline(scene, dormant, maps, marks) {
  const pts = [],
    colors = [],
    idx = [],
    rocks = [],
    obj = new T.Object3D()
  // Sample each section in proportion to its length. Refine candidate
  // locations against the same triangulated slope the renderer walks.
  const hedges = []
  const edge = random(715),
    gravel = random(399)
  for (const [feet, line] of gis.lines) {
    if (feet !== 0) continue
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [X, Z] = line[i]
      const length = Math.hypot(X - x, Z - z)
      for (let d = edge() * 3; d < length; d += 1.6 + edge() * 3.2) {
        let a = x + ((X - x) * d) / length,
          b = z + ((Z - z) * d) / length
        const k = grade(a, b)
        const gx = (grade(a + 1, b) - grade(a - 1, b)) * 0.5,
          gz = (grade(a, b + 1) - grade(a, b - 1)) * 0.5
        const slope = Math.hypot(gx, gz)
        if (slope < 0.026) continue
        const dx = gx / slope,
          dz = gz / slope
        a -= dx * clamp(k / slope, -3, 3)
        b -= dz * clamp(k / slope, -3, 3)
        // Follow the local zero contour between survey vertices. Wet
        // pebbles continue under the surface, including the launch shallows.
        if (!sand(a, b) && !clearing(a, b) && Math.sin(a * 1.4 + b * 0.36) > 0.02) {
          for (let j = 0; j < 11; j++) {
            const r = (gravel() - 0.5) * 0.63,
              t = (gravel() - 0.5) * 2.9
            const X = a + r * dx + t * dz,
              Z = b + r * dz - t * dx
            const y = grade(X, Z)
            if (y > -0.21 && y < 0.33) rocks.push([X, y, Z, 0.082 + gravel() ** 2 * 0.32])
          }
        }
        if (
          sand(a, b) ||
          clearing(a, b) ||
          docks.some((d) => (a - d.x) ** 2 + (b - d.z) ** 2 < 4 ** 2)
        )
          continue
        const shelf =
          0.5 + 0.3 * Math.sin(a * 0.19 + b * 0.13) + 0.2 * Math.cos(a * 0.43 - b * 0.29)
        if (edge() < shelf + 0.25) {
          for (let j = 0; j < 5; j++) {
            const r = edge() ** 2 * 2.4 - 0.36,
              t = (edge() - 0.5) * 3.5
            const u = a + r * dx + t * dz,
              v = b + r * dz - t * dx,
              y = grade(u, v)
            if (y > -0.16 && y < 1.65) rocks.push([u, y, v, 0.32 + edge() ** 2 * 1.16])
          }
        }
        if (edge() < 0.32) {
          const center = 1.3 + edge() ** 2 * 8
          for (let j = 0; j < 8; j++) {
            const r = center + edge() * 2.5 - 1,
              t = (edge() - 0.5) * 6
            const u = a + r * dx + t * dz,
              v = b + r * dz - t * dx,
              y = grade(u, v)
            if (y > 0.15 && y < 5 && !marks.worn(u, v) && !clearing(u, v) && !sand(u, v))
              hedges.push([u, y, v, 0.36 + edge() ** 2 * 1.37])
          }
        }
      }
    }
  }
  const line = gis.lines[gis.lines.length - 1][1]
  for (let j = 0; j < 4100; j++) {
    const i = Math.floor(rng() * (line.length - 1)),
      f = rng()
    let x = line[i][0] * (1 - f) + line[i + 1][0] * f + rng() * 3 - 1.5,
      z = line[i][1] * (1 - f) + line[i + 1][1] * f + rng() * 3 - 1.5
    if (j < 830) {
      const p = offset(start, -6 + rng() * 11, (rng() < 0.5 ? -1 : 1) * (3.4 + rng() * 19))
      x = p.x
      z = p.z
    }
    const h = grade(x, z)
    if (
      sand(x, z) ||
      clearing(x, z) ||
      h > 2 ||
      h < -0.65 ||
      docks.some((d) => (x - d.x) ** 2 + (z - d.z) ** 2 < 2.8 ** 2)
    )
      continue
    if (rng() < 0.3) {
      rocks.push([x, h, z, 1])
      continue
    }
    const length = 0.6 + rng() * 0.95
    for (let k = 0; k < 14; k++) {
      const X = x + rng() - 0.5,
        Z = z + rng() - 0.5,
        s = length * (0.27 + rng() * 0.76),
        w = 0.013 + rng() * 0.018
      const a = rng() * 6.28,
        b = Math.cos(a),
        c = Math.sin(a),
        f = pts.length / 3
      const baseY = grade(X, Z)
      const lean = (1.2 - s / length) * 0.42,
        mid = lean * 0.32
      pts.push(
        X - w * c,
        baseY - 0.18,
        Z + w * b,
        X + w * c,
        baseY - 0.18,
        Z - w * b,
        X + mid * b - w * c * 0.57,
        baseY + s * 0.66,
        Z + mid * c + w * b * 0.57,
        X + mid * b + w * c * 0.57,
        baseY + s * 0.66,
        Z + mid * c - w * b * 0.57,
        X + lean * b,
        baseY + s,
        Z + lean * c,
      )
      idx.push(f, f + 2, f + 1, f + 1, f + 2, f + 3, f + 2, f + 4, f + 3)
      const col = tint(
        pick(dormant ? [0xba8d53, 0xd4b675, 0x997348] : [0x979445, 0xaab04a, 0xb0a864, 0x728441]),
        0.65 + rng() * 0.5,
      )
      colors.push(...tint(0x4d4429), ...tint(0x594e30), ...col, ...col, ...col.multiplyScalar(1.36))
      if (k === 0 && j % 3 === 0) {
        const top = baseY + length * 0.985
        for (const [base, end, width, color] of [
          [h - 0.1, top, 0.009, 0x916d36],
          [top - 0.19, top, 0.032, 0x53341f],
        ]) {
          const t = pts.length / 3
          pts.push(X - width, base, Z, X + width, base, Z, X - width, end, Z, X + width, end, Z)
          idx.push(t, t + 2, t + 1, t + 1, t + 2, t + 3)
          for (let v = 0; v < 4; v++) colors.push(...tint(color))
        }
      }
    }
  }
  // Fan the blades from shared roots in drifts, including the foot of
  // downhill foundations where the slope would otherwise read as bare.
  function tuft(x, z) {
    const h = grade(x, z)
    const length = 0.025 + rng() ** 3 * 0.365,
      col = tint(pick(dormant ? [0xcda368, 0xab8c61, 0x92724a] : [0x939c45, 0xbdaf76, 0x709146]))
    for (let i = 0; i < 7; i++) {
      const f = pts.length / 3,
        a = rng() * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        rise = length * (0.4 + 0.6 * rng()),
        reach = 0.08 + rng() * 0.18
      pts.push(
        x - 0.011 * s,
        h - 0.065,
        z + 0.011 * c,
        x + 0.011 * s,
        h - 0.065,
        z - 0.011 * c,
        x + reach * c,
        h + rise,
        z + reach * s,
      )
      idx.push(f, f + 1, f + 2)
      colors.push(...tint(0x393a21), ...tint(0x49482a), ...col)
    }
  }
  for (let j = 0; j < 6500; j++) {
    const p = offset(start, -rng() * 65, (rng() - 0.5) * 113)
    if (clearing(p.x, p.z) || Math.hypot(p.x - start.x, p.z - start.z) < 4) continue
    for (let k = 0; k < 3; k++) {
      const x = p.x + rng() * 0.72,
        z = p.z + rng() * 0.72,
        h = height(x, z)
      if (h > 0.27) tuft(x, z)
    }
  }
  for (const [x, z, w, l, a] of gis.houses) {
    if (bathhouse(x, z) || height(x, z) > 20) continue
    for (let j = 0; j < 48; j++) {
      const edge = (j % 2 ? 1 : -1) * (0.15 + rng() * 1.45),
        t = rng() - 0.5,
        u = j < 24 ? t * w : (Math.sign(edge) * w) / 2 + edge,
        v = j < 24 ? (Math.sign(edge) * l) / 2 + edge : t * l
      const X = x + Math.cos(a) * u - Math.sin(a) * v,
        Z = z + Math.sin(a) * u + Math.cos(a) * v
      tuft(X, Z)
    }
  }
  // Broken ledges on steep residential banks. Set clustered stone into
  // grade and leave the trails open, including the toe of porch stairs.
  const ledge = random(2753)
  for (const [x, z, w, l, a] of gis.houses) {
    if (height(x, z) > 23) continue
    for (let j = 0; j < 17; j++) {
      const u = (j % 2 ? 1 : -1) * (w / 2 + 1 + ledge() * 4),
        v = (ledge() - 0.5) * (l + 12)
      const X = x + Math.cos(a) * u - Math.sin(a) * v,
        Z = z + Math.sin(a) * u + Math.cos(a) * v
      const y = grade(X, Z)
      if (y < 0.32 || clearing(X, Z) || marks.worn(X, Z)) continue
      const slope = Math.hypot(grade(X + 1, Z) - grade(X - 1, Z), grade(X, Z + 1) - grade(X, Z - 1))
      if (slope < 0.8) continue
      const span = 0.54 + ledge() ** 2 * 2.63
      rocks.push([X, y, Z, span])
      hedges.push([X + 0.6, grade(X + 0.6, Z), Z, 0.6 + ledge() * 1.45])
      if (ledge() < 0.58) hedges.push([X - 0.69, grade(X - 0.69, Z), Z, 1.29 + ledge() * 1.83])
    }
  }
  // Fractured fieldstone and low planting where the downhill facade
  // meets a steep bank. Keep open sunlit patches and steps passable.
  const toe = random(1656)
  for (const [x, z, w, l, a] of gis.houses) {
    if (bathhouse(x, z) || height(x, z) > 22) continue
    for (let j = 0; j < 18; j++) {
      const u = (toe() - 0.5) * (w + 13),
        v = (j % 2 ? 1 : -1) * (l / 2 + 4 + toe() * 9)
      const X = x + Math.cos(a) * u - Math.sin(a) * v,
        Z = z + Math.sin(a) * u + Math.cos(a) * v
      const y = grade(X, Z)
      if (
        y < 0.26 ||
        y > 14 ||
        clearing(X, Z) ||
        marks.worn(X, Z) ||
        Math.hypot(grade(X + 1, Z) - y, grade(X, Z + 1) - y) < 0.34
      )
        continue
      rocks.push([X, y, Z, 0.6 + toe() * 1.81])
      if (toe() < 0.61) hedges.push([X, y, Z, 0.92 + toe() * 1.24])
    }
  }
  const scatter = random(149)
  for (const [x, z, w, l, a] of gis.houses) {
    if (bathhouse(x, z) || height(x, z) > 28) continue
    for (const side of [-1, 1])
      for (let j = 0; j < 14; j++) {
        const u = (scatter() - 0.5) * w * 1.22,
          v = side * (l / 2 + scatter() * 2.7 + 0.62)
        if (Math.abs(u) < 2.15) continue
        const X = x + Math.cos(a) * u - Math.sin(a) * v,
          Z = z + Math.sin(a) * u + Math.cos(a) * v
        const y = grade(X, Z)
        if (y > 0.28) hedges.push([X, y, Z, 0.58 + scatter() ** 2 * 1.71])
      }
  }
  for (let i = 0; i < 560; i++) {
    const p = offset(start, -7 - scatter() * 51, (scatter() - 0.5) * 96)
    const y = grade(p.x, p.z)
    if (y > 0.42 && !clearing(p.x, p.z)) hedges.push([p.x, y, p.z, 0.3 + scatter() ** 2 * 1.53])
  }
  const borders = hedges.filter(([x, , z, r]) => {
    const w = 0.45 + r * 0.52
    return (
      !marks.worn(x, z) &&
      !marks.worn(x + w, z) &&
      !marks.worn(x - w, z) &&
      !marks.worn(x, z + w) &&
      !marks.worn(x, z - w)
    )
  })
  for (const [x, , z, r] of borders) marks.stamp(x, z, 0.64 + r * 0.85, -91)
  shrubs(scene, borders, dormant)
  for (let i = 0; i < 990; i++) {
    const x = 47 + scatter() * 26,
      z = 942 - (x - 60) * 0.616 + (scatter() - 0.5) * 2.6
    const y = grade(x, z)
    if (y > -0.06 && y < 0.19 && (0.55 + Math.sin(x * 2.42 + z * 1.16) > 0.3 || gravel() < 0.23))
      rocks.push([x, y, z, 0])
  }
  // A broken band of small wave-washed stones on the wet sand.
  for (let i = 0; i < 660; i++) {
    const x = beach.x + scatter() * 42 - 21,
      z = beach.z + scatter() * 42 - 21
    if (sand(x, z) && Math.abs(grade(x, z)) < 0.21) rocks.push([x, 0, z, 0])
  }
  // Swash pockets and fine gravel among the reeds at the launch.
  for (let j = 0; j < 320; j++) {
    const p = offset(start, -8 + gravel() * 13, (gravel() - 0.5) * 48)
    if (clearing(p.x, p.z) || Math.abs(grade(p.x, p.z)) > 0.38) continue
    for (let n = 0; n < 34; n++) {
      const X = p.x + gravel() * 1.76 - 0.88,
        Z = p.z + gravel() * 1.76 - 0.88
      if (Math.abs(grade(X, Z)) < 0.24) rocks.push([X, 0, Z, 0])
    }
  }
  for (let j = 0; j < 360; j++) {
    const p = offset(start, -scatter() * 46, (scatter() - 0.5) * 65)
    if (clearing(p.x, p.z) || sand(p.x, p.z)) continue
    for (let n = 0; n < 32; n++) {
      const x = p.x + (scatter() - 0.5) * 4,
        z = p.z + (scatter() - 0.5) * 3
      const a = scatter() * 6.28,
        r = 0.019 + scatter() ** 1.55 * 0.079
      const c = r * Math.cos(a),
        s = r * Math.sin(a)
      if (grade(x, z) < 0.4) continue
      const i = pts.length / 3
      for (const [u, v] of [
        [x - c, z - s],
        [x - s * 0.39, z + c * 0.39],
        [x + c, z + s],
        [x + s * 0.47, z - c * 0.47],
      ]) {
        pts.push(u, grade(u, v) + 0.005 + scatter() * 0.018, v)
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
      const col = tint(dormant ? 0xae7041 : 0x979044, 0.36 + scatter() * 0.84)
      colors.push(...col, ...col, ...col.multiplyScalar(0.72), ...col)
    }
  }
  mesh(scene, pts, idx, colors).receiveShadow = true
  const stone = new T.IcosahedronGeometry(1, 1)
  const pos = stone.attributes.position,
    mineral = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const r = 1 + 0.177 * Math.sin(x * 7 + y * 2) * Math.cos(z * 6)
    pos.setXYZ(
      i,
      Math.min(x * r, 0.84 - 0.26 * z),
      Math.min(y * r, 0.69 + 0.23 * x - 0.21 * z),
      Math.max(z * r, -0.75 - 0.24 * y),
    )
    mineral.push(...tint(y > 0.5 ? 0xddd7ba : 0xb5b1aa, 0.79 + 0.32 * y + 0.19 * r))
  }
  stone.computeVertexNormals()
  stone.setAttribute('color', new T.Float32BufferAttribute(mineral, 3))
  const material = new T.MeshLambertMaterial({ vertexColors: true, map: maps.lichen })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float altitude;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\naltitude=(instanceMatrix*vec4(position,1.)).y;',
      )
    shader.fragmentShader =
      'varying float altitude;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 grain=texture2D(map,vMapUv*vec2(2.,1.)).rgb;
      diffuseColor.rgb*=(.56+grain*6.5)*mix(.38,1.,smoothstep(.02,.21,altitude+grain.g*.35));`,
      )
  }
  sections(scene, rocks, stone, material, (m, i, [x, , z, scale]) => {
    const small = scale === 0
    m.castShadow = true
    obj.rotation.set(rng() * 0.38, rng() * 6.28, rng() * 0.3)
    obj.scale.set(0.29 + rng() * 0.68, 0.16 + rng() * 0.48, 0.21 + rng() * 0.68)
    obj.scale.multiplyScalar(small ? 0.075 + rng() ** 3 * 0.21 : scale)
    obj.position.set(x, grade(x, z) - obj.scale.y * 0.31, z)
    if (!small && scale > 0.29) marks.stamp(x, z, 0.53 + Math.max(obj.scale.x, obj.scale.z), -109)
    obj.updateMatrix()
    m.setMatrixAt(i, obj.matrix)
    m.setColorAt(i, tint(pick([0xaca79e, 0x8a8177, 0x777a74]), 0.66 + rng() * 0.82))
  })
}
// Sixteen different boards share one atlas, including the recessed fixings.
function deckTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d'),
    r = random(837)
  ctx.fillStyle = '#dfdad2'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 16; i++) {
    const y = 64 * i,
      x = 120 + r() * 770,
      knot = y + 14 + r() * 36
    for (let j = 0; j < 330; j++) {
      const v = y + r() * 64,
        u = r() * 1100 - 120
      ctx.strokeStyle = r() < 0.58 ? '#52463746' : '#fffbe988'
      ctx.lineWidth = 0.4 + r() * 1.6
      ctx.beginPath()
      for (let k = 0; k < 17; k++) {
        const p = u + k * 10
        ctx.lineTo(
          p,
          v +
            Math.sin(p * 0.015 + j) * 1.2 +
            Math.sign(v - knot) * 6 * Math.exp(-((p - x) ** 2 / 1800 + (v - knot) ** 2 / 100)),
        )
      }
      ctx.stroke()
    }
    ctx.fillStyle = '#524632ad'
    ctx.beginPath()
    ctx.ellipse(x, knot, 6 + r() * 13, 2.7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#53423399'
    ctx.fillRect(0, y, 1024, 2)
    ctx.fillStyle = '#ffffef'
    ctx.fillRect(0, y + 61, 1024, 2)
    for (const a of [79, 945])
      for (const b of [15, 49]) {
        ctx.fillStyle = '#665d55'
        ctx.beginPath()
        ctx.arc(a, y + b, 3.7, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#a6a39b'
        ctx.fillRect(a - 2, y + b - 2, 4, 2)
      }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.anisotropy = 8
  return tex
}
function piers(scene, map, rain) {
  const wood = []
  function box(x, y, z, w, h, l, color, board = false) {
    const g = new T.BoxGeometry(w, h, l).translate(x, y, z)
    const uv = g.attributes.uv,
      row = Math.floor(rng() * 16)
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      uv.setXY(i, board ? u : v * 0.64 + 0.16, (row + (board ? v : u)) / 16)
    }
    const a = []
    for (let i = 0; i < g.attributes.position.count; i++) a.push(...color)
    g.setAttribute('color', new T.Float32BufferAttribute(a, 3))
    wood.push(g)
  }
  for (let i = 0; i < 70; i++) {
    let z = i * 0.2 - 10.9
    box(0, 0.44, z, 2.7, 0.15, 0.193, tint(0xb99d7b, 0.78 + 0.34 * rng()), true)
  }
  for (let x of [-1.27, 1.27]) {
    for (const z of [-4.85, -9.6]) {
      const metal = tint(0x605a53)
      for (const end of [-1, 1]) box(x, 0.565, z + 0.059 * end, 0.047, 0.099, 0.039, metal)
      box(x, 0.607, z, 0.051, 0.045, 0.295, metal)
      box(x, 0.53, z, 0.104, 0.024, 0.213, metal)
    }
    box(x, 0.26, -4, 0.14, 0.25, 14, tint(0x61452d))
    for (let z of [1, -2.8, -6.7, -10.7]) {
      box(x, -0.35, z, 0.21, 2.85, 0.21, tint(0x72523b))
      box(x, 1.08, z, 0.22, 0.04, 0.22, tint(0xc7a779))
      for (let a = 0; a < 4; a++) box(x, 0.84 + a * 0.035, z, 0.23, 0.028, 0.23, tint(0xd3c4a1))
    }
  }
  const m = new T.InstancedMesh(
    mergeGeometries(wood),
    new T.MeshStandardMaterial({ map, vertexColors: true }),
    docks.length,
  )
  m.castShadow = m.receiveShadow = true
  m.material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.fragmentShader =
      'uniform float rain;\n' +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.435,rain);diffuseColor.rgb*=1.-.52*rain;',
      )
  }
  const transform = new T.Matrix4()
  docks.forEach((d, i) => {
    transform.makeRotationY(-d.yaw).setPosition(d.x, 0, d.z)
    m.setMatrixAt(i, transform)
  })
  scene.add(m)
}
export function landscape(scene, month, survey, maps) {
  const terrain = ground(scene, survey, month >= 11 || month < 4, maps)
  const shade = new Float32Array(terrain.userData.firstDetail)
  const { occupied, sets } = forestMeshes(scene, month, shade, maps, grade, rng, survey.rain)
  streets(scene, maps.pavement)
  const entries = cottages(scene, shade, survey.day, maps, grade, rng, month)
  const marks = groundMarks(entries, grade)
  maps.marks = marks.map
  for (const group of sets)
    for (const [x, , z, size] of group) {
      marks.stamp(x, z, size * 0.19, -69)
      marks.stamp(x, z, 0.78 + size * 0.043, -114)
    }
  trailSteps(scene, marks, maps)
  // Interpolate the same baked woodland and building shadows over the
  // additional vertices, even where the ground colour is overridden.
  const { position, color, cover } = terrain.attributes
  for (let i = 0; i < position.count; i++) {
    let k = shade[i]
    if (i >= shade.length) {
      const u = (position.getX(i) + 1500) / 4,
        v = (position.getZ(i) + 1500) / 4
      const j = Math.floor(u) + Math.floor(v) * 751
      const row = (n) => T.MathUtils.lerp(shade[n], shade[n + 1], u % 1)
      k = T.MathUtils.lerp(row(j), row(j + 751), v % 1)
    }
    cover.setW(i, k)
    cover.setX(i, Math.max(cover.getX(i) * 0.87, (1 - k) * 1.52 * (1 - cover.getZ(i))))
    if (k < 1) color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k)
  }
  shoreline(scene, month >= 10 || month < 5, maps, marks)
  buildSites(scene, month, terrain, maps, survey.rain)
  const map = deckTexture()
  piers(scene, map, survey.rain)
  const patch = understory(scene, month, grade, occupied, survey, marks.worn)
  const nearby = scene.children.filter((mesh) => mesh.userData.shoreSection)
  return (position) => {
    patch(position)
    for (const mesh of nearby) {
      const { center, radius } = mesh.boundingSphere
      mesh.visible = center.distanceToSquared(position) < (radius + 235) ** 2
    }
  }
}
