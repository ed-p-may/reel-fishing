import * as T from 'three'
import { anatomy, skin } from './fish.js'
import { species } from './ecology.js'

// Reuse the landing model's body sections at swimming distance. Small fins,
// caudal fork and flank colour share one indexed surface per species.
function silhouette(form) {
  const vertices = [], faces = [], colors = [], uv = []
  const vertex = (x, y, z, up) => {
    vertices.push(0.5 - x, y, z)
    // Cool occlusion under the belly, with a brighter band at the shoulder.
    const fill = 0.4 + 0.52 * (1 + up) * 0.5 + 0.22 * Math.exp(-14 * (up - 0.36) ** 2)
    colors.push(fill * (0.9 + 0.27 * up), fill, fill * 1.08)
    uv.push(x, 0.5 + 2 * y)
  }
  for (let i = 0; i <= 18; i++) {
    const x = 0.88 * i / 18
    const [cy, h, w] = form.section(x)
    for (let k = 0; k < 8; k++) {
      const a = Math.PI * k / 4
      vertex(x, cy + h * Math.sin(a), w * Math.cos(a), Math.sin(a))
      if (!i) continue
      const n = 8 * i + k, next = 8 * i + (k + 1) % 8
      faces.push(n - 8, n, next, n - 8, next, next - 8)
    }
  }
  // Alternating fin rays spring from the body, with a scalloped trailing edge.
  function fan(count, outline) {
    const tint = new T.Color('#' + form.fin)
    for (let i = 0; i <= count; i++) {
      const n = vertices.length / 3
      const [base, edge] = outline(i / count)
      for (const p of [base, edge]) {
        const k = (p === edge ? 1.37 : 0.58) * (i % 2 ? 0.64 : 1.14)
        vertices.push(0.5 - p[0], p[1], p[2] ?? 0)
        colors.push(tint.r * k, tint.g * k, tint.b * k)
        uv.push(0.95, 0.5)
      }
      if (i) faces.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  fan(20, t => {
    const y = t * 2 - 1
    return [[0.8, 0.005 + y * 0.024],
      [1 - form.fork * (1 - Math.abs(y) ** 1.65), y * (0.09 + form.h * 0.34)]]
  })
  const dorsal = form.id === 5 ? [[0.258, 0.704, 0.098, 18]] : form.dorsal
  for (const [a, b, height, spines] of dorsal) {
    fan(spines * 2 || 16, t => {
      const x = a + t * (b - a)
      const [y, h] = form.section(x)
      const r = Math.sin(Math.PI * t) ** 0.47 * (1 - t * 0.44)
      return [[x, y + h * 0.76], [x + 0.052 * r, y + h + height * r]]
    })
  }
  for (const [x, reach, side] of [[form.anal, 0.15, 0], [form.pelvic, 0.1, 0],
    [form.gill, 0.16, -1], [form.gill, 0.16, 1]]) {
    const h = side ? 0 : form.section(x)[1] * 0.83
    fan(12, t => [[x + 0.042 * t, -h - 0.028 * t, side * form.w * 0.86],
      [x + reach * (0.61 + 0.38 * Math.sin(Math.PI * t)), -h - 0.09 * t,
        side * form.w * (1.17 + 0.34 * t)]])
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function shoals(scene) {
  const wave = { value: 0 }
  const animate = shader => {
    shader.uniforms.swimTime = wave
    shader.vertexShader = 'uniform float swimTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float tail = .055 + smoothstep(-.18, .55, -position.x);
       float phase=instanceMatrix[3].z*2.7 + instanceMatrix[3].x;
       transformed.z += .122*tail*sin(swimTime*8. + phase + 7.*position.x);
       transformed.z += .29*position.x*sin(phase+swimTime*1.73);`,
    )
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      // The atlas margin carries only fins. Thin membranes transmit more
      // background light between rays and along their trailing edges.
      if(vMapUv.x>.89) diffuseColor.a=.61+.24*smoothstep(.04,.31,vColor.g);
      float sheen=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      // A silver band catches the light as a swimming fish turns broadside.
      float stripe=exp(-95.*pow(abs(vMapUv.y-.58),2.));
      float flash=pow(max(0.,dot(normal,normalize(vViewPosition))),4.);
      outgoingLight+=sheen*vec3(.04,.12,.16)+stripe*flash*vec3(.046,.073,.085);
      #include <opaque_fragment>`)
  }
  const meshes = species.map((_, id) => {
    const form = anatomy(id, species[id].max)
    const material = new T.MeshPhongMaterial({
      side: T.DoubleSide, transparent: true, vertexColors: true, map: skin(form, 512),
      specular: 0x486370, shininess: 19,
    })
    material.forceSinglePass = true
    material.onBeforeCompile = animate
    const mesh = new T.InstancedMesh(silhouette(form), material, 768)
    mesh.renderOrder = -1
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
      // The submerged pass already handles visibility along the full view ray.
      if (dist > (survey ? 82 : dive ? 43 : 26)) continue
      if (!dive && !survey && f.feet * (1 + 3 * f.env.silt) > 12) continue
      transform.position.set(f.x, -0.3048 * f.feet, f.z)
      transform.rotation.y = -f.bearing
      transform.scale.setScalar(f.length * 0.0254)
      transform.updateMatrix()
      mesh.setMatrixAt(mesh.count, transform.matrix)
      const dim = dive ? 0.92 + f.env.light * 0.23 + T.MathUtils.smoothstep(dist, 1, 5) * 0.62 : survey ? 1 : 0.27 + f.env.light * 0.73
      mesh.setColorAt(mesh.count++, tint.setRGB(dim * (dive ? 1.35 : 0.85), dim, dim))
    }
    for (const mesh of meshes) if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor.needsUpdate = true
    }
  }
}
