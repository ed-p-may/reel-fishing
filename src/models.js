import { gait, rowingRig, restSeconds } from './motion.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { placements, fleetTypes } from './fleet.js'
import { offset, start } from './lake.js'
const black = 0x16171e,
  blue = 0x262731
const V = (...xyz) => new T.Vector3(...xyz)
function add(p, g, c, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(
    g,
    typeof c === 'number' ? new T.MeshStandardMaterial({ color: c, roughness: 0.82 }) : c,
  )
  m.position.set(x, y, z)
  p.add(m)
  m.castShadow = m.receiveShadow = true
  return m
}
function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, y, z)
  return g
}
function ball(p, c, x, y, z, w, h = w, l = w) {
  const m = add(p, new T.SphereGeometry(1, w < 0.005 ? 8 : 16, w < 0.005 ? 6 : 12), c, x, y, z)
  m.scale.set(w, h, l)
  return m
}
function tube(p, c, a, b, r, r2 = r) {
  const start = V(...a),
    end = V(...b),
    dir = end.clone().sub(start)
  const m = add(p, new T.CylinderGeometry(r2, r, dir.length(), 14), c, ...start.lerp(end, 0.5))
  m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize())
  return m
}
function loft(p, c, rows, n = 28) {
  const pts = [],
    idx = []
  rows.forEach(([y, w, l, z = 0], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI,
        b = pts.length / 3,
        f = j * n + ((i + 1) % n)
      pts.push(w * Math.cos(a), y, z + l * Math.sin(a))
      if (j) idx.push(b - n, b, f, f, f - n, b - n)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return add(p, g, c)
}
function patch(p, letter, color, x, y, z, w, h) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const ctx = cv.getContext('2d')
  ctx.font = '900 184px Arial'
  ctx.textAlign = 'center'
  ctx.fillStyle = color
  if (letter === 'S') {
    ctx.font = 'bold 198px Georgia'
    ctx.strokeStyle = '#a74c51'
    ctx.lineWidth = 10
    ctx.strokeText(letter, 128, 198)
  }
  ctx.fillText(letter, 128, letter === 'S' ? 198 : 214)
  if (letter === 'S') {
    ctx.font = 'bold 32px serif'
    ctx.fillText('SALISBURY', 128, 246)
  }
  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  add(
    p,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true }),
    x,
    y,
    z,
  ).rotation.y = Math.PI
}
// Integrate a tapered blank from the handle out. The tip flexes most.
// The line and all guides follow the same inextensible centreline.
export function rodPath(bend) {
  const path = []
  let y = 0,
    z = -0.16
  for (let i = 0; i <= 32; i++) {
    const angle = -bend * (i / 32) ** 1.7
    path.push({ y, z, angle })
    const tangent = -bend * ((i + 0.5) / 32) ** 1.7
    y += (Math.sin(tangent) * 2.44) / 32
    z -= (Math.cos(tangent) * 2.44) / 32
  }
  return path
}
function flexibleRod(rod) {
  const geo = new T.CylinderGeometry(0.0038, 0.014, 2.44, 8, 32, true)
  const blank = add(rod, geo, 0x222b31)
  blank.frustumCulled = false
  const attr = geo.attributes.position,
    rest = attr.array.slice()
  const guides = [5, 11, 17, 22, 26, 29, 32].map((i) => {
    const ring = group(rod)
    const radius = 0.021 - i * 0.0004,
      offset = 0.019 + (32 - i) * 0.00092
    const foot = 0.015 - i * 0.00026
    tube(ring, 0xcda14d, [0, 0, 0.028], [0, 0, 0], foot)
    tube(ring, 0x26323b, [0, 0, 0.021], [0, 0, 0.006], foot + 0.0003)
    for (const s of [-1, 1]) tube(ring, 0x484843, [0, 0, 0.017], [s * radius, -offset, 0], 0.002)
    add(ring, new T.TorusGeometry(radius, 0.0024, 6, 14), 0xbfc4c6, 0, -offset, 0)
    batch(ring)
    return { i, ring }
  })
  const thread = new T.BufferGeometry()
  const route = new T.Float32BufferAttribute(new Float32Array((guides.length + 1) * 3), 3)
  route.setXYZ(0, 0, -0.07, -0.16)
  thread.setAttribute('position', route)
  const line = new T.Line(
    thread,
    new T.LineBasicMaterial({ color: 0xe6ebde, transparent: true, opacity: 0.61 }),
  )
  line.frustumCulled = false
  rod.add(line)
  let previous
  return {
    tip: group(guides.at(-1).ring, 0, -0.019, 0),
    flex(bend) {
      if (previous === bend) return
      previous = bend
      const path = rodPath(bend)
      path.forEach(({ y, z, angle }, i) => {
        for (let j = 0; j < 9; j++) {
          const k = (32 - i) * 9 + j,
            r = rest[3 * k + 2]
          attr.setXYZ(k, rest[3 * k], y + r * Math.cos(angle), z + r * Math.sin(angle))
        }
      })
      attr.needsUpdate = true
      geo.computeVertexNormals()
      let index = 1
      for (const { i, ring } of guides) {
        const { y, z, angle } = path[i]
        ring.position.set(0, y, z)
        ring.rotation.x = angle
        const offset = 0.019 + (32 - i) * 0.00092
        route.setXYZ(index++, 0, y - offset * Math.cos(angle), z - offset * Math.sin(angle))
        route.needsUpdate = true
      }
    },
  }
}
// Merge the fixed details of each moving part.
function batch(parent) {
  const groups = new Map()
  for (const mesh of [...parent.children]) {
    if (
      !mesh.isMesh ||
      !mesh.material.isMeshStandardMaterial ||
      mesh.material.map ||
      !mesh.geometry.index
    )
      continue
    const key = mesh.material.side
    if (!groups.has(key)) groups.set(key, [])
    const g = mesh.geometry
    mesh.updateMatrix()
    g.applyMatrix4(mesh.matrix)
    g.deleteAttribute('uv')
    if (!g.attributes.color) {
      const colors = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) mesh.material.color.toArray(colors, i)
      g.setAttribute('color', new T.BufferAttribute(colors, 3))
    }
    groups.get(key).push(g)
    parent.remove(mesh)
  }
  for (const [side, parts] of groups) {
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side })
    add(parent, mergeGeometries(parts), material)
  }
}
function piping(parent, c, r, ...points) {
  const curve = new T.CatmullRomCurve3(points.map((p) => V(...p)))
  return add(parent, new T.TubeGeometry(curve, points.length * 3, r, 6, false), c)
}

function lakeMaterial(material, wet) {
  // Falloff through the water column keeps light trousers from glowing
  // below the surface. This also follows the knees during each kick.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float aboveLake;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\naboveLake=(modelMatrix*vec4(transformed,1.)).y;',
      )
    shader.fragmentShader =
      'varying float aboveLake;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight*=mix(cameraPosition.y<0.?vec3(.62,.83,.89):vec3(.064,.19,.24),vec3(1.),smoothstep(-.3,.02,aboveLake));\n#include <opaque_fragment>',
      )
  }
  if (wet) {
    const previous = material.onBeforeCompile
    material.customProgramCacheKey = () => 'knit'
    material.onBeforeCompile = (shader) => {
      previous(shader)
      // Subtle mottling in garment space, with a soft grazing highlight
      // across the silhouette. Fade the fibres out at distance.
      shader.vertexShader =
        'varying vec3 clothPoint;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nclothPoint=position;',
        )
      shader.fragmentShader =
        'varying vec3 clothPoint;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec3 fibre=fract(floor(clothPoint*752.)*vec3(.103,.117,.123));
          fibre+=dot(fibre,fibre.yzx+33.33);
          float weave=fract((fibre.x+fibre.y)*fibre.z)-.5;
          float closeUp=1.-smoothstep(1.,5.,length(vViewPosition));
          diffuseColor.rgb*=1.+.29*closeUp*weave;
        `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
          float fuzz=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
          outgoingLight+=.21*fuzz*sqrt(max(outgoingLight,vec3(0.)))*smoothstep(0.,.13,aboveLake);
          #include <opaque_fragment>
        `,
          )
    }
  }
}

