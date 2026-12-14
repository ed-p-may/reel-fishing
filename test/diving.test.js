import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Matrix4, Object3D, PerspectiveCamera, Scene, ShaderLib, Vector3, Vector4 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { height, initLake } from '../src/lake.js'
import { species } from '../src/ecology.js'
import { shoals } from '../src/shoals.js'
import { aquaticPlants } from '../src/aquatic.js'
import { benthos } from '../src/benthos.js'
import { Swimmer } from '../src/swimming.js'
import { turbidity, underwater } from '../src/underwater.js'
import { grottos, relics, wreck } from '../src/relics.js'

const terrain = Buffer.concat(
  ['bowl', 'hills', 'cover', 'sentinel'].map(name => readFileSync('data/' + name + '.bin')),
)
initLake(terrain.buffer)
const bytes = readFileSync('data/relics.glb')
const library = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '',
)

function dive() {
  const scene = new Scene(), swimmer = new Swimmer()
  const sky = {
    submerged: underwater(new PerspectiveCamera(), {}, {}, '').pass,
    survey: { time: { value: 0 }, shadeAt: { value: new Vector4() }, shadeSize: { value: new Vector3() } },
    treasure: new Vector4(), grotto: new Vector3(),
  }
  const finds = relics(scene, library.scene.clone(), {}, sky)
  return { scene, swimmer, finds, sky }
}

test('the wreck sits on the deepest survey sample and all finds clear the surface', () => {
  const { scene, finds, sky } = dive()
  const bed = new Int16Array(terrain.buffer, 0, 1501 ** 2)
  const deepest = bed.reduce((a, b) => Math.min(a, b), 0) / 100
  assert.equal(height(wreck.x, wreck.z), deepest)
  const models = scene.children.filter(m => !m.isPoints)
  assert.deepEqual(models.map(m => m.name).sort(),
    ['Bronco', 'Grotto', 'Icefall', 'Quad', 'Quad', 'Rootwood', 'Sled', 'Sled', 'Wreck'])
  for (const m of models) {
    const p = m.position
    const bounds = new Box3().setFromObject(m)
    assert.ok(bounds.max.y < -0.65 && bounds.min.y <= height(p.x, p.z) + 0.05, m.name)
    finds.update(p, 0)
    assert.ok(m.visible)
    const x = p.x + (m.name === 'Wreck' ? 3.85 : 0)
    const marker = scene.children.find(child => child.isPoints && child.position.x === x && child.position.y === p.y + 1)
    const plume = sky.submerged.children.find(child => child.geometry === marker.geometry)
    assert.ok(plume.visible && !marker.visible)
    assert.deepEqual(plume.position, marker.position)
    assert.equal(plume.material.uniforms.time, marker.material.uniforms.time)
    assert.equal(plume.material.uniforms.depthMap, sky.submerged.material.uniforms.depthMap)
    const pattern = { Sled: 1, Quad: 2, Bronco: 3, Wreck: 4 }[m.name]
    if (pattern) {
      assert.equal(sky.survey.shadeSize.value.z, pattern)
      assert.equal(sky.survey.shadeAt.value.x, p.x)
      assert.equal(sky.survey.shadeAt.value.y, p.z)
    }
    finds.update(new Vector3(p.x, 1, p.z), 0)
    assert.ok(!m.visible)
    assert.ok(!plume.visible && marker.visible)
  }
})

test('solid finds stop descent, block side entry and hide an obstructed chase camera', () => {
  const { scene, swimmer, finds } = dive()
  for (const item of scene.children.filter(m => ['Wreck', 'Bronco', 'Sled', 'Quad'].includes(m.name))) {
    const { x, z } = item.position
    const bed = -height(x, z)
    swimmer.depth = bed
    finds.constrain({ x, z }, swimmer, 0, 0.025)
    assert.ok(swimmer.depth > 0 && swimmer.depth < bed, item.name)
    assert.ok(!finds.blocked({ x, z }, swimmer.depth), item.name)
    assert.ok(finds.blocked({ x, z }, swimmer.depth + 0.2), item.name)
    const y = -swimmer.depth - 0.96
    assert.ok(finds.obscured({ x: x + 5, z }, y, new Vector3(x - 5, y, z)), item.name)
    assert.ok(!finds.obscured({ x: x + 5, z }, y, new Vector3(x + 4, y, z)), item.name)
  }
})

