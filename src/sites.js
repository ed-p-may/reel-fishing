import { boltInset, signFace } from './signs.js'
import { pierWalk } from './pier-walk.js'
import * as T from 'three'
import { bankSlope, glacialStone, stoneMaterial } from './stone.js'
import { timber } from './timber.js'
import { height, offset, patchHeight, random } from './lake.js'
import { surface, ramp, east, west as westBounds } from './access.js'
import { shrubs } from './woodland.js'

const west = (u, r) => offset(ramp, -u, r)
const V = (...args) => new T.Vector3(...args)
const oak = 0x907453,
  pine = 0xb5a17c,
  silver = 0xc0b9a6,
  dark = 0x514e47,
  white = 0xe3e1d5

// Same instancing and seasonal foliage as the rest of the woods.
export function landmarkTrees(sets) {
  const rng = random(204)
  function add({ x, z }, h, id = 0) {
    sets[id].push([x, height(x, z) - 0.4, z, h, rng() * 3])
  }
  for (const u of [17, 24, 38, 56, 62, 85, 90, 106, 122, 141])
    add(west(u, 17 + rng() * 3), 15 + 8 * rng(), Math.floor(rng() * 3))
  for (const u of [9, 13, 19, 23, 26, 29, 39]) add(west(u, -28 - rng() * 4), 17 + 6 * rng(), 1)
  for (const [x, z, h, id] of [
    [105, 979, 17, 1],
    [66, 975, 17, 4],
    [59, 972, 17, 4],
    [62, 974, 17, 5],
    [73, 978, 19, 1],
    [52, 963, 14, 1],
    [49, 967, 17, 1],
    [114, 919, 20, 3],
    [87, 925, 19, 4],
    [102, 936, 19, 3],
    [136, 953, 18, 4],
    [143, 962, 17, 5],
    [154, 961, 14, 4],
    [151, 951, 20, 5],
    [119, 919, 16, 1],
  ])
    add({ x, z }, h, id)
}

const limits = []
export function obstructed(x, z) {
  if (!east(x, z) && !westBounds(x, z)) return false
  return limits.some(
    ([a, b, c, s, w, d]) =>
      Math.abs((x - a) * c - (z - b) * s) < w && Math.abs((x - a) * s + (z - b) * c) < d,
  )
}

// A shared leaf texture keeps the outer crown translucent without thousands
// of cylinders. Each spray follows the last segment of a real 3D branch.
function sprayMaterial(month, rain) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d'),
    r = random(306)
  ctx.lineCap = 'round'
  // Bunches of maple leaves surround a shaded core, with loose sprays at
  // the margin. All are drawn from the same seed in summer and autumn.
  for (let i = 0; i < 128; i++) {
    const a = i * 2.4
    const d = 156 * Math.sqrt(r()) * (1 + 0.146 * Math.cos(5 * a))
    const x = 256 + Math.sin(a) * d
    const y = 256 + Math.cos(a) * d
    const hue = month === 10 ? 13 + r() * 29 : 70 + r() * 29
    const light = 10 + r() * 17 + d * 0.071
    for (let j = 0; j < 18; j++) {
      const t = j * 2.4 + a, reach = r() * 53
      ctx.fillStyle = 'hsl(' + hue + ',40%,' + (light + r() * 17) + '%)'
      ctx.beginPath()
      const length = 6 + r() * 5, width = 4 + r() * 4
      ctx.setTransform(Math.sin(t), Math.cos(t), -Math.cos(t), Math.sin(t),
        x + reach * Math.sin(t), y + reach * Math.cos(t))
      ctx.moveTo(-length, 0)
      ctx.lineTo(-length * 0.55, width)
      ctx.lineTo(0, width * 0.54)
      ctx.lineTo(length * 0.72, width * 0.82)
      ctx.lineTo(length * 0.55, width * 0.33)
      ctx.lineTo(length * 1.19, 0)
      ctx.lineTo(length * 0.49, -width * 0.36)
      ctx.lineTo(length * 0.77, -width * 0.92)
      ctx.lineTo(-length * 0.26, -width * 0.51)
      ctx.lineTo(-length * 0.63, -width)
      ctx.fill()
    }
  }
  ctx.resetTransform()
  ctx.globalCompositeOperation = 'destination-over'
  const core = ctx.createRadialGradient(256, 256, 66, 256, 256, 203)
  const shade = month === 10 ? '124,65,21' : '62,85,26'
  core.addColorStop(0, 'rgba(' + shade + ',.97)')
  core.addColorStop(0.63, 'rgba(' + shade + ',.29)')
  core.addColorStop(1, 'rgba(' + shade + ',.05)')
  ctx.fillStyle = core
  ctx.fillRect(0, 0, 512, 512)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const material = new T.MeshLambertMaterial({
    map: tex,
    transparent: true,
    forceSinglePass: true,
    alphaTest: 0.345,
    side: T.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.fragmentShader = 'uniform float rain;\n' + shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
      float cut=alphaTest+1.07*(1.-smoothstep(.23,.6,facing));
      diffuseColor.a=smoothstep(cut-.07,cut+.184,diffuseColor.a);
      if(diffuseColor.a<.33) discard;`,
    ).replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      normal=normalize(.38*normal + mat3(viewMatrix)*vec3(0.,.79,0.) + vec3((vMapUv-.5)*1.45,.18));`,
    ).replace(
      '#include <opaque_fragment>',
      `
      float margin=smoothstep(.09,.42,length(vMapUv-.5));
      float canopyLight=smoothstep(.08,.92,vMapUv.y);
      outgoingLight*=(.63+.83*canopyLight)*(1.-.32*margin);
      outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.3,.57,.13))),rain*.4)*(1.-rain*.22);
      #if NUM_DIR_LIGHTS > 0
        vec3 sun=directionalLights[0].direction;
        float back=pow(max(0.,dot(sun,-normalize(vViewPosition))),2.);
        outgoingLight+=reflectedLight.indirectDiffuse*directionalLights[0].color
          *vec3(1.,.76,.41)*margin*(.048+1.03*back);
      #endif
      #include <opaque_fragment>
      `,
    )
  }
  return material
}

// Parked vehicles are generic silhouettes with no identifying markings.
function wagon(k, p, a, body, pickup = false) {
  const { at, box, solid, face, point } = k
  at(p, a, 0, 1.89, 4.62)
  const glass = 0x495d63,
    tire = 0x242326
  box(tire, 0, 0.4, 0, 1.78, 0.25, 4.25)
  box(body, 0, 0.733, 0, 1.87, 0.54, 4.55)
  box(body, 0, 1.026, 1.61, 1.82, 0.09, 1.26)
  const rear = pickup ? -0.42 : -1.93
  for (const s of [-1, 1]) {
    face(
      glass,
      point(0.93 * s, 0.98, rear - 0.28),
      point(0.93 * s, 0.98, 1.16),
      point(0.79 * s, 1.64, 0.52),
      point(0.79 * s, 1.64, rear),
    )
    box(body, 0, 0.49, 2.28 * s, 1.86, 0.16, 0.085)
    box(white, s * 0.68, 0.87, 2.28, 0.44, 0.18, 0.038)
    box(0xa53724, s * 0.72, 0.8, -2.285, 0.33, 0.31, 0.042)
    box(body, 0.86 * s, 1.31, 0.04, 0.098, 0.71, 0.095, 0, 0, s * 0.203)
    box(body, s * 0.99, 1.18, 0.87, 0.21, 0.127, 0.115)
    for (const z of [-1.46, 1.46]) {
      for (const [r, c, t] of [
        [0.371, tire, 0.84],
        [0.21, 0x9f9fa0, 0.93],
        [0.104, 0x474847, 0.944],
      ]) {
        solid(
          new T.CylinderGeometry(r, r, 0.272, 18),
          c,
          V(1, 1, 1),
          V(t * s, 0.33, z),
          new T.Quaternion().setFromAxisAngle(V(0, 0, 1), 1.57),
        )
      }
    }
  }
  for (const [bottom, top] of [
    [1.16, 0.52],
    [rear - 0.28, rear],
  ])
    face(
      glass,
      point(-0.93, 0.98, bottom),
      point(0.93, 0.98, bottom),
      point(0.79, 1.64, top),
      point(-0.79, 1.64, top),
    )
  box(body, 0, 1.661, (rear + 0.52) / 2, 1.64, 0.08, 0.64 - rear)
  for (const s of [-1, 1]) {
    box(silver, s * 0.91, 1, 0, 0.034, 0.026, 2.3)
    box(silver, s * 0.938, 0.86, -0.24, 0.024, 0.035, 0.21)
    box(tire, s * 0.63, 1.74, 0.5 * (rear + 0.52), 0.049, 0.084, 0.37 - rear)
    for (const [z, d] of [
      [rear - 0.13, 0.38],
      [0.84, -0.76],
    ])
      box(body, s * 0.86, 1.3, z, 0.085, 0.85, 0.085, d, 0, 0.2 * s)
  }
  box(tire, 0, 0.793, 2.29, 0.82, 0.25, 0.061)
  if (pickup) box(tire, 0, 1.01, -1.45, 1.65, 0.033, 1.46)
}

