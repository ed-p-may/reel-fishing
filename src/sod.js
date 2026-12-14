import * as T from 'three'
import { random } from './lake.js'
import { clearing, east, isLawn, sand, west } from './access.js'
import { pavingClearance, walkRuns } from './pier-walk.js'

// A little tuft of the mown lawn. Fade into the thatch before the
// next cell enters the patch. Taller plants grow separately.
function blades(winter) {
  const rng = random(3946)
  const pts = [], colors = [], indices = []
  for (let j = 0; j < 9; j++) {
    const a = rng() * 6.28
    const x = Math.cos(a), z = Math.sin(a)
    const start = rng() * 0.193
    const lean = 0.027 + rng() * (winter ? 0.084 : 0.057)
    const w = 0.0015 + 0.00187 * rng()
    const tip = (0.023 + 0.035 * rng()) * (winter ? 0.45 : 1)
    const knee = start + lean * 0.27
    const left = [x * knee - w * z, tip * 0.51, z * knee + w * x]
    const right = [x * knee + w * z, tip * 0.51, z * knee - w * x]
    const bend = (rng() - 0.5) * lean
    const k = pts.length / 3
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    pts.push(x * start, -0.014, z * start, ...left, ...right,
      x * (start + lean) + z * bend, tip, z * (start + lean) - x * bend)
    const light = 0.74 + 0.61 * rng()
    colors.push(0.24, 0.24, 0.2)
    for (let i = 0; i < 2; i++) colors.push(0.7 * light, 0.7 * light, 0.57 * light)
    colors.push(light, light, 0.86 * light)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function sod(scene, winter, grade, marks, rain) {
  const span = 4.5, half = span / 2, radius = span * 2
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.vertexShader = 'uniform float rain;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      float fade=1.-smoothstep(4.5,${radius.toFixed(1)},distance(instanceMatrix[3].xz,cameraPosition.xz));
      vec3 transformed=position*fade;
      transformed.y-=.029*(1.-fade);
      vColor.rgb*=1.-.41*rain;`,
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      'normal=normalize(normal*.29+mat3(viewMatrix)*vec3(0.,1.,0.));',
    )
  }
  const limit = 390
  const mesh = new T.InstancedMesh(blades(winter), material, 25 * limit)
  mesh.count = 0
  mesh.layers.set(1)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  const walk = walkRuns()
  const bladesAt = mesh.geometry.attributes.position
  let reach = 0
  for (let i = 0; i < bladesAt.count; i++)
    reach = Math.max(reach, Math.hypot(bladesAt.getX(i), bladesAt.getZ(i)) * 1.13)
  function cell(i, j) {
    const tuft = []
    const rng = random(Math.imul(i, 7394159) ^ Math.imul(j, 2571731))
    for (let n = 0; n < limit; n++) {
      const x = (i + rng()) * span, z = (j + rng()) * span
      if (!clearing(x, z) || sand(x, z)) continue
      const h = grade(x, z)
      if (h < 0.29 || !isLawn(x, z, h)) continue
      const margin = pavingClearance(x, z, walk)
      if (margin < 0.12) continue
      const wear = marks.sample(x, z)
      if (wear < 91 || wear > 154) continue
      const density = 0.88 + 0.2 * Math.sin(x * 1.61 + z) * Math.cos(z * 2.29 - x * 0.76)
      if (rng() > density) continue
      const size = Math.min((0.69 + rng() * 0.62) * density, (margin - 0.01) / reach)
      const dry = rng() > density * 0.93
      const color = winter ? (dry ? 0xafa078 : 0x857658) : dry ? 0x8d894e : 0x748539
      tuft.push([x, h - 0.003, z, size, rng() * Math.PI * 2, color, 0.64 + 0.66 * rng()])
    }
    return tuft
  }
  const cache = new Map()
  const point = new T.Object3D(), tint = new T.Color()
  let last
  return ({ x, z }) => {
    const ix = Math.floor(x / span), iz = Math.floor(z / span)
    const id = ix + 1024 * iz
    if (last === id) return
    last = id
    mesh.count = 0
    for (let i = ix - 2; i <= ix + 2; i++)
      for (let j = iz - 2; j <= iz + 2; j++) {
        const X = i * span + half, Z = j * span + half
        if (!east(X, Z) && !west(X, Z)) continue
        const key = i + 1024 * j
        if (!cache.has(key)) cache.set(key, cell(i, j))
        for (const [a, h, b, size, angle, color, shade] of cache.get(key)) {
          // Skip corners that remain out of range anywhere in this cell.
          const dx = Math.max(0, Math.abs(a - ix * span - half) - half)
          const dz = Math.max(0, Math.abs(b - iz * span - half) - half)
          if (dx * dx + dz * dz > radius * radius) continue
          point.position.set(a, h, b)
          point.scale.set(size * 1.13, size, size * 1.13)
          point.rotation.y = angle
          point.updateMatrix()
          mesh.setMatrixAt(mesh.count, point.matrix)
          mesh.setColorAt(mesh.count++, tint.setHex(color).multiplyScalar(shade))
        }
      }
    for (const key of cache.keys()) {
      const j = Math.round((key - ix) / 1024)
      if (Math.abs(j - iz) > 2 || Math.abs(key - j * 1024 - ix) > 2) cache.delete(key)
    }
    mesh.visible = mesh.count > 0
    if (mesh.visible) {
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize)
        attribute.needsUpdate = true
      }
    }
  }
}
