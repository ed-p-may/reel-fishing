import * as T from 'three'
import { anatomy } from './fish.js'
import { species } from './ecology.js'

// Reuse the landing model's body sections at swimming distance. Small fins,
// caudal fork and flank colour share one indexed surface per species.
function silhouette(id) {
  const form = anatomy(id, species[id].max)
  const vertices = [], faces = [], colors = []
  const vertex = (x, y, z, color) => {
    vertices.push(0.5 - x, y, z)
    colors.push(...new T.Color('#' + color).toArray())
  }
  for (let i = 0; i <= 18; i++) {
    const x = 0.88 * i / 18
    const [cy, h, w] = form.section(x)
    for (let k = 0; k < 8; k++) {
      const a = Math.PI * k / 4
      vertex(x, cy + h * Math.sin(a), w * Math.cos(a), form.colors[Math.round(2 - 2 * Math.sin(a))])
      if (!i) continue
      const n = 8 * i + k, next = 8 * i + (k + 1) % 8
      faces.push(n - 8, n, next, n - 8, next, next - 8)
    }
  }
  const fin = (...points) => {
    const n = vertices.length / 3
    for (const [x, y, z = 0] of points) vertex(x, y, z, form.fin)
    faces.push(n, n + 1, n + 2)
  }
  for (const side of [-1, 1]) {
    fin([0.8, 0], [1, side * 0.115], [1 - form.fork, 0])
    fin([0.24, 0], [0.4, -0.04, side * form.w * 1.85], [0.42, -0.06])
  }
  for (const [a, b, h] of form.dorsal) fin([a, 0], [a + 0.05, form.h + h * 0.7], [b, 0])
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function shoals(scene) {
  const wave = { value: 0 }
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  material.onBeforeCompile = shader => {
    shader.uniforms.swimTime = wave
    shader.vertexShader = 'uniform float swimTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float tail = smoothstep(.0, .55, -position.x);
       transformed.z += .102*tail*sin(swimTime*8. + instanceMatrix[3].x - 6.*position.x);`,
    )
  }
  const meshes = species.map((_, id) => {
    const mesh = new T.InstancedMesh(silhouette(id), material, 768)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return mesh
  })
  const transform = new T.Object3D(), tint = new T.Color()
  return (population, pos, survey, dive = 0) => {
    wave.value = population.time
    for (const mesh of meshes) mesh.count = 0
    for (const f of population.near) {
      const mesh = meshes[f.id]
      if (mesh.count >= mesh.instanceMatrix.count) continue
      const dist = Math.hypot(f.x - pos.x, f.z - pos.z)
      if (dist > (survey ? 82 : 26) || (!survey && Math.abs(f.feet - dive / 0.3048) * (1 + 3 * f.env.silt) > 12)) continue
      transform.position.set(f.x, -0.3048 * f.feet, f.z)
      transform.rotation.y = -f.bearing
      transform.scale.setScalar(f.length * 0.0254)
      transform.updateMatrix()
      mesh.setMatrixAt(mesh.count, transform.matrix)
      const dim = survey ? 1 : 0.27 + f.env.light * 0.73
      mesh.setColorAt(mesh.count++, tint.setRGB(dim * 0.85, dim, dim))
    }
    for (const mesh of meshes) if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor.needsUpdate = true
    }
  }
}