// Last year's dry stems north of the bathing strip, and a loose wash
// of leaves, bark and pebbles where the waves reach the sand.
function waterEdge(k, month) {
  const { face, rand, washPiece } = k
  const dormant = month < 5 || month > 9
  for (let i = 0; i < 1450; i++) {
    const z = 914 + 22 * rand(),
      x = 79 - (z > 926 ? (z - 926) * 0.97 : 0) + (rand() - 0.5) * 5
    const y = height(x, z)
    if (y < -0.26 || y > 0.26) continue
    const h = 0.49 + rand() * 0.88
    for (let j = 0; j < 4; j++) {
      const dx = rand() * 0.31,
        dz = rand() * 0.32
      face(
        dormant ? (rand() < 0.4 ? 0xd2b377 : 0xb69968) : 0x777e36,
        V(x + dx - 0.018, y - 0.12, z + dz),
        V(x + dx + 0.018, y - 0.12, z + dz + 0.026),
        V(x + 0.36 * rand(), y + h * rand(), z + 0.53 * rand()),
      )
    }
  }
  // Keep the original scatter stream intact for all later beach props.
  const detail = random(17247)
  for (let j = 0; j < 4500; j++) {
    const x = 47 + rand() * 25,
      z = 942 - (x - 60) * 0.616 + rand() * 2.1 - 1.2
    const y = height(x, z)
    if (y < 0.012 || y > 0.119 + rand() * 0.044) continue
    const r = 0.009 + rand() ** 2 * 0.051
    const warm = rand() < 0.55
    const kind = detail()
    const angle = detail() * Math.PI
    const c = Math.cos(angle), s = Math.sin(angle)
    const length = r * (kind < 0.1 ? 2.37 : kind < 0.38 ? 1.36 : 0.78 + detail() * 0.37)
    const width = kind < 0.1 ? 0.004 : length * (kind < 0.38 ? 0.34 : 0.68)
    const rise = kind < 0.38 ? 0.0049 : 0.003 + width * (0.16 + 0.27 * detail())
    k.shadeSand?.(x, z, Math.sqrt(length * width))
    const top = V(x, patchHeight(x, z) + rise, z)
    const tone = kind < 0.1 ? 0x67492e : kind < 0.38 ? (warm ? 0xb18d4d : 0x795b32)
      : warm ? 0x917a66 : 0x695745
    const col = new T.Color(tone).multiplyScalar(0.49 + detail() * 0.77)
    const rim = []
    const sides = kind < 0.38 ? 7 : 9
    for (let i = 0; i < sides; i++) {
      const a = i * 2 * Math.PI / sides
      const u = length * Math.cos(a) * (0.8 + detail() * 0.35)
      const v = width * Math.sin(a) * (0.86 + detail() * 0.27)
      const X = x + u * c + v * s, Z = z + u * s - v * c
      rim.push(V(X, patchHeight(X, Z) - (kind < 0.38 ? 0.0015 : 0.0027), Z))
    }
    washPiece(col, top, rim)
  }
}

