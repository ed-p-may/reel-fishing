import { sand, patches, surface, clearing, bathhouse } from './access.js'
import { buildSites, landmarkTrees } from './sites.js'
import { spruce, shrubs } from './woodland.js'
import { beach } from './habitat.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, brightness, height, gis, forest, start, offset, woodedDocks, docks, clamp } from './lake.js'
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

// Fine gravel and mottled understory at walking distance.
function groundTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d'),
    r = random(307)
  ctx.fillStyle = '#dfddd4'
  ctx.fillRect(0, 0, 512, 512)
  // Overlapping washes and flecks. Wrap the largest marks across the seam.
  for (let j = 0; j < 26000; j++) {
    const x = r() * 512,
      y = r() * 512,
      size = j < 650 ? 5 + r() * 33 : 0.4 + r() ** 4 * 5
    ctx.fillStyle = r() < 0.6 ? '#403529' : '#fff6cd'
    ctx.globalAlpha = size > 5.5 ? 0.09 : 0.16 + r() * 0.44
    const a = r() * Math.PI,
      w = size * (0.21 + r() * 0.64)
    for (let u = x + size > 512 ? -512 : 0; u <= (x < size ? 512 : 0); u += 512)
      for (let v = y + size > 512 ? -512 : 0; v <= (y < size ? 512 : 0); v += 512) {
        ctx.beginPath()
        ctx.ellipse(x + u, y + v, size, w, a, 0, Math.PI * 2)
        ctx.fill()
      }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

// Use the submerged terrain for perspective and occlusion. Sample the full
// two-metre depth grid between the terrain vertices for the linework.
function drawSurvey(material, survey) {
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
  }
}
function ground(scene, survey, winter, map) {
  for (const [extent, step, hole] of [
    [8000, 64, 1472],
    [1500, 4, 0],
  ]) {
    const pts = [],
      colors = [],
      idx = [],
      uv = [],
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
        uv.push(x / 7, z / 7)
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
          uv.push(X / 2.35, Z / 2.35)
          const col = surface(X, Z, h, winter)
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
    const ground = mesh(scene, pts, idx, colors, { side: T.FrontSide, map })
    if (!hole) drawSurvey(ground.material, survey)
    ground.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    if (!hole) {
      ground.geometry.userData.firstDetail = len * len
      return ground.geometry
    }
  }
}
// Paint individual needle sprays and leaf clusters onto reusable cutout trees.
function crown(pine, variant, winter, fall) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 768
  const ctx = canvas.getContext('2d'),
    r = random(355 + variant)
  function stroke(x, y, xx, yy, w, col) {
    ctx.lineCap = 'round'
    ctx.lineWidth = w
    ctx.strokeStyle = col
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(xx, yy)
    ctx.stroke()
  }
  function spray(x, y, s, lit) {
    const hue = pine
      ? 120 + variant * 12
      : winter
        ? 30
        : fall
          ? [17, 35, 49][variant - 3]
          : 65 + variant * 7
    const sat = pine ? 24 : winter ? 20 : fall ? 62 : 36
    for (let i = 0; i < 21; i++) {
      const a = r() * 6.283,
        d = Math.sqrt(r()) * s,
        l = lit + r() * 13 - Math.sin(a) * 6 + (fall && !pine ? 9 : 0)
      ctx.fillStyle = 'hsl(' + (hue + r() * 9) + ',' + sat + '%,' + l + '%)'
      ctx.beginPath()
      ctx.ellipse(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d * 0.79,
        1 + r() * s * (pine ? 0.41 : 0.43),
        0.6 + r() * s * (pine ? 0.082 : 0.26),
        pine ? (x < 192 ? 0.57 : -0.57) + r() * 1.45 - 0.72 : a,
        0,
        6.29,
      )
      ctx.fill()
    }
  }
  if (pine) {
    stroke(192, 768, 192, 190, 14, '#453b30')
    stroke(188, 768, 188, 190, 3, '#73614b')
    stroke(192, 192, 192, 14, 6, '#423c34')
    for (let j = variant * 8; j < 92; j++) {
      const y = 625 - j * 6.54 + (r() - 0.5) * 20,
        side = j % 2 ? 1 : -1,
        len = (0.21 + r() * 0.78) * Math.pow(y / 635, 0.74) * 184
      let lastX = 192,
        lastY = y
      for (let k = 1; k <= 13; k++) {
        const f = k / 13,
          x = 192 + side * len * f,
          yy = y + len * (0.31 * f - (0.49 - variant * 0.1) * f * f)
        stroke(lastX, lastY, x, yy, 5 - f * 4, '#473c2b')
        spray(
          x,
          yy - r() * 17,
          (11 + 14 * r()) * (1 - f * 0.5),
          9 + f * 12 + (625 - y) * 0.012 + variant,
        )
        lastX = x
        lastY = yy
      }
    }
    spray(192, 17, 12, 22)
  } else {
    // A broken leader, alternate forks and the occasional retained oak leaf.
    function branch(x, y, a, l, n) {
      const xx = x + Math.sin(a) * l * 0.49,
        yy = y - Math.cos(a) * l,
        w = 0.9 + n * n * 0.32
      const midX = (x + xx) / 2 + (r() - 0.5) * l * 0.15,
        midY = (y + yy) / 2
      stroke(x, y, midX, midY, w, '#53483d')
      stroke(midX, midY, xx, yy, w * 0.88, '#493e36')
      if (n >= 4) stroke(x - w * 0.28, y, midX - w * 0.28, midY, w * 0.22, '#796952')
      if (!n) {
        if (!winter || r() < 0.06) spray(xx, yy, winter ? 6 : 21, 13 + (535 - yy) * 0.044 + r() * 7)
        return
      }
      branch(xx, yy, a * 0.73 + r() * 0.57 - 0.29, l * (0.59 + r() * 0.17), n - 1)
      const side = r() < 0.5 ? 1 : -1
      branch(xx, yy, a * 0.8 + side * (0.38 + r() * 0.85), l * (0.51 + r() * 0.19), n - 1)
      if (r() < 0.63)
        branch(midX, midY, a * 0.87 - side * (0.43 + r() * 0.72), l * (0.58 + r() * 0.23), n - 1)
    }
    stroke(192, 768, 192, 575, 15, '#403832')
    for (let i = 0; i < 12; i++)
      stroke(186 + r() * 11, 768, 186 + r() * 11, 582, 1 + r() * 2, i % 3 ? '#594d40' : '#837463')
    for (let i = -2; i <= 2; i++)
      branch(192, 573 + Math.abs(i) * 10, i * 0.57 + (r() - 0.5) * 0.28, 163 + r() * 34, 5)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
// A coarse exclusion mask avoids testing every candidate against all
// buildings and road segments. Leave room for branches over the eaves.
function clearings() {
  const grid = new Uint8Array(1600 * 1600)
  function key(x, z) {
    return Math.round(x / 2) + 800 + 1600 * (Math.round(z / 2) + 800)
  }
  for (const [x, z, w, l, a] of gis.houses) {
    const c = Math.cos(a),
      s = Math.sin(a)
    for (let u = -w / 2 - 5; u <= w / 2 + 5; u++)
      for (let v = -l / 2 - 5; v <= l / 2 + 5; v++)
        grid[key(x + c * u - s * v, z + s * u + c * v)] = 1
  }
  for (const path of gis.roads)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [X, Z] = path[i]
      const count = Math.ceil(Math.hypot(X - x, Z - z) / 2)
      for (let j = 0; j < count; j++) {
        const k = key(x + ((X - x) * j) / count, z + ((Z - z) * j) / count)
        for (let b = -2; b <= 2; b++)
          grid.fill(1, Math.max(0, k + b * 1600 - 2), Math.max(0, k + b * 1600 + 3))
      }
    }
  return (x, z) => grid[key(x, z)]
}