test('a surface dive can reach and open the chest before automatic ascent', () => {
  const { scene, swimmer, finds } = dive()
  const lid = scene.getObjectByName('Lid')
  const pos = { x: wreck.x + 14, z: wreck.z - 0.8 }
  swimmer.tick(0, -height(pos.x, pos.z))
  assert.equal(finds.open(pos, swimmer), false)
  const pitch = 0.85, dt = 0.04
  for (let t = 0; t < 18 && !finds.near(pos, swimmer); t += dt) {
    const speed = swimmer.speed()
    const p = { ...pos, x: pos.x - speed * dt * Math.cos(pitch) }
    assert.ok(!finds.blocked(p, swimmer.depth))
    pos.x = p.x
    const old = swimmer.depth
    swimmer.tick(dt, -height(pos.x, pos.z), speed, pitch)
    finds.constrain(pos, swimmer, old, dt)
  }
  assert.ok(swimmer.breath > 4)
  assert.equal(finds.open(pos, { ...swimmer, rising: true }), false)
  assert.ok(finds.open(pos, swimmer))
  assert.equal(Math.abs(lid.rotation.x), 0)
  finds.update(pos, 0.42)
  assert.ok(lid.rotation.x < -0.8 && lid.rotation.x > -1.1)
  finds.update(pos, 0.5)
  assert.ok(lid.rotation.x < -Math.PI / 2)
  assert.equal(finds.open(pos, swimmer), false)
})

test('all passages have a clear swimming lane and an automatic escape from either half', () => {
  const { finds } = dive()
  for (const [x, z] of grottos) {
    const level = -height(x, z) - 2
    for (let u = -5; u < 5; u += 0.1) {
      assert.ok(!finds.blocked({ x, z: z + u }, level))
      assert.ok(-height(x, z + u) - level >= 1.55)
    }
    assert.ok(finds.blocked({ x: x + 2.5, z }, level))
    assert.ok(finds.blocked({ x, z }, level - 2))
    for (const side of [-1, 1]) {
      const swimmer = new Swimmer()
      const pos = { x, z: z + side * 0.1 }
      swimmer.depth = level
      swimmer.breath = 0.2
      for (let t = 0; t < 3; t += 0.04) {
        const old = swimmer.depth
        swimmer.tick(0.04, -height(pos.x, pos.z))
        finds.constrain(pos, swimmer, old, 0.04)
        assert.ok(!finds.blocked(pos, swimmer.depth))
      }
      assert.ok((pos.z - z) * side > 3)
      assert.equal(swimmer.depth, 0)
      assert.ok(swimmer.recovering)
    }
  }
})

test('the southern shoals stay murkier than the basin even in winter', () => {
  for (const month of [1, 7]) {
    const murk = turbidity(-137, 882, month)
    assert.ok(murk > turbidity(wreck.x, wreck.z, month) + 0.55)
    assert.ok(murk > turbidity(-444, -735, month) + 0.45)
    assert.ok(Math.abs(murk - turbidity(-136.9, 882, month)) < 0.01)
  }
})

test('submerged vehicles share finishes and leave a clear planting footprint', () => {
  const { scene, finds } = dive()
  const byType = new Map()
  for (const item of scene.children) {
    const model = { Sled: [1.5, 1.4], Bronco: [2, 1.85], Quad: [1, 1.3] }[item.name]
    if (!model) continue
    const { x, z } = item.position
    assert.ok(finds.occupied(x, z))
    const bow = item.localToWorld(new Vector3(0, 0, -model[0]))
    assert.ok(finds.occupied(bow.x, bow.z))
    const side = item.localToWorld(new Vector3(model[1], 0, 0))
    assert.ok(!finds.occupied(side.x, side.z))
    const finishes = []
    item.traverse(m => {
      if (m.isMesh) finishes.push(m.material)
    })
    const windows = finishes.filter(m => m.transparent && !m.depthWrite)
    assert.equal(windows.length, item.name === 'Quad' ? 0 : 1)
    assert.ok(new Set(finishes).size >= (item.name === 'Quad' ? 4 : 5))
    const other = byType.get(item.name)
    if (other) finishes.forEach((m, i) => assert.equal(m, other[i]))
    byType.set(item.name, finishes)
  }
  assert.equal(byType.size, 3)
})