// Batch static timber, siding and hardware per site. +Z is the front
// of a prop. All model dimensions, including the sawn sections, are metres.
function kit(scene, material, maps, winter, rain) {
  const sprays = [],
    barkUV = []
  const foliage = random(617)
  const exposure = []
  function spray(a, b, inner = false) {
    const seed = inner ? foliage : rand
    const scale = inner ? 1.67 + 0.65 * seed() : 1.57 + seed() * 1.12
    const angle = seed() * Math.PI * 2
    if (winter) return
    const light = 0.33 + 0.85 * T.MathUtils.smoothstep(b.y, 7, 15)
    for (let i = 0; i < (inner ? 2 : 3); i++) {
      const theta = angle + i * 2.4
      const tip = a.clone().lerp(b, inner ? 0.26 + i * 0.61 : 0.09 + 0.39 * i)
      tip.x += 0.064 * scale * Math.cos(theta)
      tip.z += 0.064 * scale * Math.sin(theta)
      const span = scale * (0.71 + foliage() * 0.37)
      const tilt = 0.25 + foliage() * 0.6
      for (const side of [-1, 1]) {
        const rot = new T.Quaternion().setFromEuler(new T.Euler(side * tilt, theta + side * 0.68, foliage() - 0.5, 'YXZ'))
        sprays.push(new T.Matrix4().compose(point(...tip), rot, V(span, span * 0.83, span)))
        const tone = light * (0.48 + foliage() * 0.73)
        exposure.push(new T.Color(tone, tone, tone * 0.94))
      }
    }
  }
  const pts = [],
    colors = [],
    indices = [],
    rand = random(703)
  let origin, angle
  function at(p, yaw = 0, lift = 0, w = 0, d = 0, stone = null) {
    origin = V(p.x, height(p.x, p.z) + lift, p.z)
    angle = yaw
    if (w) limits.push([p.x, p.z, Math.cos(yaw), Math.sin(yaw), w / 2 + 0.18, d / 2 + 0.18, stone])
  }
  const up = V(0, 1, 0)
  const point = (x, y, z) => V(x, y, z).applyAxisAngle(up, angle).add(origin)
  function face(col, ...points) {
    const i = pts.length / 3,
      c = new T.Color(col)
    for (const p of points) {
      pts.push(...p)
      barkUV.push(0, -1, 0)
      colors.push(...c)
    }
    indices.push(i, i + 1, i + 2)
    if (points.length === 4) indices.push(i, i + 2, i + 3)
  }
  function washPiece(col, top, rim) {
    const base = pts.length / 3
    pts.push(...top)
    colors.push(...col)
    barkUV.push(0, -1, -1)
    for (let i = 0; i < rim.length; i++) {
      pts.push(...rim[i])
      const shade = 0.48 + 0.14 * Math.sin(i * 3.49 + top.x * 4)
      colors.push(col.r * shade, col.g * shade, col.b * shade)
      barkUV.push(0, -1, -1)
      indices.push(base, base + 1 + i, base + 1 + (i + 1) % rim.length)
    }
  }
  const cube = new T.BoxGeometry(),
    unit = V(0, 1, 0)
  function solid(geo, col, scale, center, q, tint = 0.91 + 0.14 * rand()) {
    const i = pts.length / 3,
      c = new T.Color(col).multiplyScalar(tint)
    const attr = geo.attributes.position
    for (let j = 0; j < attr.count; j++) {
      const v = V().fromBufferAttribute(attr, j).multiply(scale).applyQuaternion(q).add(center)
      pts.push(...point(...v))
      if (col === 0x695f56) {
        const uv = geo.attributes.uv
        const phase = geo.userData.phase || 0
        barkUV.push(
          uv.getX(j) * Math.max(1, Math.round(scale.x * 5)) + phase + 0.12 * Math.sin(uv.getY(j) * 5 + phase),
          uv.getY(j) * scale.y * 0.49 + phase * 0.64,
          geo.userData.collar?.(uv.getY(j)) ?? 0,
        )
      } else if (geo.userData.zinc) {
        // A-frame tubes carry height above grade for the weathered foot.
        const foot = geo.userData.leg ? (attr.getY(j) + 0.5) * scale.y - 0.108 : 1
        barkUV.push(foot, -2, 0)
      } else if (geo.userData.rubber) {
        barkUV.push(attr.getZ(j), -3, 0)
      } else barkUV.push(0, -1, 0)
      colors.push(...c)
    }
    if (geo.index) for (const k of geo.index.array) indices.push(i + k)
    else for (let k = 0; k < attr.count; k++) indices.push(i + k)
  }
  function box(col, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    solid(
      cube,
      col,
      V(w, h, d),
      V(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
    )
  }
  function beam(col, a, b, w, d = w, geo = cube) {
    const v = V(...b).sub(V(...a))
    solid(
      geo,
      col,
      V(w, v.length(), d),
      V(...a).lerp(V(...b), 0.5),
      new T.Quaternion().setFromUnitVectors(unit, v.normalize()),
    )
  }
  const lumber = timber(scene, maps, rain, point, rand)
  const { board, contact } = lumber
  const head = new T.CylinderGeometry(0.65, 1, 1, 7)
  function bolt(x, y, z, direction = 'up') {
    const small = direction === 'post'
    const side = direction === 'side' || small
    const face = direction === 'back'
    const q = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), side ? -Math.sign(x) * Math.PI / 2 : 0)
    if (face) q.setFromAxisAngle(V(1, 0, 0), Math.PI / 2)
    const r = face ? 0.006 : small ? 0.01 : side ? 0.017 : 0.0095
    solid(head, face || small ? 0x5e5a54 : 0x87847c, V(r, 0.006, r), V(x, y, z), q, 1)
  }
  function finish() {
    lumber.finish()
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('barkUV', new T.Float32BufferAttribute(barkUV, 3))
    g.setAttribute('uv', g.attributes.barkUV)
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new T.Mesh(
      g,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, normalMap: maps?.barkNormal ?? null }),
    )
    mesh.castShadow = mesh.receiveShadow = true
    mesh.material.onBeforeCompile = (shader) => {
      shader.uniforms.rain = rain
      shader.uniforms.trunk = { value: maps.bark }
      shader.uniforms.lichen = { value: maps.lichen }
      shader.vertexShader =
        'attribute vec3 barkUV; varying vec2 trunkUV; varying float collar; varying vec3 pSite;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\npSite=position; trunkUV=barkUV.xy; collar=barkUV.z;',
        )
      shader.fragmentShader =
        'uniform float rain; uniform sampler2D trunk, lichen; varying vec2 trunkUV; varying float collar; varying vec3 pSite;\n' +
        shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `
 if(trunkUV.y>=0.) {
   #include <normal_fragment_maps>
 }
 if(trunkUV.y < -2.5) {
   float rim=1.-abs(dot(normal,normalize(vViewPosition)));
   float scuff=smoothstep(.069,.078,abs(trunkUV.x));
   float rub=.54+.26*sin(pSite.x*44.+pSite.z*15.)+.15*sin(119.*pSite.x);
   diffuseColor.rgb+=vec3(.027,.024,.019)*scuff*rub;
   diffuseColor.rgb*=1.-rain*.56;
   diffuseColor.rgb+=vec3(.12,.15,.21)*rain*(.039+1.67*pow(rim,6.));
 } else if(trunkUV.y < -1.5) {
   vec3 view=normalize(vViewPosition);
   vec3 reflected=reflect(-view,normal);
   float sky=dot(reflected,viewMatrix[1].xyz);
   float edge=1.-abs(dot(normal,view));
   vec3 fleck=fract(floor(pSite*46.)*.1031);
   fleck+=dot(fleck,fleck.yzx+33.33);
   float zinc=(fract((fleck.x+fleck.y)*fleck.z)-.5)*(1.-smoothstep(3.,12.,length(vViewPosition)));
   float exposure=smoothstep(-.22,.12,sky);
   float line=pow(max(0.,dot(reflected,mat3(viewMatrix)*normalize(vec3(.42,.32,.84)))),18.+rain*20.);
   vec3 sheen=mix(vec3(.16,.127,.085),vec3(.76,.86,1.),exposure);
   diffuseColor.rgb*=vec3(.78,.88,1.)*(.58+(.23+.13*rain)*zinc)*(1.-.62*rain);
   float clean=smoothstep(.003,.113,diffuseColor.b);
   float dull=.82+(1.-.35*rain)*(.23*sin(pSite.y*13.+pSite.x*17.+sin(pSite.z*13.))+.18*zinc);
   diffuseColor.rgb+=clean*dull*sheen*(.135+.52*edge+.55*line+rain*(.04+.55*edge*edge))+vec3(.34,.39,.43)*line*clean;
   #if NUM_DIR_LIGHTS > 0
     float sun=pow(max(0.,dot(reflected,directionalLights[0].direction)),14.+rain*24.);
     float warm=pow(max(0.,dot(normal,directionalLights[0].direction)),9.);
     diffuseColor.rgb+=directionalLights[0].color*clean*(sun*.48+warm*vec3(.32,.213,.038));
   #endif
   float soil=1.-smoothstep(.013,.158,trunkUV.x+.046*zinc);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.061,.046,.026),soil*.97);
 }
 if(trunkUV.y>=0.) {
   // Across a fork the parent and child share vertical grain in world space.
   vec2 grainUV=vec2((pSite.x-pSite.z)*.68+.026*sin(pSite.y*3.),pSite.y*.54);
   vec3 ridges=mix(texture2D(trunk,trunkUV).rgb,texture2D(trunk,grainUV).rgb,.69*collar);
   float fine=texture2D(trunk,trunkUV*vec2(2.,2.3)+.37).r;
   vec3 tone=clamp(-.115+ridges*7.86+(fine-.13)*1.94,.11,2.29);
   float patches=texture2D(lichen,trunkUV*vec2(2.,1.8)).g;
   float moss=smoothstep(.25,.47,patches+.19*fine)*(1.-collar);
   diffuseColor.rgb*=tone*vec3(.94,1.04,1.16);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.242,.129)*(.57+patches),moss*.85);
   float edge=1.-abs(dot(normal,normalize(vViewPosition)));
   diffuseColor.rgb*=1.-.57*rain;
   diffuseColor.rgb+=vec3(.046,.052,.057)*rain*pow(edge,3.);
 }
 if(collar<-.5) {
   float chip=texture2D(lichen,pSite.xz*2.87).r;
   float edge=1.-abs(dot(normal,normalize(vViewPosition)));
   diffuseColor.rgb*=clamp(.48+3.44*chip,.51,1.52)*(1.-rain*.41);
   diffuseColor.rgb+=vec3(.08,.065,.04)*edge*edge*(.42+.9*rain);
 }
 vec3 p = pSite*vec3(83.,11.,87.);
 p.xz += sin(p.y*.35+p.zx*.18)*.72;
 vec3 n = fract(floor(p)*.1031);
 n += dot(n,n.yzx+33.33);
 float grain=fract((n.x+n.y)*n.z);
 diffuseColor.rgb*=1.+(grain-.5)*(trunkUV.y < -1.5 ? .04 : .25)*(1.-smoothstep(4.,23.,length(vViewPosition)));
 `,
        )
    }
    scene.add(mesh)
    if (sprays.length) {
      const tuft = new T.PlaneGeometry(1, 1, 2, 2)
      const pos = tuft.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const d = pos.getX(i) ** 2 + pos.getY(i) ** 2
        pos.setZ(i, 0.049 - 0.191 * d)
      }
      tuft.computeVertexNormals()
      const cards = new T.InstancedMesh(tuft, material, sprays.length)
      exposure.forEach((light, i) => cards.setColorAt(i, light))
      sprays.forEach((m, i) => cards.setMatrixAt(i, m))
      cards.castShadow = true
      cards.receiveShadow = true
      scene.add(cards)
    }
  }
  function rail(p, q) {
    const n = Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / 2.65)
    const a = Math.atan2(p.z - q.z, q.x - p.x)
    let last
    for (let i = 0; i <= n; i++) {
      const x = p.x + ((q.x - p.x) * i) / n,
        z = p.z + ((q.z - p.z) * i) / n
      at({ x, z }, a, 0, 0.17, 0.17)
      box(pine, 0, 0.29, 0, 0.18, 0.84, 0.18)
      box(dark, 0, 0.54, 0.165, 0.046, 0.046, 0.02)
      if (last) {
        const dx = Math.hypot(x - last.x, z - last.z),
          dy = height(x, z) - height(last.x, last.z)
        box(
          pine,
          -dx / 2,
          0.56 - dy / 2,
          0.12,
          Math.hypot(dx, dy) + 0.025,
          0.19,
          0.074,
          0,
          0,
          Math.atan2(dy, dx),
        )
        limits.push([(last.x + x) / 2, (last.z + z) / 2, Math.cos(a), Math.sin(a), dx / 2, 0.3])
      }
      last = { x, z }
    }
  }
  function sign(p, a, width, h, rows, base = 0.85, wood = pine, { crest, rockSeat } = {}) {
    at(p, a, 0, width, 0.13)
    const seed = Math.round(29 * p.x + 83 * p.z)
    const top = base + h
    const painted = wood === white
    const stud = width < 0.5 ? 0.067 : 0.102
    const pitch = width < 0.5 ? 0 : Math.min(width * 0.43, width / 2 - stud * 0.69)
    const fastening = (x, y, z, sign) => {
      const q = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), sign * Math.PI / 2)
      const radius = width < 0.5 ? 0.008 : sign > 0 ? 0.012 : 0.022
      solid(head, 0x604e36, V(radius, 0.003, radius), V(x, y, z), q, 1)
      solid(head, 0x988f80, V(radius * 0.64, sign > 0 ? 0.008 : 0.014, radius * 0.64), V(x, y, z + sign * 0.004), q, 1)
    }
    function trim(color, x, y, z, w, h, d) {
      solid(cube, color, V(w, h, d), V(x, y, z), new T.Quaternion(), 1)
    }
    const weather = random(seed)
    // Keep one seeded tint per post and one for the backing. Adjacent
    // site models share the random stream.
    if (!pitch) rand() // Preserve the former second parking post's tint.
    for (const s of pitch ? [-1, 1] : [0]) {
      const x = s * pitch
      const foot = point(x, 0, 0)
      const shoe = rockSeat && s < 0
      const grade = shoe ? rockSeat : height(foot.x, foot.z) - foot.y
      const bottom = shoe ? grade : grade - 0.19
      board(painted ? 0xfff7e6 : wood === pine ? 0xa39b84 : wood, x, (top + bottom) / 2, 0, stud, top - bottom, 0.102, 0, 0, 0, {
        silvered: painted, cuts: shoe ? [-0.04, 0.012] : [-0.19, -0.23, -0.31, -0.43, 0.012], foot: grade,
      })
      if (shoe) {
        // The stone falls about 40 mm across the post. Bed the anchor
        // flange on that rake and bring the narrow stem up to level.
        const bevel = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.38)
        trim(0x504d43, x, grade - 0.025, 0, 0.079, 0.068, 0.09)
        solid(cube, 0x4c4941, V(0.182, 0.032, 0.157), V(x, grade - 0.054, 0), bevel, 1)
        solid(cube, 0x29271f, V(0.187, 0.016, 0.162), V(x, grade - 0.066, 0), bevel, 1)
        for (const dx of [-0.064, 0.064]) {
          for (const dz of [-0.056, 0.056])
            solid(head, 0xaa9f7f, V(0.014, 0.022, 0.014), V(x + dx, grade - 0.031 - 0.4 * dx, dz), bevel, 1)
        }
        for (const dx of [-0.055, 0.055]) trim(0x777365, x + dx, grade + 0.046, 0, 0.009, 0.104, 0.093)
      } else {
        contact(x, 0, 0.166, 0.57)
        if (painted) {
          for (let j = 0; j < 48; j++) {
            const a = weather() * 6.28, r = 0.069 + 0.081 * weather()
            const u = x + r * Math.cos(a), v = r * Math.sin(a)
            const y = grade + 0.028 + 0.089 * weather()
            const tint = winter ? 0xa18150 : weather() < 0.5 ? 0x817130 : 0x616725
            face(tint, point(u, grade - 0.021, v), point(u + 0.014, grade - 0.021, v + 0.011),
              point(u + 0.032 * Math.sin(a), y, v + 0.023 * Math.cos(a)))
          }
        }
      }
      for (const dx of [-1, 1])
        trim(0x74664e, x + dx * stud / 2, base + h / 2, 0.049, 0.015, h, 0.006)
      const inset = boltInset(width, h)
      for (const y of [base + inset, top - inset]) {
        fastening(x, y, 0.098, 1)
        fastening(x, y, -0.052, -1)
      }
    }
    board(painted ? 0xb2a992 : wood, 0, base + h / 2, 0.072, width + 0.021, h + 0.021, 0.042, 0, 0, 0, { silvered: painted, backing: true, crest })
    function mount(mesh, y, z) {
      mesh.position.copy(point(0, y, z))
      mesh.rotation.y = a
      scene.add(mesh)
    }
    mount(signFace(width, h, rows, rain, seed, pitch, crest), base + h / 2, 0.097)
    if (!crest) return

    for (const [y, tint] of [[base + 0.134, 0.29], [top - 0.271, 0.55]]) {
      board(0x9d9279, 0, y, 0.03, 2 * pitch - stud, 0.073, 0.042, 0, 0, 0, { extraTint: tint })
      for (const x of [-pitch + 0.091, pitch - 0.091]) fastening(x, y, 0.009, -1)
    }
    const y = top + 0.167
    trim(0x635c48, 0, top - 0.099, 0.049, 0.152, 0.227, 0.006)
    const disk = new T.CylinderGeometry(1, 1, 1, 48)
    board(0x9d9283, 0, top + 0.04, 0.022, 0.13, 0.49, 0.058, 0, 0, 0, { silvered: true })
    for (const [radius, z, depth, col] of [
      [0.19, 0.051, 0.042, 0xaaa08f],
      [0.184, 0.093, 0.007, 0xada089],
      [0.179, 0.1, 0.007, white],
      [0.158, 0.107, 0.004, 0x2f493c],
    ]) beam(col, [0, y, z], [0, y, z + depth], radius, radius, disk)
    for (const h of [top - 0.113, y])
      beam(0x797361, [0, h, -0.016], [0, h, -0.006], 0.013, 0.013, head)
    mount(signFace(0.288, 0.288, null, rain, seed + 7), y, 0.112)
  }
  // Use the existing opaque site batch for loose grit and the few blades
  // of grass that reach the stones from the lawn side of the parking lot.
  function boulderEdge(scale, grit) {
    for (let j = 0; j < 47; j++) {
      const a = grit() * Math.PI * 2, d = 0.8 + grit() * 0.21
      const p = point(Math.cos(a) * scale.x * d, 0, Math.sin(a) * scale.z * d)
      p.y = height(p.x, p.z)
      const r = 0.009 + 0.032 * grit() ** 2
      const tone = new T.Color(0x756956).multiplyScalar(0.23 + grit() * 0.49)
      const tip = p.clone().add(V(0, (0.2 + grit() * 0.22) * r, 0))
      const rim = [0, 1.3, 3.2, 4.6].map((t) =>
        p.clone().add(V(Math.sin(a + t), -0.24, Math.cos(a + t) * 0.74).multiplyScalar(r)))
      for (let k = 0; k < 4; k++) face(tone, rim[k], rim[(k + 1) % 4], tip)
      if (surface(p.x, p.z, p.y, false) !== 0x7c9544 || grit() > 0.68) continue
      for (let k = 0; k < 5; k++) {
        const t = k * 2.4, u = Math.cos(t), v = Math.sin(t)
        const base = p.clone().add(V(u * 0.016, -0.014, v * 0.016))
        face(winter ? 0x827044 : 0x6c7025, base, base.clone().add(V(-v * 0.014, 0, u * 0.014)),
          base.clone().add(V(u * 0.056, 0.058 + grit() * 0.112, v * 0.056)))
      }
    }
  }
  function boulders(locations) {
    const grit = random(819)
    const lift = 0.06
    const mineral = stoneMaterial(maps?.wash ?? null, rain)
    mineral.defines = { STONE_LIFT: lift }
    const rocks = new T.InstancedMesh(glacialStone(), mineral, locations.length)
    const forward = V(0, 0, 1)
    locations.forEach(([x, z], i) => {
      const yaw = rand() * 6
      const color = new T.Color(rand() < 0.5 ? 0xab9b86 : 0x827e70)
      const scale = V(0.7 + rand() * 0.51, 0.48 + rand() * 0.34, 0.55 + rand() * 0.41)
      at({ x, z }, yaw, 0, 0.92, 0.79, scale)
      const center = point(0, lift, 0)
      const q = new T.Quaternion().setFromAxisAngle(up, yaw)
        .multiply(new T.Quaternion().setFromAxisAngle(forward, rand()))
      bankSlope(rocks, i, x, z, height)
      rocks.setMatrixAt(i, new T.Matrix4().compose(center, q, scale))
      rocks.setColorAt(i, color.multiplyScalar(0.91 + 0.14 * rand()))
      boulderEdge(scale, grit)
    })
    rocks.castShadow = rocks.receiveShadow = true
    scene.add(rocks)
  }
  return { boulders, shadeSand: maps?.shadeSand, winter, spray, at, point, box, beam, board, bolt, contact, solid, face, washPiece, finish, rail, sign, rand }
}