// Replace the painted stems with tapered trunks only within walking range.
// Binning keeps the work local even in dense forest.
function trunks(scene, sets) {
  const cells = new Map()
  const key = (x, z) => Math.floor(x / 32) + 128 * Math.floor(z / 32)
  sets.forEach((trees, i) => {
    for (const [x, y, z, size, a] of trees) {
      const id = key(x, z)
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id).push([x, y, z, size, a, i])
    }
  })
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const ctx = canvas.getContext('2d'),
    r = random(457)
  ctx.fillStyle = '#a9a299'
  ctx.fillRect(0, 0, 256, 512)
  for (let j = 0; j < 2700; j++) {
    const x = r() * 256,
      y = r() * 640 - 110
    ctx.strokeStyle = r() < 0.5 ? '#382f2880' : '#fff8de80'
    ctx.lineWidth = 0.4 + r() * 3.1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + r() * 9 - 4, y + 14, x + r() * 5 - 2, y + 23 + r() * 89)
    ctx.stroke()
  }
  const g = new T.CylinderGeometry(0.74, 1, 1, 16, 7, true).translate(0, 0.5, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i),
      section = i % 17
    const flute = Math.sin((section * Math.PI * 5) / 16) ** 4
    const f = 1 + 0.072 * flute + (0.61 + 2.4 * flute) * Math.pow(1 - h, 5)
    p.setXYZ(i, p.getX(i) * f, h, p.getZ(i) * f)
  }
  g.computeVertexNormals()
  const material = new T.MeshLambertMaterial({ map: new T.CanvasTexture(canvas) })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', nearFade)
  }
  const boughs = spruce(scene, nearFade)
  const m = new T.InstancedMesh(g, material, 768),
    o = new T.Object3D()
  m.frustumCulled = false
  m.castShadow = m.receiveShadow = true
  let last
  m.onBeforeRender = (_renderer, _scene, camera) => {
    const { x, z } = camera.position
    const id = key(x, z)
    if (id === last) return
    last = id
    boughs.count = 0
    m.count = 0
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const list = cells.get(id + a + b * 128)
        if (!list) continue
        for (const [X, y, Z, h, rot, i] of list) {
          if (m.count >= m.instanceMatrix.count) continue
          const radius = h * (i < 3 ? 0.008 : 0.012)
          if (
            i < 3 &&
            boughs.count < boughs.instanceMatrix.count &&
            Math.hypot(X - x, Z - z) < 83
          ) {
            o.position.set(X, y, Z)
            o.rotation.y = rot
            o.scale.set(h * (0.72 + 0.1 * i), h, h * 0.77)
            o.updateMatrix()
            boughs.setMatrixAt(boughs.count++, o.matrix)
          }
          // Start the fluted base just below the actual slope. The canopy
          // origin varies with its atlas, so use it only for the top.
          const foot = grade(X, Z) - 0.29
          o.position.set(X, foot, Z)
          o.rotation.y = rot
          o.scale.set(radius, y + h * (i < 3 ? 0.216 : 0.259) - foot, radius)
          o.updateMatrix()
          m.setMatrixAt(m.count, o.matrix)
          m.setColorAt(m.count++, tint(i === 4 ? 0xb6aa97 : 0x725e4b, 0.82 + rot * 0.13))
        }
      }
    boughs.instanceMatrix.needsUpdate = true
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
  scene.add(m)
}
const nearFade = `
    float range=length(vViewPosition);
    if(range<3.85){
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(grain>=smoothstep(3.16,3.85,range))discard;
    }
`
function forestMeshes(scene, month, shade) {
  const winter = month >= 11 || month < 4,
    base = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  // Soft contact under the trees is baked into the native four-metre ground grid.
  const sets = Array.from({ length: 6 }, () => [])
  const occupied = clearings()
  const position = new T.Object3D()
  for (let i = 0; i < 67200; i++) {
    const x = rng() * 2900 - 1450,
      z = rng() * 2900 - 1450,
      h = height(x, z)
    if (
      sand(x, z) ||
      clearing(x, z) ||
      h < 0.25 ||
      rng() > 0.11 + forest(x, z) * 1.45 ||
      woodedDocks.some((d) => (x - d.x) ** 2 + (z - d.z) ** 2 < 12 ** 2)
    )
      continue
    const id = Math.floor(rng() * 6),
      size = 9 + rng() * 16
    const angle = rng() * 3.14
    if (!occupied(x, z)) sets[id].push([x, h - 1.2, z, size, angle])
  }
  for (const d of woodedDocks) {
    for (let i = 0; i < 32; i++) {
      const p = offset(d, -4 - rng() * 15, (i % 2 ? 1 : -1) * (7 + rng() * 23))
      if (!clearing(p.x, p.z) && !occupied(p.x, p.z) && height(p.x, p.z) > 0.2)
        sets[i % 6].push([p.x, height(p.x, p.z) - 0.7, p.z, 10 + 14 * rng(), rng() * 3])
    }
  }
  landmarkTrees(sets)
  trunks(scene, sets)
  sets.forEach((trees, i) => {
    const mat = new T.MeshLambertMaterial({
      map: crown(i < 3, i, winter, month === 10),
      alphaTest: 0.39,
      side: T.DoubleSide,
    })
    // Keep a continuous light value across the two planes of a crown.
    mat.customProgramCacheKey = () => (i < 3 ? 'pine' : 'broadleaf')
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          'vec3 normal = mat3(viewMatrix) * vec3(0.,1.,0.);',
        )
        .replace(
          '#include <alphatest_fragment>',
          '#include <alphatest_fragment>\n' +
            nearFade +
            (i < 3 ? 'if(range<45. && abs(vMapUv.x-.5)>.017)discard;' : '') +
            'if(range<60. && vMapUv.y<.21 && abs(vMapUv.x-.5)<.021)discard;',
        )
    }
    const m = new T.InstancedMesh(base, mat, trees.length * 2)
    trees.forEach(([x, y, z, size, rot], j) => {
      const u = (x + 1500) / 4,
        v = (z + 1500) / 4,
        radius = 0.72 + size * 0.062
      for (let a = Math.ceil(u - radius); a <= u + radius; a++)
        for (let b = Math.ceil(v - radius); b <= v + radius; b++) {
          const weight = clamp(1 - ((a - u) ** 2 + (b - v) ** 2) / (radius * radius))
          shade[a + b * 751] += weight * (winter && i >= 3 ? 0.42 : 0.94)
        }
      const width = size * (i < 3 ? 0.42 : 0.8) * (0.88 + rng() * 0.53)
      const color = tint(0xfaf6eb, 0.54 + rng() * 0.63)
      for (let n = 0; n < 2; n++) {
        position.position.set(x, y, z)
        position.scale.set(width, size, 1)
        position.rotation.y = rot + (n * Math.PI) / 2
        position.updateMatrix()
        m.setMatrixAt(2 * j + n, position.matrix)
        m.setColorAt(2 * j + n, color)
      }
    })
    scene.add(m)
  })
  for (let i = 0; i < shade.length; i++) {
    const k = 0.32 + 0.68 / (1 + shade[i])
    shade[i] = k
  }
}
function town(scene, shade, map, day) {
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
          colors.push(...tint(0x777570))
        }
        if (k) idx.push(i - 2, i - 1, i, i, i - 1, i + 1)
      }
    }
  }
  const roads = mesh(scene, pts, idx, colors, { map })
  const uv = []
  for (let i = 0; i < pts.length; i += 3) uv.push(pts[i] / 3.5, pts[i + 2] / 3.5)
  roads.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  // Local X is the ridge; keep each mapped footprint and orientation.
  const walls = [],
    faces = [],
    paint = [],
    details = [],
    lamps = random(974)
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
      roof = tint(pick([0x474546, 0x695047, 0x454b47])),
      trim = tint(0xe8dfcd),
      glass = tint(0x30444a),
      transom = tint(0x70848a),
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
    const masonry = tint(0x847b6e)
    let light = 0
    function face(col, ...verts) {
      const i = walls.length / 3
      for (const [u, v, b] of verts) {
        walls.push(x + c * u - sn * b, y + v, z + sn * u + c * b)
        paint.push(...col)
        details.push(
          v,
          light,
          col === siding ? 1 : col === masonry ? -1 : col === glass || col === transom ? 2 : 0,
          u + b,
        )
      }
      faces.push(i, i + 1, i + 2)
      if (verts.length === 4) faces.push(i, i + 2, i + 3)
    }
    function block(col, u, v, b, w, h, l) {
      const left = u - w / 2,
        right = u + w / 2,
        front = b - l / 2,
        back = b + l / 2
      for (const z of [front, back])
        face(col, [left, v, z], [right, v, z], [right, v + h, z], [left, v + h, z])
      for (const x of [left, right])
        face(col, [x, v, front], [x, v, back], [x, v + h, back], [x, v + h, front])
      face(
        col,
        [left, v + h, front],
        [left, v + h, back],
        [right, v + h, back],
        [right, v + h, front],
      )
    }
    if (w > 7 && Math.sin(x) > 0.03) {
      block(tint(0x794839), -e * 0.57, h, d * 0.32, 0.79, rise + 0.8, 0.66)
      block(roof, -e * 0.57, h + rise + 0.8, d * 0.32, 0.94, 0.151, 0.79)
    }
    for (const side of [-1, 1]) {
      const edge = side * (d + 0.43),
        top = h - (0.43 * rise) / d,
        end = e + 0.48
      face(roof, [-end, top, edge], [end, top, edge], [end, h + rise, 0], [-end, h + rise, 0])
      face(
        trim,
        [-end, top, edge],
        [end, top, edge],
        [end, top - 0.18, edge],
        [-end, top - 0.18, edge],
      )
      face(siding, [side * e, h, -d], [side * e, h, d], [side * e, h + rise, 0])
      for (const gable of [false, true]) {
        const length = gable ? d : e
        function rect(col, u, v, b, t, gap = 0) {
          const depth = side * ((gable ? e : d) + gap)
          const pt = (r, s) => (gable ? [depth, s, r] : [r, s, depth])
          face(col, pt(u, v), pt(b, v), pt(b, t), pt(u, t))
        }
        rect(siding, -length, 0.35, length, h)
        rect(masonry, -length, bottom, length, 0.35)
        for (const edge of [-length, length - 0.13]) rect(trim, edge, 0.35, edge + 0.13, h, 0.025)
        if (bottom < -3) {
          for (let a = -length + 1.35; a < length - 0.5; a += 3.1) {
            rect(tint(0xb0a897), a - 0.56, -0.83, a + 0.56, -0.19, 0.04)
            rect(glass, a - 0.48, -0.75, a + 0.48, -0.27, 0.06)
          }
        }
        rect(siding.clone().multiplyScalar(0.55), -length, h - 0.46, length, h, 0.02)
        const count = Math.max(1, Math.min(8, Math.floor((2 * length) / 2.9)))
        for (let k = 0; k < count; k++) {
          const u = length * (((k + 0.5) * 2) / count - 1)
          for (let t = 2.85; t < h; t += 2.95) {
            const bottom = t === 2.85 && !gable && k === Math.floor(count / 2) ? 0.39 : t - 1.55
            rect(trim, u - 0.64, bottom, u + 0.64, t, 0.06)
            light = occupied && lamps() < 0.49 ? 0.42 + lamps() * 0.72 : 0
            rect(glass, u - 0.52, bottom + 0.1, u + 0.52, t - 0.1, 0.09)
            rect(transom, u - 0.51, t - 0.74, u + 0.51, t - 0.12, 0.105)
            light = 0
            rect(trim, u - 0.52, t - 0.81, u + 0.52, t - 0.74, 0.12)
            rect(trim, u - 0.026, bottom + 0.1, u + 0.026, t - 0.1, 0.122)
            if (bottom > 0.39 && length > 2.45 && Math.sin(x * 12) < 0.45) {
              const shutter = tint(0x334743)
              for (const dir of [-1, 1])
                rect(shutter, u + dir * 0.81 - 0.155, bottom, u + dir * 0.81 + 0.155, t, 0.07)
            }
            if (bottom === 0.39) {
              const door = tint(0x59382a)
              rect(door, u - 0.53, bottom, u + 0.53, t - 0.81, 0.14)
              const span = Math.min(2.35, length - 0.06)
              block(door, u, 0.21, side * (d + 0.86), 2 * span, 0.18, 1.72)
              block(trim, u, 0.255, side * (d + 1.72), 2 * span, 0.113, 0.066)
              // A sheltered entry porch with daylight under the outer beam.
              block(roof, u, 3.07, side * (d + 0.97), 2 * span + 0.35, 0.16, 1.94)
              block(trim, u, 2.93, side * (d + 1.62), 2 * span + 0.16, 0.16, 0.19)
              for (const j of [-1, 1]) {
                const edge = u + j * (span - 0.11)
                block(door, edge, bottom - 6, side * (d + 1.53), 0.21, 6.31 - bottom, 0.21)
                block(trim, edge, 0.39, side * (d + 1.53), 0.143, 2.57, 0.143)
                block(trim, edge, 1.24, side * (d + 0.81), 0.12, 0.098, 1.54)
                const len = span - 0.92
                if (len > 0.1) {
                  block(trim, u + j * (0.84 + len * 0.5), 1.24, side * (d + 1.53), len, 0.098, 0.12)
                  for (let q = 0.89; q < span - 0.16; q += 0.28)
                    block(trim, u + j * q, 0.38, side * (d + 1.53), 0.054, 0.87, 0.054)
                }
              }
              // Stop the treads as soon as their nosing runs into the hillside.
              for (let k = 0; k < 24; k++) {
                const z0 = side * (d + 1.86 + 0.286 * k),
                  v = 0.2 - k * 0.19
                if (v < grade(x + c * u - sn * z0, z + sn * u + c * z0) - y - 0.25) break
                block(tint(0x5b4639), u, v - 0.2, z0, 1.72, 0.18, 0.285)
                block(tint(0xc2a386), u, v - 0.04, z0, 1.79, 0.05, 0.326)
                for (const dir of [-1, 1]) {
                  if (k % 4 === 0) block(trim, u + dir * 0.84, v - 0.22, z0, 0.104, 1.13, 0.105)
                  const start = z0 - side * 0.144,
                    end = z0 + side * 0.144
                  const rail = u + dir * 0.84
                  face(
                    trim,
                    [rail, v + 1.02, start],
                    [rail, v + 0.83, end],
                    [rail, v + 0.74, end],
                    [rail, v + 0.93, start],
                  )
                }
              }
            }
          }
        }
      }
    }
  })
  const cottages = mesh(scene, walls, faces, paint)
  cottages.castShadow = true
  cottages.geometry.setAttribute('detail', new T.Float32BufferAttribute(details, 4))
  cottages.material.onBeforeCompile = (shader) => {
    shader.uniforms.sunlight = day
    shader.vertexShader =
      'attribute vec4 detail; varying vec4 facade;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfacade=detail;',
      )
    shader.fragmentShader =
      'uniform float sunlight; varying vec4 facade;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      float course=facade.x*6.3;
      float bevel=smoothstep(0.,.15,fract(course));
      if(facade.z>1.5){
        float sky=.5+.5*sin(facade.w*1.7+facade.x*.9);
        totalEmissiveRadiance+=sunlight*vec3(.079,.132,.16)*sky*sky;
      }else{
        diffuseColor.rgb*=1.-.21*(1.-bevel)*max(0.,facade.z)*(1.-smoothstep(.2,.8,fwidth(course)));
      }
      if(facade.z<-.5){
        vec2 block=vec2(facade.w*1.39,(facade.x-.35)*3.14);
        block.x+=floor(block.y)*.47;
        vec2 edge=abs(fract(block)-.5);
        float joint=smoothstep(.44,.49,max(edge.x,edge.y));
        float stone=fract(sin(dot(floor(block),vec2(31.52,49.47)))*331.2);
        diffuseColor.rgb*=.79+.42*stone-.26*joint;
      }
      diffuseColor.rgb*=mix(.55,1.,smoothstep(-3.8,.6,facade.x));
      totalEmissiveRadiance+=vec3(1.45,.63,.195)*facade.y*(1.-smoothstep(.03,.63,sunlight));
      `,
      )
  }
}
function shoreline(scene, dormant) {
  const pts = [],
    colors = [],
    idx = [],
    rocks = [],
    obj = new T.Object3D()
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
      rocks.push([x, h, z])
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
      const lean = (1.2 - s / length) * 0.42,
        mid = lean * 0.32
      pts.push(
        X - w * c,
        h - 0.18,
        Z + w * b,
        X + w * c,
        h - 0.18,
        Z - w * b,
        X + mid * b - w * c * 0.57,
        h + s * 0.66,
        Z + mid * c + w * b * 0.57,
        X + mid * b + w * c * 0.57,
        h + s * 0.66,
        Z + mid * c - w * b * 0.57,
        X + lean * b,
        h + s,
        Z + lean * c,
      )
      idx.push(f, f + 2, f + 1, f + 1, f + 2, f + 3, f + 2, f + 4, f + 3)
      const col = tint(
        pick(dormant ? [0xba8d53, 0xd4b675, 0x997348] : [0x979445, 0xaab04a, 0xb0a864, 0x728441]),
        0.65 + rng() * 0.5,
      )
      colors.push(...tint(0x4d4429), ...tint(0x594e30), ...col, ...col, ...col.multiplyScalar(1.36))
      if (k === 0 && j % 3 === 0) {
        const top = h + length * 0.985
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
  // Folded leaves collect in small drifts on the woodland floor.
  const scatter = random(149)
  const hedges = []
  for (const [x, z, w, l, a] of gis.houses) {
    if (bathhouse(x, z) || height(x, z) > 28) continue
    for (const side of [-1, 1])
      for (let j = 0; j < 14; j++) {
        const u = (scatter() - 0.5) * w * 1.22,
          v = side * (l / 2 + scatter() * 2.7 + 0.62)
        if (Math.abs(u) < 1.56) continue
        const X = x + Math.cos(a) * u - Math.sin(a) * v,
          Z = z + Math.sin(a) * u + Math.cos(a) * v
        const y = grade(X, Z)
        if (y > 0.28) hedges.push([X, y, Z, 0.78 + scatter() * 2.55])
      }
  }
  for (let i = 0; i < 560; i++) {
    const p = offset(start, -7 - scatter() * 51, (scatter() - 0.5) * 96)
    const y = grade(p.x, p.z)
    if (y > 0.42 && !clearing(p.x, p.z)) hedges.push([p.x, y, p.z, 0.3 + scatter() ** 2 * 1.53])
  }
  shrubs(scene, hedges, dormant)
  const gravelStart = rocks.length
  // A broken band of small wave-washed stones on the wet sand.
  for (let i = 0; i < 660; i++) {
    const x = beach.x + scatter() * 42 - 21,
      z = beach.z + scatter() * 42 - 21
    if (sand(x, z) && Math.abs(grade(x, z)) < 0.21) rocks.push([x, 0, z])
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
  mesh(scene, pts, idx, colors)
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
  const m = new T.InstancedMesh(
    stone,
    new T.MeshStandardMaterial({ vertexColors: true }),
    rocks.length,
  )
  rocks.forEach(([x, y, z], i) => {
    obj.position.set(
      x,
      grade(x, z) - (i < gravelStart ? 0.063 + 0.13 * Math.abs(Math.sin(x)) : 0.041),
      z,
    )
    obj.rotation.set(rng() * 0.5, rng() * 6, rng() * 0.3)
    obj.scale.set(0.15 + rng() * 0.86, 0.14 + rng() * 0.44, 0.2 + rng() * 0.7)
    if (i >= gravelStart) {
      obj.scale.multiplyScalar(0.052 + rng() ** 3 * 0.19)
      if (sand(x, z)) obj.position.y = height(x, z) - 0.012
      else obj.position.y += 0.062
    }
    obj.updateMatrix()
    m.setMatrixAt(i, obj.matrix)
    m.setColorAt(i, tint(pick([0x9b958c, 0x8a8177, 0x777a74]), 0.65 + rng()))
  })
  m.castShadow = m.receiveShadow = true
  scene.add(m)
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
export function landscape(scene, month, survey) {
  const gravel = groundTexture()
  const terrain = ground(scene, survey, month >= 11 || month < 4, gravel)
  const shade = new Float32Array(terrain.userData.firstDetail)
  forestMeshes(scene, month, shade)
  town(scene, shade, gravel, survey.day)
  // Interpolate the same baked woodland and building shadows over the
  // additional vertices, even where the ground colour is overridden.
  const { position, color } = terrain.attributes
  for (let i = 0; i < position.count; i++) {
    let k = shade[i]
    if (i >= shade.length) {
      const u = (position.getX(i) + 1500) / 4,
        v = (position.getZ(i) + 1500) / 4
      const j = Math.floor(u) + Math.floor(v) * 751
      const row = (n) => T.MathUtils.lerp(shade[n], shade[n + 1], u % 1)
      k = T.MathUtils.lerp(row(j), row(j + 751), v % 1)
    }
    if (k < 1) color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k)
  }
  shoreline(scene, month >= 10 || month < 5)
  buildSites(scene, month, terrain)
  const map = deckTexture()
  piers(scene, map, survey.rain)
}
