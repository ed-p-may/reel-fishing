import * as T from 'three'
import { depth, random, clamp } from './lake.js'
import { plants } from './habitat.js'

// Fold narrow blades out from alternating nodes along the top of each shoot.
function fronds() {
  const points = [],
    colors = [],
    faces = []
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      y = i * 0.1 - 1,
      reach = 1.5 - i * 0.043,
      k = points.length / 3
    points.push(
      0,
      y,
      0,
      x * 0.56 - z * 0.28,
      y + 0.13,
      z * 0.56 + x * 0.28,
      x * reach,
      y + 0.62,
      z * reach,
      x * 0.56 + z * 0.28,
      y + 0.18,
      z * 0.56 - x * 0.28,
    )
    colors.push(0.34, 0.43, 0.38, 0.8, 0.9, 0.77, 1.34, 1.17, 0.9, 0.68, 0.75, 0.57)
    faces.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}
function lily() {
  const g = new T.CircleGeometry(1, 26, 0.14, Math.PI * 2 - 0.28).rotateX(-Math.PI / 2)
  const pos = g.attributes.position
  for (let i = 1; i < pos.count; i++) {
    const r = 1 + 0.053 * Math.cos(i * 1.41) + 0.034 * Math.sin(i * 2.13)
    pos.setXYZ(
      i,
      pos.getX(i) * r,
      0.088 + 0.091 * Math.cos(i * 0.48) + 0.033 * Math.sin(1.6 * i),
      pos.getZ(i) * r,
    )
  }
  g.computeVertexNormals()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#8c9261')
  grad.addColorStop(0.6, '#d1d996')
  grad.addColorStop(1, '#fff9c3')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = '#ffffe2e5'
  ctx.lineWidth = 1.9
  for (let i = 0; i < 14; i++) {
    ctx.beginPath()
    ctx.moveTo(64, 64)
    ctx.quadraticCurveTo(90, 60, 122, 64)
    ctx.moveTo(85, 62)
    ctx.lineTo(111, 52)
    ctx.moveTo(92, 62)
    ctx.lineTo(109, 71)
    ctx.stroke()
    ctx.translate(64, 64)
    ctx.rotate(Math.PI / 7)
    ctx.translate(-64, -64)
  }
  return { g, map: new T.CanvasTexture(canvas) }
}

// A close-up layer follows the viewer in stable, seeded 10 m cells. Long-range
// color and the rod profile use the same habitat function as these stems.
export function aquaticPlants(scene) {
  const stem = new T.TubeGeometry(
    new T.CatmullRomCurve3(
      [
        [0, 0, 0],
        [0.112, 0.34, 0.045],
        [0.033, 0.72, -0.059],
        [0, 1, 0],
      ].map((p) => new T.Vector3(...p)),
    ),
    6,
    0.016,
    4,
  )
  const leaf = lily()
  const bud = new T.SphereGeometry(1, 7, 4)
  function batch(g, count, map = null) {
    const m = new T.InstancedMesh(
      g,
      new T.MeshLambertMaterial({ side: T.DoubleSide, map, vertexColors: !!g.attributes.color }),
      count,
    )
    m.frustumCulled = false
    scene.add(m)
    return m
  }
  const stalks = batch(stem, 6500),
    tips = batch(fronds(), 6500),
    pads = batch(leaf.g, 3800, leaf.map),
    shade = batch(new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2), 3800),
    flowers = batch(bud, 1800)
  shade.material.transparent = true
  shade.material.opacity = 0.56
  shade.material.depthWrite = false
  shade.renderOrder = -2
  const all = [stalks, tips, pads, flowers, shade]
  const o = new T.Object3D(),
    color = new T.Color()
  function put(mesh, x, y, z, w, h, l, angle, c) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    o.position.set(x, y, z)
    o.scale.set(w, h, l)
    o.rotation.y = angle
    o.updateMatrix()
    mesh.setMatrixAt(mesh.count, o.matrix)
    mesh.setColorAt(mesh.count++, color.set(c))
  }
  let lastKey
  return (pos, month) => {
    const a = Math.floor(pos.x / 10),
      b = Math.floor(pos.z / 10),
      key = [a, b, month].join()
    if (key === lastKey) return
    lastKey = key
    all.forEach((m) => (m.count = 0))
    const summer = month >= 5 && month <= 10
    for (let i = a - 5; i <= a + 5; i++)
      for (let j = b - 5; j <= b + 5; j++) {
        const rand = random(Math.imul(i, 73856093) ^ Math.imul(j, 19349663))
        for (let n = 0; n < 12; n++) {
          const x = 10 * (i + rand()),
            z = 10 * (j + rand()),
            bed = depth(x, z)
          const cover = plants(x, z, month, bed)
          if (rand() > cover || cover < 0.07) continue
          const lilies = summer && z > 585 && x < -290 && bed < 5.7 && rand() < 0.57
          for (let k = 0; k < 7; k++) {
            const X = x + rand() * 1.85,
              Z = z + rand() * 1.85,
              meters = depth(X, Z) * 0.3048
            if (meters < 0.075) continue
            if (lilies) {
              const r = 0.08 + rand() * 0.12
              put(shade, X, -0.023, Z, r * 1.16, 1, r * 1.12, 0, 0x041912)
              put(
                pads,
                X,
                0.012 + 0.013 * rand(),
                Z,
                r,
                r,
                r * (0.84 + 0.13 * Math.cos(X * 51)),
                rand() * 6.28,
                rand() > 0.5 ? 0x577b3a : 0x829249,
              )
              if (rand() < 0.064 && month >= 6 && month <= 8) {
                for (let q = 0; q < 8; q++)
                  put(
                    flowers,
                    X + 0.027 * Math.cos((q * Math.PI) / 4),
                    0.049,
                    Z + 0.027 * Math.sin((q * Math.PI) / 4),
                    0.043,
                    q % 2 ? 0.023 : 0.033,
                    0.015,
                    (-q * Math.PI) / 4,
                    0xfff8e5,
                  )
                put(flowers, X, 0.077, Z, 0.022, 0.019, 0.022, 0, 0xffc354)
              }
            } else {
              const h = meters * clamp(0.14 + cover * (0.56 + rand() * 0.5), 0.05, 1.014)
              put(stalks, X, -meters, Z, 1, h, 1, X * 7, 0x435b2b)
              put(
                tips,
                X,
                -meters + h * 0.89,
                Z,
                0.064,
                h * 0.145,
                0.065,
                rand() * 3,
                summer ? 0x627536 : 0x605338,
              )
            }
          }
        }
      }
    for (const m of all) {
      m.visible = m.count > 0
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