// A forked trunk, irregular secondary limbs and a root flare at the water.
// The fine branch silhouette is particularly important in leaf-off months.
function hardwood(k, p, size, fork = false) {
  const { at, beam, rand } = k
  at(p, 0, 0, size * 0.045, size * 0.045)
  const taper = new T.CylinderGeometry(0.59, 1, 1, 11, 1, true)
  const bark = 0x695f56
  const form = random(Math.floor(867 + p.x * 7 + p.z * 157))
  // Reuse the ring topology. solid() copies the bent vertices into the
  // site batch immediately. A continuous trunk keeps bark across bends.
  const stems = [[9, 3], [14, 6], [24, 10], [40, 19]].map(
    ([sides, rings]) => new T.CylinderGeometry(1, 1, 1, sides, rings, true),
  )
  function stem(a, mid, b, radius, tip, order, tint) {
    const geo = stems[Math.max(0, order - 2)]
    const { position, uv } = geo.attributes
    const axis = b.clone().sub(a)
    const length = axis.length()
    const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize())
    const bend = mid.clone().sub(a.clone().lerp(b, 0.5)).applyQuaternion(q.clone().invert())
    const phase = (tint ?? form()) * Math.PI * 2
    geo.userData.phase = phase
    geo.userData.collar = order === 5 ? (t) => T.MathUtils.smoothstep(t, 0.23, 0.61)
      : order === 4 ? (t) => 1 - T.MathUtils.smoothstep(t, 0.1, 0.48) : null
    const twist = Math.sin(phase) * (order >= 4 ? 0.096 : 0.29)
    const crookAt = (t) => Math.sin(t * Math.PI * 2) * (order === 5 ? 0.049 : 0.11)
    for (let i = 0; i < position.count; i++) {
      const t = uv.getY(i)
      const angle = uv.getX(i) * Math.PI * 2 + twist * t
      const curve = 4 * t * (1 - t)
      const flute = 0.054 * Math.sin(7 * angle + phase + t) + 0.041 * Math.cos(11 * angle - 2 * t)
      const buttress = order === 5
        ? (0.37 + 0.21 * Math.sin(angle * 5 + phase)) * (1 - t) ** 5
        : 0.19 * Math.exp(-((t - 0.13) ** 2) * 84)
      const lip = order >= 4 ? 0.095 * Math.sin(13 * angle + 1.8 * Math.sin(t * 42 + phase)) : 0
      const union = order === 5 ? 1 : 0.26 + 0.74 * T.MathUtils.smoothstep(t, 0, order === 4 ? 0.28 : 0.16)
      const r = T.MathUtils.lerp(1, tip, t) * (1 + flute + buttress + lip) * union
        * (1 - 0.94 * T.MathUtils.smoothstep(t, order === 4 ? 0.79 : 0.87, 1))
      const crook = crookAt(t)
      position.setXYZ(i,
        r * Math.sin(angle) + crook * Math.sin(phase) + bend.x * curve / radius,
        t + bend.y * curve / length,
        r * Math.cos(angle) + crook * Math.cos(phase) + bend.z * curve / radius,
      )
    }
    k.solid(geo, bark, V(radius, length, radius), a, q, tint)
    // Place daughter limbs on the bowed centreline, including the crook.
    return (t) => {
      const drift = crookAt(t) * radius
      return bend.clone().multiplyScalar(4 * t * (1 - t))
        .add(V(drift * Math.sin(phase), length * t, drift * Math.cos(phase))).applyQuaternion(q).add(a)
    }
  }
  const grade = height(p.x, p.z)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + form() * 0.54
    const span = 1.29 + 0.48 * form()
    const end = V(Math.cos(a) * span, 0, Math.sin(a) * span)
    end.y = height(p.x + end.x, p.z + end.z) - grade - 0.14
    const ridge = end.clone().multiplyScalar(0.57).add(V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.29 * Math.sin(a * 5)))
    ridge.y += 0.089 + form() * 0.059
    const root = stem(V(0, 0.31 + 0.23 * form(), 0), ridge, end, size * 0.0153, 0.42, 3)
    const toe = end.clone().multiplyScalar(1.08).add(V(-0.4 * Math.sin(a), 0, 0.4 * Math.cos(a)))
    toe.y = height(p.x + toe.x, p.z + toe.z) - grade - 0.071
    k.soil?.(p, end, toe)
    const arch = root(0.64).lerp(toe, 0.26)
    arch.y = height(p.x + arch.x, p.z + arch.z) - grade + 0.055
    stem(root(0.39), arch, toe, size * 0.0048, 0.32, 2, 0.82 + 0.094 * Math.cos(a))
  }
  k.contact(0, 0, 1.63, 0.47)
  // At the launch and the beach the winter crown is seen against the
  // sky from both sides. Connect fine tapered forks to the actual limbs.
  const forks = random(Math.floor(7944 + p.x * 157 + p.z * 37))
  function twig(a, d, length, r, n) {
    const mid = a.clone().addScaledVector(d, length * 0.45)
    const end = a.clone().addScaledVector(d, length)
    const joint = mid.clone().addScaledVector(V(forks() - 0.5, 0.12, forks() - 0.5), length * 0.21)
    const right = V(d.z, 0, -d.x).normalize().multiplyScalar(r)
    const up = V().crossVectors(d, right)
    for (const side of [right, up]) {
      const j = twigPts.length / 3
      for (const [v, s] of [
        [a, 1],
        [joint, 0.62],
        [end, 0.18],
      ]) {
        for (const sign of [-1, 1]) twigPts.push(...v.clone().addScaledVector(side, s * sign))
      }
      twigIdx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3, j + 2, j + 3, j + 4, j + 4, j + 3, j + 5)
    }
    if (!n) return
    const angle = forks() * 6.28
    for (const side of [-1, 1]) {
      const axis = d
        .clone()
        .addScaledVector(
          V(Math.cos(angle) * side, 0.26, Math.sin(angle) * side),
          0.28 + forks() * 0.81,
        )
        .normalize()
      twig(side > 0 ? end : joint, axis, length * (0.54 + forks() * 0.34), r * 0.7, n - 1)
    }
  }
  const twigPts = [],
    twigIdx = []
  const habit = random(Math.floor(p.x * 301 + p.z * 109))
  const spread = 0.84 + habit() * 0.51
  function limb(start, dir, length, r, n) {
    const end = start.clone().addScaledVector(dir, length)
    const middle = start
      .clone()
      .lerp(end, 0.46)
      .add(V(rand() - 0.5, 0, rand() - 0.5).multiplyScalar(length * (n === 5 ? 0.043 : n === 4 ? 0.139 : 0.19)))
    if (n === 4) {
      // Let the first portion of each main fork follow the grain of the bole.
      middle.x = T.MathUtils.lerp(start.x, middle.x, 0.66)
      middle.z = T.MathUtils.lerp(start.z, middle.z, 0.66)
    }
    const along = stem(start, middle, end, r, n === 0 ? 0.08 : n === 5 ? 0.56 : 0.31, n)
    // Preserve the second segment's draw from the site seed.
    const junction = rand()
    if (!k.winter && (n === 1 || n === 3)) k.spray(along(0.6), end, true)
    if (n === 4) twig(along(0.89), dir, length * 0.32, r * 0.21, 2)
    if (n === 2) k.spray(along(0.35), end)
    if (!k.winter && (n === 2 || n === 3)) {
      const side = V(-dir.z, 0.49, dir.x).normalize()
      const base = along(0.5)
      const tip = base.clone().addScaledVector(side, length * 0.47)
      beam(bark, base, tip, r * 0.42, r * 0.42, taper)
      k.spray(base, tip)
    }
    if (n === 0) {
      k.spray(start, end)
      if (k.winter) twig(end, dir, 0.56 + forks() * 1.16, 0.025, habit() < 0.22 ? 2 : 3)
      return
    }
    for (let j = 0; j < (n === 5 ? 4 : 2); j++) {
      const main = n === 5
      const angle = main ? junction * 6.28 + [0, Math.PI, 1.57, -1.57][j] : j * 2.6
      const a = angle + rand() * (main ? 0.46 : 2.2)
      const reach = main ? 0.61 + rand() * 0.54 : (0.26 + rand() * 1.09) * (j ? 1 : 0.42)
      const v = dir
        .clone()
        .add(V(reach * Math.cos(a), 0.08 + rand() * 0.16, reach * Math.sin(a)))
        .normalize()
      if (n === 4 && j && v.dot(dir) < 0.7) v.lerp(dir, 0.37).normalize()
      if (n === 4 || n === 3) {
        v.y = Math.max(v.y, 0.68 + 0.21 * junction)
        v.normalize()
      }
      if (n <= 3) {
        const side = j ? 1 : -1
        v.addScaledVector(V(-dir.z, 0, dir.x), side * 0.47)
        v.y *= n === 3 ? 0.89 : 0.34 + 0.69 * junction
        v.normalize()
      }
      if (k.winter) {
        v.x *= spread
        v.z *= spread
        v.normalize()
      }
      limb(
        along(main ? [0.89, 0.84, 0.7, 0.63][j] : j ? 0.58 + junction * 0.32 : 0.91),
        v,
        length * (n === 5 ? 1.43 : (0.66 + rand() * 0.225) * (n === 1 ? 0.78 : n === 2 ? 0.89 : 1)),
        r * ((main ? [0.63, 0.56, 0.39, 0.34][j] : j ? 0.38 : 0.49) + rand() * 0.107),
        n - 1,
      )
    }
  }
  if (fork) {
    // The north tree divides very close to grade. The smaller leader
    // leans over the concrete walkway, clear of the launch.
    limb(V(0, -0.22, 0), V(0.04, 1, 0.043), 4.45, 0.43, 5)
    limb(V(0, 0.16, -0.14), V(-0.07, 0.96, -0.32), 3.89, 0.305, 5)
  } else {
    limb(V(0, -0.2, 0), V(0.035, 1, 0.018), size * (0.147 + 0.091 * rand()), size * 0.024, 5)
  }
  if (twigPts.length) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(twigPts, 3))
    g.setIndex(twigIdx)
    k.solid(g, 0x746250, V(1, 1, 1), V(), new T.Quaternion(), k.winter ? undefined : 1)
  }
}