test('ship planks retain grain coordinates and the berm feathers into the surveyed bed', () => {
  const { scene } = dive()
  const materials = new Map()
  library.scene.getObjectByName('Wreck').traverse(m => {
    if (m.isMesh) materials.set(m.material.name, m)
  })
  for (const name of ['Timber', 'Canvas', 'Bronze', 'CabinGlass', 'Lamplight', 'Sediment']) {
    assert.ok(materials.has(name), name)
  }
  const { uv, position } = materials.get('Timber').geometry.attributes
  assert.equal(uv.count, position.count)
  assert.ok(uv.array.some(v => v > 2))

  const hull = scene.getObjectByName('Wreck')
  const bank = materials.get('Sediment').geometry.attributes.position
  const p = new Vector3()
  let high = -Infinity, low = Infinity
  for (let i = 0; i < bank.count; i++) {
    hull.localToWorld(p.fromBufferAttribute(bank, i))
    const offset = p.y - height(p.x, p.z)
    high = Math.max(high, offset)
    low = Math.min(low, offset)
  }
  assert.ok(low > -0.14 && low < 0, low)
  assert.ok(high > 0.1 && high < 0.35, high)
})

test('seeded vegetation and ledges leave clearance around submerged vehicles', () => {
  const { scene, finds } = dive()
  const bed = new Scene()
  let skipped = 0
  const survey = { time: { value: 0 } }
  const update = benthos(bed, {}, survey, (x, z, radius) => {
    const covered = finds.occupied(x, z, radius)
    if (!radius && covered) skipped++
    return covered
  })
  for (const item of scene.children) {
    if (!['Sled', 'Quad', 'Bronco'].includes(item.name)) continue
    update(item.position, 7)
    assert.ok(survey.bedShade.value.image.data.some(v => v > 180))
    const [blocks, , leaves, fronds, , buds] = bed.children[0].children
    blocks.geometry.computeBoundingBox()
    const top = blocks.geometry.boundingBox.max.y
    const matrix = new Matrix4()
    for (let i = 0; i < blocks.count; i++) {
      blocks.getMatrixAt(i, matrix)
      const e = matrix.elements, x = e[12], z = e[14]
      if (finds.occupied(x, z, Math.hypot(e[0], e[2]))) {
        assert.ok(e[13] + top * e[5] - height(x, z) < .35, item.name)
      }
    }
    assert.ok(leaves.count && fronds.count)
    for (const mesh of [leaves, fronds, buds, bed.getObjectByName('Ribbon crown'), bed.getObjectByName('Pondweed crown')]) {
      const a = mesh.instanceMatrix.array
      for (let i = 0; i < mesh.count * 16; i += 16) {
        assert.ok(!finds.occupied(a[i + 12], a[i + 14]), item.name)
      }
    }
  }
  assert.ok(skipped > 0)
})

test('hanging quartz clears the swimming lane in both mineral caves', () => {
  for (const name of ['Icefall', 'Grotto']) {
    let lowest = Infinity
    library.scene.getObjectByName(name).traverse(m => {
      if (m.material?.name !== 'Prism') return
      const { position, uv } = m.geometry.attributes
      assert.equal(uv.count, position.count)
      // V runs from 1 at the socket to 0 at the tip after glTF export.
      // Only a pendant has decreasing height as V decreases.
      const indices = m.geometry.index.array
      for (let j = 0; j < indices.length; j += 3) {
        const [tip, , shoulder] = [...indices.subarray(j, j + 3)].sort((a, b) => uv.getY(a) - uv.getY(b))
        if (uv.getY(tip) > 0.001 || uv.getY(shoulder) < 0.1) continue
        if (position.getY(tip) >= position.getY(shoulder)) continue
        if (Math.abs(position.getX(tip)) < 1.16 && Math.abs(position.getZ(tip)) < 3.43) {
          lowest = Math.min(lowest, position.getY(tip))
        }
      }
    })
    // 3.66 m roof minus the 0.65 m swimmer margin.
    assert.ok(Number.isFinite(lowest) && lowest > 3.01, name + ' ' + lowest)
  }
})