// The UVs are measured across each hair sheet in strand widths. Filter out the
// fine variation at distance so it doesn't shimmer while Lincoln is moving.
function hairMaterial(material) {
  material.side = T.DoubleSide
  material.customProgramCacheKey = () => 'hairFlow'
  const shade = material.onBeforeCompile
  material.onBeforeCompile = (shader) => {
    shade(shader)
    shader.vertexShader =
      'varying vec2 flow;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nflow=uv;')
    shader.fragmentShader =
      'varying vec2 flow;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float u=flow.x+.11*sin(flow.y*5.+flow.x*.56);
      float visibility=1.-smoothstep(.45,2.8,fwidth(u));
      float fibre=sin(6.28*u+sin(u*2.1))+.7*cos(3.1*u)+.6*sin(2.47*u);
      // Break the tips into individual fibres while keeping the base opaque.
      float tips=1.-smoothstep(.0,.36,flow.y);
      if (flow.x<26. && tips*visibility>.68+.27*fibre) discard;
      diffuseColor.rgb*=1.+.104*fibre*visibility;
      `,
      )
  }
}

// Bind the authored skin to the existing body-local IK targets at rest.
// attach() keeps each Blender joint's original bind orientation and offset.
// This must happen before the non-uniform player scale is applied.
function dress(model, body, head, legs, arms, winter, cloth) {
  const part = (name) => model.getObjectByName(name)
  const beanie = part('Beanie'),
    cap = part('LakeCap'),
    hair = part('Fringe')
  const face = part('Complexion'),
    eyes = part('Eyes'),
    mouth = part('SmileDetail')
  for (const [i, side] of ['L', 'R'].entries()) {
    const { leg, knee, ankle } = legs[i]
    ankle.attach(part('Boot' + side))
    knee.attach(part('Shin' + side))
    leg.attach(part('Thigh' + side))
    arms[i].fore.attach(part('Fore' + side))
    arms[i].upper.attach(part('Upper' + side))
  }
  head.attach(part('Head'))
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    const knit = /^(Sleeve|Jogger|Fleece|Beanie)/.test(mesh.name)
    lakeMaterial(mesh.material, knit)
    if (mesh === hair || mesh.name === 'Nape') hairMaterial(mesh.material)
    if (mesh === face) {
      // The packed skin map contains fine pore relief. Keep the bump in
      // fractions of a millimetre so highlights respond to the lake lighting.
      mesh.material.bumpMap = mesh.material.map
      mesh.material.bumpScale = 0.00024
    }
    if (knit) cloth.push(mesh.material)
    if (!winter) {
      const { color, position } = mesh.geometry.attributes
      if (mesh.name.startsWith('Sleeve'))
        for (let i = 0; i < color.count; i++) {
          if (position.getY(i) < 1.12)
            color.setXYZ(i, color.getX(i) * 0.53, color.getY(i) * 8.4, color.getZ(i) * 1.44)
        }
      if (mesh.name.startsWith('Jogger'))
        for (let i = 0; i < color.count; i++)
          color.setXYZ(i, color.getX(i) * 0.09, color.getY(i) * 0.15, color.getZ(i) * 0.23)
    }
  })
  part('Zip').visible = winter
  function toggleHat() {
    hair.visible = !hair.visible
    beanie.visible = !hair.visible && winter
    cap.visible = !hair.visible && !winter
  }
  toggleHat()
  return {
    toggleHat,
    express(t, lift, brace) {
      const smile = lift * (0.86 + 0.08 * Math.sin(t * 2.06))
      face.morphTargetInfluences[0] = mouth.morphTargetInfluences[0] = smile
      // Brief lid closures and small fixation shifts with a longer look toward the fish.
      const blink = Math.exp(-((Math.sin(0.81 * t + 0.42 + 0.46 * Math.sin(0.76 * t)) * 18) ** 2))
      const glance = Math.tanh(4 * Math.sin(1.24 * t + 0.82 * Math.sin(t * 0.59)))
      eyes.morphTargetInfluences[eyes.morphTargetDictionary.Blink] = Math.max(
        blink,
        0.04 + 0.035 * lift + 0.055 * brace,
      )
      eyes.morphTargetInfluences[eyes.morphTargetDictionary.Smile] = smile * (1 - blink)
      eyes.morphTargetInfluences[eyes.morphTargetDictionary.Look] =
        (1 - blink) * (0.31 * glance - 0.44 * lift)
    },
  }
}
// Solve the elbow on a circle perpendicular to the shoulder-wrist axis.
// The pole points down and out, keeping the elbow clear of the ribcage.
function sleeveRig(body, side, sleeve) {
  const a = V(side * 0.209, 1.342, 0),
    b = V(),
    axis = V(),
    pole = V(),
    down = V(0, -1, 0)
  const upper = group(body, ...a),
    fore = group(body, a.x, 0.966, 0)
  const delta = V()
  function segment(mesh, from, to, restLength) {
    delta.subVectors(to, from)
    mesh.position.copy(from)
    mesh.scale.y = delta.length() / restLength
    mesh.quaternion.setFromUnitVectors(down, delta.normalize())
  }
  return {
    upper,
    fore,
    solve(wrist, sweep, rise, ready) {
      // The shoulder blade travels with the arm while the hand stays on its target.
      a.x = side * 0.209
      a.y = 1.342 + rise + 0.067 * T.MathUtils.smoothstep(wrist.y, 1.24, 1.86)
      a.z = -(0.064 - 0.041 * ready) * T.MathUtils.smoothstep(-wrist.z, 0.27, 0.67)
      // Solve in metres. The tall, narrow body transform otherwise changes
      // the apparent bone lengths every time the arm changes direction.
      const upperLength = 0.301,
        foreLength = 0.299
      axis.subVectors(wrist, a).multiply(body.scale)
      const distance = Math.max(0.001, axis.length())
      axis.normalize()
      pole.set(side * (0.42 + sweep + 0.38 * ready), -1, 0.64 - sweep * 2.38)
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      // Allow the shoulder to follow a long reach before stretching a sleeve.
      const protract = T.MathUtils.clamp(distance - upperLength - foreLength + 0.01, 0, 0.085)
      a.add(delta.copy(axis).multiplyScalar(protract).divide(body.scale))
      const span = Math.max(upperLength - foreLength, distance - protract)
      const along = (span ** 2 + upperLength ** 2 - foreLength ** 2) / (2 * span)
      const bend = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2))
      b.copy(axis).multiplyScalar(along).addScaledVector(pole, bend).divide(body.scale).add(a)
      sleeve.morphTargetInfluences[sleeve.morphTargetDictionary.Flex] =
        1 - T.MathUtils.smoothstep(span, 0.29, upperLength + foreLength)
      segment(upper, a, b, 0.376)
      segment(fore, b, wrist, 0.3)
    },
  }
}
function hand(body, side, model) {
  const palm = group(body, side * 0.209, 0.666, 0)
  const part = (name) => model.getObjectByName(name)
  if (side > 0) {
    palm.attach(part('WristR'))
    return { palm }
  }
  // Read the joint pivots from the bind pose before detaching the wrist.
  const pivot = (parent, bone) => {
    const at = parent.worldToLocal(bone.getWorldPosition(V()))
    const driver = group(parent, at.x, at.y, at.z)
    driver.attach(bone)
    return driver
  }
  const fingers = []
  for (let i = 0; i < 4; i++) {
    const tip = part('Tip' + i)
    const knuckle = pivot(palm, part('Base' + i))
    const joint = pivot(knuckle, tip)
    fingers.push({ knuckle, joint })
  }
  const thumb = pivot(palm, part('Thumb'))
  palm.attach(part('WristL'))
  return {
    palm,
    thumb,
    open(amount, weight = 0) {
      fingers.forEach(({ knuckle, joint }, i) => {
        const f = T.MathUtils.smoothstep(amount, 0.026 * i, 0.85 + 0.05 * i)
        knuckle.rotation.y = -1.14 - 0.026 * i - weight * 0.087 * i + f * (1.01 + 0.075 * i)
        knuckle.rotation.x = (1.5 - i) * f * 0.071
        joint.rotation.y =
          -1.16 - 0.057 * i + f * (1.04 + 0.057 * i) - weight * (0.14 + 0.1 * i) * (1 - f)
      })
      thumb.rotation.y = 0.26 - 0.85 * amount - weight * 0.18 * (1 - amount)
      thumb.rotation.x = 0.37 * (1 - amount) * (1 - weight) - 0.12 * weight
    },
  }
}

function reel(rod) {
  const brass = 0xd59c47,
    graphite = 0x273444
  tube(rod, 0xc3915d, [0, 0, 0.33], [0, 0, -0.16], 0.021, 0.016)
  tube(rod, graphite, [0, 0, 0.35], [0, 0, 0.306], 0.023, 0.022)
  tube(rod, black, [0, 0, 0.066], [0, 0, -0.097], 0.021)
  for (const z of [0.307, 0.074, -0.095, -0.151])
    tube(rod, brass, [0, 0, z], [0, 0, z - 0.006], 0.022)
  ball(rod, graphite, -0.008, -0.091, -0.056, 0.041, 0.039, 0.062)
  piping(rod, graphite, 0.011, [0, 0, -0.058], [0, -0.046, -0.052], [0, -0.077, -0.069])
  const spool = group(rod, 0, -0.09, -0.087)
  tube(spool, graphite, [0, 0, 0], [0, 0, -0.07], 0.036)
  tube(spool, 0xc5c093, [0, 0, -0.02], [0, 0, -0.062], 0.0365)
  for (const z of [-0.016, -0.062]) tube(spool, brass, [0, 0, z], [0, 0, z - 0.005], 0.039)
  tube(spool, black, [0, 0, -0.07], [0, 0, -0.078], 0.022, 0.018)
  for (let k = 0; k < 10; k++) {
    const z = -0.021 - k * 0.004
    tube(spool, k % 2 ? 0xc4ba83 : 0xece5bf, [0, 0, z], [0, 0, z - 0.0022], 0.037)
  }
  for (const s of [-1, 1]) {
    tube(rod, 0x495766, [s * 0.028, -0.091, -0.042], [s * 0.038, -0.091, -0.042], 0.025)
    tube(rod, brass, [s * 0.038, -0.091, -0.042], [s * 0.041, -0.091, -0.042], 0.017)
    tube(rod, graphite, [s * 0.041, -0.091, -0.042], [s * 0.044, -0.091, -0.042], 0.012)
  }
  const bail = group(rod, 0, -0.09, -0.087)
  piping(
    bail,
    0xe1e7e6,
    0.00185,
    [-0.035, 0, 0],
    [-0.049, 0.008, -0.055],
    [0, 0.052, -0.087],
    [0.049, 0.008, -0.055],
    [0.035, 0, 0],
  )
  for (const s of [-1, 1])
    tube(bail, graphite, [s * 0.038, 0, 0.008], [s * 0.048, 0, -0.034], 0.013, 0.009)
  // Rotor skirt, bail pivots and line roller turn together around the spool.
  tube(bail, graphite, [0, 0, 0.019], [0, 0, -0.008], 0.031, 0.045)
  tube(bail, brass, [0, 0, -0.008], [0, 0, -0.011], 0.045)
  for (const s of [-1, 1]) {
    ball(bail, graphite, s * 0.048, 0, -0.034, 0.009, 0.011, 0.015)
    tube(bail, brass, [s * 0.055, 0, -0.034], [s * 0.058, 0, -0.034], 0.006)
  }
  tube(bail, 0xb3bec9, [-0.049, 0, -0.041], [-0.049, 0.009, -0.058], 0.007)
  tube(bail, brass, [-0.049, 0.002, -0.046], [-0.049, 0.007, -0.054], 0.008)
  const crank = group(rod, -0.034, -0.093, -0.04)
  tube(crank, brass, [0, 0, 0], [-0.025, 0, 0], 0.016)
  tube(crank, graphite, [-0.024, 0, 0], [-0.055, 0.069, 0], 0.009)
  // Small tapered grip with a flared end visible outside the curled fingers.
  tube(crank, graphite, [-0.055, 0.069, 0], [-0.069, 0.069, 0], 0.007)
  tube(crank, black, [-0.069, 0.069, 0], [-0.132, 0.069, 0], 0.011, 0.012)
  tube(crank, brass, [-0.132, 0.069, 0], [-0.136, 0.069, 0], 0.013)
  ball(crank, black, -0.136, 0.069, 0, 0.005, 0.012, 0.012)
  const knob = group(crank, -0.089, 0.069, 0)
  for (const part of [spool, bail, crank, rod]) {
    batch(part)
    if (part !== rod)
      for (const mesh of part.children)
        if (mesh.isMesh) {
          mesh.material.roughness = 0.33
          mesh.material.metalness = 0.24
        }
  }
  let speed = 0
  return {
    knob,
    wind(sim, dt) {
      const rate = sim.state === 'fight' ? 11 : [7, 12, 6, 3, 4][sim.action] || 7
      speed = T.MathUtils.damp(speed, (sim.reeling ?? sim.reel) ? rate : 0, 18, dt)
      crank.rotation.x -= speed * dt
      bail.rotation.z = crank.rotation.x * 4.7
      spool.position.z = -0.087 + 0.006 * Math.sin(crank.rotation.x * 1.8)
    },
  }
}
export function lincoln(scene, month, model) {
  const root = group(scene),
    heading = group(root),
    body = group(heading),
    legs = []
  const winter = month <= 3 || month >= 11
  const hips = group(body, 0, 0.88, 0)
  for (const s of [-1, 1]) {
    const leg = group(body, s * 0.104, 0.88, 0)
    const knee = group(leg, 0, -0.41, -0.022)
    const ankle = group(knee, 0, -0.373, 0.022)
    legs.push({ leg, knee, ankle })
  }
  const head = group(body, 0, 1.585, -0.019)
  const cloth = []
  if (winter) patch(body, 'S', '#eee7de', -0.108, 1.268, -0.15, 0.086, 0.079)
  else patch(body, 'O', '#ffcf20', 0, 1.176, -0.154, 0.247, 0.35)
  const arms = [
    sleeveRig(body, -1, model.getObjectByName('SleeveL')),
    sleeveRig(body, 1, model.getObjectByName('SleeveR')),
  ]
  body.add(model)
  const free = hand(body, -1, model),
    grip = hand(body, 1, model)
  const { express, toggleHat } = dress(model, body, head, legs, arms, winter, cloth)
  // During the bilateral stroke reflect the open hand in the swimmer's
  // sagittal plane. Keep the original closed grip for the rod and boat.
  const fist = model.getObjectByName('HandR')
  const openHand = model.getObjectByName('HandL').clone()
  openHand.name = 'SwimHand'
  openHand.visible = false
  openHand.bindMode = T.DetachedBindMode
  openHand.scale.x *= -1
  openHand.onBeforeRender = openHand.onBeforeShadow = () => {
    openHand.bindMatrixInverse.copy(body.matrixWorld).invert()
  }
  body.add(openHand)
  hips.attach(model.getObjectByName('Pelvis'))
  // Let the head settle just forward of the shoulders above the collar.
  head.position.set(0, 1.578, -0.034)
  const jaw = group(free.palm, 0.018, 0.012, -0.079)
  const rod = group(heading),
    { knob, wind } = reel(rod),
    { tip, flex } = flexibleRod(rod)
  body.scale.set(0.795, 1.878 / 1.755, 0.895)
  head.scale.set(1.075, 0.995, 1)
  const { lerp, smoothstep, damp } = T.MathUtils
  const solePoint = V(),
    temp = V(),
    aim = V(),
    neutral = new T.Quaternion(),
    oarTurn = new T.Quaternion(),
    previousPalm = new T.Quaternion(),
    handle = V(),
    axis = V(),
    turn = new T.Quaternion(),
    local = new T.Quaternion()
  let load = 0,
    brace = 0,
    move = 0,
    crankPose = 0,
    lastWet = -1
  return {
    root,
    tip,
    jaw,
    toggleHat,
    hands: [free.palm, grip.palm],
    head,
    shoes: legs.map((l) => l.ankle),
    animate(
      t,
      stride,
      cast,
      pull,
      swimmer,
      sim,
      dt,
      transfer,
      run,
      landing,
      phase = t * 8,
      motion = {},
    ) {
      const { facing = 0, rowing, sprint = 0, resting = 0 } = motion
      const seat = rowing?.seat || 0
      const driving = rowing?.driving || 0
      const { reach = 0, lift = 0, hold = 0 } = landing || {}
      const { swimming, wet, water } = swimmer
      if (lastWet !== wet) {
        for (const material of cloth) {
          material.color.setScalar(1 - wet * 0.51)
          material.roughness = 0.86 - wet * 0.39
        }
        lastWet = wet
      }
      const bite = sim.state === 'bite',
        fight = sim.state === 'fight'
      const strike = Math.exp(-sim.elapsed * 6),
        recoil = sim.snap || 0
      const follow =
        sim.state === 'flight' ? Math.sin(Math.PI * smoothstep(sim.progress, 0, 0.44)) : 0
      const target = landing
        ? 0.27 * (hold - lift)
        : bite
          ? 0.8 + 0.52 * strike + 0.17 * Math.sin(t * 21)
          : fight
            ? 0.67 + 0.8 * sim.tension + (sim.surge ? 0.33 : 0) + 0.1 * Math.sin(t * 11)
            : -0.98 * follow +
              1.17 * cast +
              0.21 * crankPose -
              0.53 * recoil * Math.sin((1 - recoil) * 14)
      load = damp(load, target, 18, dt)
      if (Math.abs(load) < 0.001) load = 0
      flex(load)
      wind(sim, dt)
      crankPose = damp(crankPose, sim.reeling && !fight ? 1 : 0, 14, dt)
      const pump = crankPose * 0.47 * Math.sin(t * 5)
      move = motion.pace ?? damp(move, Math.abs(stride), 20, dt)
      const carry = move * (sim.state === 'idle' ? 1 : 0)
      const lower = (landing?.lower || 0) * (1 - smoothstep(water, 0.1, 0.9))
      const stoop = reach * (1 - lift) * (1 - smoothstep(water, 0.25, 1.3))
      brace = damp(
        brace,
        bite
          ? 0.61 + 0.17 * Math.sin(11 * t)
          : fight
            ? 0.72 + 0.66 * strike + 0.19 * sim.tension
            : 1.02 * recoil,
        13,
        dt,
      )
      const climb = transfer?.boat ? transfer.progress : 0
      const vault = transfer ? Math.sin(Math.PI * transfer.progress) : 0
      const swim = swimming ? 1 - smoothstep(climb, 0, 0.5) : 0
      // Board on the side we actually approached. Hold the rail as the pelvis
      // passes over it, then turn toward the bow while getting up.
      let contact = 0,
        rail = 0,
        crouch = 0
      heading.rotation.y = rowing?.turn ?? facing
      if (transfer) {
        const { to, from, boat, progress } = transfer
        const dx = from.x - to.x,
          dz = from.z - to.z
        const facing = Math.atan2(dx, dz) - root.rotation.y
        const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
        heading.rotation.y = wrap(facing) * smoothstep(progress, 0, 0.24)
        if (boat) {
          const direction = Math.atan2(dx, dz) - boat.rotation.y
          const distance = Math.hypot(root.position.x - to.x, root.position.z - to.z)
          const radius =
            1 /
            Math.hypot(
              Math.sin(direction) / ((boat.userData.spec?.beam || 1.44) / 2),
              Math.cos(direction) / ((boat.userData.spec?.length || 4.22) / 2),
            )
          rail = radius - distance
          boat.userData.heel = -0.104 * Math.sin(direction) * Math.sin(progress * Math.PI)
          contact =
            smoothstep(rail, -1, -0.46) *
            (1 - smoothstep(rail, -0.075, 0.305)) *
            smoothstep(progress, 0, 0.28)
          crouch = smoothstep(progress, 0.07, 0.4) * (1 - smoothstep(progress, 0.66, 1))
          heading.rotation.y +=
            wrap(boat.rotation.y - root.rotation.y - heading.rotation.y) *
            smoothstep(progress, 0.67, 1)
        } else heading.rotation.y *= 1 - smoothstep(progress, 0.74, 1)
      }
      const cycle = swimmer.phase || 0
      const drive = swimmer.effort || 0
      const below = smoothstep(swimmer.depth || 0, 0, 0.65)
      // One continuous pull, breath, recovery, whip and a long, quiet glide.
      const pulse = (a, b, c, d) => smoothstep(cycle, a, b) - smoothstep(cycle, c, d)
      const sweep = pulse(0, 0.22, 0.23, 0.42)
      const gather = pulse(0.09, 0.34, 0.4, 0.63)
      const inhale = pulse(0.1, 0.36, 0.38, 0.64) * (1 - 0.82 * below)
      const tuck = pulse(0.31, 0.54, 0.54, 0.72)
      const whip = pulse(0.43, 0.6, 0.6, 0.78)
      const scull = Math.sin(cycle * 2 * Math.PI)
      const tread = (1 - drive) * (1 - below)
      const breath = 0.77 * Math.sin(t * 1.68) + 0.23 * Math.sin(t * 3.36 - 0.4)
      const deep = smoothstep(water, 0.7, 1.33) * (1 - swim) * (1 - climb)
      const wade = smoothstep(water, 0, 0.73) * (1 - swim)
      const winded =
        smoothstep(resting, 0, 0.8) * (1 - smoothstep(resting, restSeconds - 0.55, restSeconds))
      const lean =
        -winded * (0.27 + 0.035 * Math.sin(t * 6)) +
        brace * 0.31 +
        cast * 0.29 -
        follow * 0.39 -
        vault * 0.34 -
        crouch * 0.61 -
        run * (0.13 + 0.1 * sprint) -
        0.104 * carry -
        0.089 * crankPose -
        stoop * 0.615 -
        lower * 0.36
      const dip = Math.sin(2 * phase) * 0.034
      const incline = -Math.PI / 2 + 0.114 + 0.29 * inhale - (swimmer.tilt || 0) * below
      body.rotation.x = lerp(lean, lerp(incline, -0.42 + 0.04 * scull, tread), swim)
      body.rotation.y =
        -0.59 * cast +
        0.34 * follow +
        0.11 * reach +
        lerp(stride * (0.104 + 0.041 * run + 0.055 * sprint), 0, swim) +
        0.18 * crankPose -
        0.2 * brace
      body.rotation.z =
        lerp(-0.038 * stride, 0, swim) - 0.043 * brace + 0.055 * reach
      const rest = (1 - move) * (1 - swim) * (1 - seat) * (1 - vault)
      const settle = rest * Math.sin(0.83 * t + 0.36 * Math.sin(0.65 * t))
      body.rotation.y += 0.024 * settle
      body.rotation.z += 0.015 * settle
      body.position.x = 0.025 * move * Math.cos(phase) + 0.013 * settle
      body.position.z =
        0.156 * (cast - follow) +
        0.114 * recoil +
        0.09 * brace -
        0.008 * carry -
        0.88 * body.scale.y * Math.sin(lean) * (1 - swim)
      // Rotate about the pelvis, keeping the hips submerged as the chest lifts.
      const hip = lerp(-0.167 - 0.133 * tuck + 0.022 * inhale, -0.5 + 0.036 * scull, tread)
      body.position.z -= swim * 0.88 * body.scale.y * Math.sin(body.rotation.x)
      body.position.y = lerp(
        breath * 0.002 +
          0.86 * (1 - Math.cos(lean)) -
          0.22 * stoop -
          0.278 * lower +
          move * (dip - 0.036) +
          run * (0.027 - 0.044 * Math.cos(phase * 2)) -
          0.088 * brace -
          0.05 * cast -
          0.065 * vault,
        hip - 0.88 * body.scale.y * Math.cos(body.rotation.x),
        swim,
      )
      if (climb) {
        body.position.y = lerp(
          body.position.y,
          0.142 +
            0.886 * smoothstep(rail, -0.39, 0.445) -
            root.position.y -
            0.88 * body.scale.y * Math.cos(lean),
          crouch,
        )
        body.position.z -= 0.053 * crouch
      }
      head.rotation.x = lerp(
        -lean * 0.79 -
          0.049 * rest * (1 - reach) -
          0.41 * reach * (1 - lift) -
          0.126 * lift -
          0.09 * recoil -
          0.024 * move * Math.cos(phase * 2 - 0.48) +
          0.022 * breath -
          0.044 * rest * (1 - lift) * (1 + Math.sin(t * 1.13)),
        lerp(0.48 + 0.69 * inhale - 0.28 * below, 0.4, tread),
        swim,
      )
      head.rotation.y =
        lerp(
          0.13 * Math.tanh(1.54 * Math.sin(t * 0.62)) - 0.19,
          0.055 + 0.05 * Math.sin(t * 1.42),
          reach,
        ) -
        body.rotation.y * 0.62 -
        0.49 * smoothstep(lift, 0.54, 1)
      head.rotation.y *= 1 - swim * (1 - tread)
      head.rotation.z = -body.rotation.z * 0.6 + 0.059 * lift
      openHand.visible = swim > 0.995
      fist.visible = !openHand.visible
      express(t, lift, brace)
      legs.forEach(({ leg, knee, ankle }, i) => {
        // Restore bind offsets before transitioning from running into a boat or swim.
        knee.position.set(0, -0.41, -0.022)
        ankle.position.set(0, -0.373, 0.022)
        const s = i ? -1 : 1
        const swing = s * stride,
          recovery = Math.max(0, s * Math.cos(phase)) * move
        const bend =
          recovery * (0.65 + 1.53 * run + 0.86 * wade) +
          (0.034 + 0.09 * run) * move +
          0.69 * brace +
          1.29 * stoop +
          0.91 * lower +
          0.18 * cast +
          vault * (climb ? 0.75 : i ? 0.92 : 1.35) +
          crouch * (i ? 0.19 + 1.32 * smoothstep(rail, -0.19, 0.345) : 0.73)
        leg.rotation.x = lerp(
          s * (0.082 + 0.21 * brace + 0.32 * cast + 0.23 * follow + 0.29 * recoil) +
            swing * (0.44 + 0.31 * run - 0.15 * wade) -
            0.32 * recovery * run +
            bend * 0.56 -
            lean +
            (climb ? 0.19 : 0.61) * vault * s +
            0.31 * crouch,
          lerp(0.036 + 0.59 * tuck, 1.45 + 0.13 * s * scull, tread),
          swim,
        )
        // A climbing knee clears the gunwale without folding through the chest.
        if (climb) {
          const over = smoothstep(rail, -0.44, 0.34)
          leg.rotation.x = lerp(leg.rotation.x, i ? 0.73 + over * 1.15 : 1.83 + 0.27 * over, crouch)
        }
        leg.rotation.x = Math.min(2.19, leg.rotation.x)
        leg.rotation.y = -body.rotation.y - 0.11 * stride * (1 - swim)
        leg.rotation.z = -s * (0.065 + 0.09 * brace + 0.06 * cast) - body.rotation.z
        const spread = lerp(0.15 * tuck + 0.3 * whip - 0.036, 0.56 + 0.12 * s * scull, tread)
        leg.rotation.z = lerp(leg.rotation.z, -s * spread, swim)
        const churn = Math.cos(cycle * Math.PI * 2) * s
        leg.rotation.y += s * swim * lerp(0.29 * tuck - 0.85 * whip, 0.43 * churn, tread)
        const fold = lerp(0.09 + 1.94 * tuck, 1.53 + 0.28 * s * scull, tread)
        knee.rotation.x = -lerp(Math.min(2.36, bend), fold, swim)
        ankle.rotation.y = s * swim * lerp(0.92 * whip, 0.45 + 0.34 * churn, tread)
        ankle.rotation.z = s * swim * lerp(-0.36 * (1 - whip), -0.21 * scull, tread)
        ankle.rotation.x = lerp(
          -leg.rotation.x +
            bend -
            lean -
            (0.69 + 0.38 * run) * recovery +
            (climb ? 0.03 : 1.22) * vault -
            0.24 * run * Math.max(0, swing),
          lerp(-1.46 + 0.09 * scull + 0.61 * tuck + 1.1 * whip, -0.37 + 0.36 * churn, tread),
          swim,
        )
      })

      // Let the belt lead the stride against the shoulder turn. The solver
      // below still uses fixed world-space foot targets during stance.
      const travel = stride * (1 - swim) * (1 - seat) * (1 - vault)
      hips.rotation.set(
        0.083 * run * move - 0.53 * (rowing?.lean || 0) * seat,
        -(0.19 + 0.084 * run) * travel - 0.68 * (rowing?.twist || 0) * seat,
        0.06 * travel,
      )
      for (const [i, { leg }] of legs.entries()) {
        leg.position
          .set(i ? 0.104 : -0.104, 0, 0)
          .applyQuaternion(hips.quaternion)
          .add(hips.position)
      }
      // Ease the stance foot down onto the walk surface. Use the lower of
      // the two soles, leaving the recovery foot free to swing through.
      const planted = climb ? smoothstep(climb, 0.6, 0.79) : !transfer && !swimming ? 1 : 0
      if (planted) {
        let floor = Infinity
        body.updateWorldMatrix(true, true)
        for (const { ankle } of legs) {
          solePoint.set(0, -0.094, -0.044).applyMatrix4(ankle.matrixWorld)
          floor = Math.min(floor, solePoint.y)
        }
        body.position.y -=
          planted *
          T.MathUtils.clamp(floor - heading.matrixWorld.elements[13], -0.13, climb ? 0.32 : 0.16) *
          (1 - 0.53 * run)
      }
      if (!transfer && !swimming && !landing && !rowing && move > 0.001)
        gait(body, legs, phase, run, water, move, motion.footLevel, sprint)
      if (seat) {
        const { lean, twist } = rowing
        body.rotation.x = lerp(body.rotation.x, lean, driving)
        body.rotation.y = lerp(body.rotation.y, twist, driving)
        head.rotation.x = lerp(head.rotation.x, -lean * 0.78 + 0.065, driving)
        head.rotation.y = lerp(head.rotation.y, -twist - 0.18, driving)
        // Rotate about the sit bones on the centre bench, not the feet.
        const centre = temp.set(0, 0.88 * body.scale.y, 0).applyQuaternion(body.quaternion)
        centre.negate()
        centre.y += 0.135 + rowing.seatRise
        body.position.lerp(centre, seat)
        for (const { leg, knee, ankle } of legs) {
          leg.rotation.x = lerp(leg.rotation.x, (rowing.kayak ? 1.79 : 1.607) - body.rotation.x, seat)
          leg.rotation.y = lerp(leg.rotation.y, -body.rotation.y, seat)
          knee.rotation.x = lerp(knee.rotation.x, rowing.kayak ? -0.55 : rowing.seatRise ? -1.42 : -0.94, seat)
          ankle.rotation.x = lerp(ankle.rotation.x, rowing.kayak ? -1.08 : -0.658, seat)
        }
      }
      // Anchor the rod in torso space but keep the blank at full metric length.
      rod.visible = !swimming && !transfer && driving < 0.25
      rod.position.set(
        0.171 + 0.07 * cast + 0.21 * carry + 0.04 * run + 0.395 * reach,
        1.15 +
          0.31 * cast +
          0.044 * rest * (1 - reach) -
          0.22 * winded +
          0.052 * carry * stride -
          0.12 * carry -
          0.031 * crankPose +
          0.086 * pump +
          0.117 * brace +
          0.071 * pull +
          0.278 * deep +
          0.107 * hold -
          0.348 * reach +
          0.06 * recoil,
        -0.413 -
          0.098 * rest * (1 - reach) * (1 - cast) +
          0.098 * crankPose +
          0.207 * cast -
          0.235 * follow +
          0.14 * carry -
          0.12 * stride * carry +
          0.253 * reach,
      )
      rod.position.multiply(body.scale).applyQuaternion(body.quaternion).add(body.position)
      rod.rotation.set(
        0.35 +
          cast * 2.35 -
          0.27 * follow +
          (fight ? pull * 0.41 : pull) +
          brace * 0.51 +
          0.015 * breath +
          hold * 1.07 +
          0.32 * reach -
          crankPose * 0.226 +
          0.068 * pump +
          carry * (0.048 + 0.047 * stride + 0.16 * wade) +
          0.55 * recoil,
        -0.34 +
          0.21 * carry +
          0.33 * cast -
          0.31 * crankPose -
          brace * 0.23 +
          0.29 * follow -
          0.43 * reach,
        // Roll the reel away from the forearm before the wrist drops
        // alongside the knee. Ease back when the grip rises for the hold.
        1.13 * reach * (1 - lift) - Math.min(0.53, load * 0.46),
        'YXZ',
      )
      // Solve the hand after keeping the end cap above the boards, even at
      // the deepest release crouch. The cork extends 35 cm behind the grip.
      if (landing) {
        const butt = temp.set(0, 0, 0.35).applyQuaternion(rod.quaternion)
        rod.position.y = Math.max(rod.position.y, 0.056 - butt.y)
      }
      local.copy(body.quaternion).invert()
      turn.copy(local).multiply(rod.quaternion)
      function toBody(v) {
        return v.sub(body.position).applyQuaternion(local).divide(body.scale)
      }
      const release = Math.max(smoothstep(hold, 0, 0.8), carry, swim, vault)
      for (const [i, arm] of [free, grip].entries()) {
        const { palm } = arm,
          s = i ? 1 : -1
        if (i) aim.copy(rod.position)
        else {
          aim.copy(knob.position).applyQuaternion(knob.parent.quaternion).add(knob.parent.position)
          aim.applyQuaternion(rod.quaternion).add(rod.position)
        }
        toBody(aim)
        if (rowing) previousPalm.copy(palm.quaternion)
        palm.quaternion.copy(turn)
        if (!i) {
          // The crank spindle runs across the rod, through the bent fingers.
          palm.rotateZ(-Math.PI * 0.5)
          palm.quaternion.slerp(neutral, release)
          // Roll the wrist to oppose the thumb while lifting the jaw.
          palm.rotateZ(-0.2 * reach + 0.17 * stride * carry)
          palm.rotateX(-0.38 * reach * (1 - lift))
        }
        // Finish the return to the rod even after the seat has fully folded.
        if (rowing && !driving)
          palm.quaternion.copy(previousPalm.rotateTowards(palm.quaternion, dt * 15))
        const wrist = palm.position
        // Place the cylinder through the curled fingers. The jaw marker is at the thumb tip.
        if (i) wrist.copy(aim).add(temp.set(0.005, 0.003, 0.065).applyQuaternion(palm.quaternion))
        else wrist.copy(aim).sub(temp.set(0, -0.003, -0.052).applyQuaternion(palm.quaternion))
        if (!i) {
          wrist.lerp(
            temp.set(
              -0.31,
              0.754 + 0.194 * run + 0.038 * stride ** 2 - (0.147 + 0.065 * sprint) * stride * run,
              -0.127 - 0.152 * run + (0.383 - 0.136 * run + 0.084 * sprint) * stride,
            ),
            release,
          )
          wrist.lerp(
            temp.set(
              -0.204,
              1.03 +
                (landing?.shift || 0) * 0.145 * (1 - lift) +
                0.511 * lift -
                0.082 * lower +
                0.008 * lift * Math.sin(t * 2.28) +
                deep * (0.6 - 0.36 * lift),
              -0.596 -
                (landing?.shift || 0) * 0.22 * (1 - lift) -
                0.084 * lower -
                0.041 * lift +
                0.14 * deep * lift,
            ),
            reach,
          )
          arm.open(
            Math.max(
              swim,
              vault * 0.74,
              carry * 0.28,
              (landing?.openHand || 0) * (0.37 + 0.63 * reach),
            ),
            lift * smoothstep(sim.length || 0, 8, 24),
          )
        }
        // Body-local +Y points forward when prone. Keep both palms just
        // below the surface on the catch, then fold in beneath the chin.
        wrist.lerp(
          temp.set(
            s * lerp(0.13 + 0.59 * sweep, 0.67 + 0.14 * scull, tread),
            lerp(1.944 - 0.564 * gather - 0.16 * sweep, 1.39 - 0.031 * scull + 0.043 * Math.cos(cycle * 2 * Math.PI), tread),
            lerp(-0.154 - 0.26 * gather + 0.068 * sweep, -0.33 - 0.12 * Math.cos(cycle * 2 * Math.PI), tread),
          ),
          swim,
        )
        wrist.lerp(
          temp.set(
            s * (transfer?.boat ? 0.32 : 0.47),
            transfer?.boat ? 0.91 : 1.34 - s * 0.26,
            transfer?.boat ? -0.454 : 0.53 * s,
          ),
          vault,
        )
        if (contact) {
          temp.set(s * 0.233, transfer.boat.position.y + transfer.boat.userData.spec.deck + 0.114 - root.position.y, rail + 0.058)
          wrist.lerp(toBody(temp), contact)
        }
        if (i) palm.quaternion.slerp(neutral, vault)
        if (swim) {
          axis.set(1, 0, 0)
          turn.setFromAxisAngle(axis, lerp(1.43 - gather * 1.12, 0.23 + scull * 0.26, tread))
          axis.set(0, 0, 1)
          turn.multiply(oarTurn.setFromAxisAngle(axis, s * 1.4))
          axis.set(0, 1, 0)
          turn.premultiply(oarTurn.setFromAxisAngle(axis, -s * sweep * drive * 0.78))
          palm.quaternion.slerp(turn, swim)
        }
        if (driving) {
          // As the oars fold, elbows come in and hands rest on the thighs.
          const target = aim.set(s * 0.171, 0.332, -0.318)
          temp.copy(rowing.grips[i]).applyAxisAngle(T.Object3D.DEFAULT_UP, -heading.rotation.y)
          temp.y -= rowing.deck
          target.lerp(temp, rowing.reach)
          toBody(target)
          // The grip runs along the right fist's Z axis and the left fist's Y.
          axis
            .copy(rowing.axes[i])
            .applyAxisAngle(T.Object3D.DEFAULT_UP, -heading.rotation.y)
            .applyQuaternion(local)
            .divide(body.scale)
            .normalize()
          handle.set(0, i ? 0 : 1, i ? 1 : 0)
          // Keep a consistent end of the shaft through the entire stroke.
          if (rowing.axes[i].x < 0) axis.negate()
          oarTurn.setFromUnitVectors(handle, axis).slerp(neutral, 1 - rowing.reach)
          // Limit abrupt changes at the turn to reverse, boost or put down
          // the paddle. Solve the contact from the resulting wrist rotation.
          palm.quaternion.slerp(oarTurn, driving)
          palm.quaternion.copy(previousPalm.rotateTowards(palm.quaternion, dt * 15))
          target.sub(
            handle
              .set(i ? -0.005 : 0, i ? -0.003 : 0, i ? -0.065 : -0.067)
              .applyQuaternion(palm.quaternion)
              .multiplyScalar(rowing.reach),
          )
          wrist.lerp(target, driving)
        }
        arms[i].solve(
          wrist,
          swim * (0.33 + 0.1 * gather) + 0.6 * vault + cast * 0.43,
          0.006 * breath +
            0.015 * s * stride -
            0.016 * release * (1 - i) * (1 - swim) +
            0.021 * brace -
            0.065 * (rowing?.lean || 0) * seat,
          rest * (1 - cast) * (1 - reach),
        )
      }
    },
  }
}
function blade(canoe, varnish) {
  const shaft = new T.Group()
  const grip = canoe ? 0 : -0.65
  tube(shaft, varnish ? 0xfff8ef : 0xd9a568, [0, grip, 0], [0, 1.42, 0], 0.021, 0.015)
  tube(shaft, varnish ? 0xe9c8b3 : 0x884325, [0, grip - 0.014, 0], [0, grip + 0.135, 0], 0.023)
  if (canoe) ball(shaft, 0xfff1d2, 0, 0, 0, 0.067, 0.024, 0.027)
  else {
    tube(shaft, 0x4a362b, [0, -0.056, 0], [0, 0.106, 0], 0.027)
    tube(shaft, 0xb18e51, [0, -0.06, 0], [0, -0.037, 0], 0.033)
  }
  const end = canoe ? 1.72 : 1.82,
    w = canoe ? 0.098 : 0.078
  loft(
    shaft,
    varnish ? 0xe4bca3 : 0xad6231,
    [
      [1.13, 0.016, 0.016],
      [1.25, 0.037, 0.016],
      [1.42, w * 0.88, 0.012],
      [end - 0.046, w, 0.008],
      [end, w * 0.81, 0.007],
      [end + 0.005, 0, 0],
    ],
    16,
  )
  loft(
    shaft,
    varnish ? 0xfff3de : 0xe9be80,
    [
      [1.28, 0.012, 0.017],
      [1.46, 0.014, 0.013],
      [end - 0.046, 0.014, 0.009],
      [end, 0.014, 0.008],
    ],
    12,
  )
  if (!canoe) loft(
    shaft,
    0x283e42,
    [
      [end - 0.09, w + 0.002, 0.011],
      [end - 0.057, w + 0.002, 0.01],
    ],
    16,
  )
  batch(shaft)
  if (varnish) {
    // The two oars share a mesh, but their pivots move independently.
    const oar = shaft.children[0]
    const p = oar.geometry.attributes.position
    const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, p.getY(i) / 0.45, (p.getX(i) + p.getZ(i)) / 0.45)
    oar.geometry.setAttribute('uv', uv)
    oar.material = varnish
  }
  return shaft
}

function doubleBlade() {
  const shaft = new T.Group()
  tube(shaft, 0x202b35, [0, -0.91, 0], [0, 0.91, 0], 0.017)
  for (const s of [-1, 1]) {
    const end = group(shaft)
    end.rotation.z = s < 0 ? Math.PI : 0
    tube(end, 0xdfae45, [0, 0.61, 0], [0, 0.634, 0], 0.028)
    loft(end, 0xe56c19, [
      [0.78, 0.016, 0.012],
      [0.90, 0.061, 0.015],
      [1.12, 0.091, 0.012],
      [1.24, 0.078, 0.008],
      [1.26, 0, 0],
    ], 12)
    tube(end, 0x2d363c, [0, 0.79, 0], [0, 1.17, 0], 0.019, 0.009)
    batch(end)
  }
  return shaft
}

// Short carpet pile. Fade individual flecks once they are smaller than a pixel.
function carpetFinish(shader) {
  shader.vertexShader = 'varying vec2 floorPoint;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nfloorPoint = position.xz;')
  shader.fragmentShader = 'varying vec2 floorPoint;\n' + shader.fragmentShader.replace(
    '#include <map_fragment>', `#include <map_fragment>
      vec3 cell = fract(floor(floorPoint.xyx * 166.0) * vec3(0.1031, 0.1030, 0.0973));
      cell += dot(cell, cell.yzx + 33.33);
      float pile = fract((cell.x + cell.y) * cell.z);
      float fade = 1.0 - smoothstep(0.009, 0.024, length(fwidth(floorPoint)));
      diffuseColor.rgb *= 1.0 + (pile - 0.5) * 0.39 * fade;
      float pathWear = 1.0 - smoothstep(0.06, 0.39, abs(floorPoint.x + 0.125 * sin(6.1 * floorPoint.y)));
      diffuseColor.rgb *= 1.0 - 0.125 * pathWear;`)
}

// The lake has no environment map. Approximate the sky and dark shoreline
// reflected by the clear coat using the same lights as the rest of the lake.
function marineFinish(shader) {
  shader.vertexShader = 'varying vec3 boatPoint;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nboatPoint = position;')
  // Avoid self-shadow stripes across the pale bow at grazing sun angles.
  shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
    #if defined(BOAT_DECK) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vDirectionalShadowCoord[0].z -= 0.00038 * vDirectionalShadowCoord[0].w;
    #endif`)
  shader.fragmentShader = 'varying vec3 boatPoint;\n' + shader.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        // Preserve ash grain after mip filtering.
        diffuseColor.rgb *= vec3(0.73, 0.55, 0.42) * clamp(1.0 + 3.1 * (sampledDiffuseColor.g - 0.27), 0.38, 1.65);
      #endif`)
    .replace('#include <opaque_fragment>', `#if NUM_HEMI_LIGHTS > 0
      vec3 eye = normalize(vViewPosition);
      vec3 ray = reflect(-eye, normal);
      float elevation = dot(ray, hemisphereLights[0].direction);
      float sky = smoothstep(0.04, 0.23, elevation);
      float glaze = 1.0 - smoothstep(0.18, 0.36, roughnessFactor);
      float rim = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 4.0);
      vec3 reflection = hemisphereLights[0].skyColor * mix(vec3(0.012, 0.021, 0.023), vec3(0.24, 0.32, 0.4), sky);
      #if NUM_DIR_LIGHTS > 0
        reflection += directionalLights[0].color * 0.32 * pow(max(0.0, dot(ray, directionalLights[0].direction)), 9.0);
      #endif
      // A thin bright line at the horizon is visible on curved, wet edges.
      float horizon = 1.0 - smoothstep(0.0, 0.095, abs(elevation - 0.08));
      reflection += hemisphereLights[0].skyColor * horizon * (0.07 + 0.12 * glaze);
      // The vertex tint already includes shelter under seats and rails.
      #ifdef USE_MAP
        float grain = smoothstep(0.18, 0.48, sampledDiffuseColor.g);
        float polish = 1.0 - smoothstep(0.0, 0.19, abs(elevation - 0.49));
        // A broad satin lobe on the more exposed horizontal members.
        float up = smoothstep(0.68, 0.95, dot(normal, hemisphereLights[0].direction));
        float glint = (1.0 - smoothstep(0.0, 0.14, abs(elevation - 0.36))) * up;
        outgoingLight += hemisphereLights[0].skyColor * vec3(1.0, 0.81, 0.58)
          * glint * (0.017 + 0.047 * glaze) * smoothstep(0.12, 0.76, vColor.r);
        // The wet film reflects a narrower patch of cool overcast sky.
        float film = 1.0 - smoothstep(0.16, 0.25, roughnessFactor);
        outgoingLight += hemisphereLights[0].skyColor * vec3(0.63, 0.78, 1.0)
          * film * glint * glint * (0.018 + 0.045 * grain) * vColor.r;
        reflection += hemisphereLights[0].skyColor * polish * grain * (0.16 + 0.24 * glaze);
        reflection *= smoothstep(0.14, 0.9, vColor.r) * vec3(0.81, 0.47, 0.24);
      #else
        float sheen = smoothstep(0.1, 0.62, rim) * (1.0 - metalnessFactor);
        reflection += hemisphereLights[0].skyColor * sheen * (0.10 + 0.41 * glaze);
        float aboveWater = smoothstep(0.1, 0.33, boatPoint.y);
        // Keep saturated paint visible at grazing angles.
        vec3 tint = mix(clamp(6.0 * vColor.rgb, 0.06, 1.0), diffuseColor.rgb, 2.0 * metalnessFactor);
        #ifdef LACQUER
          // A glossy shell picks up the sky even over dark paint.
          tint = 0.46 * tint + vec3(0.085, 0.092, 0.112);
          reflection += hemisphereLights[0].skyColor * (0.45 + 0.57 * glaze)
            * (1.0 - smoothstep(0.0, 0.085, abs(elevation - 0.29)));
        #endif
        #ifdef VINYL
          float glint = 1.0 - smoothstep(0.0, 0.14, abs(elevation - 0.37));
          reflection += hemisphereLights[0].skyColor * glaze * glint * 1.8;
        #endif
        #ifdef FIBERGLASS
          float grain = sin(17.4*boatPoint.x + 10.5*boatPoint.z) * cos(13.0*boatPoint.z + 28.0*boatPoint.y);
          float polish = 1.0 - smoothstep(0.0, 0.15, abs(elevation - 0.34 + 0.008*grain));
          float edge = 1.0 - smoothstep(0.0, 0.09, abs(boatPoint.y - 0.56));
          float scuff = sin(41.0*boatPoint.x + 4.0*grain) * cos(57.0*boatPoint.z + grain);
          float stepArea = 1.0 - smoothstep(0.13, 0.49, abs(boatPoint.z - 0.68));
          float lockerEdge = smoothstep(2.61, 2.78, boatPoint.z);
          outgoingLight *= 1.0 - edge * (stepArea + lockerEdge) * 0.078 * smoothstep(0.25, 0.98, scuff);
          float film = 1.0 - smoothstep(0.19, 0.285, roughnessFactor);
          float cloud = 1.0 - smoothstep(0.0, 0.092, abs(elevation - 0.5 - grain * 0.014));
          outgoingLight += hemisphereLights[0].skyColor * vec3(0.74, 0.88, 1.0)
            * (0.03 + 0.155 * film) * cloud * aboveWater;
          outgoingLight += hemisphereLights[0].skyColor * (0.056 + 0.093 * glaze) * polish
            * (0.81 + 0.052 * grain) * (0.35 + 0.65 * aboveWater);
        #endif
        #ifdef GELCOAT
          float variation = sin(boatPoint.z * 9.1 + boatPoint.y * 42.0) * cos(boatPoint.z * 15.6);
          float stripe = 1.0 - smoothstep(0.0, 0.046, abs(elevation - 0.27 + 0.04 * variation));
          reflection += hemisphereLights[0].skyColor * (0.48 + 0.39 * variation) * stripe * (1.0 - 0.82 * smoothstep(0.65, 0.94, vColor.g));
          float rub = smoothstep(0.7, 0.95, variation) * (1.0 - smoothstep(0.0, 0.027, abs(boatPoint.y - 0.4)));
          outgoingLight += 0.043 * hemisphereLights[0].skyColor * rub;
        #endif
        #ifdef POLYMER
          // Speckled molded plastic and short scrapes along the rub strip.
          vec3 p = boatPoint;
          outgoingLight -= 0.84 * reflectedLight.directSpecular;
          float mottling = sin(47.0*p.y + 13.0*p.z) * cos(28.0*p.z + 67.0*p.x);
          float scuff = sin(p.y * 151.0 + 0.8 * sin(p.z * 8.2)) * cos(p.z * 32.0 + p.y * 14.0);
          float edge = max(smoothstep(1.32, 1.64, abs(p.z)), 1.0 - smoothstep(0.06, 0.14, p.y));
          float wear = smoothstep(0.71, 0.98, scuff) * edge;
          outgoingLight *= 1.0 + 0.045 * mottling;
          outgoingLight += hemisphereLights[0].skyColor * (vec3(0.039, 0.013, 0.004) * wear + 0.005 * rim);
        #endif
        reflection *= aboveWater * tint;
        outgoingLight = mix(reflectedLight.indirectDiffuse, outgoingLight, 0.65 + 0.35 * aboveWater);
      #endif
      outgoingLight += reflection * (0.043 + 0.105 * glaze + 0.28 * rim + 0.96 * metalnessFactor);
      #endif
      #include <opaque_fragment>`)
}