function shed(k, p, a, gambrel) {
  const { at, box, beam, face, point } = k
  at(p, a, 0.02, 2.85, 2.55)
  box(0x8d897f, 0, 1, 0, 2.8, 2.2, 2.5)
  for (let j = -9; j <= 9; j++) {
    for (const side of [-1, 1]) box(0xaba79b, j * 0.145, 1, 1.253 * side, 0.139, 2.04, 0.019)
  }
  for (const side of [-1, 1]) {
    for (let j = -8; j <= 8; j++)
      box(j % 3 ? 0xa5a093 : 0x989285, side * 1.404, 0.99, j * 0.14, 0.026, 2.12, 0.132)
    for (let j = -3; j <= 3; j++) box(0x6a6256, side * 1.438, 1.93, j * 0.36, 0.15, 0.11, 0.082)
    box(white, side * 1.485, 1.989, 0, 0.079, 0.134, 2.81)
    box(dark, side * 1.425, 1.24, 0, 0.052, 0.83, 1.06)
    for (const t of [-1, 1]) {
      box(white, side * 1.46, 1.24, t * 0.528, 0.075, 0.9, 0.082)
      box(white, side * 1.46, 1.24 + t * 0.417, 0, 0.095, 0.077, 1.13)
    }
    box(white, side * 1.456, 1.24, 0, 0.051, 0.04, 1)
    box(white, side * 1.456, 1.24, 0, 0.051, 0.8, 0.04)
    box(0x655947, side * 1.424, 0.095, 0, 0.064, 0.22, 2.38)
  }
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) box(white, 1.37 * s, 1, 1.23 * t, 0.105, 2.14, 0.1)
    const dx = gambrel ? 0.49 : 0,
      peak = gambrel ? 2.99 : 2.66
    for (const t of [-1, 1]) {
      const z = t * 1.26
      face(
        0x969184,
        point(0, 2, z),
        point(s * 1.4, 2, z),
        point(s * (1.4 - dx), peak - 0.24, z),
        point(0, peak, z),
      )
    }
    for (const [x, y, u, v] of [
      [1.54, 2, 1.4 - dx, peak - 0.24],
      [1.4 - dx, peak - 0.24, 0, peak],
    ]) {
      const angle = -s * Math.atan2(v - y, x - u),
        w = Math.hypot(v - y, x - u)
      box(0x434847, (s * (x + u)) / 2, (y + v) / 2, 0, w + 0.045, 0.089, 2.84, 0, 0, angle)
      box(white, (s * (x + u)) / 2, (y + v) / 2, 1.43, w + 0.045, 0.103, 0.062, 0, 0, angle)
    }
    box(white, s * 0.78, 1, 1.29, 0.085, 2, 0.055)
    for (const d of [-1, 1])
      beam(white, [s * 0.39 - d * 0.34, 0.12, 1.3], [s * 0.39 + d * 0.34, 0.9, 1.3], 0.065)
    box(dark, s * 0.1, 1.07, 1.33, 0.07, 0.14, 0.055)
  }
  for (const y of [0.08, 0.99, 1.95]) box(white, 0, y, 1.3, 1.6, 0.078, 0.053)
  box(white, 0, 1, 1.31, 0.06, 1.92, 0.055)
}

function bench(k, p, a) {
  k.at(p, a, 0, 1.85, 0.56)
  for (let j = -2; j <= 2; j++) k.box(0x776854, 0, 0.48, j * 0.108, 1.83, 0.055, 0.1)
  for (let j = 0; j < 3; j++)
    k.box(0x786b56, 0, 0.69 + j * 0.105, -0.29 - 0.018 * j, 1.83, 0.1, 0.046, -0.18)
  for (const s of [-0.69, 0.69]) {
    k.box(0x35413f, s, 0.37, 0, 0.056, 0.068, 0.61)
    k.box(0x35413f, s, 0.32, 0, 0.07, 0.75, 0.07)
    k.box(0x35413f, s, 0.67, -0.29, 0.05, 0.64, 0.05, -0.18)
    k.box(0x35413f, s, 0.69, 0, 0.047, 0.05, 0.55)
  }
}