test('boulder contact stays in place across an 8 m patch boundary', () => {
  const survey = { time: { value: 0 } }
  const bed = new Scene()
  const update = benthos(bed, {}, survey, () => false)
  const patch = x => {
    update(new Vector3(x, -5, -717), 7)
    const { data, width } = survey.bedShade.value.image
    const { x: u, y: v } = survey.shadeOrigin.value
    const pixels = []
    const scale = width / 32
    for (let z = -720; z < -714; z += 1 / scale) {
      const start = ((z - v) * scale + width / 2) * width + (-427 - u) * scale + width / 2
      pixels.push(...data.subarray(start, start + 6 * scale))
    }
    return pixels
  }
  const first = patch(-424.1)
  assert.ok(first.includes(255) && first.includes(0))
  assert.deepEqual(patch(-423.9), first)
  update(new Vector3(-423.9, 1, -717), 7)
  assert.equal(bed.children[0].visible, false)
  patch(-423.9)
  assert.equal(bed.children[0].visible, true)
})

test('a planted stem gathers real debris at its base after each patch rebuild', () => {
  const bed = new Scene()
  const update = benthos(bed, {}, {}, () => false)
  const x = -269.36, z = 812.14
  const array = new Float32Array(16)
  array[12] = x
  array[14] = z
  const stalks = { instanceMatrix: { array }, count: 1 }
  const clusters = eye => {
    update(new Vector3(eye, -1.8, z), 7, stalks)
    const chips = bed.getObjectByName('Sediment')
    const points = []
    for (let i = 0; i < chips.count; i++) {
      const p = new Vector3().fromArray(chips.instanceMatrix.array, 16 * i + 12)
      if (Math.hypot(p.x - x, p.z - z) < .24) points.push(p.toArray())
    }
    return points
  }
  const first = clusters(-271.9)
  assert.ok(first.length >= 8)
  assert.deepEqual(clusters(-272.1), first)
})

test('the submerged limb rests on a shaded fork and butt with clear planting around the trunk', () => {
  const bed = new Scene(), survey = {}
  const eye = new Vector3(-126.36, -2, 875.22)
  benthos(bed, {}, survey, () => false)(eye, 7)
  const wood = bed.getObjectByName('Fallen limb')
  const { position, section, normal, uv, color } = wood.geometry.attributes
  for (const attr of [section, normal, uv, color, position]) {
    assert.equal(attr.count, position.count)
    assert.ok(attr.array.every(Number.isFinite))
  }
  assert.ok(Array.from({ length: section.count }, (_, i) => section.getZ(i)).includes(1))
  const m = new Matrix4(), p = new Vector3()
  for (let i = 0; i < wood.count; i++) {
    wood.getMatrixAt(i, m)
    p.setFromMatrixPosition(m)
    if (Math.hypot(eye.x - p.x, eye.z - p.z) < .1) break
  }
  assert.ok(Math.hypot(eye.x - p.x, eye.z - p.z) < .1)
  const { data, width } = survey.bedShade.value.image
  const { x, y: z } = survey.shadeOrigin.value
  for (const end of [-1, 1]) {
    let contact = 0
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      if (p.x * end < 1.15) continue
      p.applyMatrix4(m)
      if (Math.abs(p.y - height(p.x, p.z)) > .043) continue
      const u = Math.floor((p.x - x + 16) * width / 32)
      const v = Math.floor((p.z - z + 16) * width / 32)
      if (data[v * width + u] >= 190) contact++
    }
    assert.ok(contact >= 3, 'shaded contacts ' + end + ' ' + contact)
  }
  const inverse = m.invert()
  let nearby = 0
  for (const batch of [...bed.children[0].children.slice(2, 4), bed.getObjectByName('Ribbon crown'), bed.getObjectByName('Pondweed crown')]) {
    for (let j = 0; j < batch.count; j++) {
      p.fromArray(batch.instanceMatrix.array, 16 * j + 12).applyMatrix4(inverse)
      if (Math.abs(p.x) > 1.1 || Math.abs(p.z) > .6) continue
      for (let k = 0; k < position.count; k++) {
        // A vertical shoot must miss both sides of the bowed stem.
        if (position.getY(k) < p.y) continue
        assert.ok(Math.hypot(position.getX(k) - p.x, position.getZ(k) - p.z) > .09)
      }
      nearby++
    }
  }
  assert.ok(nearby >= 2)
})