export function boats(scene, library, ash) {
  let varnish
  const finishes = new Map()
  for (const kind of ['Row', 'Utility', 'Canoe', 'Kayak', 'Bass', 'Dual']) library.getObjectByName(kind).traverse(part => {
    if (part.material?.name === 'Fiberglass') {
      part.material.defines.FIBERGLASS = 1
      part.material.defines.BOAT_DECK = 1
      part.material.userData.wetTint = 0.47
      part.material.onBeforeCompile = marineFinish
      return
    }
    if (part.material?.name === 'Upholstery') {
      part.material.defines.BOAT_DECK = 1
      part.material.userData.wetTint = 0.72
      part.material.userData.wetRoughness = 0.29
      part.material.onBeforeCompile = marineFinish
      return
    }
    if (part.material?.name === 'Vinyl') {
      part.material.userData.wetTint = 0.56
      part.material.defines.VINYL = 1
      part.material.onBeforeCompile = marineFinish
      return
    }
    if (part.material?.name === 'Carpet') {
      part.material.userData.wetTint = 0.52
      part.material.onBeforeCompile = carpetFinish
      return
    }
    if (part.material?.name === 'Fabric') {
      // The woven seat and matte liner scatter light even when wet.
      if (!finishes.has(part.material)) finishes.set(part.material, new T.MeshLambertMaterial({
        name: 'Fabric', vertexColors: true, side: part.material.side,
      }))
      part.material = finishes.get(part.material)
      return
    }
    if (!['Varnish', 'Hardware', 'Enamel', 'Lacquer', 'Polymer', 'Gelcoat'].includes(part.material?.name)) return
    const source = part.material
    if (!finishes.has(source)) finishes.set(source, source.clone())
    const material = part.material = finishes.get(source)
    if (material.name === 'Gelcoat') {
      material.defines.GELCOAT = 1
      material.userData.wetTint = 0.58
    } else if (material.name === 'Polymer') {
      material.defines.POLYMER = 1
      material.userData.wetTint = 0.89
    } else if (material.name !== 'Hardware') {
      material.userData.wetTint = material.name === 'Varnish' ? 0.19 : 0.36
      if (material.name === 'Lacquer') material.defines.LACQUER = 1
      else material.roughness = material.name === 'Varnish' ? 0.265 : 0.31
    }
    material.onBeforeCompile = marineFinish
    if (material.name === 'Varnish') {
      varnish = material
      varnish.map = ash ?? null
      varnish.bumpMap = varnish.map
      varnish.bumpScale = 0.017
    }
  })
  const oar = blade(false, varnish)
  const paddle = blade(true, varnish)
  const double = doubleBlade()
  // Clone transforms only. All copies share the embedded hull meshes and finishes.
  return placements().map(({ kind, dock, side }) => {
    const spec = fleetTypes[kind]
    const boat = library.getObjectByName(kind).clone()
    scene.add(boat)
    boat.traverse(part => {
      if (!part.isMesh) return
      part.castShadow = !part.material.transparent
      part.receiveShadow = true
      if (part.material.transparent) part.material.depthWrite = false
    })
    const point = offset(dock, 8, side * 2.7)
    boat.position.set(point.x, 0, point.z)
    boat.rotation.y = -dock.yaw
    const details = group(boat)
    const edge = -side * spec.beam * 0.43
    const tie = [-side * 1.43, 0.57, -1.6]
    const mooring = kind === 'Dual'
      ? piping(details, 0xc7a779, 0.013, [-side * 0.97, 0.637, -1.55], [-side * 1.12, 0.617, -1.56], tie)
      : kind === 'Bass'
      ? piping(details, 0xc7a779, 0.013, [-side * 0.835, 0.52, -1.55], [-side * 1, 0.525, -1.56], tie)
      : kind === 'Kayak'
      ? piping(details, 0xc7a779, 0.012, [0, 0.35, -1.49], [-side * 0.48, 0.39, -1.57], tie)
      : kind === 'Canoe'
      ? piping(details, 0xc7a779, 0.012, [0, 0.56, -1.91], [-side * 0.48, 0.49, -1.77], tie)
      : kind === 'Row' || kind === 'Utility'
      ? piping(details, 0xc7a779, 0.013, [0, 0.54, kind === 'Row' ? -1.87 : -1.80], [-side * 0.29, 0.54, -1.81],
          [-side * 0.83, 0.46, -1.7], tie)
      : piping(details, 0xc7a779, 0.013, [edge, spec.deck, -0.29 * spec.length],
          [(edge - side * 1.43) / 2, 0.35, -1.56], tie)
    const shafts = []
    if (kind === 'Kayak') shafts.push(double.clone())
    if (kind === 'Canoe') shafts.push(paddle.clone())
    if (kind === 'Row' || kind === 'Utility') {
      shafts.push(oar.clone(), oar.clone())
    }
    if (shafts.length) details.add(...shafts)
    Object.assign(boat.userData, { spec, kind, details, mooring, seated: !!spec.seated })
    boat.userData.rig = rowingRig(boat, shafts, kind === 'Canoe' || kind === 'Kayak')
    return boat
  })
}
export function geese(scene) {
  return Array.from({ length: 13 }, (_, i) => {
    const g = group(scene),
      w = []
    ball(g, 0x52483e, 0, 0, 0, 0.155, 0.14, 0.414)
    tube(g, black, [0, 0, -0.25], [0, 0.16, -0.61], 0.087, 0.051)
    ball(g, black, 0, 0.16, -0.65, 0.078, 0.077, 0.15)
    ball(g, 0xf4eee1, 0, 0.128, -0.64, 0.081, 0.041, 0.05)
    ball(g, 0xefe7d3, 0, -0.053, 0.19, 0.14, 0.09, 0.244)
    ball(g, black, 0, 0.005, 0.365, 0.123, 0.039, 0.146)
    ball(g, 0x242125, 0, 0.149, -0.786, 0.045, 0.026, 0.067)
    batch(g)
    for (const s of [-1, 1]) {
      const a = group(g)
      w.push(a)
      ball(a, 0x383631, s * 0.41, 0, 0.04, 0.55, 0.044, 0.227)
      ball(a, 0x242428, s * 0.85, 0, 0.21, 0.39, 0.027, 0.16).rotation.y = -s * 0.58
      for (let j = 0; j < 7; j++) {
        const plume = add(
          a,
          new T.SphereGeometry(1, 8, 5),
          j % 2 ? 0x252529 : 0x302e2d,
          s * (1.064 - 0.048 * j),
          -0.002,
          0.149 + 0.051 * j,
        )
        plume.scale.set(0.242, 0.016, 0.054)
        plume.rotation.y = -s * (0.04 + 0.143 * j)
      }
      batch(a)
    }
    // Keep subpixel wing silhouettes out of the low-resolution reflection.
    g.traverse((m) => m.layers.set(1))
    return (t, weather) => {
      g.visible = weather.altitude > -0.025 && !weather.rain && !weather.snow && !weather.fog
      if (!g.visible) return
      const u = t * 0.029 + i * 0.033
      g.position.set(
        start.x + 98 + 70 * Math.cos(u),
        14 + (i % 4) * 1.1,
        start.z + 58 + 54 * Math.sin(u) + i * 2,
      )
      g.rotation.y = Math.atan2(70 * Math.sin(u), -54 * Math.cos(u))
      g.rotation.z = 0.097 * Math.sin(u)
      g.position.y += 0.12 * Math.sin(2 * t + i)
      w.forEach((a, j) => (a.rotation.z = (j ? -1 : 1) * (0.13 + Math.sin(t * 5 + i) * 0.48)))
      return g.position
    }
  })
}