function launch(k, month) {
  const { at, box, beam, sign, rail, rand } = k
  wagon(k, west(22, -14), Math.PI * 0.5 - ramp.yaw, 0x26323a, true)
  wagon(k, west(25, -14), Math.PI * 0.5 - ramp.yaw, 0x283846)
  wagon(k, west(66, 8.4), -ramp.yaw, 0x3e4d54)
  rail(west(16, -6.2), west(16, -14.8))
  rail(west(16, -17.3), west(16, -21))
  rail(west(106, 2), west(132, 2))
  // Weathered vertical-board fence along the south property line.
  for (let u = 4; u < 148; u += 1.8) {
    const r = 14.75
    at(west(u, r), -ramp.yaw)
    box(0x817469, 0, 0.84, 0.91, 0.095, 2, 1.84)
    for (let j = 0; j < 9; j++)
      box(0xb2a59a, -0.055, 0.88, 0.1 + j * 0.2, 0.049, 2 + rand() * 0.026, 0.193)
    box(0x978c80, -0.05, 0.89, 0, 0.165, 2.15, 0.14)
    box(0x9f9384, -0.018, 1.91, 0.9, 0.16, 0.065, 1.82)
    limits.push([
      west(u + 0.9, r).x,
      west(u + 0.9, r).z,
      Math.cos(ramp.yaw),
      -Math.sin(ramp.yaw),
      0.26,
      1.13,
    ])
  }
  shed(k, west(23, 12.44), -ramp.yaw, true)
  shed(k, west(127, -13.2), Math.PI / 2 - ramp.yaw, false)
  at(west(129.7, -13.3), 0, 0, 1.82, 1.82)
  beam(white, [0, -0.12, 0], [0, 1.18, 0], 0.91, 0.91, new T.CylinderGeometry(1, 1, 1, 22))
  sign(west(132, 5), -ramp.yaw - 0.53, 2.5, 1.2, [
    [
      [
        '#eef0df',
        'PUBLIC ACCESS FACILITY',
        'STOCKBRIDGE BOWL  •  STOCKBRIDGE, MA',
        'DEPARTMENT OF FISH AND GAME',
        'OFFICE OF FISHING AND BOATING ACCESS',
      ],
    ],
  ])
  sign(west(18, 9.8), -ramp.yaw - 1.45, 2.35, 1.32, [
    [
      ['#743d2d', 'STOCKBRIDGE', 'BOWL'],
      ['#753629', 'PUBLIC', 'ACCESS'],
      ['#e4ba18', 'CLEAN', 'DRAIN', 'DRY'],
      ['#e7b616', 'STOP', 'INVASIVES'],
      ['#8b4435', 'LAKE', 'RULES'],
    ],
    [
      ['#803c2a', 'BOATING', 'ACCESS'],
      ['#823f2b', 'FISHING', 'ACCESS'],
      ['#ede5d2', 'MassWildlife'],
      ['#e7e2d9', 'NO SWIMMING'],
    ],
  ])
  sign(
    west(9, 7.55),
    -ramp.yaw - 0.41,
    1.38,
    1.39,
    [
      [['#72473a', 'REGULATIONS FOR STOCKBRIDGE BOWL', 'BOATING   •   PUBLIC ACCESS', 'WINTER']],
      [
        ['#eeeae1', 'NO SWIMMING', 'STOCKBRIDGE BOWL'],
        ['#30594a', 'CLEAN', 'DRAIN', 'DRY'],
      ],
    ],
    0.42,
    dark,
  )
  for (const u of [35, 74, 117])
    sign(
      west(u, u > 100 ? 1.4 : 13),
      -ramp.yaw - Math.PI / 2,
      0.36,
      0.51,
      [[['#eee8de', 'NO', 'PARKING']]],
      1.6,
      dark,
    )
  bench(k, west(10, 12.6), -ramp.yaw + Math.PI)
  bench(k, west(6, -11), Math.PI - ramp.yaw)
  bench(k, west(11, -24), Math.PI - ramp.yaw)
  for (const [u, r, h, fork] of [
    [2, -7.6, 20, true],
    [4, 7, 22],
    [7, 12, 17],
    [1, -16, 17],
    [2, -24, 16],
    [38, 13.3, 24],
    [94, 11, 19],
  ])
    hardwood(k, west(u, r), h, fork)
  // Winter storage beside the fence. The playable float remains at the fishing walk.
  if (month >= 11 || month < 4) {
    at(west(87, 11.9), -ramp.yaw, 0, 1.8, 12)
    box(0xb0afa3, 0, 0.28, 0, 1.72, 0.22, 12)
    for (const s of [-0.83, 0.83]) {
      for (let j = -6; j <= 6; j++) {
        box(0xdadcd8, s, 0.78, j, 0.065, 1.02, 0.07)
        if (j < 6) beam(white, [s, 0.36, j], [s, 1.24, j + 1], 0.049)
      }
      box(white, s, 1.27, 0, 0.072, 0.075, 12)
    }
  }
}

function picnic(k, x, z, a) {
  const { at, board, bolt } = k
  at({ x, z }, a, 0, 2.2, 1.59)
  for (const offset of [-0.51, 0, 0.51]) k.contact(offset, 0, 0.91, 0.24)
  for (let j = -2; j <= 2; j++) {
    board(0xc2b7a3, 0, 0.76, j * 0.152, 2.25, 0.055, 0.138)
    for (const s of [-1, 1]) bolt(s * 0.67, 0.788, j * 0.152)
  }
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      const seat = s * 0.677 + d * 0.078
      board(s * d > 0 ? 0xb19676 : 0xb89b7d, 0, 0.445, seat, 2.25, 0.049, 0.142)
      for (const end of [-1, 1]) bolt(end * 0.67, 0.47, seat)
      board(0xa59882, s * 0.745, 0.252, d * 0.482, 0.074, 1.057, 0.126, -d * 0.54)
      k.contact(s * 0.745, d * 0.63, 0.31, 0.495)
      bolt(s * 0.782, 0.365, d * 0.414, 'side')
      bolt(s * 0.782, 0.675, d * 0.23, 'side')
    }
    board(0x84715e, s * 0.67, 0.363, 0, 0.076, 0.115, 1.545, 0, 0, 0, { taper: 0.143 })
    board(0x736456, s * 0.67, 0.673, 0, 0.076, 0.119, 0.665, 0, 0, 0, { taper: 0.13 })
    board(0x766656, s * 0.326, 0.545, 0, 0.697, 0.085, 0.07, 0, 0, -s * 0.435)
  }
}
function chair(k, x, z, a) {
  const { at, bolt, contact } = k
  function board(col, x, y, z, w, h, d, rx, ry, rz, options) {
    k.board(col, x, y, z, w, h, d, rx, ry, rz, { ...options, silvered: true })
  }
  at({ x, z }, a, 0, 0.8, 0.85)
  // Cut one curve across seven separated boards in the inclined back plane.
  const lean = 0.285
  const mid = 0.27 + 0.49 * Math.cos(lean)
  const back = (y) => -0.218 - (y - 0.27) * Math.tan(lean)
  for (let j = -3; j <= 3; j++) {
    const crest = (p) => {
      p.x += (j * 0.018 + p.x * 0.22) * p.y
      if (p.y > 0.4) {
        const width = p.x + j * 0.079
        p.y -= 0.329 - Math.sqrt(0.329 ** 2 - width ** 2)
      }
    }
    board(0xb4ac9f, j * 0.079, mid, back(mid), 0.061, 0.98, 0.031, -lean, 0, 0, { profile: crest, cuts: [-0.035, 0.035] })
    for (const y of [0.57, 0.94]) {
      const u = (y - mid) / Math.cos(lean)
      bolt(j * (0.079 + 0.018 * u), y, back(y) + 0.016, 'back')
    }
    board(0xb1a99a, 0, 0.347 + j * 0.016, j * 0.069 + 0.044, 0.603, 0.033, 0.057, -0.228)
  }
  function arm(p) {
    // Elliptical nose with a short straight tip, narrower at the back rail.
    const t = Math.max(0, (p.z - 0.305) / 0.074)
    p.x *= Math.sqrt(1 - 0.88 * t * t) - 0.29 * T.MathUtils.smoothstep(-p.z, -0.1, 0.28)
  }
  function runner(p) {
    // Shape a broad bearing and round the exposed heel up to the seat.
    const t = T.MathUtils.clamp((p.z + 0.422) / 0.844, 0, 1)
    const stock = p.y / 0.118 + 0.5
    const nose = T.MathUtils.smoothstep(t, 0.88, 1)
    const round = Math.min(1, t / 0.155)
    const arc = Math.sqrt(round * (2 - round))
    p.z = -0.491 + t * 0.731 - nose * 0.03 * (1 - stock)
    const base = -0.03 + (1 - arc) * 0.103 + 0.296 * Math.max(0, (t - 0.16) / 0.84)
    const top = 0.158 + 0.204 * t - (1 - arc) * 0.078
    p.y = T.MathUtils.lerp(base, top, stock)
  }
  // Additional joinery takes fixed tints to preserve the site's planting seed.
  const rail = { extraTint: 0.4 }
  for (const s of [-1, 1]) {
    const u = 0.331 * s
    board(0xb1a99c, u, 0.25, 0.214, 0.058, 0.7, 0.072, 0, 0, 0, { cuts: [-0.095, -0.134, -0.185, 0.014] })
    board(0xb5ac9c, u, 0.62, 0, 0.15, 0.034, 0.756, 0, 0, 0, {
      profile: arm, cuts: [-0.075, 0.075, 0.054, 0.038, 0.026, 0.016, 0.009, 0.004],
    })
    board(0x978b79, s * 0.27, 0, 0, 0.064, 0.118, 0.844, 0, 0, 0, {
      profile: runner, cuts: [-0.002, -0.006, -0.012, -0.021, -0.036, -0.054, -0.076, -0.1, -0.13, 0.11, 0.035],
    })
    board(0x918879, s * 0.273, 0.29, 0.016, 0.058, 0.068, 0.467, -0.228, 0, 0, rail)
    board(0x9d9587, u, 0.55, 0.224, 0.048, 0.102, 0.162, 0, 0, 0, { ...rail, taper: 0.047 })
    board(0x948a7b, s * 0.273, 0.19, -0.18, 0.056, 0.119, 0.066, -0.16, 0, 0, rail)
    bolt(u, 0.637, 0.214)
    bolt(u, 0.637, -0.317)
    bolt(s * 0.302, 0.15, -0.18, 'post')
    bolt(s * 0.359, 0.307, 0.214, 'post')
    contact(u, 0.214, 0.175, 0.69)
    contact(s * 0.273, -0.383, 0.21, 0.57)
  }
  for (const y of [0.57, 0.94])
    board(0x9f8e77, 0, y, back(y) - 0.037, y < 0.6 ? 0.745 : 0.568, 0.068, 0.042, -lean)
  board(0xa39986, 0, 0.328, 0.261, 0.604, 0.065, 0.035, 0, 0, 0, rail)
  board(0x83796b, 0, 0.287, -0.252, 0.605, 0.089, 0.05, -lean, 0, 0, rail)
  contact(0, -0.05, 0.57, 0.28)
}
function lifeguard(k) {
  const { at, box, beam } = k
  at({ x: 65.9, z: 950.6 }, -2.12, 0, 1.65, 2.07)
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) box(silver, s * 0.74, 1.09, d * 0.65, 0.098, 2.64, 0.098)
    for (let j = 0; j < 3; j++) {
      box(silver, 0, 1.74 + j * 0.27, -0.682, 1.57, 0.159, 0.045)
      box(silver, s * 0.762, 1.74 + j * 0.27, 0, 0.046, 0.16, 1.39)
    }
    beam(0x988e7b, [s * 0.74, 0.29, -0.66], [s * 0.74, 1.38, 0.65], 0.076, 0.09)
    beam(silver, [s * 0.43, -0.12, 1.48], [s * 0.43, 1.53, 0.66], 0.074, 0.115)
    beam(0x968974, [s * 0.71, 0.15, -0.65], [-s * 0.71, 1.42, -0.65], 0.065, 0.098)
    box(pine, 0, 0.43, s * 0.65, 1.5, 0.095, 0.074)
  }
  for (let j = 0; j < 5; j++) box(silver, 0, 0.24 + j * 0.27, 1.3 - j * 0.134, 0.94, 0.046, 0.194)
  for (let j = -4; j <= 4; j++) box(silver, 0, 1.48, j * 0.151, 1.58, 0.057, 0.145)
}
function pavilion(k) {
  const { at, box, face, point, rand } = k
  // Ridge parallel to the 9.07 m side of the MassGIS footprint.
  at({ x: 89.857, z: 969.554 }, 0.975, 0.5, 9.07, 7.49)
  const roof = 0x40655e
  box(0x726348, 0, 1.19, 0, 9.07, 2.55, 7.49)
  box(0x847f72, 0, -0.85, 0, 9.03, 1.72, 7.44)
  for (const s of [-1, 1]) {
    for (let j = -23; j <= 23; j++)
      box(rand() < 0.45 ? 0xb29169 : 0x9c7c52, j * 0.193, 1.2, s * 3.75, 0.182, 2.46, 0.046)
    for (let j = -19; j <= 19; j++) box(0x94734f, s * 4.54, 1.19, 0.192 * j, 0.048, 2.46, 0.18)
    const edge = s * 4.55
    face(0x81664b, point(edge, 2.4, -3.76), point(edge, 3.68, 0), point(edge, 2.4, 3.76))
    const pitch = 0.32 * s
    box(roof, 0, 3.025, 2.03 * s, 9.91, 0.135, 4.34, pitch)
    for (let j = -13; j <= 13; j++)
      box(0x54746d, j * 0.376, 3.109, 2.045 * s, 0.029, 0.038, 4.33, pitch)
    box(dark, 0, 2.31, s * 4.105, 9.94, 0.196, 0.079)
    for (const side of [-1, 1]) {
      box(roof, side * 2.22, 3.25, s * 1.97, 1.59, 0.21, 1.11, pitch)
      box(0x9eb1a7, side * 2.22, 3.36, s * 2.01, 1.46, 0.034, 1, pitch)
      box(0x6a5035, s * 4.56, 1.19, side * 2.17, 0.1, 2.32, 1.09)
      box(dark, s * 4.6, 2.02, side * 2.17, 0.042, 0.31, 0.69)
      box(white, s * 3.9, 1.98, side * 3.87, 0.18, 0.22, 0.16)
    }
    // Vented panels, perimeter trim and a shaded band under the rakes.
    for (const side of [-1, 1]) {
      box(0x544631, side * 4.43, 1.18, s * 3.8, 0.135, 2.46, 0.13)
      const bay = side * 2.5
      box(0x463d32, bay, 1.91, s * 3.8, 2.58, 0.65, 0.11)
      for (let j = -3; j <= 3; j++)
        box(0x988063, bay, 1.91 + j * 0.079, s * 3.87, 2.36, 0.04, 0.077, -0.29 * s)
      box(0x6a5337, bay, 1.54, s * 3.85, 2.67, 0.09, 0.18)
      box(0x967756, bay + side * 1.27, 1.89, s * 3.855, 0.085, 0.75, 0.072)
    }
    box(0x564634, 0, 2.34, s * 3.827, 9.08, 0.2, 0.14)
    box(0x6c533b, 0, 0.116, s * 3.83, 9.15, 0.18, 0.16)
    box(0x824d2b, s * 3.07, -0.64, -3.747, 1.63, 1.25, 0.058)
    box(0x543e2a, s * 2.27, 1.27, 3.79, 0.1, 2.49, 0.12)
  }
  box(roof, 0, 3.768, 0, 10, 0.09, 0.19)
  box(silver, 0, 1.04, 3.95, 0.81, 0.28, 0.43)
  box(0x58534b, 0, 1.23, 3.96, 0.89, 0.08, 0.54)
  // Stairs from the lawn to the raised entry walk.
  for (let i = 0; i < 4; i++)
    box(0x82755e, -2.62, 0.08 - i * 0.14, 4.04 + i * 0.31, 2.09, 0.16, 0.336)
  for (const x of [-3.65, -1.58]) {
    for (const z of [4, 5.18]) box(pine, x, 0.11, z, 0.09, 1.55, 0.09)
    box(pine, x, 0.87, 4.59, 0.081, 0.072, 1.29)
  }
}
const swingSite = { x: 110, z: 941 }
const swingSpacing = 1.35