test('pondweed and ribbon leaves share movement and shading at both detail levels', () => {
  const bed = new Scene(), time = { value: 0 }
  const update = benthos(bed, {}, { time }, () => false)
  const plants = ['Ribbon', 'Pondweed'].map(name => {
    const near = bed.getObjectByName(name + ' crown'), far = bed.getObjectByName(name + ' field')
    assert.equal(near.material, far.material)
    assert.ok(near.castShadow && near.customDepthMaterial === far.customDepthMaterial)
    assert.ok(near.instanceColor && far.instanceColor)
    assert.equal(near.count + far.count, 0)
    assert.ok(near.geometry.index.count > far.geometry.index.count)
    const shader = { ...ShaderLib.lambert, uniforms: {} }
    const depth = { ...ShaderLib.depth, uniforms: {} }
    near.material.onBeforeCompile(shader)
    near.customDepthMaterial.onBeforeCompile(depth)
    assert.equal(shader.uniforms.tide, time)
    assert.equal(depth.uniforms.tide, time)
    assert.match(shader.fragmentShader, /dot\(.*bedLight/)
    for (const pass of [shader, depth]) assert.match(pass.vertexShader, /sin\(tide/)
    return [near, far]
  })
  update(new Vector3(-139.53, -1.89, 885.77), 7)
  for (const mesh of plants.flat()) {
    assert.ok(mesh.count > 0 && mesh.count < mesh.instanceMatrix.count)
    const { position, color, uv, normal } = mesh.geometry.attributes
    for (const attribute of [position, color, uv, normal]) {
      assert.equal(attribute.count, position.count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
  }
})

test('flowering shoots stay attached and clear of overlapping ledges across cell changes', () => {
  const bed = new Scene()
  const update = benthos(bed, {}, {}, () => false)
  const sample = x => {
    update(new Vector3(x, -11, -3.5), 7)
    const [blocks] = bed.children[0].children
    const mass = blocks.instanceMatrix.array
    const stems = new Set()
    for (const kind of ['Ribbon', 'Pondweed']) {
      const mesh = bed.getObjectByName(kind + ' crown')
      const roots = mesh.instanceMatrix.array
      for (let i = 0; i < mesh.count * 16; i += 16) {
        const u = roots[i + 12], v = roots[i + 14]
        if (Math.hypot(u + 8, v + 3.5) > 5) continue
        for (let j = 0; j < blocks.count * 16; j += 16) {
          const dx = u - mass[j + 12], dz = v - mass[j + 14]
          if (Math.abs(dx) > 2.2 || Math.abs(dz) > 2.2) continue
          const radius = Math.max(Math.hypot(mass[j], mass[j + 2]), Math.hypot(mass[j + 8], mass[j + 10]))
          assert.ok(Math.hypot(dx, dz) > radius + .08)
        }
        stems.add(roots.slice(i, i + 16).join())
      }
    }
    const flowers = bed.getObjectByName('Luminous cups')
    const roots = flowers.instanceMatrix.array, attached = []
    for (let i = 0; i < flowers.count * 16; i += 16) {
      if (Math.hypot(roots[i + 12] + 8, roots[i + 14] + 3.5) > 5) continue
      const transform = roots.slice(i, i + 16).join()
      assert.ok(stems.has(transform))
      attached.push(transform)
    }
    assert.ok(attached.length && stems.size > attached.length)
    return [Array.from(stems).sort(), attached.sort()]
  }
  assert.deepEqual(sample(-7.9), sample(-8.1))
})

// Only the texture painting needs a browser. Exercise real instances here.
function mockCanvas(t) {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
  const doc = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    if (doc) globalThis.document = doc
    else delete globalThis.document
  })
}

test('crossing the waterline reuses the field and limits shadows to nearby submerged shoots', t => {
  mockCanvas(t)
  const scene = new Scene()
  const plants = aquaticPlants(scene, () => false)
  const pos = new Vector3(-146, .01, 896)
  const stalks = plants(pos, 7), tips = scene.getObjectByName('Shoot tips')
  const full = stalks.count, version = stalks.instanceMatrix.version
  for (let i = 0; i < 12; i++) {
    pos.y *= -1
    assert.equal(plants(pos, 7), stalks)
    assert.equal(stalks.instanceMatrix.version, version)
    assert.equal(stalks.count, tips.count)
    assert.equal(stalks.castShadow, pos.y < 0)
    assert.equal(tips.castShadow, pos.y < 0)
    if (pos.y < 0) assert.ok(stalks.count > 0 && stalks.count < full)
    else assert.equal(stalks.count, full)
  }
})

test('breaths stay behind the swimmer, rise and clear on return to the surface', () => {
  const time = { value: 0 }
  const { bubbles, pass } = underwater(new PerspectiveCamera(), {}, { time }, '')
  const player = { head: new Object3D() }, swimmer = { depth: 6, rising: true }
  const air = pass.children[0], points = air.geometry.attributes.position
  player.head.position.set(10, -6, 0)
  bubbles(player, swimmer, 1 / 60)
  const first = points.getY(0)
  assert.ok(first < -5)
  player.head.position.x = 12
  for (let i = 0; i < 60; i++) {
    time.value += 1 / 60
    bubbles(player, swimmer, 1 / 60)
  }
  assert.ok(points.getY(0) > first && points.getX(0) < 11)
  assert.ok(points.getX(8) > 11)
  swimmer.depth = .2
  bubbles(player, swimmer, 1 / 60)
  assert.ok(!air.visible && points.array.every(v => !v))
  swimmer.depth = 6
  swimmer.rising = false
  bubbles(player, swimmer, 1 / 60)
  assert.ok(air.visible)
  assert.equal(points.array.filter((v, i) => i % 3 === 1 && v < 0).length, 8)
})

test('all swimming species keep their measured length, depth and separate fin UVs', t => {
  mockCanvas(t)
  const scene = new Scene()
  const swim = shoals(scene)
  const near = species.map(({ max }, id) => ({
    id, x: id, z: 2, length: max, bearing: .5, feet: 15, env: { light: .7, silt: 0 },
  }))
  const origin = { x: 0, z: 0 }
  swim({ time: 1, near }, origin, false, 3)
  assert.equal(scene.children.length, near.length)
  for (const [id, mesh] of scene.children.entries()) {
    assert.equal(mesh.count, 1)
    const m = new Matrix4()
    mesh.getMatrixAt(0, m)
    assert.ok(Math.abs(m.elements[13] + 15 * .3048) < 1e-5)
    assert.ok(Math.abs(m.getMaxScaleOnAxis() - near[id].length * .0254) < 1e-5)
    const g = mesh.geometry
    g.computeBoundingBox()
    assert.ok(mesh.castShadow)
    const lit = { ...ShaderLib.phong, uniforms: {} }
    const depth = { ...ShaderLib.depth, uniforms: {} }
    mesh.material.onBeforeCompile(lit)
    mesh.customDepthMaterial.onBeforeCompile(depth)
    assert.equal(lit.uniforms.swimTime.value, 1)
    assert.equal(lit.uniforms.swimTime, depth.uniforms.swimTime)
    const span = g.boundingBox.getSize(new Vector3()).x
    assert.equal(span, 1)
    assert.ok(g.attributes.normal.array.every(Number.isFinite))
    const uv = g.attributes.uv
    let fins = 0
    for (let i = 0; i < g.index.count; i += 3) {
      const fin = [0, 1, 2].filter(k => uv.getX(g.index.getX(i + k)) > .89).length
      assert.ok(fin === 0 || fin === 3)
      if (fin) fins++
    }
    assert.ok(fins > 0 && fins < g.index.count / 3)
  }
  swim({ time: 2, near }, origin, false)
  assert.ok(scene.children.every(m => !m.count && !m.castShadow))
})
