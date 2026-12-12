import * as T from 'three'
import { random } from './lake.js'

// Local spruce boughs. Paint a feathered sprig once, then wrap the sprays
// around an uneven, tapered central leader. Trunks are shared with far trees.
function foliage() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 224
  const ctx = c.getContext('2d'),
    rng = random(948)
  function stroke(x, y, u, v, w, color) {
    ctx.lineWidth = w
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.stroke()
  }
  stroke(0, 110, 502, 110, 5, '#5d4633')
  for (let i = 0; i < 51; i++) {
    const x = rng() * 444
    const side = i % 2 ? 1 : -1
    const span = (0.5 + rng() * 0.5) * (1 - x * 0.0017)
    const h = side * span * 101,
      w = Math.min(476 - x, span * 184)
    stroke(x, 110, x + w, 110 + h, 2, '#374032')
    for (let j = 0; j < 58; j++) {
      const t = rng(),
        px = x + w * t,
        py = 110 + h * t
      const length = 7 + 15 * rng()
      const a = Math.atan2(h, w) + (rng() - 0.5) * 2.8
      stroke(
        px,
        py,
        px + length * Math.cos(a),
        py + length * Math.sin(a),
        0.8 + rng() * 2.3,
        'hsl(' + (117 + 33 * rng()) + ',25%,' + (17 + 23 * t + 17 * rng()) + '%)',
      )
    }
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function spruce(scene, fade) {
  const rand = random(9045)
  const pts = [],
    uv = [],
    colors = [],
    indices = []
  for (let i = 0; i < 159; i++) {
    const t = i / 159,
      y = 0.196 + 0.806 * t
    const a = i * 2.39996 + rand() * 0.76
    const len = (0.13 + rand() * 0.158) * Math.pow(1.04 - t, 0.65)
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const base = pts.length / 3
    // Offset clusters and let secondary shoots hang below the limb.
    if (rand() < 0.13) continue
    const tilt = 0.71 * rand() - 0.53 + t * 0.55
    const secondary = rand() - 0.5
    for (let j = 0; j <= 4; j++) {
      const u = j * 0.25
      for (const s of [-1, 0, 1]) {
        const reach = len * u,
          side = s * 0.19 * len * (0.76 + rand() * 0.48)
        pts.push(
          dx * reach + dz * side,
          y +
            reach * (tilt - 0.26 * (1 - u)) -
            (0.025 + rand() * 0.093) * len * Math.abs(s) +
            secondary * side,
          dz * reach - dx * side,
        )
        uv.push(u, 0.5 + 0.5 * s)
        const bright = 0.29 + 0.46 * u + 0.33 * t + rand() * 0.12
        colors.push(bright, bright, bright * 0.91)
        if (j && s !== -1) {
          const k = base + 3 * j + s + 1
          indices.push(k - 4, k - 3, k, k, k - 1, k - 4)
        }
      }
    }
  }
  // Split the ends of the long branches into hanging side shoots. Each
  // set of three needles fans out on its own axis, away from the main spray.
  const branches = pts.length / 3
  for (let i = 0; i < branches; i += 15) {
    for (const sign of [-1, 1]) {
      const anchor = i + 4 + (rand() < 0.5 ? 3 : 0)
      const start = new T.Vector3().fromArray(pts, anchor * 3)
      const delta = new T.Vector3().fromArray(pts, (i + 13) * 3).sub(start)
      const axis = Math.atan2(delta.z, delta.x) + sign * (0.44 + 0.65 * rand())
      const length = delta.length() * (0.73 + 0.61 * rand()),
        c = Math.cos(axis),
        s = Math.sin(axis)
      const drop = 0.11 + rand() * 0.61
      const k = pts.length / 3
      for (const u of [0, 0.51, 1])
        for (const d of [-1, 1]) {
          const x = u * length,
            side = d * length * 0.184
          pts.push(
            start.x + x * c - side * s,
            start.y - x * (drop + 0.12 * u) + side * sign * 0.65,
            start.z + x * s + side * c,
          )
          uv.push(u, d === 1 ? 1 : 0)
          const lum = 0.47 + 0.39 * u + 0.21 * rand()
          colors.push(lum, lum, lum * 0.89)
        }
      for (const a of [k, k + 2]) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const material = new T.MeshLambertMaterial({
    map: foliage(),
    alphaTest: 0.31,
    side: T.DoubleSide,
    vertexColors: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      '#include <alphatest_fragment>\n' + fade + 'if(range>47.) discard;',
    )
  }
  const tree = new T.InstancedMesh(g, material, 144)
  tree.frustumCulled = false
  tree.receiveShadow = tree.castShadow = true
  tree.count = 0
  scene.add(tree)
  return tree
}

// Low, many-stemmed shrubs catch light between the ground and the first
// branches. One atlas supplies dormant seed clusters and summer leaves.
export function shrubs(scene, locations, winter) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d'),
    rnd = random(9745)
  ctx.lineCap = 'round'
  function stem(x, y, a, l, n) {
    const X = x + Math.sin(a) * l,
      Y = y - Math.cos(a) * l
    ctx.lineWidth = n * 1.7 + 0.7
    ctx.strokeStyle = n > 1 ? '#5c4533' : '#8b6842'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.stroke()
    if (n) {
      for (const sign of [-1, 1])
        stem(X, Y, a * 0.67 + sign * (0.18 + rnd() * 0.72), l * (0.46 + 0.31 * rnd()), n - 1)
    }
    if (n < 2) {
      const hue = winter ? 22 + rnd() * 25 : 75 + rnd() * 27
      const count = winter ? 5 : 21
      for (let j = 0; j < count; j++) {
        const z = rnd() * 6.28,
          s = rnd() * (winter ? 16 : 34)
        ctx.fillStyle = 'hsl(' + hue + ',38%,' + (16 + (460 - Y) * 0.043 + rnd() * 23) + '%)'
        ctx.beginPath()
        ctx.ellipse(
          X + s * Math.cos(z),
          Y + s * Math.sin(z),
          winter ? 3 + rnd() * 8 : 13 + rnd() * 13,
          winter ? 3 : 9,
          z,
          0,
          6.2832,
        )
        ctx.fill()
      }
    }
  }
  for (let j = 0; j < 29; j++)
    stem(175 + rnd() * 162, 516, (rnd() - 0.5) * 1.76, 69 + rnd() * 94, 3)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const geo = new T.PlaneGeometry(1, 1, 4, 3).translate(0, 0.5, 0)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.15 * Math.sin(p.getX(i) * 6 + p.getY(i) * 3))
  const mat = new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: 0.41 })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal=mat3(viewMatrix)*vec3(0.,1.,0.);',
    )
  }
  const bushes = new T.InstancedMesh(geo, mat, locations.length * 2)
  const obj = new T.Object3D()
  for (const [i, [x, y, z, r]] of locations.entries()) {
    const a = rnd() * Math.PI
    for (let j = 0; j < 2; j++) {
      obj.position.set(x, y - 0.09, z)
      obj.rotation.y = a + 1.57 * j
      obj.scale.set(r * 1.27, r, 0.76 * r)
      obj.updateMatrix()
      bushes.setMatrixAt(i * 2 + j, obj.matrix)
      bushes.setColorAt(
        i * 2 + j,
        new T.Color(j ? 0xfbf6d8 : 0xebdfbc).multiplyScalar(0.67 + rnd() * 0.72),
      )
    }
  }
  bushes.receiveShadow = true
  scene.add(bushes)
}