function playground({ at, solid, point, contact, face }) {
  at(swingSite, -0.3, 0, 5.3, 2.75)
  const tube = new T.CylinderGeometry(0.5, 0.5, 1, 16)
  const pin = new T.CylinderGeometry(0.5, 0.5, 1, 8)
  tube.userData.zinc = pin.userData.zinc = true
  const leg = tube.clone()
  leg.userData = { zinc: true, leg: true }
  const joint = new T.SphereGeometry(1, 14, 10)
  joint.userData.zinc = true
  const cross = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2)
  const forward = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)
  const steel = 0xa1aab3, sleeve = 0x989fa2, iron = 0x46423c
  // Keep the rail level. The two downhill feet need about 40 cm more leg.
  const origin = point(0, 0, 0)
  for (const x of [-2.52, 2.52]) {
    for (const s of [-1, 1]) {
      const foot = point(x, 0, s * 1.3)
      const y = height(foot.x, foot.z) - origin.y
      const top = V(x, 3.17, 0)
      const dir = V(0, -1, s * 0.4).normalize()
      const q = new T.Quaternion().setFromUnitVectors(V(0, -1, 0), dir)
      const length = (y - 3.27) / dir.y
      solid(leg, steel, V(0.094, length, 0.094), top.clone().addScaledVector(dir, length / 2), q)
      solid(tube, sleeve, V(0.12, 0.29, 0.12), top.clone().addScaledVector(dir, 0.132), q, 1)
      solid(pin, iron, V(0.036, 0.135, 0.036), top.clone().addScaledVector(dir, 0.215), cross, 1)
      const z = s * (3.17 - y) * 0.4
      contact(x, z, 0.245, 0.73)
      for (let i = 0; i < 17; i++) {
        const u = 0.068 * Math.cos(i * 2.4), v = 0.064 * Math.sin(i * 2.4)
        const root = point(x + u, 0, z + v)
        root.y = height(root.x, root.z) - 0.018
        face(i % 3 ? 0x737542 : 0x938057, root, root.clone().add(V(0.016, 0, 0.006)),
          root.clone().add(V(u * 0.48, 0.048 + (i % 5) * 0.011, v * 0.51)))
      }
    }
    solid(joint, sleeve, V(0.08, 0.088, 0.087), V(x, 3.157, 0), cross, 1)
    solid(tube, sleeve, V(0.133, 0.272, 0.133), V(x, 3.17, 0), cross, 1)
    solid(pin, iron, V(0.037, 0.16, 0.037), V(x * 1.047, 3.17, 0), forward, 1)
  }
  solid(tube, steel, V(0.118, 5.44, 0.118), V(0, 3.17, 0), cross)
  const belt = new T.BoxGeometry(0.54, 0.013, 0.157, 18, 1, 4)
  belt.userData.rubber = true
  const pos = belt.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) / 0.27
    pos.setY(i, pos.getY(i) + 0.072 * t * t + 0.05 * t ** 6 + pos.getZ(i) ** 2)
  }
  // A flat ring disappears edge-on from the end of the playground.
  const link = new T.TorusGeometry(0.012, 0.0051, 4, 8).scale(1, 1.6, 1)
  link.userData.zinc = true
  const twist = [-1, 1].map((s) => new T.Quaternion().setFromAxisAngle(V(0, 1, 0), s * Math.PI / 4))
  const grass = random(941)
  for (const x of [-swingSpacing, 0, swingSpacing]) {
    for (let i = 0; i < 19; i++) {
      const a = grass() * Math.PI * 2
      const r = 0.41 + 0.58 * grass()
      const root = point(x + 0.43 * r * Math.sin(a), 0, r * Math.cos(a))
      root.y = height(root.x, root.z) - 0.009
      for (let j = -1; j <= 1; j++) {
        const p = root.clone().add(V(0.022 * j, 0, 0.018 * grass()))
        face(j ? 0x747039 : 0x696532, p, p.clone().add(V(0.018, 0, -0.01)),
          p.clone().add(V(j * 0.035, 0.025 + 0.056 * grass(), 0.024)))
      }
    }
    const y = 0.49 + 0.045 * x
    solid(belt, x < 0 ? 0x373433 : x > 0 ? 0x2f2e2d : 0x343231, V(1, 1, 1), V(x, y, 0), new T.Quaternion())
    for (const s of [-1, 1]) {
      const u = x + 0.264 * s
      solid(tube, sleeve, V(0.135, 0.05, 0.135), V(u, 3.17, 0), cross)
      solid(joint, sleeve, V(0.026, 0.024, 0.059), V(u, 3.086, 0), forward, 1)
      solid(pin, iron, V(0.035, 0.062, 0.035), V(u, 3.06, 0), cross, 1)
      solid(pin, sleeve, V(0.021, 0.17, 0.021), V(u, y + 0.124, 0), forward, 1)
      for (const side of [-1, 1]) {
        const q = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -side * 0.79)
        solid(pin, sleeve, V(0.016, 0.118, 0.016), V(u, y + 0.164, side * 0.039), q, 1)
      }
      const pitch = (3.05 - y - 0.203) / 65
      for (let i = 0; i < 65; i++) {
        const h = y + 0.203 + (i + 0.5) * pitch
        solid(link, i % 2 ? 0xaca99f : 0x706c62, V(1, pitch / 0.034, 1), V(u, h, 0), twist[i % 2], 1)
      }
    }
  }
}

const beachRail = new T.Line3(V(49, 0, 960), V(67, 0, 974))