// Small silhouettes for lake visitors. Positive local Z points toward the stern.
export function visitor(scene, kind) {
  const hull = group(scene)
  hull.visible = false
  const board = kind === 'board',
    kayak = kind === 'kayak',
    small = board || kayak
  const length = small ? 1.72 : 2.52
  const base = board ? 0.1 : kayak ? 0.19 : 0.5
  const color = board ? 0x56a099 : kayak ? 0xe3902c : kind === 'angler' ? 0x375447 : 0x824338
  ball(hull, color, 0, 0.04, 0, small ? 0.39 : 0.89, base, length)
  ball(hull, 0xf1e3bb, 0, base * 0.82, 0, small ? 0.35 : 0.86, base * 0.29, length * 0.94)
  if (!small) add(hull, new T.BoxGeometry(0.4, 0.72, 0.43), black, 0, 0.32, 2.39)
  const person = group(hull, 0, base + (board ? 0.82 : 0.11), 0)
  const jacket = kind === 'angler' ? 0xb09653 : 0xd9642a
  ball(person, jacket, 0, 0.29, 0, 0.22, 0.36, 0.159)
  ball(person, 0xad6d49, 0, 0.76, -0.023, 0.119, 0.155, 0.115)
  ball(person, 0x31405a, 0, 0.861, -0.05, 0.147, 0.082, 0.15)
  for (const s of [-1, 1]) {
    tube(
      person,
      0x303e50,
      [s * 0.103, 0.04, 0],
      [s * 0.145, board ? -0.8 : -0.024, board ? 0.06 * s : -0.5],
      0.105,
      0.07,
    )
    tube(person, blue, [s * 0.192, 0.49, 0], [s * 0.145, 0.305, -0.296], 0.077, 0.055)
  }
  const tool = group(person, 0, 0.305, -0.296)
  if (small) {
    tube(tool, 0x373f43, [-1.16, 0, 0], [1.16, 0, 0], 0.023)
    for (const s of [-1, 1]) ball(tool, 0xf0ad33, s * 1.08, 0, 0, 0.265, 0.106, 0.044)
  } else if (kind === 'angler') {
    tube(tool, black, [0, 0, 0], [1.3, 1.05, -1.75], 0.021, 0.006)
  } else {
    add(hull, new T.BoxGeometry(1.26, 0.49, 0.09), 0x738787, 0, 0.67, -0.8)
  }
  return {
    hull,
    stroke(t) {
      tool.rotation.z = board ? -1.07 + Math.sin(t * 2) * 0.14 : kayak ? 0.65 * Math.sin(t * 3) : 0
      tool.position.x = board ? 0.36 : 0
      person.rotation.y = small ? 0.24 * Math.cos(t * (kayak ? 3 : 2)) : 0
    },
  }
}