function townBeach(k, month) {
  const { at, box, beam, sign, rail, solid, rand } = k
  pavilion(k)
  lifeguard(k)
  waterEdge(k, month)
  wagon(k, { x: 126, z: 981 }, 1.62, 0x364046)
  rail(beachRail.start, beachRail.end)
  for (const [x, z, a] of [
    [61.7, 946.64, -2.07],
    [80, 950, -1.97],
    [81.45, 949.6, -1.68],
    [74, 956, -2.21],
    [70, 955, -2.05],
  ])
    chair(k, x, z, a)
  for (const [x, z, a] of [
    [63.6, 947.45, 0.49],
    [64, 963, 0.24],
    [78, 938, 0.33],
    [89, 930, -0.23],
    [96, 942, 0.83],
    [105, 954, 0.26],
    [113, 947, 0.2],
  ])
    picnic(k, x, z, a)
  sign(
    { x: 100.1, z: 966.15 },
    1.37,
    1.55,
    1.1,
    [
      [
        [
          '#ecebe1',
          'WELCOME TO STOCKBRIDGE TOWN BEACH',
          'PARKING FOR STOCKBRIDGE RESIDENTS ONLY',
          '•   BEACH RULES   •',
          'NO BOATS  /  NO DIVING',
          'SWIM AT YOUR OWN RISK',
          'OBEY LIFEGUARDS AT ALL TIMES',
          'BEACH CLOSES AT SUNSET',
        ],
      ],
    ],
    0.82,
    white,
    { crest: true },
  )
  // The left upright sits on the existing boulder. Its highest point
  // under the timber is 0.763 m above the sign datum.
  sign(
    { x: 154, z: 966 },
    1.73,
    1.39,
    0.73,
    [
      [
        [
          '#e7e4d7',
          'BOAT LAUNCHING STRICTLY PROHIBITED',
          'USE PUBLIC BOAT RAMP',
          'LOCATED ON ROUTE 183',
        ],
      ],
    ],
    0.89,
    0x91816a,
    { rockSeat: 0.79 },
  )
  rail({ x: 142, z: 983 }, { x: 142, z: 995 })
  rail({ x: 138, z: 998 }, { x: 121, z: 993 })
  k.boulders([
    [48.2, 953.5],
    [154, 966.65],
    [143, 982],
    [144, 995],
    [135, 998],
    [129, 997],
    [119, 994],
    [115, 995],
    [109, 994],
    [106, 992],
    [106, 984],
    [106, 981],
    [107, 978],
    [108, 975],
    [116, 975],
    [124, 975],
  ])
  for (const z of [986, 990]) {
    at({ x: 106, z }, 0, 0, 0.16, 0.16)
    box(0x8e7863, 0, 0.38, 0, 0.16, 1.14, 0.16)
  }
  at({ x: 106, z: 988 })
  for (let i = -10; i < 10; i++)
    beam(
      silver,
      [0, 0.45 + i * i * 0.003, i * 0.2],
      [0, 0.45 + (i + 1) ** 2 * 0.003, (i + 1) * 0.2],
      0.028,
    )
  sign({ x: 106.15, z: 986 }, 1.44, 0.37, 0.43, [[['#ede9df', 'NO', 'PARKING']]], 0.31)
  playground(k)
  // Parallel rails and stacks of stored boats along the south edge.
  at({ x: 58, z: 965 }, 0.45, 0, 4.33, 1.36)
  for (const x of [-1.16, 1.16]) {
    box(oak, x, 0.71, 0, 0.09, 2.21, 0.12)
    for (const y of [0.28, 0.87, 1.46]) box(pine, x, y, 0, 0.1, 0.096, 1.53)
  }
  const hull = new T.SphereGeometry(1, 22, 10)
  // Separate open rack beside the small shoreline tree at the south end.
  at({ x: 49, z: 956 }, 0.44, 0, 3.9, 1.33)
  for (const x of [-1.24, 1.24]) {
    box(oak, x, 0.93, 0, 0.11, 2.28, 0.12)
    for (const y of [0.38, 1.07, 1.76]) box(oak, x, y, 0, 0.12, 0.08, 1.82)
    beam(oak, [x, 0.1, 0], [x, 0.42, 0.87], 0.067)
  }
  solid(hull, 0xd9ac36, V(1.93, 0.16, 0.41), V(0, 0.61, 0.4), new T.Quaternion())
  at({ x: 47.2, z: 953.1 }, 0.25, 0, 0.38, 0.38)
  box(0x66503a, 0, 0.83, 0, 0.123, 1.9, 0.125)
  for (let j = 0; j < 18; j++) {
    const a = j * 2.4,
      r = 0.25 + rand() * 0.74
    const end = [Math.cos(a) * r, 1.32 + rand() * 1.99, Math.sin(a) * r]
    beam(oak, [0, 0.64, 0], end, 0.042)
    for (let n = 0; n < 6; n++) {
      const t = 0.48 + 0.49 * rand()
      beam(
        0x9a8242,
        end.map((x) => x * t),
        [end[0] * t + 0.49 * rand() - 0.245, end[1] * t + 0.47, end[2] * t + 0.43 * rand() - 0.22],
        0.029,
      )
    }
  }
  at({ x: 58, z: 965 }, 0.45)
  ;[0x3e767c, 0x337094, 0xb8c1a6].forEach((col, j) =>
    solid(hull, col, V(2.18, 0.2, 0.46), V(0.17 * j, 0.55 + 0.59 * j, 0.14), new T.Quaternion()),
  )
  for (const [x, z, h] of [
    [77, 936, 20],
    [87, 935, 22],
    [90, 943, 17],
    [97, 939, 19],
    [72, 964, 19],
    [52, 958, 17],
    [121, 945, 20],
    [137, 964, 16],
  ])
    hardwood(k, { x, z }, h)
}
export function buildSites(scene, month, terrain, maps, rain, soil, stamp) {
  const winter = month < 4 || month >= 11
  const material = winter ? null : sprayMaterial(month, rain)
  limits.length = 0
  scene.add(pierWalk(maps, rain))
  for (const site of [launch, townBeach]) {
    const k = kit(scene, material, maps, winter, rain)
    k.soil = soil
    site(k, month)
    k.finish()
  }
  // Bake contact shadows into the fine mesh so benches, boards and
  // trees still read against the ground in diffuse light.
  const { position, color, cover } = terrain.attributes
  const nearby = new Map()
  for (const limit of limits) {
    const [x, z, , , w, d, stone] = limit
    const span = stone ? Math.max(stone.x, stone.z) * 1.54 : Math.max(w, d) + 1
    for (let i = Math.floor((x - span) / 4); i <= Math.floor((x + span) / 4); i++)
      for (let j = Math.floor((z - span) / 4); j <= Math.floor((z + span) / 4); j++) {
        const id = i + 1000 * j
        if (!nearby.has(id)) nearby.set(id, [])
        nearby.get(id).push(limit)
      }
  }
  for (let i = terrain.userData.firstDetail; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i)
    const list = nearby.get(Math.floor(x / 4) + 1000 * Math.floor(z / 4))
    if (!list) continue
    let shade = 1
    for (const [a, b, c, s, w, d, stone] of list) {
      if (stone) {
        // Fit the contact to the graded parking surface. Its shape follows
        // the boulder, independently of the walking boundary.
        const across = ((x - a) * c - (z - b) * s) / stone.x
        const along = ((x - a) * s + (z - b) * c) / stone.z
        shade = Math.min(shade, 0.11 + 0.89 * T.MathUtils.smoothstep(Math.hypot(across, along), 0.78, 1.5))
        continue
      }
      const u = Math.max(0, Math.abs((x - a) * c - (z - b) * s) - w + 0.26),
        v = Math.max(0, Math.abs((x - a) * s + (z - b) * c) - d + 0.26)
      if (a === swingSite.x && b === swingSite.z) {
        // Bare soil in three narrow strips, aligned with the swing arc.
        const across = (x - a) * c - (z - b) * s
        const along = (x - a) * s + (z - b) * c
        const seat = swingSpacing * T.MathUtils.clamp(Math.round(across / swingSpacing), -1, 1)
        const track = across - seat + 0.073 * Math.sin(z * 7) + 0.046 * seat * along
        // A shorter, less-used middle track, with wear biased toward one end.
        const reach = seat < 0 ? 1.05 : seat > 0 ? 1.28 : 1.64
        const r = Math.hypot(track * (2.42 + 0.16 * seat + 0.74 * Math.abs(along)), along * reach + (seat ? 0.04 * seat : 0.42))
        const wear = ((seat ? 0.99 : 0.72) + 0.21 * Math.sin(x * 7 + z * 4)) * (1 - T.MathUtils.smoothstep(r, 0.26, 1.30))
        if (wear > 0) cover.setY(i, -wear)
      }
      shade = Math.min(shade, 1 - 0.49 * Math.exp(-3 * (u * u + v * v)))
    }
    cover.setW(i, cover.getW(i) * shade)
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade)
  }
  const hedges = [],
    rand = random(2924)
  for (const [x, z, span] of [
    [58, 970, 8],
    [67, 976, 6],
    [96, 969, 3],
    [91, 978, 4],
    [98, 983, 5],
    [54, 965, 5],
    [79, 923, 6],
    [122, 949, 7],
  ]) {
    for (let i = 0; i < 26; i++) {
      const X = x + rand() * span - span / 2,
        Z = z + rand() * span - span / 2
      const size = 1.03 + rand() * 0.93
      const centre = V(X, 0, Z)
      const edge = beachRail.closestPointToPoint(centre, true, V())
      const space = 0.24 + 0.83 * size
      if (centre.distanceTo(edge) < space) centre.sub(edge).setLength(space).add(edge)
      const { x: bx, z: bz } = centre
      hedges.push([bx, height(bx, bz), bz, size])
      stamp?.(bx, bz, size * 0.69, -124)
    }
  }
  shrubs(scene, hedges, month < 4 || month >= 11, rain)
}
